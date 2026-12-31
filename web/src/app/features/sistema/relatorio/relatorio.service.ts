import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { AlvoRelatorio, RelatorioDoProjeto } from './relatorio.tipos';

export function urlRelatorio(alvo: AlvoRelatorio): string {
  const projeto = encodeURIComponent(alvo.projetoId);
  return alvo.papel === 'admin'
    ? `/api/admin/empresas/${encodeURIComponent(alvo.empresaId)}/projetos/${projeto}/relatorio`
    : `/api/empresa/projetos/${projeto}/relatorio`;
}

export interface ArquivoPdf {
  nome: string;
  blob: Blob;
}

const NOME_PADRAO = 'relatorio-copsoq.pdf';

/** Relatório COPSOQ do projeto na `api` (o token entra pelo interceptor do sistema). */
@Injectable({ providedIn: 'root' })
export class RelatorioService {
  private readonly http = inject(HttpClient);

  buscar(alvo: AlvoRelatorio): Observable<RelatorioDoProjeto> {
    return this.http.get<RelatorioDoProjeto>(urlRelatorio(alvo));
  }

  baixarPdf(alvo: AlvoRelatorio): Observable<ArquivoPdf> {
    return this.http
      .get(`${urlRelatorio(alvo)}/pdf`, { responseType: 'blob', observe: 'response' })
      .pipe(
        map((resposta) => ({
          nome:
            /filename="([^"]+)"/.exec(resposta.headers.get('Content-Disposition') ?? '')?.[1] ??
            NOME_PADRAO,
          blob: resposta.body ?? new Blob(),
        })),
      );
  }
}
