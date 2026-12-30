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
});
