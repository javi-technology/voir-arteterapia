import { readFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { caminhoAtivo } from './ativos';
import type { Faixa, RelatorioDoProjeto, RelatorioLiberado, ResultadoDimensao } from './tipos';

/** Cores da marca (mesmos tokens de web/src/styles/styles.css). */
const COR = {
  verdeProfundo: '#2f4a40',
  verde: '#547a6e',
  verdeTexto: '#3f5c51',
  creme: '#eee5dd',
  cremeClaro: '#f7f2ed',
  caramelo: '#c4936a',
  carameloEscuro: '#7a5a38',
  vinho: '#863146',
  tinta: '#2b2a28',
  suave: '#5b5651',
  linha: '#e4dad2',
  branco: '#ffffff',
} as const;

/** Cor de barra, cor de texto (contraste AA sobre branco) e forma de cada faixa. Rótulos: configuração. */
export const FAIXAS: Readonly<
  Record<Faixa, { barra: string; texto: string; forma: 'circulo' | 'losango' | 'triangulo' }>
> = {
  favoravel: { barra: COR.verde, texto: COR.verdeTexto, forma: 'circulo' },
  intermediario: { barra: COR.caramelo, texto: COR.carameloEscuro, forma: 'losango' },
  risco: { barra: COR.vinho, texto: COR.vinho, forma: 'triangulo' },
};

const ORDEM_FAIXAS: readonly Faixa[] = ['favoravel', 'intermediario', 'risco'];

export const FRASE_FAIXAS =
  'As faixas indicam por onde começar a conversa na empresa; não são um diagnóstico de pessoas.';

const A4 = { largura: 595.28, altura: 841.89 };
const MARGEM = 48;
const LARGURA_UTIL = A4.largura - 2 * MARGEM;
const RODAPE_Y = A4.altura - 40;
const LIMITE_CONTEUDO = RODAPE_Y - 16;
const ALTURA_LINHA = 52;
/** Corpo mínimo do texto (pedido do Ateliê: em torno de 10 pt). */
const CORPO = 10;

const LOGO = { largura: 328.93, altura: 296.28 };

/**
 * Sobretítulo "Relatório COPSOQ II" sobre o verde da capa. Creme (#eee5dd) sobre verde-profundo (#2f4a40) dá 7,77:1
 * (o caramelo anterior dava 3,55:1, abaixo do AA de 4,5:1 para texto pequeno).
 */
export const CORES_SOBRETITULO = { texto: COR.creme, fundo: COR.verdeProfundo } as const;

/** Tamanho máximo de cada parte do nome do arquivo (empresa e projeto), em caracteres ASCII. */
const MAXIMO_SLUG = 60;

type Documento = PDFKit.PDFDocument;
type Estrutura = PDFKit.PDFStructureElement;

interface Contexto {
  doc: Documento;
  raiz: Estrutura;
  relatorio: RelatorioDoProjeto;
  logo: string[];
}

/**
 * Gera o PDF do relatório liberado, acessível (tagged, lang pt-BR, título nos metadados):
 * capa, resumo, aviso PENDENTE, legenda das faixas, dimensões e, no fim, como ler.
 */
export function gerarPdfRelatorio(relatorio: RelatorioDoProjeto): Promise<Buffer> {
  const { resultado } = relatorio;
  if (resultado.status !== 'liberado') {
    return Promise.reject(new Error('Relatório bloqueado: abaixo do limiar de respondentes'));
  }

  try {
    return desenharPdf(relatorio, resultado);
  } catch (erro) {
    return Promise.reject(erro instanceof Error ? erro : new Error(String(erro)));
  }
}

function desenharPdf(relatorio: RelatorioDoProjeto, resultado: RelatorioLiberado): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGEM,
    bufferPages: true,
    autoFirstPage: true,
    pdfVersion: '1.7',
    tagged: true,
    lang: 'pt-BR',
    displayTitle: true,
    info: {
      Title: tituloDoDocumento(relatorio),
      Author: 'Voir arteterapia',
      Subject: `Resultados agregados e anônimos de ${relatorio.empresa.nomeFantasia}`,
    },
  });
  const partes: Buffer[] = [];
  const pronto = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => {
      resolve(Buffer.concat(partes));
    });
    doc.on('error', reject);
  });

  try {
    registrarFontes(doc);
    const raiz = doc.struct('Document');
    doc.addStructure(raiz);
    const ctx: Contexto = { doc, raiz, relatorio, logo: carregarLogo() };

    let y = desenharCapa(ctx, resultado);
    y = desenharTituloSecao(ctx, 'Resultados por dimensão', y);
    y = desenharLegenda(ctx, y);
    y = desenharEixo(ctx, y);
    for (const dimensao of resultado.dimensoes) {
      if (y + ALTURA_LINHA > LIMITE_CONTEUDO) {
        y = desenharEixo(ctx, novaPagina(ctx, 'Resultados por dimensão (continuação)'));
      }
      desenharDimensao(ctx, dimensao, y);
      y += ALTURA_LINHA;
    }
    desenharComoLer(ctx, y + 18);

    raiz.end();
    desenharRodapes(doc);
    doc.end();
  } catch (erro) {
    // Descarta o documento pela metade: nada de stream aberto nem resposta pendurada.
    doc.removeAllListeners('data');
    doc.destroy();
    throw erro;
  }
  return pronto;
}

