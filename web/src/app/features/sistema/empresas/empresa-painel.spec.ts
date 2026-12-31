import { EmpresaPainel } from './empresa-painel';
import { EMPRESA, montar, porTexto, PROJETO, texto } from './testes';

const rotas = [{ path: 'sistema/empresa', component: EmpresaPainel }];

async function abrir(empresa = EMPRESA, projetos = [PROJETO]) {
  const m = await montar(rotas, '/sistema/empresa');
  m.http.expectOne({ method: 'GET', url: '/api/empresa' }).flush({ empresa });
  m.http.expectOne({ method: 'GET', url: '/api/empresa/projetos' }).flush({ projetos });
  await m.harness.fixture.whenStable();
  return m;
}

describe('EmpresaPainel', () => {
  it('mostra a própria empresa e os próprios projetos, sem ações de gestão', async () => {
    const { el } = await abrir();

    expect(texto(el.querySelector('h1'))).toBe('Alfa Cuidados');
    expect(texto(el)).toContain('Seus projetos');
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(porTexto(el, 'a', 'Clima 2027, agendado').getAttribute('href')).toBe(
      '/sistema/empresa/projetos/p1',
    );
    expect(el.querySelectorAll('button')).toHaveLength(0);
    expect(texto(el)).not.toMatch(/Editar|Encerrar|Novo projeto/);
  });

  it('sem projetos explica que a Voir prepara os projetos (4)', async () => {
    const { el } = await abrir(EMPRESA, []);

    expect(texto(el)).toContain(
      'Nenhum projeto ainda. A equipe da Voir prepara os projetos com vocês.',
    );
  });

  it('empresa encerrada vê aviso de só consulta', async () => {
    const { el } = await abrir({ ...EMPRESA, ativa: false });

    expect(texto(el)).toMatch(/encerrada.*consulta/i);
  });

  it('erro de carregamento vira alerta', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/empresa');
    http.expectOne('/api/empresa').flush(null, { status: 500, statusText: 'x' });
    http.expectOne('/api/empresa/projetos').flush(null, { status: 500, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/tente de novo/i);
  });
});
