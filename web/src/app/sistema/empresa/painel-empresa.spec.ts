import { TestBed } from '@angular/core/testing';
import {
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../auth/provedor-auth-falso';
import { PainelEmpresa } from './painel-empresa';

describe('PainelEmpresa', () => {
  it('dá boas-vindas à empresa e indica onde ficarão projetos e relatórios', async () => {
    TestBed.configureTestingModule({
      imports: [PainelEmpresa],
      providers: [provideProvedorAuthFalso()],
    });
    TestBed.inject(ProvedorAuthFalso).emitir(EMPRESA_A_PROVEDOR);
    const fixture = TestBed.createComponent(PainelEmpresa);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Painel da empresa');
    expect(el.textContent).toContain('A equipe Voir vai liberar seus projetos aqui.');
  });
});
