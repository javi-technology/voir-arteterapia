import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PainelAdmin } from './painel-admin';

describe('PainelAdmin', () => {
  it('dá boas-vindas e leva às contas de acesso', async () => {
    TestBed.configureTestingModule({ imports: [PainelAdmin], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PainelAdmin);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Painel da equipe Voir');
    expect(el.querySelector('a[href="/sistema/admin/contas"]')).not.toBeNull();
  });

  it('leva às empresas clientes e projetos (issue #3)', async () => {
    TestBed.configureTestingModule({ imports: [PainelAdmin], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PainelAdmin);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const link = el.querySelector('a[href="/sistema/admin/empresas"]');
    expect(link?.textContent).toContain('Abrir empresas');
  });
});
