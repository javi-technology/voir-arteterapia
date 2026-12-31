import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Issue #12: os ativos da marca servidos pelo site são os SVG oficiais, sem alteração.
 * Origem e regras de uso: web/MARCA.md.
 */
const pastaMarca = resolve(__dirname, 'assets/marca');
const ler = (arquivo: string) => readFileSync(join(pastaMarca, arquivo));
const sha256 = (dados: Buffer) => createHash('sha256').update(dados).digest('hex');

/** Código de produção do app e o CSS global, sem os testes. */
function fontes(): string {
  const raiz = resolve(__dirname, 'app');
  return [
    ...readdirSync(raiz, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(ts|html|css)$/.test(f) && !f.endsWith('.spec.ts'))
      .map((f) => readFileSync(join(raiz, f), 'utf8')),
    readFileSync(resolve(__dirname, 'styles/styles.css'), 'utf8'),
  ].join('\n');
}

/** Largura e altura do cabeçalho IHDR de um PNG. */
const dimensoesPng = (png: Buffer) => ({
  largura: png.readUInt32BE(16),
  altura: png.readUInt32BE(20),
});

const atributo = (svg: string, nome: string) =>
  new RegExp(`<svg\\b[^>]*\\s${nome}="([^"]*)"`).exec(svg)?.[1];

describe('ativos da marca (SVG oficiais)', () => {
  it('serve a espiral oficial logo-voir.svg byte a byte (sha256 do arquivo enviado pelo Vinicius)', () => {
    const svg = ler('logo-voir.svg');

    expect(sha256(svg)).toBe('bf44682e4850f534f0ae58e5211124793a8d9e7da19a008f41ad7c7aeacfc5e0');
    expect(atributo(svg.toString('utf8'), 'viewBox')).toBe('0 0 328.93 296.28');
    expect(atributo(svg.toString('utf8'), 'width')).toBeUndefined();
    expect(atributo(svg.toString('utf8'), 'height')).toBeUndefined();
  });

  it('serve a variante preta logo-voir-preto.svg idêntica à oficial exceto pelo fill (#000000)', () => {
    const oficial = ler('logo-voir.svg').toString('utf8');
    const preta = ler('logo-voir-preto.svg').toString('utf8');
    const caminhos = (svg: string) => [...svg.matchAll(/\sd="([^"]*)"/g)].map((m) => m[1]);
    const fills = (svg: string) =>
      [...svg.matchAll(/fill\s*:\s*([^;]+);|fill="([^"]*)"/g)].map((m) => m[1] ?? m[2]);

    expect(atributo(preta, 'viewBox')).toBe(atributo(oficial, 'viewBox'));
    expect(atributo(preta, 'width')).toBe(atributo(oficial, 'width'));
    expect(atributo(preta, 'height')).toBe(atributo(oficial, 'height'));
    expect(caminhos(preta)).toEqual(caminhos(oficial));
    expect(caminhos(preta).length).toBe(31);
    expect(fills(oficial)).toEqual(['#eee5dd']);
    expect(fills(preta)).toEqual(['#000000']);
    // Trocando o fill de volta, o arquivo volta a ser o oficial byte a byte: nada mais difere.
    expect(preta.replace('fill: #000000;', 'fill: #eee5dd;')).toBe(oficial);
  });

  it('não serve mais a espiral placeholder', () => {
    expect(existsSync(join(pastaMarca, 'espiral-placeholder.svg'))).toBe(false);
    expect(fontes()).not.toContain('espiral-placeholder');
  });

  it('serve as figuras recortadas do PNG de referência (463 x 446, RGBA) no lugar do placeholder', () => {
    const png = ler('figuras-referencia.png');

    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    // Saída de scripts/extrair-figuras.mjs (reproduzível byte a byte a partir da referência).
    expect(sha256(png)).toBe('f22191f5e4dc2ff0bdb3e49bb637cfb6ff3ba4c897dd899671a6270a6b15478c');
    expect(dimensoesPng(png)).toEqual({ largura: 463, altura: 446 });
    expect(png[25]).toBe(6); // tipo de cor RGBA: o fundo branco virou transparente
    expect(existsSync(join(pastaMarca, 'figuras-placeholder.svg'))).toBe(false);
    expect(fontes()).not.toContain('figuras-placeholder');
  });

  it('não deforma nem recorta a marca por CSS (sem mask com arquivo da marca, preserveAspectRatio none ou escala não uniforme)', () => {
    const codigo = fontes();
    const svgs = readdirSync(pastaMarca)
      .filter((f) => f.endsWith('.svg'))
      .map((f) => ler(f).toString('utf8'))
      .join('\n');

    const usos = [
      ...codigo.matchAll(/<(?:app-espiral|app-figuras|img\b[^>]*\/marca\/)[^>]*>/g),
    ].map((m) => m[0]);

    expect(codigo).not.toMatch(/\bmask(?:-image)?\s*:[^;]*\/marca\//);
    expect(svgs).not.toMatch(/preserveAspectRatio="none"/);
    expect(usos.length).toBeGreaterThanOrEqual(7);
    expect(
      usos.filter((tag) =>
        /\b(?:-?scale-|rounded|overflow-|clip-|mask-|aspect-|size-|h-\[|object-cover|object-fill)/.test(
          tag,
        ),
      ),
    ).toEqual([]);
  });

  it('usa a espiral e as figuras como <img> com largura e altura na proporção do arquivo', () => {
    const codigo = fontes();
    const imgs = [...codigo.matchAll(/<img\b[^>]*src="\/marca\/([^"]+)"[^>]*>/g)];
    const proporcao = (arquivo: string) => {
      if (arquivo.endsWith('.png')) {
        const { largura, altura } = dimensoesPng(ler(arquivo));
        return largura / altura;
      }
      const [, , w = 0, h = 1] = (atributo(ler(arquivo).toString('utf8'), 'viewBox') ?? '')
        .split(/\s+/)
        .map(Number);
      return w / h;
    };

    expect(imgs.map((m) => m[1]).sort()).toEqual([
      'figuras-referencia.png',
      'logo-voir-preto.svg',
      'logo-voir.svg',
    ]);
    for (const [img, arquivo = ''] of imgs) {
      const w = Number(/\swidth="([\d.]+)"/.exec(img)?.[1]);
      const h = Number(/\sheight="([\d.]+)"/.exec(img)?.[1]);

      expect(Math.abs(w / h / proporcao(arquivo) - 1)).toBeLessThanOrEqual(0.01);
      expect(img).toMatch(/\bh-auto\b/);
    }
  });
});
