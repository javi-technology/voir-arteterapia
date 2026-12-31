# Ativos do PDF do relatório (issue #5)

- `marca/logo-voir.svg`: cópia byte a byte de `web/src/assets/marca/logo-voir.svg` (espiral oficial).
  O PDF desenha os paths com escala uniforme, sem mudar proporção nem geometria.
- `fontes/nunito-sans/*.ttf`: Nunito Sans (SIL Open Font License 1.1, `OFL.txt`), os mesmos
  arquivos de `web/src/assets/fontes/nunito-sans/*.woff2` só descompactados para TTF, porque o
  subconjunto de fontes do pdfkit não aceita WOFF2. Gerados com
  `node node_modules/wawoff2/bin/woff2_decompress.js <entrada.woff2> <saida.ttf>` (wawoff2 2.x,
  instalado fora do repositório). Quando a licença da Avenir sair, troque aqui também.

Os testes em `src/relatorio/ativos.spec.ts` conferem que logo e licença são idênticas às do site.
