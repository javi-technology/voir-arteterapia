import { randomUUID } from 'node:crypto';
import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto } from './projeto';
import {
  LIMITE_LISTAGEM,
  ordenarEmpresas,
  ordenarProjetos,
  recusaAlterarEmpresa,
  recusaAlterarProjeto,
  type RepositorioEmpresas,
  type ResultadoAlterarProjeto,
  type ResultadoCriarProjeto,
  type ResultadoEmpresa,
} from './repositorio';
import { idDocumentoValido } from './validacao';

/**
 * Implementação em memória, para testes e desenvolvimento sem banco. Cada operação roda inteira
 * de forma síncrona antes de resolver, o que equivale à transação do Firestore.
 */
export class RepositorioEmpresasEmMemoria implements RepositorioEmpresas {
  private readonly empresas = new Map<string, Empresa>();
  private readonly projetos = new Map<string, Map<string, Projeto>>();

  constructor(
    private readonly relogio: () => Date = () => new Date(),
    private readonly limiteListagem: number = LIMITE_LISTAGEM,
  ) {}

  /** Só para testes: grava uma empresa com id fixo (ex.: `emp-a` dos TOKENS_TESTE). */
  semear(empresa: Empresa): void {
    this.empresas.set(empresa.id, { ...empresa });
    if (!this.projetos.has(empresa.id)) this.projetos.set(empresa.id, new Map());
  }

  private empresa(empresaId: string): Empresa | undefined {
    return idDocumentoValido(empresaId) ? this.empresas.get(empresaId) : undefined;
  }

  private projeto(empresaId: string, projetoId: string): Projeto | undefined {
    if (!idDocumentoValido(empresaId) || !idDocumentoValido(projetoId)) return undefined;
    return this.projetos.get(empresaId)?.get(projetoId);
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
    const lista = [...this.empresas.values()].slice(0, this.limiteListagem);
    return Promise.resolve(ordenarEmpresas(lista.map((e) => ({ ...e }))));
  }

  obterEmpresa(empresaId: string): Promise<Empresa | null> {
    const e = this.empresa(empresaId);
    return Promise.resolve(e ? { ...e } : null);
  }

  alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<ResultadoEmpresa> {
    const e = this.empresa(empresaId);
    if (!e) return Promise.resolve({ ok: false, erro: 'nao_encontrado' });
    const recusa = recusaAlterarEmpresa(e, alteracao);
    if (recusa) return Promise.resolve({ ok: false, erro: recusa });
    const alterada = { ...e, ...alteracao };
    this.empresas.set(empresaId, alterada);
    return Promise.resolve({ ok: true, valor: { ...alterada } });
  }

  criarProjeto(empresaId: string, dados: DadosProjeto): Promise<ResultadoCriarProjeto> {
    const e = this.empresa(empresaId);
    if (!e) return Promise.resolve({ ok: false, erro: 'nao_encontrado' });
    if (!e.ativa) return Promise.resolve({ ok: false, erro: 'empresa_inativa' });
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
    return Promise.resolve({ ok: true, valor: { ...projeto } });
  }

  listarProjetos(empresaId: string): Promise<Projeto[]> {
    if (!idDocumentoValido(empresaId)) return Promise.resolve([]);
    const lista = [...(this.projetos.get(empresaId)?.values() ?? [])]
      .slice(0, this.limiteListagem)
      .map((p) => ({ ...p }));
    return Promise.resolve(ordenarProjetos(lista));
  }

  obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null> {
    const p = this.projeto(empresaId, projetoId);
    return Promise.resolve(p ? { ...p } : null);
  }

  alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<ResultadoAlterarProjeto> {
    const e = this.empresa(empresaId);
    const p = this.projeto(empresaId, projetoId);
    if (!e || !p) return Promise.resolve({ ok: false, erro: 'nao_encontrado' });
    const recusa = recusaAlterarProjeto(e, p, alteracao);
    if (recusa) return Promise.resolve({ ok: false, erro: recusa });
    const alterado = { ...p, ...alteracao };
    this.projetos.get(empresaId)?.set(projetoId, alterado);
    return Promise.resolve({ ok: true, valor: { ...alterado }, empresaAtiva: e.ativa });
  }
}
