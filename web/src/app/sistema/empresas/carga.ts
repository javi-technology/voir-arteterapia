import { DestroyRef, inject, signal } from '@angular/core';
import type { Observable, Subscription } from 'rxjs';
import { mensagemDeErro } from './formatos';

export type EstadoCarga<T> =
  { tipo: 'carregando' } | { tipo: 'ok'; valor: T } | { tipo: 'erro'; mensagem: string };

/**
 * Estado de uma leitura da `api` em signal (carregando, ok, erro), com "tentar de novo".
 * Crie no contexto de injeção do componente: a assinatura é cancelada ao destruí-lo.
 */
export class Carga<T> {
  readonly estado = signal<EstadoCarga<T>>({ tipo: 'carregando' });
  private assinatura: Subscription | undefined;

  constructor(
    private readonly fonte: () => Observable<T>,
    private readonly aoCarregar: (valor: T) => void = () => undefined,
  ) {
    inject(DestroyRef).onDestroy(() => this.assinatura?.unsubscribe());
  }

  carregar(): void {
    this.assinatura?.unsubscribe();
    this.estado.set({ tipo: 'carregando' });
    this.assinatura = this.fonte().subscribe({
      next: (valor) => {
        this.aoCarregar(valor);
        this.estado.set({ tipo: 'ok', valor });
      },
      error: (erro: unknown) => {
        this.estado.set({ tipo: 'erro', mensagem: mensagemDeErro(erro) });
      },
    });
  }

  /** Atualiza o valor já carregado (ex.: depois de uma alteração bem-sucedida). */
  definir(valor: T): void {
    this.estado.set({ tipo: 'ok', valor });
  }
}
