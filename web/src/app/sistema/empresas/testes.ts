import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Empresa, Projeto } from './empresas.api';

/** Utilitários só para os testes das telas de empresas e projetos. */
export const EMPRESA: Empresa = {
  id: 'e1',
  nomeFantasia: 'Alfa Cuidados',
  razaoSocial: 'Alfa Cuidados Ltda',
  cnpj: '11222333000181',
  contatoNome: 'Ana Lima',
  contatoEmail: 'ana@alfa.com',
  ativa: true,
  criadaEm: '2027-01-15T12:00:00.000Z',
};

export const PROJETO: Projeto = {
  id: 'p1',
  empresaId: 'e1',
  nome: 'Clima 2027',
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
  status: 'ativo',
  criadoEm: '2027-01-16T12:00:00.000Z',
  situacao: 'agendado',
  motivoEncerramento: null,
  empresaAtiva: true,
};

/** Abre `url`; `estado` simula o `state` da navegação (ex.: aviso de "Empresa criada."). */
export async function montar(rotas: Routes, url: string, estado?: Record<string, unknown>) {
  TestBed.configureTestingModule({
    providers: [provideRouter(rotas), provideHttpClient(), provideHttpClientTesting()],
  });
  const harness = await RouterTestingHarness.create();
  if (estado) {
    await TestBed.inject(Router).navigateByUrl(url, { state: estado });
    await harness.fixture.whenStable();
  } else {
    await harness.navigateByUrl(url);
  }
  const http = TestBed.inject(HttpTestingController);
  const el = harness.routeNativeElement as HTMLElement;
  return { harness, http, el };
}

export function texto(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function porTexto(el: ParentNode, seletor: string, t: string): HTMLElement {
  const achado = [...el.querySelectorAll<HTMLElement>(seletor)].find(
    (e) => texto(e) === t || e.getAttribute('aria-label') === t,
  );
  if (!achado) throw new Error(`não achei ${seletor} com o texto "${t}"`);
  return achado;
}

/** Preenche um campo pelo rótulo visível. */
export function preencher(el: HTMLElement, rotulo: string, valor: string): void {
  const label = [...el.querySelectorAll('label')].find((l) => texto(l).startsWith(rotulo));
  const id = label?.getAttribute('for');
  const campo = id ? el.querySelector<HTMLInputElement>(`#${id}`) : null;
  if (!campo) throw new Error(`campo "${rotulo}" sem rótulo associado`);
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

export function campo(el: HTMLElement, rotulo: string): HTMLInputElement {
  const label = [...el.querySelectorAll('label')].find((l) => texto(l).startsWith(rotulo));
  const c = el.querySelector<HTMLInputElement>(`#${label?.getAttribute('for') ?? '_'}`);
  if (!c) throw new Error(`campo "${rotulo}" sem rótulo associado`);
  return c;
}

/** Pares termo → descrição do primeiro `dl`. */
export function paresDl(el: HTMLElement): Record<string, string> {
  return Object.fromEntries(
    [...el.querySelectorAll('dl dt')].map((dt) => [texto(dt), texto(dt.nextElementSibling)]),
  );
}

/** Nome acessível simples: aria-label ou texto (inclui o texto só para leitor de tela). */
export function nomeAcessivel(el: Element | null | undefined): string {
  return el?.getAttribute('aria-label') ?? texto(el);
}

/** Nome do grupo via aria-labelledby. */
export function nomeDoGrupo(grupo: Element | null): string {
  const id = grupo?.getAttribute('aria-labelledby');
  return id ? texto(document.getElementById(id)) : (grupo?.getAttribute('aria-label') ?? '');
}

/** Texto que o leitor de tela lê (ignora elementos aria-hidden, como ícones). */
export function textoAcessivel(el: Element | null | undefined): string {
  if (!el) return '';
  const copia = el.cloneNode(true) as Element;
  copia.querySelectorAll('[aria-hidden="true"]').forEach((e) => {
    e.remove();
  });
  return texto(copia);
}
