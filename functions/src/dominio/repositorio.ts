import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto } from './projeto';

/**
 * Acesso a `empresas/{empresaId}` e `empresas/{empresaId}/projetos/{projetoId}`.
 * Todo método de projeto exige o `empresaId`: um projeto só é alcançável pela empresa dona,
 * o que sustenta o isolamento entre empresas também na camada de dados.
 */
export interface RepositorioEmpresas {
  criarEmpresa(dados: DadosEmpresa): Promise<Empresa>;
  listarEmpresas(): Promise<Empresa[]>;
  obterEmpresa(empresaId: string): Promise<Empresa | null>;
  alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<Empresa | null>;

  criarProjeto(empresaId: string, dados: DadosProjeto): Promise<Projeto>;
  listarProjetos(empresaId: string): Promise<Projeto[]>;
  obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null>;
  alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<Projeto | null>;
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
