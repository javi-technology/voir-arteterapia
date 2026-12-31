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

  it.each([
    [
      'carinha-1.svg',
      '0 0 89.47 87.39',
      '0be3f25b750b448e11d078065456110e17b9d2e3cf45cf315b33f8ec2fc690ff',
    ],
    [
      'carinha-2.svg',
      '0 0 88.55 84.53',
      '33c1689fcf953619a136a3a8fdbedb1c3a7eafba69940fd01ec9ff13e3b1c471',
    ],
    [
      'carinha-3.svg',
      '0 0 87.55 85.11',
      '8d985de2f0ff9998c5ffa52bd67d4ff9cda4c1ae0a8f14b850fd17add5a84a8d',
    ],
    [
      'carinha-4.svg',
      '0 0 87.52 89.26',
      '8d9e7c73d3fe5f12b3b66296292dd609627028ace299d314fdc3c3f5efba130d',
    ],
  ])(
    'serve %s como enviado pelo Vinicius na issue #30, sem alteração',
    (arquivo, viewBox, hash) => {
      const svg = ler(arquivo);

      expect(sha256(svg)).toBe(hash);
      expect(atributo(svg.toString('utf8'), 'viewBox')).toBe(viewBox);
    },
  );

  it('não serve mais o PNG recortado das figuras nem o placeholder', () => {
    ['figuras-referencia.png', 'figuras-placeholder.svg'].forEach((arquivo) => {
      expect(existsSync(join(pastaMarca, arquivo))).toBe(false);
      expect(fontes()).not.toContain(arquivo);
    });
  });

  it('não guarda SVG duplicado: cada arquivo de src/assets tem conteúdo próprio', () => {
    const raiz = resolve(__dirname, 'assets');
    const hashes = readdirSync(raiz, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.svg'))
      .map((f) => sha256(readFileSync(join(raiz, f))));

    expect(hashes.length).toBeGreaterThan(0);
    expect(new Set(hashes).size).toBe(hashes.length);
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
      const [, , w = 0, h = 1] = (atributo(ler(arquivo).toString('utf8'), 'viewBox') ?? '')
        .split(/\s+/)
        .map(Number);
      return w / h;
    };

    expect(imgs.map((m) => m[1]).sort()).toEqual([
      'carinha-1.svg',
      'carinha-2.svg',
      'carinha-3.svg',
      'carinha-4.svg',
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
