import { AdminEmpresasLista } from './admin-empresas-lista';
import { EMPRESA, montar, nomeAcessivel, porTexto, texto } from './testes';

const rotas = [{ path: 'sistema/admin/empresas', component: AdminEmpresasLista }];
const URL = '/api/admin/empresas';

describe('AdminEmpresasLista', () => {
  it('mostra estado de carregamento acessível e depois a lista com status', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');

    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(texto(el.querySelector('h1'))).toBe('Empresas clientes');
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();

    http.expectOne(URL).flush({
      empresas: [EMPRESA, { ...EMPRESA, id: 'e2', nomeFantasia: 'Beta', ativa: false }],
    });
    await harness.fixture.whenStable();

    const itens = el.querySelectorAll('li');
    expect(itens).toHaveLength(2);
    expect(texto(itens[0])).toContain('Ativa');
    expect(texto(itens[1])).toContain('Encerrada');
    const link = porTexto(el, 'a', 'Alfa Cuidados, ativa');
    expect(link.getAttribute('href')).toBe('/sistema/admin/empresas/e1');
    expect(texto(el.querySelector('[role="status"]'))).toContain('2 empresas, 1 ativa');
  });

  it('a situação entra no nome do link e as ativas vêm primeiro (3f, 6)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush({
      empresas: [
        { ...EMPRESA, id: 'a', nomeFantasia: 'Aurora', ativa: false },
        { ...EMPRESA, id: 'c', nomeFantasia: 'Clínica Bem Viver' },
        { ...EMPRESA, id: 'b', nomeFantasia: 'Bosque' },
      ],
    });
    await harness.fixture.whenStable();

    expect([...el.querySelectorAll('li a')].map(nomeAcessivel)).toEqual([
      'Bosque, ativa',
      'Clínica Bem Viver, ativa',
      'Aurora, encerrada',
    ]);
  });

  it('tem o atalho para cadastrar empresa', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush({ empresas: [EMPRESA] });
    await harness.fixture.whenStable();

    const link = porTexto(el, 'a', 'Cadastrar empresa');
    expect(link.getAttribute('href')).toBe('/sistema/admin/empresas/nova');
  });

  it('mostra estado vazio com o botão para cadastrar a primeira (4)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush({ empresas: [] });
    await harness.fixture.whenStable();

    expect(texto(el)).toContain('Ainda não há empresas. Cadastre a primeira.');
    const botoes = [...el.querySelectorAll('a')].filter((a) => texto(a) === 'Cadastrar empresa');
    expect(botoes).toHaveLength(1);
    expect(botoes[0]?.getAttribute('href')).toBe('/sistema/admin/empresas/nova');
  });

  it('em erro mostra alerta e permite tentar de novo', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush(null, { status: 500, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/tente de novo/i);

    porTexto(el, 'button', 'Tentar de novo').click();
    http.expectOne(URL).flush({ empresas: [EMPRESA] });
    await harness.fixture.whenStable();

    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelectorAll('li')).toHaveLength(1);
  });
});
