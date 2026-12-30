import type { Firestore } from 'firebase-admin/firestore';
import type { FonteRelatorio } from './fonte';

/**
 * Leitura do relatório no Firestore (Admin SDK), sempre a partir de `empresas/{empresaId}`:
 * projeto de outra empresa simplesmente não existe neste caminho.
 */
export function criarFonteRelatorioFirestore(obterDb: () => Firestore): FonteRelatorio {
  return {
    async buscarProjeto(empresaId, projetoId) {
      const empresaRef = obterDb().collection('empresas').doc(empresaId);
      const [empresa, projeto] = await Promise.all([
        empresaRef.get(),
        empresaRef.collection('projetos').doc(projetoId).get(),
      ]);
      if (!empresa.exists || !projeto.exists) return null;
      const e = empresa.data() ?? {};
      const p = projeto.data() ?? {};
      return {
        empresa: { id: empresa.id, nomeFantasia: texto(e['nomeFantasia']) },
        projeto: {
          id: projeto.id,
          nome: texto(p['nome']),
          inicioColeta: texto(p['inicioColeta']),
          fimColeta: texto(p['fimColeta']),
          status: p['status'] === 'encerrado' ? 'encerrado' : 'ativo',
        },
      };
    },

    async listarRespostas(empresaId, projetoId, versaoQuestionario) {
      const consulta = await obterDb()
        .collection('empresas')
        .doc(empresaId)
        .collection('projetos')
        .doc(projetoId)
        .collection('respostas')
        .where('versaoQuestionario', '==', versaoQuestionario)
        .select('respostas')
        .get();
      return consulta.docs.map((doc) => {
        const respostas: unknown = doc.get('respostas');
        return typeof respostas === 'object' && respostas !== null
          ? (respostas as Record<string, unknown>)
          : {};
      });
    },
  };
}

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor : '';
}
