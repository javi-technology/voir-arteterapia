import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PainelLinkColeta } from './painel-link';

function parametro(rota: ActivatedRoute, nome: string): string {
  return rota.snapshot.paramMap.get(nome) ?? '';
}

/** `/sistema/admin/empresas/:empresaId/projetos/:projetoId/coleta` */
@Component({
  selector: 'app-pagina-coleta-admin',
  imports: [PainelLinkColeta],
  template: `
    <h1 class="mb-6 text-3xl">Coleta do questionário</h1>
    <app-painel-link-coleta modo="admin" [empresaId]="empresaId" [projetoId]="projetoId" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginaColetaAdmin {
  private readonly rota = inject(ActivatedRoute);
  protected readonly empresaId = parametro(this.rota, 'empresaId');
  protected readonly projetoId = parametro(this.rota, 'projetoId');
}

/** `/sistema/empresa/projetos/:projetoId/coleta` */
@Component({
  selector: 'app-pagina-coleta-empresa',
  imports: [PainelLinkColeta],
  template: `
    <h1 class="mb-6 text-3xl">Coleta do questionário</h1>
    <app-painel-link-coleta modo="empresa" [projetoId]="projetoId" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginaColetaEmpresa {
  protected readonly projetoId = parametro(inject(ActivatedRoute), 'projetoId');
}