export function tituloDoDocumento(relatorio: RelatorioDoProjeto): string {
  return `Relatório COPSOQ II · ${relatorio.projeto.nome} · ${relatorio.empresa.nomeFantasia}`;
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Slug limitado a MAXIMO_SLUG caracteres, sem hífen no fim (nome total abaixo de 255 bytes). */
function slugCurto(texto: string): string {
  return slug(texto).slice(0, MAXIMO_SLUG).replace(/-+$/, '');
}

/**
 * Nome do arquivo: relatorio-copsoq-<empresa>-<projeto>-<data>.pdf, só [a-z0-9-] (seguro para o
 * Content-Disposition, sem aspas, barras ou quebras de linha). Data do dia em America/Sao_Paulo.
 */
export function nomeArquivoPdf(relatorio: RelatorioDoProjeto): string {
  const dia = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(relatorio.geradoEm));
  const partes = [
    slugCurto(relatorio.empresa.nomeFantasia),
    slugCurto(relatorio.projeto.nome),
    dia,
  ];
  return `relatorio-copsoq-${partes.filter(Boolean).join('-')}.pdf`;
}

function registrarFontes(doc: Documento): void {
  const fonte = (peso: number) =>
    caminhoAtivo(`fontes/nunito-sans/nunito-sans-latin-${String(peso)}-normal.ttf`);
  doc.registerFont('leve', fonte(300));
  doc.registerFont('regular', fonte(400));
  doc.registerFont('negrito', fonte(700));
}

let logoMemorizado: string[] | undefined;

/** Caminhos do SVG oficial, lidos uma vez por instância da função. */
function carregarLogo(): string[] {
  logoMemorizado ??= [
    ...readFileSync(caminhoAtivo('marca/logo-voir.svg'), 'utf8').matchAll(
      /<path[^>]*\sd="([^"]+)"/g,
    ),
  ].map((achado) => achado[1] ?? '');
  return logoMemorizado;
}

/** Conteúdo decorativo (faixas, barras, linhas, logo): fora da árvore de leitura. */
function decorativo(doc: Documento, desenhar: () => void): void {
  doc.markContent('Artifact', { type: 'Layout' });
  desenhar();
  doc.endMarkedContent();
}

/** Texto com papel na estrutura (H1, H2, P...). */
function marcado(ctx: Contexto, papel: string, escrever: () => void): void {
  ctx.raiz.add(ctx.doc.struct(papel, {}, escrever));
}

/** Espiral oficial, em escala uniforme (a proporção do viewBox nunca muda). */
function desenharLogo(doc: Documento, caminhos: string[], x: number, y: number, largura: number) {
  const escala = largura / LOGO.largura;
  decorativo(doc, () => {
    doc.save().translate(x, y).scale(escala);
    for (const caminho of caminhos) doc.path(caminho).fill(COR.creme);
    doc.restore();
  });
}

