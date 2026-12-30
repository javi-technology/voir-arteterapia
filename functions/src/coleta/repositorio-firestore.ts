import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import type { EmpresaColeta, RepositorioColeta, ReferenciaColeta } from './repositorio';
import type { EstadoColeta, ProjetoColeta } from './situacao';

function lerColeta(dados: DocumentData): EstadoColeta | undefined {
  const coleta = dados['coleta'] as Partial<EstadoColeta> | undefined;
  if (typeof coleta?.token !== 'string') return undefined;
  return { token: coleta.token, aberta: coleta.aberta === true };
}

function lerProjeto(dados: DocumentData): ProjetoColeta {
  const coleta = lerColeta(dados);
  return {
    nome: String(dados['nome']),
    inicioColeta: String(dados['inicioColeta']),
    fimColeta: String(dados['fimColeta']),
    status: dados['status'] === 'encerrado' ? 'encerrado' : 'ativo',
    ...(coleta ? { coleta } : {}),
  };
}

/**
 * Repositório da coleta no Firestore (Admin SDK). Caminhos do contrato: `coletas/{token}`,
 * `empresas/{e}`, `empresas/{e}/projetos/{p}` (campo `coleta`) e `.../respostas/{auto}`.
 */
export function criarRepositorioColetaFirestore(obterDb: () => Firestore): RepositorioColeta {
  const projetoRef = (e: string, p: string) => obterDb().doc(`empresas/${e}/projetos/${p}`);

  return {
    async obterProjeto(e, p) {
      const snap = await projetoRef(e, p).get();
      const dados = snap.data();
      return dados ? lerProjeto(dados) : null;
    },

    async obterEmpresa(e) {
      const dados = (await obterDb().doc(`empresas/${e}`).get()).data();
      if (!dados) return null;
      const empresa: EmpresaColeta = {
        nomeFantasia: String(dados['nomeFantasia']),
        ativa: dados['ativa'] !== false,
      };
      return empresa;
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

    abrirColeta(e, p, tokenNovo) {
      const db = obterDb();
      return db.runTransaction(async (tx) => {
        const snap = await tx.get(projetoRef(e, p));
        const dados = snap.data();
        if (!dados) throw new Error('Projeto inexistente.');
        const existente = lerColeta(dados);
        const coleta: EstadoColeta = { token: existente?.token ?? tokenNovo, aberta: true };
        if (!existente) {
          const referencia: ReferenciaColeta = { empresaId: e, projetoId: p };
          tx.create(db.doc(`coletas/${coleta.token}`), referencia);
        }
        tx.update(projetoRef(e, p), { coleta });
        return coleta;
      });
    },

    encerrarColeta(e, p) {
      return obterDb().runTransaction(async (tx) => {
        const snap = await tx.get(projetoRef(e, p));
        const existente = snap.exists ? lerColeta(snap.data() ?? {}) : undefined;
        if (!existente) return null;
        const coleta: EstadoColeta = { ...existente, aberta: false };
        tx.update(projetoRef(e, p), { coleta });
        return coleta;
      });
    },

    async registrarResposta(e, p, resposta) {
      // Só os três campos do contrato, mesmo que o objeto recebido traga outros.
      const { respostas, dia, versaoQuestionario } = resposta;
      await projetoRef(e, p).collection('respostas').add({ respostas, dia, versaoQuestionario });
    },
  };
}
