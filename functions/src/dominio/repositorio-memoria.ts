import { randomUUID } from 'node:crypto';
import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto } from './projeto';
import { ordenarEmpresas, ordenarProjetos, type RepositorioEmpresas } from './repositorio';

/** Implementação em memória, para testes e desenvolvimento sem banco. */
export class RepositorioEmpresasEmMemoria implements RepositorioEmpresas {
  private readonly empresas = new Map<string, Empresa>();
  private readonly projetos = new Map<string, Map<string, Projeto>>();

  constructor(private readonly relogio: () => Date = () => new Date()) {}

  /** Só para testes: grava uma empresa com id fixo (ex.: `emp-a` dos TOKENS_TESTE). */
  semear(empresa: Empresa): void {
    this.empresas.set(empresa.id, { ...empresa });
    if (!this.projetos.has(empresa.id)) this.projetos.set(empresa.id, new Map());
  }

  criarEmpresa(dados: DadosEmpresa): Promise<Empresa> {
    const empresa: Empresa = {
      ...dados,
      id: randomUUID(),
      ativa: true,
      criadaEm: this.relogio().toISOString(),
    };
    this.empresas.set(empresa.id, empresa);
    this.projetos.set(empresa.id, new Map());
    return Promise.resolve({ ...empresa });
  }

  listarEmpresas(): Promise<Empresa[]> {
    return Promise.resolve(ordenarEmpresas([...this.empresas.values()].map((e) => ({ ...e }))));
  }

  obterEmpresa(empresaId: string): Promise<Empresa | null> {
    const e = this.empresas.get(empresaId);
    return Promise.resolve(e ? { ...e } : null);
  }

  alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<Empresa | null> {
    const e = this.empresas.get(empresaId);
    if (!e) return Promise.resolve(null);
    const alterada = { ...e, ...alteracao };
    this.empresas.set(empresaId, alterada);
    return Promise.resolve({ ...alterada });
  }

  criarProjeto(empresaId: string, dados: DadosProjeto): Promise<Projeto> {
    const doEmpresa = this.projetos.get(empresaId) ?? new Map<string, Projeto>();
    this.projetos.set(empresaId, doEmpresa);
    const projeto: Projeto = {
      ...dados,
      id: randomUUID(),
      empresaId,
      status: 'ativo',
      criadoEm: this.relogio().toISOString(),
    };
    doEmpresa.set(projeto.id, projeto);
    return Promise.resolve({ ...projeto });
  }

  listarProjetos(empresaId: string): Promise<Projeto[]> {
    const lista = [...(this.projetos.get(empresaId)?.values() ?? [])].map((p) => ({ ...p }));
    return Promise.resolve(ordenarProjetos(lista));
  }

  obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null> {
    const p = this.projetos.get(empresaId)?.get(projetoId);
    return Promise.resolve(p ? { ...p } : null);
  }

  alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<Projeto | null> {
    const doEmpresa = this.projetos.get(empresaId);
    const p = doEmpresa?.get(projetoId);
    if (!doEmpresa || !p) return Promise.resolve(null);
    const alterado = { ...p, ...alteracao };
    doEmpresa.set(projetoId, alterado);
    return Promise.resolve({ ...alterado });
  }
}
