// Issue #12: extrai as 4 figuras com olhos do PNG de referência do Vinicius, enquanto não existe
// o SVG oficial. Recorte exato (sem redimensionar, redesenhar nem alterar pixels das figuras);
// só o branco do fundo, conectado às bordas do recorte (flood fill), vira transparente. Os olhos
// brancos ficam dentro das figuras e não são alcançados pelo preenchimento.
//
// Uso (a referência fica fora do repositório):
//   node scripts/extrair-figuras.mjs \
//     $HOME/orca/voir-arteterapia-referencias/correcao-frontend-referencia-figuras-e-logo.png \
//     web/src/assets/marca/figuras-referencia.png
import { readFileSync, writeFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { PNG } from 'pngjs';

// Caixa das figuras no PNG de 2254 x 1284: x 1715..2153, y 759..1180 (pixels não brancos),
// mais 12 px de margem de cada lado para não cortar nenhuma figura.
const RECORTE = { x: 1703, y: 747, largura: 463, altura: 446 };
// Fundo: pixel com todos os canais >= 250 (branco puro do slide). O creme das figuras é ~#eee5dd.
const LIMIAR_BRANCO = 250;

const [origem, destino] = process.argv.slice(2);
if (!origem || !destino) {
  console.error('uso: node scripts/extrair-figuras.mjs <referencia.png> <saida.png>');
  process.exit(1);
}

const fonte = PNG.sync.read(readFileSync(origem));
if (fonte.width !== 2254 || fonte.height !== 1284) {
  throw new Error(`PNG de referência inesperado: ${fonte.width}x${fonte.height}`);
}

const { x: x0, y: y0, largura: L, altura: A } = RECORTE;
const saida = new PNG({ width: L, height: A });
for (let y = 0; y < A; y++) {
  const inicio = ((y0 + y) * fonte.width + x0) * 4;
  fonte.data.copy(saida.data, y * L * 4, inicio, inicio + L * 4);
}

const branco = (i) =>
  saida.data[i] >= LIMIAR_BRANCO &&
  saida.data[i + 1] >= LIMIAR_BRANCO &&
  saida.data[i + 2] >= LIMIAR_BRANCO;

// Flood fill (4 vizinhos) a partir de todos os pixels brancos da borda do recorte.
const visitado = new Uint8Array(L * A);
const pilha = [];
for (let x = 0; x < L; x++) pilha.push(x, (A - 1) * L + x);
for (let y = 0; y < A; y++) pilha.push(y * L, y * L + L - 1);
while (pilha.length) {
  const p = pilha.pop();
  if (visitado[p] || !branco(p * 4)) continue;
  visitado[p] = 1;
  saida.data[p * 4 + 3] = 0;
  const x = p % L;
  if (x > 0) pilha.push(p - 1);
  if (x < L - 1) pilha.push(p + 1);
  if (p >= L) pilha.push(p - L);
  if (p < L * (A - 1)) pilha.push(p + L);
}

writeFileSync(destino, PNG.sync.write(saida, { colorType: 6 }));
console.log(`figuras: ${String(L)}x${String(A)} gravado em ${destino}`);
