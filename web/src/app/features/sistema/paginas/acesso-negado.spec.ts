import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { UsuarioProvedor } from '../../../core/auth/provedor-auth';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../../../core/auth/provedor-auth-falso';
import { AcessoNegado } from './acesso-negado';

async function abrir(sessao: UsuarioProvedor | null) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'sistema/acesso-negado', component: AcessoNegado },
        { path: 'sistema/entrar', children: [] },
        { path: 'sistema/admin', children: [] },
        { path: 'sistema/empresa', children: [] },
      ]),
      provideProvedorAuthFalso(),
    ],
  });
  const provedor = TestBed.inject(ProvedorAuthFalso);
  provedor.emitir(sessao);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/sistema/acesso-negado', AcessoNegado);
  harness.detectChanges();
  return { harness, provedor, el: harness.routeNativeElement as HTMLElement };
}

const texto = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('AcessoNegado', () => {
  it('explica que a página não está disponível para este acesso', async () => {
    const { el } = await abrir(EMPRESA_A_PROVEDOR);

    expect(texto(el.querySelector('h1'))).toBe('Acesso não permitido');
    // O cabeçalho e o main vêm da casca da área (ver sistema.routes.spec.ts).
    expect(el.querySelector('header')).toBeNull();
  });

  it('leva a empresa de volta para a área dela', async () => {
    const { el } = await abrir(EMPRESA_A_PROVEDOR);

    expect(el.querySelector('a[href="/sistema/empresa"]')).not.toBeNull();
  });

  it('leva o admin de volta para a área dele', async () => {
    const { el } = await abrir(ADMIN_PROVEDOR);

    expect(el.querySelector('a[href="/sistema/admin"]')).not.toBeNull();
  });

  it('conta sem papel não tem para onde voltar: só pode sair e trocar de conta', async () => {
    const { el, harness, provedor } = await abrir({ uid: 'u', email: 'x@y.test', claims: {} });

    expect(el.querySelector('a[href^="/sistema/"]')).toBeNull();
    const botao = [...el.querySelectorAll('button')].find(
      (b) => texto(b) === 'Entrar com outra conta',
    );
    botao?.click();
    await harness.fixture.whenStable();

    expect(provedor.saidas).toBe(1);
    expect(TestBed.inject(Router).url).toBe('/sistema/entrar');
  });
});
