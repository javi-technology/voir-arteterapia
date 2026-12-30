import { AdminEmpresasLista } from './admin-empresas-lista';
import { EMPRESA, montar, porTexto, texto } from './testes';

const rotas = [{ path: 'sistema/admin/empresas', component: AdminEmpresasLista }];
const URL = '/api/admin/empresas';

describe('AdminEmpresasLista', () => {
  it('mostra estado de carregamento acessível e depois a lista com status', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');

    expect(texto(el.querySelector('h1'))).toBe('Empresas clientes');
    expect(el.querySelector('[aria-busy="true"]')).not.toBeNull();

    http.expectOne(URL).flush({
      empresas: [EMPRESA, { ...EMPRESA, id: 'e2', nomeFantasia: 'Beta', ativa: false }],
    });
    await harness.fixture.whenStable();

    const itens = el.querySelectorAll('li');
    expect(itens).toHaveLength(2);
    expect(texto(itens[0])).toContain('Alfa Cuidados');
    expect(texto(itens[0])).toContain('Ativa');
    expect(texto(itens[1])).toContain('Encerrada');
    const link = porTexto(el, 'a', 'Alfa Cuidados');
    expect(link.getAttribute('href')).toBe('/sistema/admin/empresas/e1');
    expect(texto(el.querySelector('[role="status"]'))).toContain('2 empresas, 1 ativa');
  });

  it('tem o atalho para cadastrar empresa', async () => {
    const { http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush({ empresas: [] });

    const link = porTexto(el, 'a', 'Cadastrar empresa');
    expect(link.getAttribute('href')).toBe('/sistema/admin/empresas/nova');
  });

  it('mostra estado vazio explicando o próximo passo', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas');
    http.expectOne(URL).flush({ empresas: [] });
    await harness.fixture.whenStable();

    expect(texto(el)).toContain('Nenhuma empresa cadastrada ainda');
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
