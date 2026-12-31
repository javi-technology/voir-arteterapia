import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ADMIN_PROVEDOR,
  EMPRESA_A_PROVEDOR,
  ErroProvedorAuth,
  ProvedorAuthFalso,
  provideProvedorAuthFalso,
} from '../../../core/auth/provedor-auth-falso';
import { LINKS_SITE } from '../../../shared/links';
import { Entrar, retornoSeguro } from './entrar';

async function abrir(url = '/sistema/entrar') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'sistema/entrar', component: Entrar },
        { path: 'sistema/admin', children: [] },
        { path: 'sistema/admin/contas', children: [] },
        { path: 'sistema/empresa', children: [] },
      ]),
      provideProvedorAuthFalso(),
    ],
  });
  const provedor = TestBed.inject(ProvedorAuthFalso);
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
    provedor.usuarioAoEntrar = ADMIN_PROVEDOR;

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(provedor.entradas).toEqual([{ email: 'admin@voir.test', senha: 'senha-forte' }]);
    expect(TestBed.inject(Router).url).toBe('/sistema/admin');
  });

  it('empresa entra e vai para a área da empresa', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/empresa');
  });

  it('volta para o endereço pedido antes do login, se for do sistema', async () => {
    const { harness, el, provedor } = await abrir(
      '/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas',
    );
    provedor.usuarioAoEntrar = ADMIN_PROVEDOR;

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/contas');
  });

  it('ignora retorno para fora do sistema (evita redirecionamento aberto)', async () => {
    const { harness, el, provedor } = await abrir(
      '/sistema/entrar?retorno=https%3A%2F%2Fmalicioso.test',
    );
    provedor.usuarioAoEntrar = ADMIN_PROVEDOR;

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin');
  });

  it('ignora retorno para a área de outro papel', async () => {
    const { harness, el, provedor } = await abrir(
      '/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas',
    );
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;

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

describe('Entrar: foco, senha visível e ajuda', () => {
  it('em envio inválido, foca o primeiro campo inválido', async () => {
    const { harness, el } = await abrir();

    await preencherEEnviar(harness, el, 'sem-arroba', '');
    expect(document.activeElement?.id).toBe('entrar-email');

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', '');
    expect(document.activeElement?.id).toBe('entrar-senha');
  });

  it('a senha inválida aponta aria-describedby para a mensagem', async () => {
    const { harness, el } = await abrir();

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', '');

    const senha = el.querySelector('#entrar-senha');
    expect(senha?.getAttribute('aria-invalid')).toBe('true');
    expect(texto(el.querySelector(`#${String(senha?.getAttribute('aria-describedby'))}`))).toBe(
      'Informe a senha.',
    );
  });

  it('Mostrar senha alterna o tipo do campo e anuncia o estado com aria-pressed', async () => {
    const { harness, el } = await abrir();
    const botao = [...el.querySelectorAll('button')].find(
      (b) => texto(b) === 'Mostrar senha',
    ) as HTMLButtonElement;
    const senha = el.querySelector<HTMLInputElement>('#entrar-senha');

    expect(botao.type).toBe('button');
    expect(botao.getAttribute('aria-pressed')).toBe('false');
    expect(botao.getAttribute('aria-controls')).toBe('entrar-senha');
    expect(botao.className).toMatch(/\bmin-h-11\b/);
    expect(botao.className).toMatch(/\bmin-w-11\b/);

    botao.click();
    harness.detectChanges();
    expect(botao.getAttribute('aria-pressed')).toBe('true');
    expect(senha?.type).toBe('text');

    botao.click();
    harness.detectChanges();
    expect(botao.getAttribute('aria-pressed')).toBe('false');
    expect(senha?.type).toBe('password');
  });

  it('a ajuda de primeiro acesso leva ao WhatsApp da equipe (placeholder)', async () => {
    const { el } = await abrir();

    expect(texto(el)).toContain(
      'Primeiro acesso ou esqueceu a senha? Fale com a equipe Voir pelo WhatsApp.',
    );
    const link = [...el.querySelectorAll('a')].find((a) => texto(a) === 'pelo WhatsApp');
    expect(link?.getAttribute('href')).toBe(LINKS_SITE.whatsapp);
    expect(link?.hasAttribute('data-placeholder')).toBe(true);
  });

  it('a marca leva ao site institucional com rótulo acessível', async () => {
    const { el } = await abrir();

    expect(el.querySelector('a[href="/"]')?.getAttribute('aria-label')).toBe(
      'Voir arteterapia, voltar ao site',
    );
  });
});

describe('Entrar: regiões de aviso vazias', () => {
  it('alerta e status ficam no DOM (para anunciar) mas sem caixa visível enquanto vazios', async () => {
    const { el } = await abrir();

    for (const papel of ['alert', 'status']) {
      const regiao = el.querySelector(`[role="${papel}"]`);
      expect(regiao).not.toBeNull();
      expect(regiao?.className).not.toMatch(/\bpx-4\b/);
    }
  });
});

describe('Entrar: login sem corrida com o aviso do provedor (B1)', () => {
  it('depois de abrir anônimo, entra e vai para a área mesmo com o aviso do provedor atrasado', async () => {
    const { harness, el, provedor } = await abrir(
      '/sistema/entrar?retorno=%2Fsistema%2Fadmin%2Fcontas',
    );
    provedor.usuarioAoEntrar = ADMIN_PROVEDOR;

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/contas');
  });

  it('troca de conta a partir de uma conta sem papel vai para a área do novo papel', async () => {
    const { harness, el, provedor } = await abrir();
    provedor.emitir({ uid: 'sem', email: 'sem@x.test', claims: {} });
    provedor.usuarioAoEntrar = EMPRESA_A_PROVEDOR;

    await preencherEEnviar(harness, el, 'rh@empresa-a.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/empresa');
  });
});

describe('Entrar: retorno seguro contra redirecionamento aberto (I3)', () => {
  it.each([
    'https://malicioso.test',
    '//malicioso.test',
    '\\\\malicioso.test',
    'javascript:alert(1)',
    '/%2f%2fmalicioso.test',
    '/sistema/admin-falso',
    '/sistema/entrar',
    '/sistema/entrar?retorno=%2Fsistema%2Fadmin',
    '/sistema/admin\\..\\x',
    '/sistema/admin/\u0000x',
  ])('login com retorno=%j vai para a área do papel', async (retorno) => {
    const { harness, el, provedor } = await abrir(
      `/sistema/entrar?retorno=${encodeURIComponent(retorno)}`,
    );
    provedor.usuarioAoEntrar = ADMIN_PROVEDOR;

    await preencherEEnviar(harness, el, 'admin@voir.test', 'senha-forte');

    expect(TestBed.inject(Router).url).toBe('/sistema/admin');
  });

  it.each([
    ['/sistema/admin/contas', '/sistema/admin', '/sistema/admin/contas'],
    ['/sistema/admin?x=1', '/sistema/admin', '/sistema/admin?x=1'],
    ['/sistema/empresa', '/sistema/empresa', '/sistema/empresa'],
    ['/sistema/entrar?retorno=x', '/sistema/entrar', null],
    ['/sistema/acesso-negado', '/sistema/acesso-negado', null],
    ['/sistema/admin/x\\y', '/sistema/admin', null],
    ['/sistema/admin/\tx', '/sistema/admin', null],
  ])('retornoSeguro(%j, %j) = %j', (valor, area, esperado) => {
    expect(retornoSeguro(valor, area)).toBe(esperado);
  });
});
