import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Pasta functions/assets (logo oficial e fontes do PDF), achada a partir deste módulo tanto no
 * código-fonte (src/relatorio) quanto no bundle publicado (lib/index.js).
 */
let pastaMemorizada: string | undefined;

function pastaAtivos(): string {
  pastaMemorizada ??= procurarPastaAtivos();
  return pastaMemorizada;
}

function procurarPastaAtivos(): string {
  let pasta = dirname(fileURLToPath(import.meta.url));
  for (let nivel = 0; nivel < 4; nivel++) {
    const candidata = join(pasta, 'assets');
    if (existsSync(join(candidata, 'marca'))) return candidata;
    pasta = dirname(pasta);
  }
  throw new Error('Pasta assets das functions não encontrada');
}

export function caminhoAtivo(relativo: string): string {
  return join(pastaAtivos(), relativo);
}
