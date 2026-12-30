import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { PaginaColetaAdmin, PaginaColetaEmpresa } from './paginas-coleta';

function configurar(params: Record<string, string>): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params) } } },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('páginas do link de coleta no sistema', () => {
  it('admin: usa empresaId e projetoId da rota e tem título de página (h1)', async () => {
    const http = configurar({ empresaId: 'e1', projetoId: 'p1' });
    const fixture = TestBed.createComponent(PaginaColetaAdmin);
    fixture.detectChanges();
    await fixture.whenStable();

    http.expectOne('/api/admin/empresas/e1/projetos/p1/coleta').flush({
      token: null,
      aberta: false,
      situacao: 'sem_link',
      caminho: null,
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toMatch(/coleta/i);
    http.verify();
  });

  it('empresa: usa só o projetoId da rota (o empresaId vem do login, na api)', async () => {
    const http = configurar({ projetoId: 'p9' });
    const fixture = TestBed.createComponent(PaginaColetaEmpresa);
    fixture.detectChanges();
    await fixture.whenStable();

    http.expectOne('/api/empresa/projetos/p9/coleta').flush({
      token: null,
      aberta: false,
      situacao: 'sem_link',
      caminho: null,
    });
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toMatch(/coleta/i);
    http.verify();
  });
});
