import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type Observable, of, Subject, throwError } from 'rxjs';
import { EmpresasApi, type Empresa } from '../empresas/empresas.api';
import { EMPRESA } from '../empresas/testes';
import { ContasApi, type ContaEmpresa } from './contas.api';
import { ContasEmpresa } from './contas-empresa';

const CONTA_A: ContaEmpresa = { uid: 'c-a', email: 'rh@a.test', empresaId: 'emp-a', ativa: true };
const CONTA_B: ContaEmpresa = { uid: 'c-b', email: 'rh@b.test', empresaId: 'emp-b', ativa: false };

function apiFalsa() {
  return {
    listar: vi.fn(() => of([CONTA_A, CONTA_B])),
    criar: vi.fn(() =>
      of({
        conta: { uid: 'c-n', email: 'novo@c.test', empresaId: 'emp-c', ativa: true },
        linkDefinicaoSenha: 'https://link.test/definir?oobCode=1',
        validadeLinkHoras: 1,
        linkUsoUnico: true,
      }),
    ),
    definirAtiva: vi.fn((uid: string, ativa: boolean) => of({ ...CONTA_A, uid, ativa })),
    gerarLink: vi.fn(() =>
      of({
        linkDefinicaoSenha: 'https://link.test/definir?oobCode=2',
        validadeLinkHoras: 1,
        linkUsoUnico: true,
      }),
    ),
  };
}

// Issue #3: a empresa da conta é escolhida entre as empresas cadastradas e ativas.
const EMPRESAS: Empresa[] = [
  { ...EMPRESA, id: 'emp-a', nomeFantasia: 'Alfa' },
  { ...EMPRESA, id: 'emp-b', nomeFantasia: 'Beta' },
  { ...EMPRESA, id: 'emp-c', nomeFantasia: 'Gama' },
  { ...EMPRESA, id: 'emp-d', nomeFantasia: 'Delta', ativa: false },
];

async function abrir(
  api = apiFalsa(),
  empresas: Empresa[] | (() => Observable<Empresa[]>) = EMPRESAS,
) {
  const listarEmpresas = typeof empresas === 'function' ? empresas : () => of(empresas);
  TestBed.configureTestingModule({
    imports: [ContasEmpresa],
    providers: [
      provideRouter([]),
      { provide: ContasApi, useValue: api },
      { provide: EmpresasApi, useValue: { listarEmpresas } },
    ],
  });
  const fixture = TestBed.createComponent(ContasEmpresa);
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, api, el: fixture.nativeElement as HTMLElement };
}

const texto = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function botao(el: ParentNode, nome: string): HTMLButtonElement | undefined {
  return [...el.querySelectorAll('button')].find((b) => texto(b) === nome);
}

