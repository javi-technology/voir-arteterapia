import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';

/** Espelho do contrato da `api` (functions/src/dominio). */
export interface Empresa {
  id: string;
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string | null;
  contatoNome: string;
  contatoEmail: string;
  ativa: boolean;
  criadaEm: string;
}

export type StatusProjeto = 'ativo' | 'encerrado';
/** Situação derivada pela `api` (functions/src/dominio/situacao-projeto.ts). */
/** `pausado`: a empresa está encerrada e o projeto seria agendado ou em coleta. */
export type SituacaoProjeto = 'agendado' | 'em-coleta' | 'encerrado' | 'pausado';
export type MotivoEncerramento = 'equipe' | 'prazo';

export interface Projeto {
  id: string;
  empresaId: string;
  nome: string;
  /** YYYY-MM-DD (America/Sao_Paulo). */
  inicioColeta: string;
  /** YYYY-MM-DD (America/Sao_Paulo), inclusivo. */
  fimColeta: string;
  /** Status gravado, mudado à mão pelo admin. */
  status: StatusProjeto;
  criadoEm: string;
  situacao: SituacaoProjeto;
  /** A empresa dona está ativa? Inativa: o projeto só pode ser lido (e encerrado). */
  empresaAtiva: boolean;
  /** Só quando `situacao` é "encerrado": pela equipe (status) ou pelo fim do prazo. */
  motivoEncerramento: MotivoEncerramento | null;
}

export type CamposEmpresa = Partial<Omit<Empresa, 'id' | 'criadaEm'>>;
export type CamposProjeto = Partial<
  Pick<Projeto, 'nome' | 'inicioColeta' | 'fimColeta' | 'status'>
>;

const ADMIN = '/api/admin/empresas';
const id = encodeURIComponent;

/** Cliente HTTP de empresas e projetos. O token entra pelo interceptor de auth. */
@Injectable({ providedIn: 'root' })
export class EmpresasApi {
  private readonly http = inject(HttpClient);

  listarEmpresas(): Observable<Empresa[]> {
    return this.http.get<{ empresas: Empresa[] }>(ADMIN).pipe(map((r) => r.empresas));
  }

  criarEmpresa(campos: CamposEmpresa): Observable<Empresa> {
    return this.http.post<{ empresa: Empresa }>(ADMIN, campos).pipe(map((r) => r.empresa));
  }

  obterEmpresa(empresaId: string): Observable<Empresa> {
    return this.http
      .get<{ empresa: Empresa }>(`${ADMIN}/${id(empresaId)}`)
      .pipe(map((r) => r.empresa));
  }

  alterarEmpresa(empresaId: string, campos: CamposEmpresa): Observable<Empresa> {
    return this.http
      .patch<{ empresa: Empresa }>(`${ADMIN}/${id(empresaId)}`, campos)
      .pipe(map((r) => r.empresa));
  }

  listarProjetos(empresaId: string): Observable<Projeto[]> {
    return this.http
      .get<{ projetos: Projeto[] }>(`${ADMIN}/${id(empresaId)}/projetos`)
      .pipe(map((r) => r.projetos));
  }

  criarProjeto(empresaId: string, campos: CamposProjeto): Observable<Projeto> {
    return this.http
      .post<{ projeto: Projeto }>(`${ADMIN}/${id(empresaId)}/projetos`, campos)
      .pipe(map((r) => r.projeto));
  }

  obterProjeto(empresaId: string, projetoId: string): Observable<Projeto> {
    return this.http
      .get<{ projeto: Projeto }>(`${ADMIN}/${id(empresaId)}/projetos/${id(projetoId)}`)
      .pipe(map((r) => r.projeto));
  }

  alterarProjeto(empresaId: string, projetoId: string, campos: CamposProjeto): Observable<Projeto> {
    return this.http
      .patch<{ projeto: Projeto }>(`${ADMIN}/${id(empresaId)}/projetos/${id(projetoId)}`, campos)
      .pipe(map((r) => r.projeto));
  }

  minhaEmpresa(): Observable<Empresa> {
    return this.http.get<{ empresa: Empresa }>('/api/empresa').pipe(map((r) => r.empresa));
  }

  meusProjetos(): Observable<Projeto[]> {
    return this.http
      .get<{ projetos: Projeto[] }>('/api/empresa/projetos')
      .pipe(map((r) => r.projetos));
  }

  meuProjeto(projetoId: string): Observable<Projeto> {
    return this.http
      .get<{ projeto: Projeto }>(`/api/empresa/projetos/${id(projetoId)}`)
      .pipe(map((r) => r.projeto));
  }
}
