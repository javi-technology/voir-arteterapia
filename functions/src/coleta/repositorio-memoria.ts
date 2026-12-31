import { idDocumentoValido } from '../dominio/validacao';
import type { RepositorioColeta, ReferenciaColeta, RespostaAnonima } from './repositorio';
import type { Semente } from './repositorio.contrato';
import { aceitaResposta, motivoParaNaoAbrir } from './situacao';

export interface RepositorioColetaMemoria extends RepositorioColeta {
  respostas(empresaId: string, projetoId: string): RespostaAnonima[];
}

/** Falso em memória para os testes da `api`; segue o mesmo contrato do Firestore. */
export function criarRepositorioColetaMemoria(semente: Semente): RepositorioColetaMemoria {
  const { empresas, projetos } = structuredClone(semente);
  const coletas = new Map<string, ReferenciaColeta>();
  // Como no Firestore, projeto da semente que já tem link tem o seu `coletas/{token}`.
  for (const [empresaId, doEmpresa] of Object.entries(projetos)) {
    for (const [projetoId, p] of Object.entries(doEmpresa)) {
      if (p.coleta) coletas.set(p.coleta.token, { empresaId, projetoId });
    }
  }
  const respostas = new Map<string, RespostaAnonima[]>();
  const chave = (e: string, p: string) => `${e}/${p}`;
  const projeto = (e: string, p: string) =>
    idDocumentoValido(e) && idDocumentoValido(p) ? (projetos[e]?.[p] ?? null) : null;
  const empresa = (e: string) => (idDocumentoValido(e) ? (empresas[e] ?? null) : null);

  return {
    obterProjeto: (e, p) => Promise.resolve(structuredClone(projeto(e, p))),
    obterEmpresa: (e) => Promise.resolve(structuredClone(empresa(e))),
    resolverToken: (token) => Promise.resolve(coletas.get(token) ?? null),
    abrirColeta(e, p, tokenNovo, agora) {
      const atual = projeto(e, p);
      const motivo = motivoParaNaoAbrir(atual, empresa(e), agora);
      if (motivo || !atual) {
        return Promise.resolve({ ok: false, erro: motivo ?? 'projeto_nao_encontrado' });
      }
      const token = atual.coleta?.token ?? tokenNovo;
      coletas.set(token, { empresaId: e, projetoId: p });
      atual.coleta = { token, aberta: true };
      return Promise.resolve({
        ok: true,
        coleta: { ...atual.coleta },
        projeto: structuredClone(atual),
      });
    },
    encerrarColeta(e, p) {
      const atual = projeto(e, p);
      const daEmpresa = empresa(e);
      if (!atual || !daEmpresa) {
        return Promise.resolve({ ok: false, erro: 'projeto_nao_encontrado' });
      }
      if (!atual.coleta) return Promise.resolve({ ok: false, erro: 'sem_link' });
      atual.coleta = { ...atual.coleta, aberta: false };
      return Promise.resolve({
        ok: true,
        coleta: { ...atual.coleta },
        projeto: structuredClone(atual),
        empresaAtiva: daEmpresa.ativa,
      });
    },
    registrarResposta({ empresaId: e, projetoId: p, token }, resposta, agora) {
      if (!aceitaResposta(projeto(e, p), empresa(e), token, agora)) return Promise.resolve(false);
      // Só os três campos do contrato, como o Firestore.
      const { respostas: valores, dia, versaoQuestionario } = resposta;
      const lista = respostas.get(chave(e, p)) ?? [];
      lista.push(structuredClone({ respostas: valores, dia, versaoQuestionario }));
      respostas.set(chave(e, p), lista);
      return Promise.resolve(true);
    },
    respostas: (e, p) => structuredClone(respostas.get(chave(e, p)) ?? []),
  };
}
