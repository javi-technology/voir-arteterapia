import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ProvedorAuth } from '../auth/provedor-auth';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ErroProvedorAuth,
  ProvedorAuthFalso,
} from '../auth/provedor-auth-falso';
import { Entrar } from './entrar';

async function abrir(url = '/sistema/entrar') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'sistema/entrar', component: Entrar },
        { path: 'sistema/admin', children: [] },
        { path: 'sistema/admin/contas', children: [] },
        { path: 'sistema/empresa', children: [] },
      ]),
      { provide: ProvedorAuth, useClass: ProvedorAuthFalso },
    ],
  });
  const provedor = TestBed.inject(ProvedorAuth) as ProvedorAuthFalso;
  provedor.emitir(null);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, Entrar);
  harness.detectChanges();
  return { harness, provedor, el: harness.routeNativeElement as HTMLElement };
}

function texto(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

async function preencherEEnviar(
  harness: RouterTestingHarness,
  el: HTMLElement,
  email: string,
  senha: string,
) {
  const campoEmail = el.querySelector<HTMLInputElement>('input[type="email"]');
  const campoSenha = el.querySelector<HTMLInputElement>('input[type="password"]');
  if (!campoEmail || !campoSenha) throw new Error('campos não encontrados');
  campoEmail.value = email;
  campoEmail.dispatchEvent(new Event('input'));
  campoSenha.value = senha;
  campoSenha.dispatchEvent(new Event('input'));
  el.querySelector('form')?.dispatchEvent(new Event('submit'));
  await harness.fixture.whenStable();
  harness.detectChanges();
}

describe('Entrar: formulário acessível', () => {
  it('tem um h1, campos rotulados de e-mail e senha e o botão Entrar', async () => {
    const { el } = await abrir();

    expect(texto(el.querySelector('h1'))).toBe('Entrar no sistema');
    const email = el.querySelector('input[type="email"]');
    const senha = el.querySelector('input[type="password"]');
    expect(email?.getAttribute('autocomplete')).toBe('username');
    expect(senha?.getAttribute('autocomplete')).toBe('current-password');
    expect(texto(el.querySelector(`label[for="${String(email?.id)}"]`))).toBe('E-mail');
    expect(texto(el.querySelector(`label[for="${String(senha?.id)}"]`))).toBe('Senha');
    expect(texto(el.querySelector('button[type="submit"]'))).toBe('Entrar');
  });

  it('não oferece cadastro público e orienta a pedir acesso à equipe', async () => {
    const { el } = await abrir();

    expect(texto(el)).not.toMatch(/cadastr|criar conta/i);
    expect(texto(el)).toContain('equipe Voir');
  });

  it('tem link de volta ao site', async () => {
    const { el } = await abrir();

    expect(el.querySelector('a[href="/"]')).not.toBeNull();
  });
});

describe('Entrar: envio', () => {
  it('valida e-mail e senha antes de enviar, com erro ligado ao campo', async () => {
    const { harness, el, provedor } = await abrir();

    await preencherEEnviar(harness, el, 'sem-arroba', '');

    expect(provedor.entradas).toEqual([]);
    const email = el.querySelector('input[type="email"]');
    const senha = el.querySelector('input[type="password"]');
    expect(email?.getAttribute('aria-invalid')).toBe('true');
    expect(senha?.getAttribute('aria-invalid')).toBe('true');
    const erroEmail = el.querySelector(`#${String(email?.getAttribute('aria-describedby'))}`);
    expect(texto(erroEmail)).toBe('Informe um e-mail válido.');
  });

  it('admin entra e vai para a área do admin', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.entrar = (email, senha) => {
      provedor.entradas.push({ email, senha });
      provedor.emitir(ADMIN_PROVEDOR);
      return Promise.resolve();
    };

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(provedor.entradas).toEqual([{ email: 'admin@voir.test', senha: 'senha-forte' }]);
    expect(TestBed.inject(Router).url).toBe('/sistema/admin');
  });

  it('empresa entra e vai para a área da empresa', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.entrar = () => {
      provedor.emitir(EMPRESA_A_PROVEDOR);
      return Promise.resolve();
    };

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/empresa');
  });

  it('volta para o endereço pedido antes do login, se for do sistema', async () => {
    const { harness, el, provedor } = await abrir('/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas');
    provedor.entrar = () => {
      provedor.emitir(ADMIN_PROVEDOR);
      return Promise.resolve();
    };

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/contas');
  });

  it('ignora retorno para fora do sistema (evita redirecionamento aberto)', async () => {
    const { harness, el, provedor } = await abrir(
      '/sistema/entrar?retorno=https%3A%2F%2Fmalicioso.test',
    );
    provedor.entrar = () => {
      provedor.emitir(ADMIN_PROVEDOR);
      return Promise.resolve();
    };

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin');
  });

  it('ignora retorno para a área de outro papel', async () => {
    const { harness, el, provedor } = await abrir('/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas');
    provedor.entrar = () => {
      provedor.emitir(EMPRESA_A_PROVEDOR);
      return Promise.resolve();
    };

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/empresa');
  });

  it('mostra erro genérico com credenciais inválidas, num alerta', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.erroAoEntrar = new ErroProvedorAuth('auth/invalid-credential');

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'errada');

    expect(texto(el.querySelector('[role="alert"]'))).toBe('E-mail ou senha incorretos.');
    expect(TestBed.inject(Router).url).toBe('/sistema/entrar');
  });

  it('avisa quando a conta foi desativada', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.erroAoEntrar = new ErroProvedorAuth('auth/user-disabled');

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'x');

    expect(texto(el.querySelector('[role="alert"]'))).toContain('desativado');
  });
});

describe('Entrar: avisos de sessão', () => {
  it('avisa que a sessão expirou', async () => {
    const { el } = await abrir('/sistema/entrar?motivo=sessao-expirada');

    expect(texto(el.querySelector('[role="status"]'))).toBe(
      'Sua sessão expirou. Entre de novo para continuar.',
    );
  });

  it('confirma a saída', async () => {
    const { el } = await abrir('/sistema/entrar?motivo=saiu');

    expect(texto(el.querySelector('[role="status"]'))).toBe('Você saiu do sistema.');
  });

  it('sem motivo, não mostra aviso', async () => {
    const { el } = await abrir();

    expect(texto(el.querySelector('[role="status"]'))).toBe('');
  });
});