/** Ícone da faixa (círculo, losango ou triângulo), para não depender só da cor. */
function desenharIcone(doc: Documento, faixa: Faixa, x: number, yCentro: number, tamanho = 8) {
  const r = tamanho / 2;
  const { forma, barra } = FAIXAS[faixa];
  decorativo(doc, () => {
    if (forma === 'circulo') doc.circle(x + r, yCentro, r).fill(barra);
    else if (forma === 'losango') {
      doc
        .polygon([x + r, yCentro - r], [x + 2 * r, yCentro], [x + r, yCentro + r], [x, yCentro])
        .fill(barra);
    } else {
      doc.polygon([x + r, yCentro - r], [x + 2 * r, yCentro + r], [x, yCentro + r]).fill(barra);
    }
  });
}

/** Seta da direção da escala: para cima, com o texto "maior é pior/melhor" ao lado. */
function desenharSeta(doc: Documento, x: number, yCentro: number, cor: string) {
  decorativo(doc, () => {
    doc
      .moveTo(x + 3.5, yCentro + 4.5)
      .lineTo(x + 3.5, yCentro - 3.5)
      .lineWidth(1.3)
      .stroke(cor);
    doc
      .polygon([x + 3.5, yCentro - 5], [x + 6.5, yCentro - 1.5], [x + 0.5, yCentro - 1.5])
      .fill(cor);
  });
}

function desenharCapa(ctx: Contexto, resultado: RelatorioLiberado): number {
  const { doc, relatorio } = ctx;
  // Faixa verde com a curva suave do site na borda de baixo.
  decorativo(doc, () => {
    doc
      .moveTo(0, 0)
      .lineTo(A4.largura, 0)
      .lineTo(A4.largura, 178)
      .bezierCurveTo(A4.largura * 0.7, 206, A4.largura * 0.3, 160, 0, 190)
      .closePath()
      .fill(COR.verdeProfundo);
  });

  desenharLogo(doc, ctx.logo, MARGEM, 30, 44);
  marcado(ctx, 'P', () => {
    doc
      .font('leve')
      .fontSize(15)
      .fillColor(COR.creme)
      .text('Voir arteterapia', MARGEM + 54, 44, { lineBreak: false });
  });
  marcado(ctx, 'P', () => {
    doc
      .font('negrito')
      .fontSize(CORPO)
      .fillColor(CORES_SOBRETITULO.texto)
      .text('Relatório COPSOQ II', MARGEM, 48, {
        width: LARGURA_UTIL,
        align: 'right',
        lineBreak: false,
      });
  });

  marcado(ctx, 'H1', () => {
    doc.font('leve').fontSize(26).fillColor(COR.branco).text(relatorio.projeto.nome, MARGEM, 98, {
      width: LARGURA_UTIL,
      height: 34,
      ellipsis: true,
    });
  });
  marcado(ctx, 'P', () => {
    doc
      .font('regular')
      .fontSize(12)
      .fillColor(COR.creme)
      .text(relatorio.empresa.nomeFantasia, MARGEM, 136, {
        width: LARGURA_UTIL,
        height: 16,
        ellipsis: true,
      });
  });

  // Dados do projeto.
  const colunas: [string, string][] = [
    [
      'Período de coleta',
      `${dataCurta(relatorio.projeto.inicioColeta)} a ${dataCurta(relatorio.projeto.fimColeta)}`,
    ],
    [
      'Participação',
      `${String(resultado.totalRespondentes)} ${resultado.totalRespondentes === 1 ? 'respondente' : 'respondentes'}`,
    ],
    ['Gerado em', dataHora(relatorio.geradoEm)],
  ];
  const larguraColuna = LARGURA_UTIL / colunas.length;
  colunas.forEach(([rotulo, valor], i) => {
    const x = MARGEM + i * larguraColuna;
    marcado(ctx, 'P', () => {
      rotuloPequeno(doc, rotulo, x, 218, larguraColuna - 12);
      doc
        .font('regular')
        .fontSize(12)
        .fillColor(COR.tinta)
        .text(valor, x, 234, { width: larguraColuna - 12, lineBreak: false });
    });
  });

  // Resumo por faixa.
  const topoResumo = 272;
  const vao = 12;
  const larguraCartao = (LARGURA_UTIL - 2 * vao) / 3;
  ORDEM_FAIXAS.forEach((faixa, i) => {
    const x = MARGEM + i * (larguraCartao + vao);
    const total = resultado.resumo[faixa];
    decorativo(doc, () => {
      doc.roundedRect(x, topoResumo, larguraCartao, 68, 10).fill(COR.cremeClaro);
      doc.rect(x, topoResumo + 14, 4, 40).fill(FAIXAS[faixa].barra);
    });
    marcado(ctx, 'P', () => {
      doc
        .font('leve')
        .fontSize(28)
        .fillColor(FAIXAS[faixa].texto)
        .text(String(total), x + 18, topoResumo + 12, { lineBreak: false });
      doc
        .font('negrito')
        .fontSize(11)
        .fillColor(FAIXAS[faixa].texto)
        .text(relatorio.configuracao.rotulosFaixas[faixa], x + 64, topoResumo + 16, {
          lineBreak: false,
        });
      doc
        .font('regular')
        .fontSize(CORPO)
        .fillColor(COR.suave)
        .text(total === 1 ? 'dimensão' : 'dimensões', x + 64, topoResumo + 34, {
          lineBreak: false,
        });
    });
  });

  // Aviso PENDENTE (fica até entrar a fórmula oficial).
  const yAviso = topoResumo + 84;
  decorativo(doc, () => {
    doc.roundedRect(MARGEM, yAviso, LARGURA_UTIL, 32, 8).fill(COR.creme);
  });
  marcado(ctx, 'P', () => {
    doc
      .font('negrito')
      .fontSize(CORPO)
      .fillColor(COR.vinho)
      .text('PENDENTE', MARGEM + 12, yAviso + 10, { continued: true, lineBreak: false })
      .font('regular')
      .fillColor(COR.tinta)
      .text('  Fórmula, faixas e questionário provisórios, até a validação oficial do COPSOQ II.', {
        lineBreak: false,
      });
  });
  return yAviso + 54;
}

