import {
  type DocumentSnapshot,
  type Firestore,
  Timestamp,
  type UpdateData,
} from 'firebase-admin/firestore';
import type { AlteracaoEmpresa, DadosEmpresa, Empresa } from './empresa';
import type { AlteracaoProjeto, DadosProjeto, Projeto, StatusProjeto } from './projeto';
import { ordenarEmpresas, ordenarProjetos, type RepositorioEmpresas } from './repositorio';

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

function paraEmpresa(snap: DocumentSnapshot): Empresa {
  const d = snap.data() as EmpresaDoc;
  return {
    id: snap.id,
    nomeFantasia: d.nomeFantasia,
    razaoSocial: d.razaoSocial,
    cnpj: d.cnpj,
    contatoNome: d.contatoNome,
    contatoEmail: d.contatoEmail,
    ativa: d.ativa,
    criadaEm: d.criadaEm.toDate().toISOString(),
  };
}

function paraProjeto(empresaId: string, snap: DocumentSnapshot): Projeto {
  const d = snap.data() as ProjetoDoc;
  return {
    id: snap.id,
    empresaId,
    nome: d.nome,
    inicioColeta: d.inicioColeta,
    fimColeta: d.fimColeta,
    status: d.status,
    criadoEm: d.criadoEm.toDate().toISOString(),
  };
}

/** Implementação de produção com o Admin SDK (as regras de cliente seguem fechadas). */
export class RepositorioEmpresasFirestore implements RepositorioEmpresas {
  constructor(
    private readonly db: Firestore,
    private readonly relogio: () => Date = () => new Date(),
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
    return paraEmpresa(await ref.get());
  }

  async listarEmpresas(): Promise<Empresa[]> {
    const snap = await this.empresas().get();
    return ordenarEmpresas(snap.docs.map(paraEmpresa));
  }

  async obterEmpresa(empresaId: string): Promise<Empresa | null> {
    const snap = await this.empresas().doc(empresaId).get();
    return snap.exists ? paraEmpresa(snap) : null;
  }

  async alterarEmpresa(empresaId: string, alteracao: AlteracaoEmpresa): Promise<Empresa | null> {
    const ref = this.empresas().doc(empresaId);
    const existe = await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return false;
      tx.update(ref, alteracao as UpdateData<EmpresaDoc>);
      return true;
    });
    return existe ? paraEmpresa(await ref.get()) : null;
  }

  async criarProjeto(empresaId: string, dados: DadosProjeto): Promise<Projeto> {
    const ref = this.projetos(empresaId).doc();
    const doc: ProjetoDoc = {
      ...dados,
      status: 'ativo',
      criadoEm: Timestamp.fromDate(this.relogio()),
    };
    await ref.create(doc);
    return paraProjeto(empresaId, await ref.get());
  }

  async listarProjetos(empresaId: string): Promise<Projeto[]> {
    const snap = await this.projetos(empresaId).get();
    return ordenarProjetos(snap.docs.map((d) => paraProjeto(empresaId, d)));
  }

  async obterProjeto(empresaId: string, projetoId: string): Promise<Projeto | null> {
    const snap = await this.projetos(empresaId).doc(projetoId).get();
    return snap.exists ? paraProjeto(empresaId, snap) : null;
  }

  async alterarProjeto(
    empresaId: string,
    projetoId: string,
    alteracao: AlteracaoProjeto,
  ): Promise<Projeto | null> {
    const ref = this.projetos(empresaId).doc(projetoId);
    const existe = await this.db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return false;
      tx.update(ref, alteracao as UpdateData<ProjetoDoc>);
      return true;
    });
    return existe ? paraProjeto(empresaId, await ref.get()) : null;
  }
}
