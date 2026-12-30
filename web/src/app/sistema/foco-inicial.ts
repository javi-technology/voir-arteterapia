import { type AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/** Foca o elemento assim que ele aparece (ex.: botão Cancelar ao abrir um diálogo). */
@Directive({ selector: '[appFocoInicial]' })
export class FocoInicial implements AfterViewInit {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.elemento.nativeElement.focus();
  }
}

/** Foca o primeiro campo inválido do formulário (marcado com aria-invalid="true"). */
export function focarPrimeiroInvalido(
  raiz: HTMLElement,
  ids: readonly string[],
  invalidos: readonly boolean[],
): void {
  const indice = invalidos.findIndex(Boolean);
  const id = indice >= 0 ? ids[indice] : undefined;
  if (id) raiz.querySelector<HTMLElement>(`#${id}`)?.focus();
}
