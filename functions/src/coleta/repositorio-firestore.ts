import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import { idDocumentoValido } from '../dominio/validacao';
import type { EmpresaColeta, RepositorioColeta, ReferenciaColeta } from './repositorio';
import {
  aceitaResposta,
  motivoParaNaoAbrir,
  type EstadoColeta,
  type ProjetoColeta,
} from './situacao';

function lerColeta(dados: DocumentData): EstadoColeta | undefined {
  const coleta = dados['coleta'] as Partial<EstadoColeta> | undefined;
  if (typeof coleta?.token !== 'string') return undefined;
  return { token: coleta.token, aberta: coleta.aberta === true };
}

function lerProjeto(dados: DocumentData | undefined): ProjetoColeta | null {
  if (!dados) return null;
  const coleta = lerColeta(dados);
  return {
    nome: String(dados['nome']),
    inicioColeta: String(dados['inicioColeta']),
    fimColeta: String(dados['fimColeta']),
    status: dados['status'] === 'encerrado' ? 'encerrado' : 'ativo',
    ...(coleta ? { coleta } : {}),
  };
}

function lerEmpresa(dados: DocumentData | undefined): EmpresaColeta | null {
  if (!dados) return null;
  return { nomeFantasia: String(dados['nomeFantasia']), ativa: dados['ativa'] !== false };
}

/**
 * Repositório da coleta no Firestore (Admin SDK). Caminhos do contrato: `coletas/{token}`,
 * `empresas/{e}`, `empresas/{e}/projetos/{p}` (campo `coleta`) e `.../respostas/{auto}`.
 * IDs fora do formato de segmento único nunca viram caminho: contam como inexistentes.
 */
export function criarRepositorioColetaFirestore(obterDb: () => Firestore): RepositorioColeta {
  const projetoRef = (e: string, p: string) => obterDb().doc(`empresas/${e}/projetos/${p}`);
  const empresaRef = (e: string) => obterDb().doc(`empresas/${e}`);
  const validos = (...ids: string[]) => ids.every(idDocumentoValido);

  return {
    async obterProjeto(e, p) {
      if (!validos(e, p)) return null;
      return lerProjeto((await projetoRef(e, p).get()).data());
    },

    async obterEmpresa(e) {
      if (!validos(e)) return null;
      return lerEmpresa((await empresaRef(e).get()).data());
    },

    async resolverToken(token) {
      const dados = (await obterDb().doc(`coletas/${token}`).get()).data();
      if (typeof dados?.['empresaId'] !== 'string' || typeof dados['projetoId'] !== 'string') {
        return null;
      }
      const referencia: ReferenciaColeta = {
        empresaId: dados['empresaId'],
        projetoId: dados['projetoId'],
      };
      return referencia;
    },

    async abrirColeta(e, p, tokenNovo, agora) {
      if (!validos(e, p)) return { ok: false, erro: 'projeto_nao_encontrado' };
      const db = obterDb();
      return db.runTransaction(async (tx) => {
        const [projetoSnap, empresaSnap] = await tx.getAll(projetoRef(e, p), empresaRef(e));
        const projeto = lerProjeto(projetoSnap?.data());
        const motivo = motivoParaNaoAbrir(projeto, lerEmpresa(empresaSnap?.data()), agora);
        if (motivo || !projeto) {
          return { ok: false, erro: motivo ?? 'projeto_nao_encontrado' } as const;
        }
        const existente = projeto.coleta;
        const coleta: EstadoColeta = { token: existente?.token ?? tokenNovo, aberta: true };
        if (!existente) {
          const referencia: ReferenciaColeta = { empresaId: e, projetoId: p };
          tx.create(db.doc(`coletas/${coleta.token}`), referencia);
        }
        tx.update(projetoRef(e, p), { coleta });
        return { ok: true, coleta, projeto: { ...projeto, coleta } } as const;
      });
    },

    async encerrarColeta(e, p) {
      if (!validos(e, p)) return { ok: false, erro: 'projeto_nao_encontrado' };
      return obterDb().runTransaction(async (tx) => {
        const [projetoSnap, empresaSnap] = await tx.getAll(projetoRef(e, p), empresaRef(e));
        const projeto = lerProjeto(projetoSnap?.data());
        const empresa = lerEmpresa(empresaSnap?.data());
        if (!projeto || !empresa) return { ok: false, erro: 'projeto_nao_encontrado' } as const;
        if (!projeto.coleta) return { ok: false, erro: 'sem_link' } as const;
        const coleta: EstadoColeta = { ...projeto.coleta, aberta: false };
        tx.update(projetoRef(e, p), { coleta });
        return {
          ok: true,
          coleta,
          projeto: { ...projeto, coleta },
          empresaAtiva: empresa.ativa,
        } as const;
      });
    },

    async registrarResposta({ empresaId: e, projetoId: p, token }, resposta, agora) {
      if (!validos(e, p)) return false;
      // Só os três campos do contrato, mesmo que o objeto recebido traga outros.
      const { respostas, dia, versaoQuestionario } = resposta;
      // Transação: se o admin encerrar o link, o projeto ou a empresa ao mesmo tempo, o Firestore
      // repete a leitura e a resposta não entra. Envios simultâneos não disputam entre si (cada
      // um cria um documento novo).
      return obterDb().runTransaction(async (tx) => {
        const [projetoSnap, empresaSnap] = await tx.getAll(projetoRef(e, p), empresaRef(e));
        const projeto = lerProjeto(projetoSnap?.data());
        if (!aceitaResposta(projeto, lerEmpresa(empresaSnap?.data()), token, agora)) return false;
        tx.create(projetoRef(e, p).collection('respostas').doc(), {
          respostas,
          dia,
          versaoQuestionario,
        });
        return true;
      });
    },
  };
}
