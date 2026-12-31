import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { caminhoAtivo } from './ativos';

const web = (relativo: string) =>
  readFileSync(fileURLToPath(new URL(`../../../web/src/assets/${relativo}`, import.meta.url)));

describe('ativos do PDF', () => {
  it.each(['marca/logo-voir.svg', 'fontes/nunito-sans/OFL.txt'])(
    '%s é cópia byte a byte do arquivo oficial do site',
    (relativo) => {
      expect(readFileSync(caminhoAtivo(relativo)).equals(web(relativo))).toBe(true);
    },
  );

  it.each([300, 400, 700])(
    'Nunito Sans %i em TTF (o subconjunto do pdfkit não aceita WOFF2) está disponível',
    (peso) => {
      const ttf = readFileSync(
        caminhoAtivo(`fontes/nunito-sans/nunito-sans-latin-${String(peso)}-normal.ttf`),
      );
      // Assinatura sfnt de TrueType (0x00010000).
      expect(ttf.readUInt32BE(0)).toBe(0x00010000);
    },
  );
});
