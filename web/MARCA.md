# Ativos da marca (web/src/assets/marca)

Regra do Vinicius (issue #12): os ativos da marca são SVG oficiais e **não se altera largura,
altura, viewBox nem geometria**. O encaixe é feito só com escala uniforme via CSS (define-se a
largura e a altura fica `auto`, ou `object-fit: contain`). Nada de `preserveAspectRatio="none"`,
escala não uniforme, `border-radius`, `clip-path`, `mask` ou `overflow` que corte a forma.

| Arquivo                           | Origem                                                                                                                                                        | Uso                                                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `logo-voir.svg`                   | Cópia byte a byte de `logo-voir.svg` enviado pelo Vinicius (sha256 `bf44682e…c5e0`, viewBox `0 0 328.93 296.28`, creme `#eee5dd`). Sem recorte nem conversão. | Espiral da marca: logo do cabeçalho e do rodapé (com o texto HTML "Voir arteterapia"), herói, rodapé e cartão "Atendimento individual". |
| `carinha-1.svg` a `carinha-4.svg` | Os quatro SVGs enviados pelo Vinicius na issue #30, sem alteração de conteúdo (sha256 conferido em `src/marca.spec.ts`).                                      | Figuras do herói e do cartão "Para pessoas", juntas em `app-figuras`.                                                                   |

- `identidade-visual-voir.svg` (espiral + texto em paths de fonte serifada + fundo branco opaco)
  **não** é usado: não bate com o print de referência (texto em Avenir) e poria uma caixa branca
  no cabeçalho verde.
- `src/app/shared/figuras.ts` monta as quatro carinhas no arranjo original (caixa de 463 x 446: 2 e 1
  em cima, 3 e 4 embaixo), cada uma em porcentagem da caixa. Quem usa define só a largura. Os olhos
  são os dos SVGs; a carinha 2 fica na orientação do arquivo, com os olhos horizontais.
- Tamanho mínimo da espiral: os raios são finos e falham quando ela é pequena. A logo usa 52 px no
  site e 44 px no sistema e na coleta; não use menos que isso.
- `logo-voir-preto.svg`: cópia do `logo-voir.svg` oficial com só o fill trocado para `#000000`
  (`sed 's/fill: #eee5dd;/fill: #000000;/' logo-voir.svg > logo-voir-preto.svg`); paths, viewBox e
  dimensões idênticos (testado em `src/marca.spec.ts`). Liberada pelo Vinicius para fundo claro;
  usada só no cartão "Atendimento individual". Cabeçalho, rodapé e herói usam o creme oficial. Os testes `src/marca.spec.ts` e `e2e/marca.e2e.ts` conferem a
  proporção.
- Todo `.svg` do site fica em `src/assets`, sem duplicatas. A cópia em `functions/assets` serve só ao PDF.
- A cor não é trocada (nada de recolorir por CSS). A opacidade de 16% da espiral decorativa do
  herói e do rodapé não muda forma, proporção nem arquivo.

Testes: `npm test -w web` (unitários + Playwright em 320, 360, 768 e 1440 px).
