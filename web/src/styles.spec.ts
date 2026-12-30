import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const css = readFileSync(resolve(__dirname, 'styles.css'), 'utf8');
const cssSemComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Código de produção do app (componentes e templates), sem os testes. */
function fontesDoApp(): string {
  const raiz = resolve(__dirname, 'app');
  return readdirSync(raiz, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|html|css)$/.test(f) && !f.endsWith('.spec.ts'))
    .map((f) => readFileSync(join(raiz, f), 'utf8'))
    .join('\n');
}

const app = fontesDoApp();

/** Conteúdo do único bloco @theme (sem comentários). */
function blocoTheme(): string {
  const inicio = cssSemComentarios.indexOf('@theme');
  if (inicio < 0) return '';
  const abre = cssSemComentarios.indexOf('{', inicio);
  let nivel = 0;
  for (let i = abre; i < cssSemComentarios.length; i++) {
    if (cssSemComentarios[i] === '{') nivel++;
    if (cssSemComentarios[i] === '}') nivel--;
    if (nivel === 0) return cssSemComentarios.slice(abre + 1, i);
  }
  return '';
}

const theme = blocoTheme();
const foraDoTheme = cssSemComentarios.replace(theme, '');

function tokens(): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const m of theme.matchAll(/--color-([a-z-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gi)) {
    mapa.set(m[1] ?? '', (m[2] ?? '').toLowerCase());
  }
  return mapa;
}

function cor(nome: string): string {
  const valor = tokens().get(nome);
  if (!valor) throw new Error(`token --color-${nome} não definido`);
  return valor;
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = canais.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(cor(a)), luminancia(cor(b))].sort((x, y) => y - x);
  return ((claro ?? 0) + 0.05) / ((escuro ?? 0) + 0.05);
}

describe('tokens de design (@theme do Tailwind)', () => {
  it('define um único bloco @theme', () => {
    expect(cssSemComentarios.match(/@theme\b/g)).toHaveLength(1);
  });

  it('define as cores oficiais da marca', () => {
    expect(cor('verde')).toBe('#547a6e');
    expect(cor('creme')).toBe('#eee5dd');
    expect(cor('caramelo')).toBe('#c4936a');
    expect(cor('vinho')).toBe('#863146');
    expect(cor('azul')).toBe('#a6b7d6');
  });

  it('desliga a paleta padrão do Tailwind para só existirem as cores da marca', () => {
    expect(theme).toMatch(/--color-\*\s*:\s*initial\s*;/);
  });

  it('não declara propriedades customizadas fora do @theme', () => {
    expect(foraDoTheme).not.toMatch(/^\s*--[\w-]+\s*:/m);
  });

  it('não usa cores soltas (hex, rgb, hsl) fora do @theme', () => {
    const literal = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/gi;

    expect(foraDoTheme.match(literal) ?? []).toEqual([]);
    expect(app.match(literal) ?? []).toEqual([]);
  });

  it('não usa cores da paleta padrão do Tailwind nem cores arbitrárias nos templates', () => {
    const padrao =
      /\b(?:bg|text|border|outline|ring|fill|stroke|from|to|via|decoration|accent|shadow|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b/g;

    expect(app.match(padrao) ?? []).toEqual([]);
    expect(app).not.toMatch(/-\[(?:#|rgb|hsl|color)/);
  });

  it('usa nos templates só cores que existem como token', () => {
    const usadas = [
      ...app.matchAll(
        /\b(?:bg|text|border|outline|ring|fill|stroke|from|to|via|decoration|accent|shadow)-((?:verde|creme|caramelo|vinho|azul|tinta|suave|branco|veu)[a-z-]*?)(?:\/\d+)?\b/g,
      ),
    ].map((m) => m[1] ?? '');

    expect(usadas.length).toBeGreaterThan(0);
    expect(usadas.filter((nome) => !tokens().has(nome))).toEqual([]);
  });
});

describe('tipografia', () => {
  it('define a família Avenir primeiro, com fallbacks do sistema', () => {
    const familia = /--font-sans\s*:\s*([^;]+);/.exec(theme)?.[1] ?? '';

    expect(familia).toMatch(/^\s*['"]?Avenir['"]?\s*,/);
    expect(familia).toContain('system-ui');
    expect(familia.trim()).toMatch(/sans-serif$/);
  });

  it('não embute nem baixa arquivo de fonte (só o @font-face comentado como placeholder)', () => {
    expect(cssSemComentarios).not.toContain('@font-face');
    expect(cssSemComentarios).not.toMatch(/url\([^)]*\.(?:woff2?|ttf|otf)/);
    expect(css).not.toContain('fonts.googleapis');
    expect(app).not.toContain('fonts.googleapis');

    const comentado = /\/\*[\s\S]*?\*\//g;
    const placeholder = (css.match(comentado) ?? []).find((c) => c.includes('@font-face'));
    expect(placeholder).toContain('PLACEHOLDER');
    expect(placeholder?.match(/avenir[\w-]*\.woff2/gi)).toHaveLength(5);
  });

  it('usa só os pesos licenciados: 300, 400, 700, 800 e 300 itálico', () => {
    const classes = app.match(
      /\bfont-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[[^\]]*\])/g,
    );
    const proibidas = (classes ?? []).filter(
      (c) => !['font-light', 'font-normal', 'font-bold', 'font-extrabold'].includes(c),
    );
    const pesosCss = [...cssSemComentarios.matchAll(/font-weight\s*:\s*([^;]+);/g)].map((m) =>
      (m[1] ?? '').trim(),
    );

    expect(proibidas).toEqual([]);
    expect(pesosCss.filter((p) => !['300', '400', '700', '800'].includes(p))).toEqual([]);
  });

  it('só usa itálico no peso leve', () => {
    const atributos = app.match(/class="[^"]*\bitalic\b[^"]*"/g) ?? [];

    expect(atributos.filter((a) => !a.includes('font-light'))).toEqual([]);
  });
});

describe('contraste WCAG AA das combinações usadas', () => {
  it.each([
    ['tinta', 'creme', 4.5],
    ['tinta', 'creme-claro', 4.5],
    ['tinta', 'azul-claro', 4.5],
    ['suave', 'creme', 4.5],
    ['suave', 'creme-claro', 4.5],
    ['verde-texto', 'creme', 4.5],
    ['verde-profundo', 'creme-claro', 4.5],
    ['creme-claro', 'verde-profundo', 4.5],
    ['branco', 'vinho', 4.5],
    ['branco', 'vinho-escuro', 4.5],
    ['caramelo-escuro', 'creme', 4.5],
    ['caramelo-escuro', 'branco', 4.5],
    ['caramelo-escuro', 'azul-claro', 4.5],
    // Anel de foco (componente não textual: 3:1).
    ['vinho', 'creme', 3],
    ['vinho', 'creme-claro', 3],
    ['branco', 'verde-profundo', 3],
  ])('%s sobre %s atinge %s:1', (frente, fundo, minimo) => {
    expect(contraste(frente, fundo)).toBeGreaterThanOrEqual(minimo);
  });
});

describe('acessibilidade nos estilos globais', () => {
  it('mostra anel de foco visível com cor de token', () => {
    expect(foraDoTheme).toMatch(/:focus-visible\s*\{[^}]*outline:[^;]*var\(--color-[a-z-]+\)/);
  });

  it('desliga animações e transições para quem prefere menos movimento', () => {
    expect(foraDoTheme).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    expect(foraDoTheme).not.toMatch(/scroll-behavior:\s*smooth/);
  });
});
