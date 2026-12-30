import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const html = readFileSync(resolve(__dirname, 'index.html'), 'utf8');

describe('index.html', () => {
  it('declara o idioma pt-BR', () => {
    expect(html).toContain('<html lang="pt-BR">');
  });

  it('tem título e viewport responsivo', () => {
    expect(html).toContain('<title>Voir Arteterapia</title>');
    expect(html).toContain('name="viewport" content="width=device-width, initial-scale=1"');
  });

  it('descreve o site institucional (não mais em construção)', () => {
    const descricao = /name="description" content="([^"]+)"/.exec(html)?.[1] ?? '';

    expect(descricao).toContain('Arteterapia');
    expect(descricao).not.toContain('em construção');
  });

  it('pré-carrega só os woff2 latinos da Nunito Sans 300 e 400, para evitar salto de layout', () => {
    const preloads = html.match(/<link[^>]*rel="preload"[^>]*>/g) ?? [];
    const hrefs = preloads.map((l) => /href="([^"]+)"/.exec(l)?.[1]);

    expect(hrefs).toEqual([
      '/fontes/nunito-sans/nunito-sans-latin-300-normal.woff2',
      '/fontes/nunito-sans/nunito-sans-latin-400-normal.woff2',
    ]);
    preloads.forEach((link) => {
      expect(link).toContain('as="font"');
      expect(link).toContain('type="font/woff2"');
      expect(link).toMatch(/\scrossorigin(?:\s|\/|>|=)/);
    });
  });
});
