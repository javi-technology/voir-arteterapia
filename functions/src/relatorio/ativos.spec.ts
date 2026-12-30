import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { caminhoAtivo } from './ativos';

const web = (relativo: string) =>
  readFileSync(fileURLToPath(new URL(`../../../web/public/${relativo}`, import.meta.url)));

describe('ativos do PDF', () => {
  it.each([
    'marca/logo-voir.svg',
    'fontes/nunito-sans/nunito-sans-latin-300-normal.woff2',
    'fontes/nunito-sans/nunito-sans-latin-400-normal.woff2',
    'fontes/nunito-sans/nunito-sans-latin-700-normal.woff2',
    'fontes/nunito-sans/OFL.txt',
  ])('%s é cópia byte a byte do arquivo oficial do site', (relativo) => {
    expect(readFileSync(caminhoAtivo(relativo)).equals(web(relativo))).toBe(true);
  });
});
