import type { Firestore } from 'firebase-admin/firestore';
import type { RepositorioEmpresas } from '../dominio/repositorio';
import type { FonteRelatorio } from './fonte';

/**
 * Leitura do relatório: empresa e projeto pelo repositório da #3 (sempre sob a empresa
 * informada) e respostas direto no Firestore (Admin SDK), em
 * `empresas/{empresaId}/projetos/{projetoId}/respostas`, só da versão pedida.
 */
export function criarFonteRelatorioFirestore(
  obterRepositorio: () => RepositorioEmpresas,
  obterDb: () => Firestore,
): FonteRelatorio {
  return {
    async buscarProjeto(empresaId, projetoId) {
      const repositorio = obterRepositorio();
      const [empresa, projeto] = await Promise.all([
        repositorio.obterEmpresa(empresaId),
        repositorio.obterProjeto(empresaId, projetoId),
      ]);
      if (!empresa || !projeto) return null;
      return {
        empresa: { id: empresa.id, nomeFantasia: empresa.nomeFantasia },
        empresaAtiva: empresa.ativa,
        projeto: {
          id: projeto.id,
          nome: projeto.nome,
          inicioColeta: projeto.inicioColeta,
          fimColeta: projeto.fimColeta,
          status: projeto.status,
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