async function preencher(
  fixture: { whenStable(): Promise<unknown>; detectChanges(): void },
  el: HTMLElement,
  email: string,
  empresaId: string,
) {
  const campoEmail = el.querySelector<HTMLInputElement>('#conta-email');
  const campoEmpresa = el.querySelector<HTMLSelectElement>('#conta-empresa');
  if (!campoEmail || !campoEmpresa) throw new Error('campos ausentes');
  campoEmail.value = email;
  campoEmail.dispatchEvent(new Event('input'));
  campoEmpresa.value = empresaId;
  campoEmpresa.dispatchEvent(new Event('change'));
  el.querySelector('form')?.dispatchEvent(new Event('submit'));
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('ContasEmpresa (admin habilita acessos de empresas)', () => {
  it('tem título e lista as contas com e-mail, empresa e situação', async () => {
    const { el } = await abrir();

    expect(texto(el.querySelector('h1'))).toBe('Contas de acesso das empresas');
    const linhas = [...el.querySelectorAll('tbody tr')].map(texto);
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toContain('rh@a.test');
    expect(linhas[0]).toContain('Alfa');
    expect(linhas[0]).toContain('Ativa');
    expect(linhas[1]).toContain('Desativada');
  });

  it('a tabela tem legenda e cabeçalhos', async () => {
    const { el } = await abrir();

    expect(el.querySelector('table caption')).not.toBeNull();
    expect([...el.querySelectorAll('thead th')].map(texto)).toEqual([
      'E-mail',
      'Empresa',
      'Situação',
      'Ações',
    ]);
  });

  it('cria uma conta e mostra o link de definição de senha para copiar (sem envio de e-mail)', async () => {
    const { el, fixture, api } = await abrir();

    await preencher(fixture, el, 'novo@c.test', 'emp-c');

    expect(api.criar).toHaveBeenCalledWith({ email: 'novo@c.test', empresaId: 'emp-c' });
    const link = el.querySelector<HTMLInputElement>('#link-senha');
    expect(link?.value).toBe('https://link.test/definir?oobCode=1');
    expect(link?.readOnly).toBe(true);
    expect(texto(el.querySelector('[role="status"]'))).toContain('novo@c.test');
    expect(botao(el, 'Copiar link')).toBeDefined();
    expect(texto(el.querySelector('tbody'))).toContain('novo@c.test');
  });

  it('valida os campos antes de enviar', async () => {
    const { el, fixture, api } = await abrir();

    await preencher(fixture, el, 'x', '');

    expect(api.criar).not.toHaveBeenCalled();
    expect(el.querySelector('#conta-email')?.getAttribute('aria-invalid')).toBe('true');
    expect(el.querySelector('#conta-empresa')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('a empresa é escolhida numa lista só com as empresas ativas, pelo nome', async () => {
    const { el } = await abrir();

    const select = el.querySelector<HTMLSelectElement>('#conta-empresa');
    expect(select?.tagName).toBe('SELECT');
    expect(texto(el.querySelector('label[for="conta-empresa"]'))).toBe('Empresa');
    expect([...(select?.options ?? [])].map((o) => [o.value, texto(o)])).toEqual([
      ['', 'Selecione a empresa'],
      ['emp-a', 'Alfa'],
      ['emp-b', 'Beta'],
      ['emp-c', 'Gama'],
    ]);
  });

  it('a dica aponta Empresas como link (7)', async () => {
    const { el } = await abrir();

    const link = el.querySelector('#conta-empresa-ajuda a');
    expect(texto(link)).toBe('Empresas');
    expect(link?.getAttribute('href')).toBe('/sistema/admin/empresas');
  });

  it('sem empresa ativa: explica, leva a Cadastrar empresa e desabilita Criar conta com o motivo (4)', async () => {
    const { el } = await abrir(apiFalsa(), [{ ...EMPRESA, id: 'emp-d', ativa: false }]);

    const criar = botao(el, 'Criar conta');
    expect(criar?.disabled).toBe(true);
    const motivo = el.querySelector(`#${criar?.getAttribute('aria-describedby') ?? '_'}`);
    expect(texto(motivo)).toBe(
      'Ainda não há empresa ativa. Cadastre uma empresa antes de criar a conta.',
    );
    const link = [...el.querySelectorAll('a')].find((a) => texto(a) === 'Cadastrar empresa');
    expect(link?.getAttribute('href')).toBe('/sistema/admin/empresas/nova');
  });

  it('sem empresa ativa: Criar conta perde o vinho cheio e aparece desativado (contorno tracejado e texto suave)', async () => {
    const { el } = await abrir(apiFalsa(), [{ ...EMPRESA, id: 'emp-d', ativa: false }]);

    const criar = botao(el, 'Criar conta');
    expect(criar?.classList).not.toContain('btn-primario');
    expect([...(criar?.classList ?? [])]).toEqual(expect.arrayContaining(['btn-desativado']));
  });

  it('com empresa ativa: Criar conta continua como botão primário', async () => {
    const { el } = await abrir(apiFalsa());

    const criar = botao(el, 'Criar conta');
    expect(criar?.classList).toContain('btn-primario');
    expect(criar?.classList).not.toContain('btn-desativado');
  });

  it('avisa quando a empresa não está mais cadastrada', async () => {
    const api = apiFalsa();
    api.criar.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 404, error: { erro: 'empresa_inexistente' } }),
      ),
    );
    const { el, fixture } = await abrir(api);

    await preencher(fixture, el, 'novo@c.test', 'emp-c');

    expect(texto(el.querySelector('[role="alert"]'))).toContain('Empresa não encontrada');
  });

  it('empresa encerrada (409 empresa_inativa) explica o motivo, não "e-mail já tem conta" (B3)', async () => {
    const api = apiFalsa();
    api.criar.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { erro: 'empresa_inativa' } })),
    );
    const { el, fixture } = await abrir(api);

    await preencher(fixture, el, 'novo@c.test', 'emp-c');

    expect(texto(el.querySelector('[role="alert"]'))).toBe(
      'Esta empresa está encerrada. Reative a empresa antes de criar uma conta para ela.',
    );
  });

  it('enquanto as empresas carregam, Criar conta fica desabilitado com o motivo em texto (S2)', async () => {
    const empresas = new Subject<Empresa[]>();
    const { el, fixture } = await abrir(apiFalsa(), () => empresas);

    const criar = botao(el, 'Criar conta');
    expect(criar?.disabled).toBe(true);
    expect(criar?.classList).toContain('btn-desativado');
    expect(texto(el.querySelector(`#${criar?.getAttribute('aria-describedby') ?? '_'}`))).toBe(
      'Carregando empresas…',
    );

    empresas.next(EMPRESAS);
    empresas.complete();
    await fixture.whenStable();
    expect(botao(el, 'Criar conta')?.disabled).toBe(false);
  });

  it('falha ao carregar as empresas: mostra o motivo e "Tentar de novo" recarrega (S2)', async () => {
    let chamadas = 0;
    const { el, fixture } = await abrir(apiFalsa(), () =>
      ++chamadas === 1 ? throwError(() => new HttpErrorResponse({ status: 0 })) : of(EMPRESAS),
    );

    const criar = botao(el, 'Criar conta');
    expect(criar?.disabled).toBe(true);
    expect(texto(el.querySelector(`#${criar?.getAttribute('aria-describedby') ?? '_'}`))).toBe(
      'Não foi possível carregar as empresas.',
    );

    botao(el, 'Tentar de novo')?.click();
    await fixture.whenStable();

    expect(chamadas).toBe(2);
    expect(botao(el, 'Criar conta')?.disabled).toBe(false);
    expect(botao(el, 'Tentar de novo')).toBeUndefined();
  });

  it('avisa quando o e-mail já tem conta', async () => {
    const api = apiFalsa();
    api.criar.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { erro: 'email_em_uso' } })),
    );
    const { el, fixture } = await abrir(api);

    await preencher(fixture, el, 'rh@a.test', 'emp-a');

    expect(texto(el.querySelector('[role="alert"]'))).toBe('Este e-mail já tem uma conta.');
  });

  it('desativa uma conta ativa depois de confirmar', async () => {
    const { el, fixture, api } = await abrir();
    const linha = el.querySelector('tbody tr') as HTMLElement;

    botao(linha, 'Desativar')?.click();
    fixture.detectChanges();
    const dialogo = el.querySelector('[role="dialog"]') as HTMLElement;
    botao(dialogo, 'Desativar')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.definirAtiva).toHaveBeenCalledWith('c-a', false);
    expect(texto(el.querySelector('tbody tr'))).toContain('Desativada');
  });

  it('reativa uma conta desativada', async () => {
    const { el, api } = await abrir();
    const linha = el.querySelectorAll('tbody tr')[1] as HTMLElement;

    botao(linha, 'Reativar')?.click();

    expect(api.definirAtiva).toHaveBeenCalledWith('c-b', true);
  });

  it('gera um novo link de senha para a conta', async () => {
    const { el, fixture, api } = await abrir();
    const linha = el.querySelector('tbody tr') as HTMLElement;

    botao(linha, 'Novo link de senha')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.gerarLink).toHaveBeenCalledWith('c-a');
    expect(el.querySelector<HTMLInputElement>('#link-senha')?.value).toBe(
      'https://link.test/definir?oobCode=2',
    );
  });

  it('dá nome acessível com o e-mail aos botões repetidos de cada linha', async () => {
    const { el } = await abrir();
    const nomes = [...el.querySelectorAll('tbody button')].map((b) => b.getAttribute('aria-label'));

    expect(nomes).toEqual([
      'Desativar rh@a.test',
      'Novo link de senha para rh@a.test',
      'Reativar rh@b.test',
      'Novo link de senha para rh@b.test',
    ]);
  });

  it('diferencia visualmente Desativar (ação de risco) de Novo link de senha', async () => {
    const { el } = await abrir();
    const linha = el.querySelector('tbody tr') as HTMLElement;

    expect(botao(linha, 'Desativar')?.className).toMatch(/\bbotao-risco\b/);
    expect(botao(linha, 'Novo link de senha')?.className).not.toMatch(/\bbotao-risco\b/);
  });

  it('mostra estado vazio sem contas', async () => {
    const api = apiFalsa();
    api.listar.mockReturnValue(of([]));
    const { el } = await abrir(api);

    expect(texto(el)).toContain('Nenhuma conta de empresa ainda.');
  });
});

