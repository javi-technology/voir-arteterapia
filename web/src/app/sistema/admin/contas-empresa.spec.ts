import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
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
      }),
    ),
    definirAtiva: vi.fn((uid: string, ativa: boolean) => of({ ...CONTA_A, uid, ativa })),
    gerarLink: vi.fn(() => of('https://link.test/definir?oobCode=2')),
  };
}

// Issue #3: a empresa da conta é escolhida entre as empresas cadastradas e ativas.
const EMPRESAS: Empresa[] = [
  { ...EMPRESA, id: 'emp-a', nomeFantasia: 'Alfa' },
  { ...EMPRESA, id: 'emp-b', nomeFantasia: 'Beta' },
  { ...EMPRESA, id: 'emp-c', nomeFantasia: 'Gama' },
  { ...EMPRESA, id: 'emp-d', nomeFantasia: 'Delta', ativa: false },
];

async function abrir(api = apiFalsa()) {
  TestBed.configureTestingModule({
    imports: [ContasEmpresa],
    providers: [
      { provide: ContasApi, useValue: api },
      { provide: EmpresasApi, useValue: { listarEmpresas: () => of(EMPRESAS) } },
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

  it('avisa quando o e-mail já tem conta', async () => {
    const api = apiFalsa();
    api.criar.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { erro: 'email_em_uso' } })),
    );
    const { el, fixture } = await abrir(api);

    await preencher(fixture, el, 'rh@a.test', 'emp-a');

    expect(texto(el.querySelector('[role="alert"]'))).toBe('Este e-mail já tem uma conta.');
  });

  it('desativa uma conta ativa', async () => {
    const { el, fixture, api } = await abrir();
    const linha = el.querySelector('tbody tr') as HTMLElement;

    botao(linha, 'Desativar')?.click();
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

  it('dá nome único aos botões de cada linha', async () => {
    const { el } = await abrir();

    el.querySelectorAll('tbody button').forEach((b) => {
      expect(b.getAttribute('aria-label')).toMatch(/rh@[ab]\.test/);
    });
  });

  it('mostra estado vazio sem contas', async () => {
    const api = apiFalsa();
    api.listar.mockReturnValue(of([]));
    const { el } = await abrir(api);

    expect(texto(el)).toContain('Nenhuma conta de empresa ainda.');
  });
});