/** Legenda curta antes do gráfico: as três faixas (ícone e rótulo) e a frase de contexto. */
function desenharLegenda(ctx: Contexto, y: number): number {
  const { doc, relatorio } = ctx;
  marcado(ctx, 'P', () => {
    doc
      .font('negrito')
      .fontSize(CORPO)
      .fillColor(COR.tinta)
      .text('Legenda:', MARGEM, y, { lineBreak: false });
    let x = MARGEM + doc.widthOfString('Legenda:') + 12;
    for (const faixa of ORDEM_FAIXAS) {
      desenharIcone(doc, faixa, x, y + 6.5, 8);
      const rotulo = relatorio.configuracao.rotulosFaixas[faixa];
      doc
        .font('negrito')
        .fontSize(CORPO)
        .fillColor(FAIXAS[faixa].texto)
        .text(rotulo, x + 12, y, { lineBreak: false });
      x += 12 + doc.widthOfString(rotulo) + 16;
    }
  });
  marcado(ctx, 'P', () => {
    doc
      .font('regular')
      .fontSize(CORPO)
      .fillColor(COR.tinta)
      .text(FRASE_FAIXAS, MARGEM, y + 18, { width: LARGURA_UTIL });
  });
  return doc.y + 14;
}

function novaPagina(ctx: Contexto, titulo: string): number {
  const { doc, relatorio } = ctx;
  doc.addPage();
  decorativo(doc, () => {
    doc.rect(0, 0, A4.largura, 56).fill(COR.verdeProfundo);
  });
  desenharLogo(doc, ctx.logo, MARGEM, 15, 28);
  decorativo(doc, () => {
    doc
      .font('regular')
      .fontSize(CORPO)
      .fillColor(COR.creme)
      .text(`${relatorio.projeto.nome} · ${relatorio.empresa.nomeFantasia}`, MARGEM + 40, 23, {
        width: LARGURA_UTIL - 40 - 140,
        lineBreak: false,
        ellipsis: true,
      });
    doc
      .font('negrito')
      .fontSize(CORPO)
      .fillColor(CORES_SOBRETITULO.texto)
      .text('Relatório COPSOQ II', MARGEM, 23, {
        width: LARGURA_UTIL,
        align: 'right',
        lineBreak: false,
      });
  });
  return desenharTituloSecao(ctx, titulo, 84);
}

