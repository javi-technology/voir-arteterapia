import {
  type DocumentSnapshot,
  type Firestore,
  Timestamp,
  type UpdateData,
} from 'firebase-admin/firestore';
import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto, StatusProjeto } from './projeto';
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

/** Formato gravado em `empresas/{empresaId}` (datas como Timestamp do Firestore). */
interface EmpresaDoc extends DadosEmpresa {
  ativa: boolean;
  criadaEm: Timestamp;
}

/** Formato gravado em `empresas/{empresaId}/projetos/{projetoId}`. */
interface ProjetoDoc extends DadosProjeto {
  status: StatusProjeto;
  criadoEm: Timestamp;
}

function paraEmpresa(id: string, d: EmpresaDoc): Empresa {
  return {
    id,
    nomeFantasia: d.nomeFantasia,
    razaoSocial: d.razaoSocial,
    cnpj: d.cnpj,
    contatoNome: d.contatoNome,
    contatoEmail: d.contatoEmail,
    ativa: d.ativa,
    criadaEm: d.criadaEm.toDate().toISOString(),
  };
}

function paraProjeto(empresaId: string, id: string, d: ProjetoDoc): Projeto {
  return {
    id,
    empresaId,
    nome: d.nome,
    inicioColeta: d.inicioColeta,
    fimColeta: d.fimColeta,
    status: d.status,
    criadoEm: d.criadoEm.toDate().toISOString(),
  };
}

const dadosEmpresa = (snap: DocumentSnapshot) => snap.data() as EmpresaDoc;
const dadosProjeto = (snap: DocumentSnapshot) => snap.data() as ProjetoDoc;

/**
 * Implementação de produção com o Admin SDK (as regras de cliente seguem fechadas).
 * Toda escrita lê empresa e projeto na mesma transação em que confere as regras (empresa ativa,
 * período) e grava; o resultado é montado do snapshot + alteração, sem nova leitura depois.
 * Ids que não passam em `idDocumentoValido` nunca chegam a `doc()`.
 */
export class RepositorioEmpresasFirestore implements RepositorioEmpresas {
  constructor(
    private readonly db: Firestore,
    private readonly relogio: () => Date = () => new Date(),
    private readonly limiteListagem: number = LIMITE_LISTAGEM,
  ) {}

  private empresas() {
    return this.db.collection('empresas');
  }

  private projetos(empresaId: string) {
    return this.empresas().doc(empresaId).collection('projetos');
  }

  async criarEmpresa(dados: DadosEmpresa): Promise<Empresa> {
    const ref = this.empresas().doc();
    const doc: EmpresaDoc = { ...dados, ativa: true, criadaEm: Timestamp.fromDate(this.relogio()) };
    await ref.create(doc);
    return paraEmpresa(ref.id, doc);
  }

  async listarEmpresas(): Promise<Empresa[]> {
    const snap = await this.empresas().limit(this.limiteListagem).get();
    return ordenarEmpresas(snap.docs.map((d) => paraEmpresa(d.id, dadosEmpresa(d))));
  }

  async obterEmpresa(empresaId: string): Promise<Empresa | null> {
    if (!idDocumentoValido(empresaId)) return null;
    const snap = await this.empresas().doc(empresaId).get();
    return snap.exists ? paraEmpresa(snap.id, dadosEmpresa(snap)) : null;
  }

  async alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<ResultadoEmpresa> {
    if (!idDocumentoValido(empresaId)) return { ok: false, erro: 'nao_encontrado' };
    const ref = this.empresas().doc(empresaId);
    return this.db.runTransaction(async (tx): Promise<ResultadoEmpresa> => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { ok: false, erro: 'nao_encontrado' };
      const atual = dadosEmpresa(snap);
      const recusa = recusaAlterarEmpresa(atual, alteracao);
      if (recusa) return { ok: false, erro: recusa };
      tx.update(ref, alteracao as UpdateData<EmpresaDoc>);
      return { ok: true, valor: paraEmpresa(ref.id, { ...atual, ...alteracao }) };
    });
  }

  async criarProjeto(empresaId: string, dados: DadosProjeto): Promise<ResultadoCriarProjeto> {
    if (!idDocumentoValido(empresaId)) return { ok: false, erro: 'nao_encontrado' };
    const empresaRef = this.empresas().doc(empresaId);
    const ref = this.projetos(empresaId).doc();
    const doc: ProjetoDoc = {
      ...dados,
      status: 'ativo',
      criadoEm: Timestamp.fromDate(this.relogio()),
    };
    return this.db.runTransaction(async (tx): Promise<ResultadoCriarProjeto> => {
      const empresa = await tx.get(empresaRef);
      if (!empresa.exists) return { ok: false, erro: 'nao_encontrado' };
      if (!dadosEmpresa(empresa).ativa) return { ok: false, erro: 'empresa_inativa' };
      tx.create(ref, doc);
      return { ok: true, valor: paraProjeto(empresaId, ref.id, doc) };
    });
  }

  async listarProjetos(empresaId: string): Promise<Projeto[]> {
    if (!idDocumentoValido(empresaId)) return [];
    const snap = await this.projetos(empresaId).limit(this.limiteListagem).get();
    return ordenarProjetos(snap.docs.map((d) => paraProjeto(empresaId, d.id, dadosProjeto(d))));
  }

  async obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null> {
    if (!idDocumentoValido(empresaId) || !idDocumentoValido(projetoId)) return null;
    const snap = await this.projetos(empresaId).doc(projetoId).get();
    return snap.exists ? paraProjeto(empresaId, snap.id, dadosProjeto(snap)) : null;
  }

  async alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<ResultadoAlterarProjeto> {
    if (!idDocumentoValido(empresaId) || !idDocumentoValido(projetoId)) {
      return { ok: false, erro: 'nao_encontrado' };
    }
    const empresaRef = this.empresas().doc(empresaId);
    const ref = this.projetos(empresaId).doc(projetoId);
    return this.db.runTransaction(async (tx): Promise<ResultadoAlterarProjeto> => {
      const [empresa, projeto] = await tx.getAll(empresaRef, ref);
      if (!empresa?.exists || !projeto?.exists) return { ok: false, erro: 'nao_encontrado' };
      const atual = dadosProjeto(projeto);
      const { ativa } = dadosEmpresa(empresa);
      const recusa = recusaAlterarProjeto({ ativa }, atual, alteracao);
      if (recusa) return { ok: false, erro: recusa };
      tx.update(ref, alteracao as UpdateData<ProjetoDoc>);
      return {
        ok: true,
        valor: paraProjeto(empresaId, ref.id, { ...atual, ...alteracao }),
        empresaAtiva: ativa,
      };
    });
  }
}
