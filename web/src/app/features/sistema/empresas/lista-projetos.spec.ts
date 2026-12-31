import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Projeto } from './empresas.api';
import { ListaProjetos } from './lista-projetos';
import { nomeAcessivel, PROJETO, texto } from './testes';

@Component({
  imports: [ListaProjetos],
  template: `<app-lista-projetos [projetos]="projetos()" base="/x" textoVazio="Vazio." />`,
})
class Hospede {
  readonly projetos = signal<Projeto[]>([]);
}

async function abrir(projetos: Projeto[]) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(Hospede);
  fixture.componentInstance.projetos.set(projetos);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('ListaProjetos', () => {
  it('a situação entra no nome acessível do link do cartão (3f)', async () => {
    const el = await abrir([
      { ...PROJETO, nome: 'Clima e bem-estar 2027', situacao: 'em-coleta' },
      { ...PROJETO, id: 'p2', nome: 'Futuro', situacao: 'agendado' },
      { ...PROJETO, id: 'p3', nome: 'Antigo', situacao: 'encerrado', motivoEncerramento: 'prazo' },
    ]);

    expect([...el.querySelectorAll('li a')].map(nomeAcessivel)).toEqual([
      'Clima e bem-estar 2027, em coleta',
      'Futuro, agendado',
      'Antigo, encerrado',
    ]);
  });

  it('empresa encerrada: cartão mostra "Pausado" e "Coleta pausada: empresa encerrada", também no nome acessível', async () => {
    const el = await abrir([{ ...PROJETO, nome: 'Clima e bem-estar 2027', situacao: 'pausado' }]);

    expect(nomeAcessivel(el.querySelector('li a'))).toBe(
      'Clima e bem-estar 2027, coleta pausada: empresa encerrada',
    );
    expect(texto(el.querySelector('[data-situacao]'))).toContain('Pausado');
    expect(texto(el.querySelector('li'))).toContain('Coleta pausada: empresa encerrada');
  });

  it('a etiqueta de situação fica abaixo do título e o encerrado diz o motivo (5)', async () => {
    const el = await abrir([
      { ...PROJETO, situacao: 'encerrado', motivoEncerramento: 'prazo', status: 'ativo' },
    ]);

    const item = el.querySelector('li');
    const filhos = [...(item?.children ?? [])];
    const iTitulo = filhos.findIndex((f) => f.querySelector('a') ?? f.tagName === 'A');
    const iSelo = filhos.findIndex(
      (f) => f.hasAttribute('data-situacao') || !!f.querySelector('[data-situacao]'),
    );
    expect(iTitulo).toBeGreaterThanOrEqual(0);
    expect(iSelo).toBeGreaterThan(iTitulo);
    expect(texto(item)).toContain('Coleta terminou em 31/03/2027');
  });

  it('sem projetos mostra o texto vazio', async () => {
    const el = await abrir([]);

    expect(texto(el)).toBe('Vazio.');
  });
});