function desenharTituloSecao(ctx: Contexto, titulo: string, y: number): number {
  marcado(ctx, 'H2', () => {
    ctx.doc
      .font('leve')
      .fontSize(16)
      .fillColor(COR.verdeTexto)
      .text(titulo, MARGEM, y, { width: LARGURA_UTIL, lineBreak: false });
  });
  return y + 30;
}

const COLUNA_NOME = 196;
const COLUNA_VALOR = 92;
const TRILHA_X = MARGEM + COLUNA_NOME;
const TRILHA_LARGURA = LARGURA_UTIL - COLUNA_NOME - COLUNA_VALOR;

/** Régua 0–100 com os cortes das faixas, uma vez no topo da lista de cada página. */
function desenharEixo(ctx: Contexto, y: number): number {
  const { doc, relatorio } = ctx;
  const { corteInferior, corteSuperior } = relatorio.configuracao.faixas;
  decorativo(doc, () => {
    rotuloPequeno(doc, 'Dimensão', MARGEM, y, COLUNA_NOME - 10);
    rotuloPequeno(doc, 'Pontuação', TRILHA_X + TRILHA_LARGURA + 14, y, COLUNA_VALOR - 14);
    doc.font('regular').fontSize(9.5).fillColor(COR.suave);
    for (const marca of [0, corteInferior, corteSuperior, 100]) {
      const x = TRILHA_X + (marca / 100) * TRILHA_LARGURA;
      const texto = marca === 0 || marca === 100 ? String(marca) : numero(marca);
      const largura = doc.widthOfString(texto);
      const inicio = Math.min(
        Math.max(x - largura / 2, TRILHA_X),
        TRILHA_X + TRILHA_LARGURA - largura,
      );
      doc.text(texto, inicio, y, { lineBreak: false });
    }
  });
  return y + 20;
}

function desenharDimensao(ctx: Contexto, dimensao: ResultadoDimensao, y: number): void {
  const { doc, relatorio } = ctx;
  decorativo(doc, () => {
    doc
      .moveTo(MARGEM, y + ALTURA_LINHA - 6)
      .lineTo(A4.largura - MARGEM, y + ALTURA_LINHA - 6)
      .lineWidth(0.5)
      .stroke(COR.linha);
  });

  const direcao = dimensao.sentido === 'maior-melhor' ? 'maior é melhor' : 'maior é pior';
  const respondentes = `${String(dimensao.respondentes)} ${dimensao.respondentes === 1 ? 'respondente' : 'respondentes'}`;
  const valorX = TRILHA_X + TRILHA_LARGURA + 14;
  const trilhaY = y + 10;

  marcado(ctx, 'P', () => {
    doc
      .font('negrito')
      .fontSize(11)
      .fillColor(COR.tinta)
      .text(dimensao.nome, MARGEM, y + 1, {
        width: COLUNA_NOME - 10,
        height: 15,
        lineBreak: false,
        ellipsis: true,
      });
    desenharSeta(doc, MARGEM, y + 25, COR.tinta);
    doc
      .font('regular')
      .fontSize(CORPO)
      .fillColor(COR.tinta)
      .text(`${direcao} · ${respondentes}`, MARGEM + 10, y + 19, {
        width: COLUNA_NOME - 20,
        lineBreak: false,
      });

    if (dimensao.pontuacao === null || dimensao.faixa === null) {
      doc
        .font('regular')
        .fontSize(CORPO)
        .fillColor(COR.suave)
        .text(
          `Dados insuficientes para preservar o anonimato (menos de ` +
            `${String(relatorio.configuracao.limiarMinimoRespondentes)} respondentes).`,
          TRILHA_X,
          y + 5,
          { width: TRILHA_LARGURA + COLUNA_VALOR },
        );
      return;
    }
    const faixa = dimensao.faixa;
    doc
      .font('negrito')
      .fontSize(13)
      .fillColor(COR.tinta)
      .text(numero(dimensao.pontuacao), valorX, y, { lineBreak: false });
    desenharIcone(doc, faixa, valorX, y + 25, 8);
    doc
      .font('negrito')
      .fontSize(CORPO)
      .fillColor(FAIXAS[faixa].texto)
      .text(relatorio.configuracao.rotulosFaixas[faixa], valorX + 12, y + 19, {
        lineBreak: false,
      });
  });

  if (dimensao.pontuacao === null || dimensao.faixa === null) return;
  const pontuacao = dimensao.pontuacao;
  const corBarra = FAIXAS[dimensao.faixa].barra;
  decorativo(doc, () => {
    doc.roundedRect(TRILHA_X, trilhaY, TRILHA_LARGURA, 10, 5).fill(COR.cremeClaro);
    const preenchido = Math.max(10, (pontuacao / 100) * TRILHA_LARGURA);
    doc.roundedRect(TRILHA_X, trilhaY, preenchido, 10, 5).fill(corBarra);
    for (const corte of [
      relatorio.configuracao.faixas.corteInferior,
      relatorio.configuracao.faixas.corteSuperior,
    ]) {
      const x = TRILHA_X + (corte / 100) * TRILHA_LARGURA;
      doc
        .moveTo(x, trilhaY - 3)
        .lineTo(x, trilhaY + 13)
        .lineWidth(1)
        .stroke(COR.suave);
    }
  });
}

