import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';
import type { UsuarioAutenticado, VerificadorToken } from './auth/tipos';
import { CONFIGURACAO_RELATORIO_PADRAO } from './relatorio/configuracao';
import type { FonteRelatorio } from './relatorio/fonte';
import { criarFonteRelatorioFirestore } from './relatorio/fonte-firestore';
import type { DefinicaoQuestionario } from './relatorio/modelo';
import type { ConfiguracaoRelatorio } from './relatorio/tipos';
import { QUESTIONARIO } from './questionario/definicao';

/**
 * Dependências da `api`, com padrão real em produção e falso nos testes.
 * Base (verificador, db, relogio): STUB da issue #2, dona deste arquivo; no merge vale a
 * versão dela, acrescida dos campos do relatório (issue #5) abaixo.
 */
export interface DependenciasApp {
  verificador: VerificadorToken;
  db: Firestore;
  relogio: () => Date;
  /** Issue #5: leitura de projeto e respostas para o relatório. */
  fonteRelatorio: FonteRelatorio;
  /** Issue #5: questionário vigente (só respostas desta versão entram no cálculo). */
  questionarioRelatorio: DefinicaoQuestionario;
  /** Issue #5: limiar e faixas (PENDENTE de DoR). */
  configuracaoRelatorio: ConfiguracaoRelatorio;
}

function appAdmin() {
  return getApps()[0] ?? initializeApp();
}

const verificadorFirebase: VerificadorToken = {
  async verificar(token): Promise<UsuarioAutenticado> {
    const decodificado = await getAuth(appAdmin()).verifyIdToken(token, true);
    const papel: unknown = decodificado['papel'];
    const empresaId: unknown = decodificado['empresaId'];
    if (papel !== 'admin' && papel !== 'empresa') throw new Error('sem papel');
    return typeof empresaId === 'string'
      ? { uid: decodificado.uid, papel, empresaId }
      : { uid: decodificado.uid, papel };
  },
};

export function resolverDependencias(parcial: Partial<DependenciasApp> = {}): DependenciasApp {
  let db: Firestore | undefined = parcial.db;
  const obterDb = () => (db ??= getFirestore(appAdmin()));
  return {
    verificador: parcial.verificador ?? verificadorFirebase,
    get db() {
      return obterDb();
    },
    relogio: parcial.relogio ?? (() => new Date()),
    fonteRelatorio: parcial.fonteRelatorio ?? criarFonteRelatorioFirestore(obterDb),
    questionarioRelatorio: parcial.questionarioRelatorio ?? QUESTIONARIO,
    configuracaoRelatorio: parcial.configuracaoRelatorio ?? CONFIGURACAO_RELATORIO_PADRAO,
  };
}
