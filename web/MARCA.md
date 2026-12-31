# Ativos da marca (web/src/assets/marca)

Regra do Vinicius (issue #12): os ativos da marca são SVG oficiais e **não se altera largura,
altura, viewBox nem geometria**. O encaixe é feito só com escala uniforme via CSS (define-se a
largura e a altura fica `auto`, ou `object-fit: contain`). Nada de `preserveAspectRatio="none"`,
escala não uniforme, `border-radius`, `clip-path`, `mask` ou `overflow` que corte a forma.

| Arquivo                  | Origem                                                                                                                                                                                                                                                                                                                                                                                               | Uso                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `logo-voir.svg`          | Cópia byte a byte de `logo-voir.svg` enviado pelo Vinicius (sha256 `bf44682e…c5e0`, viewBox `0 0 328.93 296.28`, creme `#eee5dd`). Sem recorte nem conversão.                                                                                                                                                                                                                                        | Espiral da marca: logo do cabeçalho e do rodapé (com o texto HTML "Voir arteterapia"), herói, rodapé e cartão "Atendimento individual". |
| `figuras-referencia.png` | Recorte exato (463 x 446, sem redimensionar) do PNG de referência `correcao-frontend-referencia-figuras-e-logo.png` (x 1703, y 747), com só o branco do fundo ligado às bordas tornado transparente. Gerado por `node scripts/extrair-figuras.mjs <referencia.png> web/src/assets/marca/figuras-referencia.png`. **Não é o SVG oficial** (pendente; decisão do Vinicius de usar o PNG por enquanto). | Figuras do herói e do cartão "Para pessoas".                                                                                            |

- `identidade-visual-voir.svg` (espiral + texto em paths de fonte serifada + fundo branco opaco)
  **não** é usado: não bate com o print de referência (texto em Avenir) e poria uma caixa branca
  no cabeçalho verde.
- Para trocar as figuras pelo SVG oficial: adicione o arquivo, aponte o `src` em
  `src/app/site/compartilhados/figuras.ts` para ele e ajuste `width`/`height` da `<img>` para a proporção do
  viewBox oficial. O recorte tem 463 px de largura; o maior uso exibe 150 px (3x, suficiente
  para telas retina).
- `logo-voir-preto.svg`: cópia do `logo-voir.svg` oficial com só o fill trocado para `#000000`
  (`sed 's/fill: #eee5dd;/fill: #000000;/' logo-voir.svg > logo-voir-preto.svg`); paths, viewBox e
  dimensões idênticos (testado em `src/marca.spec.ts`). Liberada pelo Vinicius para fundo claro;
  usada só no cartão "Atendimento individual". Cabeçalho, rodapé e herói usam o creme oficial. Os testes `src/marca.spec.ts` e `e2e/marca.e2e.ts` conferem a
  proporção.
- A cor não é trocada (nada de recolorir por CSS). A opacidade de 16% da espiral decorativa do
  herói e do rodapé não muda forma, proporção nem arquivo.

Testes: `npm test -w web` (unitários + Playwright em 320, 360, 768 e 1440 px).
