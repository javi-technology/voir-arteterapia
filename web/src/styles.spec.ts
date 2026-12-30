import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');
const template = readFileSync(resolve(__dirname, 'app/app.ts'), 'utf8');

// Página provisória: nada de tema ou cor de marca que possa virar token (vem em outra issue).
const NEUTRAL = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const PALETTE =
  /(?:--color-|(?:bg|text|border|outline|ring|fill|stroke|from|to|via|decoration|accent)-)([a-z]+)-\d{2,3}/g;

function colorFamilies(source: string): string[] {
  return [...source.matchAll(PALETTE)].map((m) => m[1] ?? '');
}

describe('estilos da página provisória', () => {
  it('não define tema nem propriedades customizadas', () => {
    expect(css).not.toContain('@theme');
    expect(css).not.toMatch(/^\s*--[\w-]+\s*:/m);
  });

  it('usa só cores neutras do Tailwind no CSS global e no template', () => {
    const nonNeutral = colorFamilies(css + template).filter((f) => !NEUTRAL.includes(f));

    expect(nonNeutral).toEqual([]);
  });
});