describe('ContasEmpresa: confirmação antes de desativar', () => {
  async function abrirDialogo() {
    const aberto = await abrir();
    const origem = botao(aberto.el.querySelector('tbody tr') as HTMLElement, 'Desativar');
    origem?.focus();
    origem?.click();
    aberto.fixture.detectChanges();
    const dialogo = aberto.el.querySelector<HTMLElement>('[role="dialog"]');
    return { ...aberto, origem, dialogo };
  }

  it('abre um diálogo modal rotulado com a pergunta e o aviso', async () => {
    const { dialogo, api, el } = await abrirDialogo();

    expect(dialogo).not.toBeNull();
    expect(dialogo?.getAttribute('aria-modal')).toBe('true');
    const titulo = el.querySelector(`#${String(dialogo?.getAttribute('aria-labelledby'))}`);
    expect(texto(titulo)).toBe('Desativar rh@a.test?');
    const descricao = el.querySelector(`#${String(dialogo?.getAttribute('aria-describedby'))}`);
    expect(texto(descricao)).toBe('A pessoa perde o acesso agora. Pode reativar depois.');
    expect(api.definirAtiva).not.toHaveBeenCalled();
  });

  it('Cancelar fica à esquerda e recebe o foco inicial', async () => {
    const { dialogo } = await abrirDialogo();
    const botoes = [...(dialogo?.querySelectorAll('button') ?? [])].map(texto);

    expect(botoes).toEqual(['Cancelar', 'Desativar']);
    expect(texto(document.activeElement)).toBe('Cancelar');
  });

  it('Cancelar fecha sem desativar e devolve o foco ao botão de origem', async () => {
    const { dialogo, api, el, fixture, origem } = await abrirDialogo();

    botao(dialogo as HTMLElement, 'Cancelar')?.click();
    fixture.detectChanges();

    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(api.definirAtiva).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(origem);
  });

  it('Esc cancela e devolve o foco ao botão de origem', async () => {
    const { dialogo, api, el, fixture, origem } = await abrirDialogo();

    dialogo?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(api.definirAtiva).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(origem);
  });

  it('Tab fica preso entre os botões do diálogo', async () => {
    const { dialogo } = await abrirDialogo();
    const [cancelar, confirmar] = [...(dialogo?.querySelectorAll('button') ?? [])];

    confirmar?.focus();
    dialogo?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(cancelar);
    dialogo?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }),
    );
    expect(document.activeElement).toBe(confirmar);
  });

  it('reativar não pede confirmação', async () => {
    const { el, api } = await abrir();

    botao(el.querySelectorAll('tbody tr')[1] as HTMLElement, 'Reativar')?.click();

    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(api.definirAtiva).toHaveBeenCalledWith('c-b', true);
  });
});

