import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ProjetoFormulario } from './projeto-formulario';
import { campo, montar, porTexto, preencher, PROJETO, texto } from './testes';

@Component({ template: 'destino' })
class Destino {}

const rotas = [
  { path: 'sistema/admin/empresas/:empresaId/projetos/novo', component: ProjetoFormulario },
  {
    path: 'sistema/admin/empresas/:empresaId/projetos/:projetoId/editar',
    component: ProjetoFormulario,
  },
  { path: 'sistema/admin/empresas/:empresaId/projetos/:projetoId', component: Destino },
];
const enviar = (el: HTMLElement) => el.querySelector('form')?.dispatchEvent(new Event('submit'));

describe('ProjetoFormulario', () => {
  it('novo: campos com rótulo, datas como date e aviso do fuso', async () => {
    const { el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');

    expect(texto(el.querySelector('h1'))).toBe('Novo projeto');
    expect(campo(el, 'Nome do projeto').required).toBe(true);
    expect(campo(el, 'Início da coleta').type).toBe('date');
    expect(campo(el, 'Fim da coleta').type).toBe('date');
    expect(texto(el)).toMatch(/horário de Brasília/);
    expect(texto(el.querySelector('form p'))).toBe('Todos os campos são obrigatórios.');
    expect(porTexto(el, 'a', 'Cancelar').getAttribute('href')).toBe('/sistema/admin/empresas/e1');
  });

  it('envio vazio marca todos os campos com aria-invalid e aria-describedby e foca o nome (3d)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');

    enviar(el);
    await harness.fixture.whenStable();

    http.expectNone('/api/admin/empresas/e1/projetos');
    for (const rotulo of ['Nome do projeto', 'Início da coleta', 'Fim da coleta']) {
      const c = campo(el, rotulo);
      expect(c.getAttribute('aria-invalid')).toBe('true');
      expect(texto(el.querySelector(`#${c.getAttribute('aria-describedby') ?? '_'}`))).toBe(
        'Preencha este campo.',
      );
    }
    expect(document.activeElement).toBe(campo(el, 'Nome do projeto'));
  });

  it('não envia período invertido e explica no campo do fim', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');
    preencher(el, 'Nome do projeto', 'Clima');
    preencher(el, 'Início da coleta', '2027-03-10');
    preencher(el, 'Fim da coleta', '2027-03-01');

    enviar(el);
    await harness.fixture.whenStable();

    http.expectNone('/api/admin/empresas/e1/projetos');
    const fim = campo(el, 'Fim da coleta');
    expect(fim.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(fim);
    expect(texto(el.querySelector(`#${fim.getAttribute('aria-describedby') ?? '_'}`))).toBe(
      'O fim da coleta não pode ser antes do início.',
    );
  });

  it('cria o projeto e abre o detalhe', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');
    preencher(el, 'Nome do projeto', 'Clima');
    preencher(el, 'Início da coleta', '2027-03-01');
    preencher(el, 'Fim da coleta', '2027-03-31');

    enviar(el);
    const req = http.expectOne({ method: 'POST', url: '/api/admin/empresas/e1/projetos' });
    expect(req.request.body).toEqual({
      nome: 'Clima',
      inicioColeta: '2027-03-01',
      fimColeta: '2027-03-31',
    });
    req.flush({ projeto: { ...PROJETO, id: 'criado' } });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/empresas/e1/projetos/criado');
    expect(TestBed.inject(Router).lastSuccessfulNavigation()?.extras.state).toEqual({
      aviso: 'Projeto criado.',
    });
  });

  it('empresa encerrada: mostra o motivo da recusa', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');
    preencher(el, 'Nome do projeto', 'Clima');
    preencher(el, 'Início da coleta', '2027-03-01');
    preencher(el, 'Fim da coleta', '2027-03-31');
    enviar(el);

    http
      .expectOne('/api/admin/empresas/e1/projetos')
      .flush({ erro: 'empresa_inativa' }, { status: 409, statusText: 'x' });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/empresa está encerrada/);
  });

  it('edição carrega o projeto e envia a alteração', async () => {
    const { harness, http, el } = await montar(
      rotas,
      '/sistema/admin/empresas/e1/projetos/p1/editar',
    );
    http.expectOne('/api/admin/empresas/e1/projetos/p1').flush({ projeto: PROJETO });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Editar Clima 2027');
    expect(TestBed.inject(Title).getTitle()).toBe('Editar Clima 2027 | Voir arteterapia');
    expect(campo(el, 'Início da coleta').value).toBe('2027-03-01');

    preencher(el, 'Fim da coleta', '2027-04-15');
    enviar(el);
    const req = http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1/projetos/p1' });
    expect(req.request.body).toEqual({
      nome: 'Clima 2027',
      inicioColeta: '2027-03-01',
      fimColeta: '2027-04-15',
    });
    req.flush({ projeto: { ...PROJETO, fimColeta: '2027-04-15' } });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/empresas/e1/projetos/p1');
  });

  it('envio duplo com o POST pendente faz uma só requisição (I4)', async () => {
    const { http, el } = await montar(rotas, '/sistema/admin/empresas/e1/projetos/novo');
    preencher(el, 'Nome do projeto', 'Clima');
    preencher(el, 'Início da coleta', '2027-03-01');
    preencher(el, 'Fim da coleta', '2027-03-31');

    enviar(el);
    enviar(el);

    http.expectOne({ method: 'POST', url: '/api/admin/empresas/e1/projetos' });
  });

  it('trocar :projetoId na edição recarrega o outro projeto (I3)', async () => {
    const { harness, http, el } = await montar(
      rotas,
      '/sistema/admin/empresas/e1/projetos/p1/editar',
    );
    http.expectOne('/api/admin/empresas/e1/projetos/p1').flush({ projeto: PROJETO });
    await harness.fixture.whenStable();

    await harness.navigateByUrl('/sistema/admin/empresas/e1/projetos/p2/editar');
    http
      .expectOne('/api/admin/empresas/e1/projetos/p2')
      .flush({ projeto: { ...PROJETO, id: 'p2', nome: 'Outro projeto' } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Editar Outro projeto');
    expect(campo(el, 'Nome do projeto').value).toBe('Outro projeto');
    enviar(el);
    http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1/projetos/p2' });
  });
});