/** "Como ler este relatório": texto longo, no fim (depois das dimensões). */
function desenharComoLer(ctx: Contexto, yInicial: number): void {
  const { doc, relatorio } = ctx;
  const { corteInferior, corteSuperior } = relatorio.configuracao.faixas;
  const limiar = relatorio.configuracao.limiarMinimoRespondentes;
  const texto =
    `Cada dimensão recebe uma pontuação de 0 a 100: a média das respostas de cada pessoa, ` +
    `levadas para a mesma régua. Em dimensões “maior é melhor”, a partir de ` +
    `${numero(corteSuperior)} é ${relatorio.configuracao.rotulosFaixas.favoravel.toLowerCase()} ` +
    `e até ${numero(corteInferior)} é risco (faixa “${relatorio.configuracao.rotulosFaixas.risco}”); ` +
    `em “maior é pior”, vale o contrário. Entre os dois cortes, ` +
    `${relatorio.configuracao.rotulosFaixas.intermediario.toLowerCase()}. As respostas são ` +
    `anônimas e só aparecem agregadas: dimensões com menos de ${String(limiar)} respondentes ` +
    `não são exibidas.`;
  doc.font('regular').fontSize(CORPO);
  const altura = 30 + doc.heightOfString(texto, { width: LARGURA_UTIL, lineGap: 2 });
  const y =
    yInicial + altura > LIMITE_CONTEUDO
      ? novaPagina(ctx, 'Como ler este relatório')
      : desenharTituloSecao(ctx, 'Como ler este relatório', yInicial);
  marcado(ctx, 'P', () => {
    doc
      .font('regular')
      .fontSize(CORPO)
      .fillColor(COR.tinta)
      .text(texto, MARGEM, y, { width: LARGURA_UTIL, lineGap: 2 });
  });
}

function desenharRodapes(doc: Documento): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const margemOriginal = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.markContent('Artifact', { type: 'Pagination' });
    doc
      .moveTo(MARGEM, RODAPE_Y - 8)
      .lineTo(A4.largura - MARGEM, RODAPE_Y - 8)
      .lineWidth(0.5)
      .stroke(COR.linha);
    doc
      .font('regular')
      .fontSize(9.5)
      .fillColor(COR.suave)
      .text('Respostas anônimas e agregadas · Voir arteterapia', MARGEM, RODAPE_Y, {
        lineBreak: false,
      })
      .text(`Página ${String(i - start + 1)} de ${String(count)}`, MARGEM, RODAPE_Y, {
        width: LARGURA_UTIL,
        align: 'right',
        lineBreak: false,
      });
    doc.endMarkedContent();
    doc.page.margins.bottom = margemOriginal;
  }
}

function rotuloPequeno(doc: Documento, texto: string, x: number, y: number, largura: number) {
  doc
    .font('negrito')
    .fontSize(9.5)
    .fillColor(COR.suave)
    .text(texto.toUpperCase(), x, y, { width: largura, characterSpacing: 0.5, lineBreak: false });
}

function numero(valor: number): string {
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function dataCurta(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia ?? ''}/${mes ?? ''}/${ano ?? ''}`;
}

function dataHora(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}
