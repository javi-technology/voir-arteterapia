import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { RelatorioService, urlRelatorio } from './relatorio.service';

describe('urlRelatorio', () => {
  it('admin usa a rota da empresa escolhida', () => {
    expect(urlRelatorio({ papel: 'admin', empresaId: 'emp a', projetoId: 'p/1' })).toBe(
      '/api/admin/empresas/emp%20a/projetos/p%2F1/relatorio',
    );
  });

  it('empresa usa a rota da própria empresa (o id vem do token, nunca da URL)', () => {
    expect(urlRelatorio({ papel: 'empresa', projetoId: 'p1' })).toBe(
      '/api/empresa/projetos/p1/relatorio',
    );
  });
});

describe('RelatorioService', () => {
  function configurar() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    return {
      servico: TestBed.inject(RelatorioService),
      http: TestBed.inject(HttpTestingController),
    };
  }

  it('busca o relatório em JSON', async () => {
    const { servico, http } = configurar();

    const resposta = firstValueFrom(servico.buscar({ papel: 'empresa', projetoId: 'p1' }));
    http.expectOne('/api/empresa/projetos/p1/relatorio').flush({ ok: 1 });

    await expect(resposta).resolves.toEqual({ ok: 1 });
    http.verify();
  });

  it('baixa o PDF como blob e usa o nome de arquivo do Content-Disposition', async () => {
    const { servico, http } = configurar();

    const resposta = firstValueFrom(
      servico.baixarPdf({ papel: 'admin', empresaId: 'e1', projetoId: 'p1' }),
    );
    const req = http.expectOne('/api/admin/empresas/e1/projetos/p1/relatorio/pdf');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF-'], { type: 'application/pdf' }), {
      headers: { 'Content-Disposition': 'attachment; filename="relatorio-copsoq-clima.pdf"' },
    });

    const arquivo = await resposta;
    expect(arquivo.nome).toBe('relatorio-copsoq-clima.pdf');
    expect(arquivo.blob.type).toBe('application/pdf');
  });

  it('sem Content-Disposition usa um nome padrão', async () => {
    const { servico, http } = configurar();

    const resposta = firstValueFrom(servico.baixarPdf({ papel: 'empresa', projetoId: 'p1' }));
    http.expectOne('/api/empresa/projetos/p1/relatorio/pdf').flush(new Blob(['x']));

    expect((await resposta).nome).toBe('relatorio-copsoq.pdf');
  });
});
