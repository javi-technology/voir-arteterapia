import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Quatro figuras com olhos, decorativas. Por enquanto, recorte do PNG de referência do Vinicius
 * (src/assets/marca/figuras-referencia.png, 463 x 446, gerado por scripts/extrair-figuras.mjs); o SVG
 * oficial está pendente. Para trocar: substitua o arquivo e ajuste width/height abaixo para a
 * proporção do novo. Encaixe só por escala uniforme (largura definida, altura auto), sem corte.
 */
@Component({
  selector: 'app-figuras',
  template: `<img
    class="block h-auto w-full"
    src="/marca/figuras-referencia.png"
    alt=""
    width="463"
    height="446"
  />`,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Figuras {}
