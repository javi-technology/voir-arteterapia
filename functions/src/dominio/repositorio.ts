import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto } from './projeto';

/** Resultado de escrita: o documento final ou o motivo da recusa (decidido na transação). */
export type Resultado<T, E extends string> = { ok: true; valor: T } | { ok: false; erro: E };

export type ResultadoEmpresa = Resultado<Empresa, 'nao_encontrado' | 'empresa_inativa'>;
export type ResultadoCriarProjeto = Resultado<Projeto, 'nao_encontrado' | 'empresa_inativa'>;
/** Na alteração, o sucesso traz também se a empresa (lida na mesma transação) está ativa. */
export type ResultadoAlterarProjeto =
  | { ok: true; valor: Projeto; empresaAtiva: boolean }
  | { ok: false; erro: 'nao_encontrado' | 'empresa_inativa' | 'periodo_invalido' };

/** Limite defensivo das listagens (sem paginação nesta entrega). */
export const LIMITE_LISTAGEM = 500;

/**
 * Acesso a `empresas/{empresaId}` e `empresas/{empresaId}/projetos/{projetoId}`.
 * Todo método de projeto exige o `empresaId`: um projeto só é alcançável pela empresa dona,
 * o que sustenta o isolamento entre empresas também na camada de dados.
 */
export interface RepositorioEmpresas {
  criarEmpresa(dados: DadosEmpresa): Promise<Empresa>;
  listarEmpresas(): Promise<Empresa[]>;
  obterEmpresa(empresaId: string): Promise<Empresa | null>;
  /** Empresa inativa só aceita reativar (`ativa: true`); o resto dá `empresa_inativa`. */
  alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<ResultadoEmpresa>;

  /** Só em empresa ativa. */
  criarProjeto(empresaId: string, dados: DadosProjeto): Promise<ResultadoCriarProjeto>;
  listarProjetos(empresaId: string): Promise<Projeto[]>;
  obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null>;
  /**
   * Em empresa inativa, só aceita `{ status: 'encerrado' }`. O período final (gravado +
   * alteração) precisa ter fim ≥ início, conferido na mesma transação da escrita.
   */
  alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<ResultadoAlterarProjeto>;
}

/** Decidido pelo Vinicius: empresa inativa fica só leitura; só pode ser reativada. */
export function recusaAlterarEmpresa(
  atual: Pick<Empresa, 'ativa'>,
  alteracao: AlteracaoEmpresa,
): 'empresa_inativa' | null {
  return !atual.ativa && alteracao.ativa !== true ? 'empresa_inativa' : null;
}

/**
 * Empresa inativa: o projeto não é editado, não tem o prazo estendido nem é reaberto; só pode
 * ser encerrado. O período final precisa continuar com fim ≥ início.
 */
export function recusaAlterarProjeto(
  empresa: Pick<Empresa, 'ativa'>,
  atual: Pick<Projeto, 'inicioColeta' | 'fimColeta'>,
  alteracao: AlteracaoProjeto,
): 'empresa_inativa' | 'periodo_invalido' | null {
  const soEncerra = Object.keys(alteracao).length === 1 && alteracao.status === 'encerrado';
  if (!empresa.ativa && !soEncerra) return 'empresa_inativa';
  const inicio = alteracao.inicioColeta ?? atual.inicioColeta;
  const fim = alteracao.fimColeta ?? atual.fimColeta;
  return fim < inicio ? 'periodo_invalido' : null;
}

/** Ordenação comum às implementações. */
export const ordenarEmpresas = (lista: Empresa[]): Empresa[] =>
  [...lista].sort((a, b) =>
    a.nomeFantasia.localeCompare(b.nomeFantasia, 'pt-BR', { sensitivity: 'base' }),
  );

export const ordenarProjetos = (lista: Projeto[]): Projeto[] =>
  [...lista].sort(
    (a, b) => b.inicioColeta.localeCompare(a.inicioColeta) || a.nome.localeCompare(b.nome, 'pt-BR'),
  );