describe('ContasEmpresa: link de definição de senha', () => {
  async function comLink() {
    const aberto = await abrir();
    await preencher(aberto.fixture, aberto.el, 'novo@c.test', 'emp-c');
    return aberto;
  }

  it('mostra a validade real (1 hora, uso único) e o aviso de não compartilhar em grupos', async () => {
    const { el } = await comLink();
    const secao = texto(el.querySelector('[aria-labelledby="link-titulo"]'));

    expect(secao).toContain('Vale por 1 hora e só pode ser usado uma vez.');
    expect(secao).toContain('Não compartilhe em grupos.');
  });

  it('o campo é somente leitura, habilitado e seleciona tudo ao receber foco', async () => {
    const { el } = await comLink();
    const campo = el.querySelector<HTMLInputElement>('#link-senha');
    if (!campo) throw new Error('sem campo');

    expect(campo.readOnly).toBe(true);
    expect(campo.disabled).toBe(false);
    campo.dispatchEvent(new Event('focus'));
    expect(campo.selectionStart).toBe(0);
    expect(campo.selectionEnd).toBe(campo.value.length);
  });

  it('Copiar link copia e confirma "Link copiado" em role=status', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { el, fixture } = await comLink();

    botao(el, 'Copiar link')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('https://link.test/definir?oobCode=1');
    const confirmacao = el.querySelector('[aria-labelledby="link-titulo"] [role="status"]');
    expect(texto(confirmacao)).toBe('Link copiado');
  });
});

