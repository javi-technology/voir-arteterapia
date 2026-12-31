import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { EmpresaFormulario } from './empresa-formulario';
import { campo, EMPRESA, montar, porTexto, preencher, texto } from './testes';

@Component({ template: 'detalhe' })
class Destino {}

const rotas = [
  { path: 'sistema/admin/empresas/nova', component: EmpresaFormulario },
  { path: 'sistema/admin/empresas/:empresaId/editar', component: EmpresaFormulario },
  { path: 'sistema/admin/empresas/:empresaId', component: Destino },
];

function preencherValido(el: HTMLElement) {
  preencher(el, 'Nome fantasia', 'Gama');
  preencher(el, 'Razão social', 'Gama Ltda');
  preencher(el, 'CNPJ', '11.222.333/0001-81');
  preencher(el, 'Nome do contato', 'Rui');
  preencher(el, 'E-mail do contato', 'rui@gama.com');
}

function enviar(el: HTMLElement) {
  el.querySelector('form')?.dispatchEvent(new Event('submit'));
}

describe('EmpresaFormulario', () => {
  it('cadastro: todos os campos têm rótulo; CNPJ é opcional e os demais obrigatórios', async () => {
    const { el } = await montar(rotas, '/sistema/admin/empresas/nova');

    expect(texto(el.querySelector('h1'))).toBe('Cadastrar empresa');
    for (const r of ['Nome fantasia', 'Razão social', 'Nome do contato', 'E-mail do contato']) {
      expect(campo(el, r).required).toBe(true);
    }
    expect(campo(el, 'CNPJ').required).toBe(false);
    expect(texto(el)).toContain('opcional');
    expect(campo(el, 'E-mail do contato').type).toBe('email');
  });

  it('cadastro inválido não chama a api, marca os campos e foca o primeiro com erro (3d)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/nova');
    preencher(el, 'Razão social', 'Gama Ltda');
    preencher(el, 'E-mail do contato', 'rui@');
    preencher(el, 'CNPJ', '123');

    enviar(el);
    await harness.fixture.whenStable();

    http.expectNone('/api/admin/empresas');
    const nome = campo(el, 'Nome fantasia');
    expect(nome.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nome);
    const erroNome = el.querySelector(`#${nome.getAttribute('aria-describedby') ?? '_'}`);
    expect(texto(erroNome)).toBe('Preencha este campo.');
    expect(campo(el, 'E-mail do contato').getAttribute('aria-invalid')).toBe('true');
    expect(campo(el, 'CNPJ').getAttribute('aria-invalid')).toBe('true');
    expect(campo(el, 'Razão social').getAttribute('aria-invalid')).toBe('false');
  });

  it('cadastro válido envia à api e abre a empresa criada', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/nova');
    preencherValido(el);

    enviar(el);
    await harness.fixture.whenStable();
    expect((porTexto(el, 'button', 'Salvando…') as HTMLButtonElement).disabled).toBe(true);

    const req = http.expectOne({ method: 'POST', url: '/api/admin/empresas' });
    expect(req.request.body).toEqual({
      nomeFantasia: 'Gama',
      razaoSocial: 'Gama Ltda',
      cnpj: '11.222.333/0001-81',
      contatoNome: 'Rui',
      contatoEmail: 'rui@gama.com',
    });
    req.flush({ empresa: { ...EMPRESA, id: 'nova-id' } });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/empresas/nova-id');
    // O detalhe anuncia "Empresa criada." em role=status (3e).
    expect(TestBed.inject(Router).lastSuccessfulNavigation()?.extras.state).toEqual({
      aviso: 'Empresa criada.',
    });
  });

  it('mostra os erros por campo devolvidos pela api', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/nova');
    preencherValido(el);
    enviar(el);

    http
      .expectOne('/api/admin/empresas')
      .flush(
        { erro: 'dados_invalidos', campos: { cnpj: 'cnpj_invalido' } },
        { status: 400, statusText: 'x' },
      );
    await harness.fixture.whenStable();

    const cnpj = campo(el, 'CNPJ');
    expect(cnpj.getAttribute('aria-invalid')).toBe('true');
    expect(texto(el.querySelector(`#${cnpj.getAttribute('aria-describedby') ?? '_'}`))).toMatch(
      /CNPJ inválido/,
    );
    expect(texto(el.querySelector('[role="alert"]'))).toMatch(/revise os campos/i);
  });

  it('edição carrega os dados atuais e envia a alteração', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/editar');
    http.expectOne({ method: 'GET', url: '/api/admin/empresas/e1' }).flush({ empresa: EMPRESA });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Editar Alfa Cuidados');
    expect(TestBed.inject(Title).getTitle()).toBe('Editar Alfa Cuidados | Voir arteterapia');
    expect(campo(el, 'Nome fantasia').value).toBe('Alfa Cuidados');
    expect(campo(el, 'CNPJ').value).toBe('11.222.333/0001-81');

    preencher(el, 'Nome do contato', 'Bia');
    preencher(el, 'CNPJ', '');
    enviar(el);
    const req = http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e1' });
    expect(req.request.body).toMatchObject({ contatoNome: 'Bia', cnpj: '' });
    req.flush({ empresa: { ...EMPRESA, contatoNome: 'Bia' } });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/sistema/admin/empresas/e1');
    expect(TestBed.inject(Router).lastSuccessfulNavigation()?.extras.state).toEqual({
      aviso: 'Empresa atualizada.',
    });
  });

  it('envio duplo com o POST pendente faz uma só requisição (I4)', async () => {
    const { http, el } = await montar(rotas, '/sistema/admin/empresas/nova');
    preencherValido(el);

    enviar(el);
    enviar(el);

    http.expectOne({ method: 'POST', url: '/api/admin/empresas' });
  });

  it('sair da tela com o envio em voo cancela a requisição: a resposta não navega de volta (I4)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/nova');
    preencherValido(el);
    enviar(el);
    const req = http.expectOne({ method: 'POST', url: '/api/admin/empresas' });

    await harness.navigateByUrl('/sistema/admin/empresas/e9');

    expect(req.cancelled).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/sistema/admin/empresas/e9');
  });

  it('trocar :empresaId na edição recarrega os dados da outra empresa (I3)', async () => {
    const { harness, http, el } = await montar(rotas, '/sistema/admin/empresas/e1/editar');
    http.expectOne('/api/admin/empresas/e1').flush({ empresa: EMPRESA });
    await harness.fixture.whenStable();

    await harness.navigateByUrl('/sistema/admin/empresas/e2/editar');
    http
      .expectOne('/api/admin/empresas/e2')
      .flush({ empresa: { ...EMPRESA, id: 'e2', nomeFantasia: 'Beta Saúde' } });
    await harness.fixture.whenStable();

    expect(texto(el.querySelector('h1'))).toBe('Editar Beta Saúde');
    expect(campo(el, 'Nome fantasia').value).toBe('Beta Saúde');
    enviar(el);
    http.expectOne({ method: 'PATCH', url: '/api/admin/empresas/e2' });
  });

  it('o link Cancelar volta sem salvar', async () => {
    const { el } = await montar(rotas, '/sistema/admin/empresas/nova');

    expect(porTexto(el, 'a', 'Cancelar').getAttribute('href')).toBe('/sistema/admin/empresas');
  });
});
