import type { RepositorioColeta, ReferenciaColeta, RespostaAnonima } from './repositorio';
import type { Semente } from './repositorio.contrato';
import type { EstadoColeta } from './situacao';

export interface RepositorioColetaMemoria extends RepositorioColeta {
  respostas(empresaId: string, projetoId: string): RespostaAnonima[];
}

/** Falso em memória para os testes da `api`; segue o mesmo contrato do Firestore. */
export function criarRepositorioColetaMemoria(semente: Semente): RepositorioColetaMemoria {
  const { empresas, projetos } = structuredClone(semente);
  const coletas = new Map<string, ReferenciaColeta>();
  const respostas = new Map<string, RespostaAnonima[]>();
  const chave = (e: string, p: string) => `${e}/${p}`;
  const projeto = (e: string, p: string) => projetos[e]?.[p] ?? null;

  return {
    obterProjeto: (e, p) => Promise.resolve(structuredClone(projeto(e, p))),
    obterEmpresa: (e) => Promise.resolve(structuredClone(empresas[e] ?? null)),
    resolverToken: (token) => Promise.resolve(coletas.get(token) ?? null),
    abrirColeta(e, p, tokenNovo) {
      const atual = projeto(e, p);
      if (!atual) return Promise.reject(new Error('projeto inexistente'));
      const token = atual.coleta?.token ?? tokenNovo;
      coletas.set(token, { empresaId: e, projetoId: p });
      atual.coleta = { token, aberta: true };
      return Promise.resolve({ ...atual.coleta });
    },
    encerrarColeta(e, p) {
      const atual = projeto(e, p);
      if (!atual?.coleta) return Promise.resolve(null);
      atual.coleta = { ...atual.coleta, aberta: false };
      return Promise.resolve<EstadoColeta>({ ...atual.coleta });
    },
    registrarResposta(e, p, resposta) {
      const lista = respostas.get(chave(e, p)) ?? [];
      lista.push(structuredClone(resposta));
      respostas.set(chave(e, p), lista);
      return Promise.resolve();
    },
    respostas: (e, p) => structuredClone(respostas.get(chave(e, p)) ?? []),
  };
}