describe('ContasEmpresa: validação, anúncio e foco', () => {
  it('em envio inválido, foca o primeiro campo inválido', async () => {
    const { el, fixture } = await abrir();

    await preencher(fixture, el, 'x', 'ok');
    expect(document.activeElement?.id).toBe('conta-email');

    await preencher(fixture, el, 'rh@a.test', '');
    expect(document.activeElement?.id).toBe('conta-empresa');
  });

  it('campos inválidos apontam aria-describedby para a mensagem de erro', async () => {
    const { el, fixture } = await abrir();

    await preencher(fixture, el, 'x', '');

    for (const [id, mensagem] of [
      ['conta-email', 'Informe um e-mail válido.'],
      ['conta-empresa', 'Selecione a empresa.'],
    ] as const) {
      const campo = el.querySelector(`#${id}`);
      expect(campo?.getAttribute('aria-invalid')).toBe('true');
      const ids = (campo?.getAttribute('aria-describedby') ?? '').split(' ');
      expect(ids.map((i) => texto(el.querySelector(`#${i}`))).join(' ')).toContain(mensagem);
    }
  });
});

describe('ContasEmpresa: regiões de aviso vazias', () => {
  it('alerta e status ficam no DOM mas sem caixa visível enquanto vazios', async () => {
    const { el } = await abrir();

    for (const papel of ['alert', 'status']) {
      const regiao = el.querySelector(`[role="${papel}"]`);
      expect(regiao).not.toBeNull();
      expect(regiao?.className).not.toMatch(/\bpx-4\b/);
    }
  });
});

describe('ContasEmpresa: duplo envio e detalhes visuais', () => {
  it('não envia duas vezes enquanto a criação está em andamento', async () => {
    const api = apiFalsa();
    const pendente = new Subject<never>();
    api.criar.mockReturnValue(pendente);
    const { el, fixture } = await abrir(api);

    await preencher(fixture, el, 'novo@c.test', 'emp-c');
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(api.criar).toHaveBeenCalledTimes(1);
  });

  it('o Desativar do diálogo fica desabilitado durante uma operação', async () => {
    const api = apiFalsa();
    api.gerarLink.mockReturnValue(new Subject<never>());
    const { el, fixture } = await abrir(api);
    const linha = el.querySelector('tbody tr') as HTMLElement;

    botao(linha, 'Novo link de senha')?.click();
    fixture.detectChanges();
    // Botões da linha ficam desabilitados; abrir o diálogo à força para conferir o estado.
    (
      fixture.componentInstance as unknown as { confirmacao: { set(v: unknown): void } }
    ).confirmacao.set({
      conta: CONTA_A,
      origem: null,
    });
    fixture.detectChanges();
    const dialogo = el.querySelector('[role="dialog"]') as HTMLElement;

    expect(botao(dialogo, 'Desativar')?.disabled).toBe(true);
  });

  it('Cancelar do diálogo tem anel de foco visível para teclado', async () => {
    const { el, fixture } = await abrir();

    botao(el.querySelector('tbody tr') as HTMLElement, 'Desativar')?.click();
    fixture.detectChanges();
    const cancelar = botao(el.querySelector('[role="dialog"]') as HTMLElement, 'Cancelar');

    expect(cancelar?.className).toMatch(/\bfocus-visible:outline-3\b/);
    expect(cancelar?.className).toMatch(/\bfocus-visible:outline-vinho\b/);
  });

  it('"Link copiado" usa o mesmo tamanho e peso do texto de ajuda', async () => {
    const { el, fixture } = await abrir();
    await preencher(fixture, el, 'novo@c.test', 'emp-c');
    const status = el.querySelector('[aria-labelledby="link-titulo"] [role="status"]');

    expect(status?.className).toMatch(/\btext-sm\b/);
    expect(status?.className).not.toMatch(/\bfont-bold\b/);
  });
});
