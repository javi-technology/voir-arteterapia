import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { ServicoContas } from './auth/contas';
import { criarServicoContasFirebase } from './auth/contas-firebase';
import type { VerificadorToken } from './auth/tipos';
import { criarVerificadorFirebase } from './auth/verificador-firebase';
import type { RepositorioColeta } from './coleta/repositorio';
import { criarRepositorioColetaFirestore } from './coleta/repositorio-firestore';
import { gerarToken } from './coleta/token';
import type { RepositorioEmpresas } from './dominio/repositorio';
import { RepositorioEmpresasFirestore } from './dominio/repositorio-firestore';
import { QUESTIONARIO } from './questionario/definicao';
import { CONFIGURACAO_RELATORIO_PADRAO } from './relatorio/configuracao';
import type { FonteRelatorio } from './relatorio/fonte';
import { criarFonteRelatorioFirestore } from './relatorio/fonte-firestore';
import type { DefinicaoQuestionario } from './relatorio/modelo';
import type { ConfiguracaoRelatorio } from './relatorio/tipos';

/**
 * Dependências da `api`. Em produção usam o Firebase (Admin SDK); nos testes, passe falsos em
 * `createApp({ ... })`. Cada issue acrescenta aqui os próprios campos (repositórios).
 */
export interface DependenciasApp {
  verificador: VerificadorToken;
  /** Firestore do Admin SDK, obtido só no primeiro acesso (lazy). */
  db: Firestore;
  relogio: () => Date;
  /** Issue #2: contas de empresa no Firebase Auth. */
  contas: ServicoContas;
  /** Issue #3: empresas e projetos. */
  repositorioEmpresas: RepositorioEmpresas;
  /** Issue #4: link de coleta e respostas anônimas. */
  repositorioColeta: RepositorioColeta;
  /** Issue #4: token aleatório do link de coleta. */
  gerarToken: () => string;
  /** Issue #5: leitura de projeto e respostas para o relatório. */
  fonteRelatorio: FonteRelatorio;
  /** Issue #5: questionário vigente (só respostas desta versão entram no cálculo). */
  questionarioRelatorio: DefinicaoQuestionario;
  /** Issue #5: limiar de anonimato e faixas (PENDENTE de DoR). */
  configuracaoRelatorio: ConfiguracaoRelatorio;
}

function appFirebase(): App {
  return getApps().length ? getApp() : initializeApp();
}

/**
 * Completa as dependências faltantes com os padrões reais, sem inicializar o firebase-admin
 * até que alguém use o banco ou o Auth.
 */
export function resolverDependencias(parciais: Partial<DependenciasApp> = {}): DependenciasApp {
  const cache: Partial<DependenciasApp> = { ...parciais };
  const deps: DependenciasApp = {
    get verificador() {
      return (cache.verificador ??= criarVerificadorFirebase(() => getAuth(appFirebase())));
    },
    get relogio() {
      return (cache.relogio ??= () => new Date());
    },
    get contas() {
      return (cache.contas ??= criarServicoContasFirebase(() => getAuth(appFirebase()), {
        urlContinuacao: process.env['URL_DEFINICAO_SENHA'],
      }));
    },
    get db() {
      return (cache.db ??= getFirestore(appFirebase()));
    },
    get repositorioEmpresas() {
      return (cache.repositorioEmpresas ??= new RepositorioEmpresasFirestore(
        deps.db,
        deps.relogio,
      ));
    },
    get repositorioColeta() {
      return (cache.repositorioColeta ??= criarRepositorioColetaFirestore(() => deps.db));
    },
    get gerarToken() {
      return (cache.gerarToken ??= gerarToken);
    },
    get fonteRelatorio() {
      return (cache.fonteRelatorio ??= criarFonteRelatorioFirestore(
        () => deps.repositorioEmpresas,
        () => deps.db,
      ));
    },
    get questionarioRelatorio() {
      return (cache.questionarioRelatorio ??= QUESTIONARIO);
    },
    get configuracaoRelatorio() {
      return (cache.configuracaoRelatorio ??= CONFIGURACAO_RELATORIO_PADRAO);
    },
  };
  return deps;
}
