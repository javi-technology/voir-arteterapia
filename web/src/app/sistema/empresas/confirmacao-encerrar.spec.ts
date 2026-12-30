import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ConfirmacaoEncerrar } from './confirmacao-encerrar';
import { nomeDoGrupo, porTexto, texto } from './testes';

@Component({
  imports: [ConfirmacaoEncerrar],
  template: `<app-confirmacao-encerrar
    pergunta="Encerrar Clima? A coleta deixa de aceitar respostas."
    [ocupado]="ocupado()"
    (confirmar)="confirmou = true"
    (cancelar)="cancelou = true"
  />`,
})
class Hospede {
  readonly ocupado = signal(false);
  confirmou = false;
  cancelou = false;
}

async function abrir() {
  const fixture = TestBed.createComponent(Hospede);
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  await fixture.whenStable();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('ConfirmacaoEncerrar', () => {
  it('é um role=group com nome acessível igual à pergunta (3b)', async () => {
    const { el } = await abrir();

    const grupo = el.querySelector('[role="group"]');
    expect(grupo).not.toBeNull();
    expect(nomeDoGrupo(grupo)).toBe('Encerrar Clima? A coleta deixa de aceitar respostas.');
  });

  it('ao abrir, o foco vai para Cancelar (3a)', async () => {
    const { el } = await abrir();

    expect(document.activeElement).toBe(porTexto(el, 'button', 'Cancelar'));
  });

  it('emite confirmar e cancelar; ocupado desabilita o Confirmar', async () => {
    const { fixture, el } = await abrir();

    porTexto(el, 'button', 'Confirmar encerramento').click();
    porTexto(el, 'button', 'Cancelar').click();
    expect(fixture.componentInstance.confirmou).toBe(true);
    expect(fixture.componentInstance.cancelou).toBe(true);

    fixture.componentInstance.ocupado.set(true);
    await fixture.whenStable();
    expect((porTexto(el, 'button', 'Confirmar encerramento') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(texto(el)).toContain('Encerrar Clima?');
  });

  it('Escape fecha a confirmação quando não está ocupada (I5)', async () => {
    const { fixture, el } = await abrir();
    const tecla = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

    porTexto(el, 'button', 'Cancelar').dispatchEvent(tecla);

    expect(fixture.componentInstance.cancelou).toBe(true);
    expect(tecla.defaultPrevented).toBe(true);
  });

  it('ocupada: Cancelar e Confirmar ficam desabilitados e Escape não fecha (I4, I5)', async () => {
    const { fixture, el } = await abrir();
    fixture.componentInstance.ocupado.set(true);
    await fixture.whenStable();

    expect((porTexto(el, 'button', 'Cancelar') as HTMLButtonElement).disabled).toBe(true);
    expect((porTexto(el, 'button', 'Confirmar encerramento') as HTMLButtonElement).disabled).toBe(
      true,
    );
    el.querySelector('[role="group"]')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(fixture.componentInstance.cancelou).toBe(false);
  });
});
