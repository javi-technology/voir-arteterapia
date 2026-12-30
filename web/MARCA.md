# Ativos da marca (web/public/marca)

Regra do Vinicius (issue #12): os ativos da marca são SVG oficiais e **não se altera largura,
altura, viewBox nem geometria**. O encaixe é feito só com escala uniforme via CSS (define-se a
largura e a altura fica `auto`, ou `object-fit: contain`). Nada de `preserveAspectRatio="none"`,
escala não uniforme, `border-radius`, `clip-path`, `mask` ou `overflow` que corte a forma.

| Arquivo                   | Origem                                                                                                                                                        | Uso                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `logo-voir.svg`           | Cópia byte a byte de `logo-voir.svg` enviado pelo Vinicius (sha256 `bf44682e…c5e0`, viewBox `0 0 328.93 296.28`, creme `#eee5dd`). Sem recorte nem conversão. | Espiral da marca: logo do cabeçalho e do rodapé (com o texto HTML "Voir arteterapia"), herói, rodapé e cartão "Atendimento individual". |
| `figuras-placeholder.svg` | PLACEHOLDER (viewBox `0 0 200 200`). O SVG oficial das figuras com olhos ainda não foi enviado.                                                               | Figuras do herói e do cartão "Para pessoas".                                                                                            |

- `identidade-visual-voir.svg` (espiral + texto em paths de fonte serifada + fundo branco opaco)
  **não** é usado: não bate com o print de referência (texto em Avenir) e poria uma caixa branca
  no cabeçalho verde.
- Para trocar as figuras pelo oficial: substitua `figuras-placeholder.svg` (ou aponte o `src` em
  `src/app/site/figuras.ts` para o novo arquivo) e ajuste `width`/`height` da `<img>` para a
  proporção do viewBox oficial. Os testes `src/marca.spec.ts` e `e2e/marca.e2e.ts` conferem a
  proporção.
- A cor não é trocada (nada de recolorir por CSS). A opacidade de 16% da espiral decorativa do
  herói e do rodapé não muda forma, proporção nem arquivo.

Testes: `npm test -w web` (unitários + Playwright em 320, 360, 768 e 1440 px).
