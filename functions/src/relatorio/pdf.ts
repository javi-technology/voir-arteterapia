import { readFileSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { caminhoAtivo } from './ativos';
import type { Faixa, RelatorioDoProjeto, RelatorioLiberado, ResultadoDimensao } from './tipos';

/** Cores da marca (mesmos tokens de web/src/styles.css). */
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

/** Cada faixa tem cor de barra, cor de texto (contraste AA sobre branco) e rótulo. */
export const FAIXAS: Readonly<Record<Faixa, { barra: string; texto: string; rotulo: string }>> = {
  favoravel: { barra: COR.verde, texto: COR.verdeTexto, rotulo: 'Favorável' },
  intermediario: { barra: COR.caramelo, texto: COR.carameloEscuro, rotulo: 'Intermediário' },
  risco: { barra: COR.vinho, texto: COR.vinho, rotulo: 'Risco' },
};

const A4 = { largura: 595.28, altura: 841.89 };
const MARGEM = 48;
const LARGURA_UTIL = A4.largura - 2 * MARGEM;
const RODAPE_Y = A4.altura - 40;
const LIMITE_CONTEUDO = RODAPE_Y - 16;
const ALTURA_LINHA = 44;

const LOGO = { largura: 328.93, altura: 296.28 };

type Documento = PDFKit.PDFDocument;

/** Gera o PDF do relatório liberado: capa com identidade, resumo, leitura e dimensões. */
export function gerarPdfRelatorio(relatorio: RelatorioDoProjeto): Promise<Buffer> {
  const { resultado } = relatorio;
  if (resultado.status !== 'liberado') {
    return Promise.reject(new Error('Relatório bloqueado: abaixo do limiar de respondentes'));
  }

  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGEM,
    bufferPages: true,
    lang: 'pt-BR',
    displayTitle: true,
    info: {
      Title: `Relatório COPSOQ II · ${relatorio.projeto.nome}`,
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

  registrarFontes(doc);
  const logo = carregarLogo();

  let y = desenharCapa(doc, relatorio, resultado, logo);
  y = desenharTituloSecao(doc, 'Resultados por dimensão', y);
  y = desenharEixo(doc, relatorio, y);
  for (const dimensao of resultado.dimensoes) {
    if (y + ALTURA_LINHA > LIMITE_CONTEUDO) {
      doc.addPage();
      y = desenharEixo(doc, relatorio, desenharCabecalhoContinuacao(doc, relatorio, logo));
    }
    desenharDimensao(doc, dimensao, relatorio, y);
    y += ALTURA_LINHA;
  }

  desenharRodapes(doc);
  doc.end();
  return pronto;
}

/** Nome do arquivo baixado: só letras sem acento, números e hífens. */
export function nomeArquivoPdf(nomeProjeto: string): string {
  const slug = nomeProjeto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `relatorio-copsoq-${slug}.pdf` : 'relatorio-copsoq.pdf';
}

function registrarFontes(doc: Documento): void {
  const fonte = (peso: number) =>
    caminhoAtivo(`fontes/nunito-sans/nunito-sans-latin-${String(peso)}-normal.ttf`);
  doc.registerFont('leve', fonte(300));
  doc.registerFont('regular', fonte(400));
  doc.registerFont('negrito', fonte(700));
}

function carregarLogo(): string[] {
  const svg = readFileSync(caminhoAtivo('marca/logo-voir.svg'), 'utf8');
  return [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((achado) => achado[1] ?? '');
}

/** Espiral oficial, em escala uniforme (a proporção do viewBox nunca muda). */
function desenharLogo(doc: Documento, caminhos: string[], x: number, y: number, largura: number) {
  const escala = largura / LOGO.largura;
  doc.save().translate(x, y).scale(escala);
  for (const caminho of caminhos) doc.path(caminho).fill(COR.creme);
  doc.restore();
}

function desenharCapa(
  doc: Documento,
  relatorio: RelatorioDoProjeto,
  resultado: RelatorioLiberado,
  logo: string[],
): number {
  // Faixa verde com a curva suave do site na borda de baixo.
  doc
    .moveTo(0, 0)
    .lineTo(A4.largura, 0)
    .lineTo(A4.largura, 178)
    .bezierCurveTo(A4.largura * 0.7, 206, A4.largura * 0.3, 160, 0, 190)
    .closePath()
    .fill(COR.verdeProfundo);

  desenharLogo(doc, logo, MARGEM, 30, 44);
  doc
    .font('leve')
    .fontSize(15)
    .fillColor(COR.creme)
    .text('Voir arteterapia', MARGEM + 54, 44, { lineBreak: false });
  doc
    .font('negrito')
    .fontSize(8.5)
    .fillColor(COR.caramelo)
    .text('Relatório COPSOQ II', MARGEM, 49, {
      width: LARGURA_UTIL,
      align: 'right',
      lineBreak: false,
    });

  doc
    .font('leve')
    .fontSize(26)
    .fillColor(COR.branco)
    .text(relatorio.projeto.nome, MARGEM, 98, { width: LARGURA_UTIL, height: 34, ellipsis: true });
  doc
    .font('regular')
    .fontSize(12)
    .fillColor(COR.creme)
    .text(relatorio.empresa.nomeFantasia, MARGEM, 136, { width: LARGURA_UTIL, lineBreak: false });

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
    rotuloPequeno(doc, rotulo, x, 222, larguraColuna - 12);
    doc
      .font('regular')
      .fontSize(12)
      .fillColor(COR.tinta)
      .text(valor, x, 236, { width: larguraColuna - 12, lineBreak: false });
  });

  // Resumo por faixa.
  const topoResumo = 280;
  const vao = 12;
  const larguraCartao = (LARGURA_UTIL - 2 * vao) / 3;
  (['favoravel', 'intermediario', 'risco'] as const).forEach((faixa, i) => {
    const x = MARGEM + i * (larguraCartao + vao);
    const total = resultado.resumo[faixa];
    doc.roundedRect(x, topoResumo, larguraCartao, 68, 10).fill(COR.cremeClaro);
    doc.rect(x, topoResumo + 14, 4, 40).fill(FAIXAS[faixa].barra);
    doc
      .font('leve')
      .fontSize(28)
      .fillColor(FAIXAS[faixa].texto)
      .text(String(total), x + 18, topoResumo + 12, { lineBreak: false });
    doc
      .font('negrito')
      .fontSize(10.5)
      .fillColor(FAIXAS[faixa].texto)
      .text(FAIXAS[faixa].rotulo, x + 64, topoResumo + 18, { lineBreak: false });
    doc
      .font('regular')
      .fontSize(9)
      .fillColor(COR.suave)
      .text(total === 1 ? 'dimensão' : 'dimensões', x + 64, topoResumo + 34, {
        lineBreak: false,
      });
  });

  // Como ler.
  const { corteInferior, corteSuperior } = relatorio.configuracao.faixas;
  const limiar = relatorio.configuracao.limiarMinimoRespondentes;
  let y = desenharTituloSecao(doc, 'Como ler este relatório', topoResumo + 96);
  doc
    .font('regular')
    .fontSize(9.5)
    .fillColor(COR.tinta)
    .text(
      `Cada dimensão recebe uma pontuação de 0 a 100: a média das respostas de cada pessoa, ` +
        `levadas para a mesma régua. Em dimensões “quanto maior, melhor”, a partir de ` +
        `${numero(corteSuperior)} é favorável e até ${numero(corteInferior)} é risco; em ` +
        `“quanto maior, pior”, vale o contrário. Entre os dois cortes, intermediário. As ` +
        `respostas são anônimas e só aparecem agregadas: dimensões com menos de ` +
        `${String(limiar)} respondentes não são exibidas.`,
      MARGEM,
      y,
      { width: LARGURA_UTIL, lineGap: 2 },
    );
  y = doc.y + 10;

  doc.roundedRect(MARGEM, y, LARGURA_UTIL, 30, 8).fill(COR.creme);
  doc
    .font('negrito')
    .fontSize(8.5)
    .fillColor(COR.vinho)
    .text('PENDENTE', MARGEM + 12, y + 10.5, { continued: true, lineBreak: false })
    .font('regular')
    .fillColor(COR.tinta)
    .text('  Fórmula, faixas e questionário provisórios, até a validação oficial do COPSOQ II.', {
      lineBreak: false,
    });
  return y + 52;
}

function desenharCabecalhoContinuacao(
  doc: Documento,
  relatorio: RelatorioDoProjeto,
  logo: string[],
): number {
  doc.rect(0, 0, A4.largura, 56).fill(COR.verdeProfundo);
  desenharLogo(doc, logo, MARGEM, 15, 28);
  doc
    .font('regular')
    .fontSize(10)
    .fillColor(COR.creme)
    .text(`${relatorio.projeto.nome} · ${relatorio.empresa.nomeFantasia}`, MARGEM + 40, 23, {
      width: LARGURA_UTIL - 40 - 140,
      lineBreak: false,
      ellipsis: true,
    });
  doc
    .font('negrito')
    .fontSize(8.5)
    .fillColor(COR.caramelo)
    .text('Relatório COPSOQ II', MARGEM, 24.5, {
      width: LARGURA_UTIL,
      align: 'right',
      lineBreak: false,
    });
  return desenharTituloSecao(doc, 'Resultados por dimensão (continuação)', 84);
}

function desenharTituloSecao(doc: Documento, titulo: string, y: number): number {
  doc
    .font('leve')
    .fontSize(16)
    .fillColor(COR.verdeTexto)
    .text(titulo, MARGEM, y, { width: LARGURA_UTIL, lineBreak: false });
  return y + 30;
}

const COLUNA_NOME = 196;
const COLUNA_VALOR = 92;

function desenharDimensao(
  doc: Documento,
  dimensao: ResultadoDimensao,
  relatorio: RelatorioDoProjeto,
  y: number,
): void {
  doc
    .moveTo(MARGEM, y + ALTURA_LINHA - 6)
    .lineTo(A4.largura - MARGEM, y + ALTURA_LINHA - 6)
    .lineWidth(0.5)
    .stroke(COR.linha);

  doc
    .font('negrito')
    .fontSize(10)
    .fillColor(COR.tinta)
    .text(dimensao.nome, MARGEM, y + 2, {
      width: COLUNA_NOME - 10,
      height: 14,
      lineBreak: false,
      ellipsis: true,
    });
  doc
    .font('regular')
    .fontSize(8)
    .fillColor(COR.suave)
    .text(
      `${dimensao.sentido === 'maior-melhor' ? 'quanto maior, melhor' : 'quanto maior, pior'} · ` +
        `${String(dimensao.respondentes)} resp.`,
      MARGEM,
      y + 18,
      { width: COLUNA_NOME - 10, lineBreak: false },
    );

  const trilhaX = MARGEM + COLUNA_NOME;
  const trilhaLargura = LARGURA_UTIL - COLUNA_NOME - COLUNA_VALOR;
  const trilhaY = y + 9;
  const valorX = trilhaX + trilhaLargura + 14;

  if (dimensao.pontuacao === null || dimensao.faixa === null) {
    doc
      .font('regular')
      .fontSize(8.5)
      .fillColor(COR.suave)
      .text(
        `Dados insuficientes para preservar o anonimato (menos de ` +
          `${String(relatorio.configuracao.limiarMinimoRespondentes)} respondentes).`,
        trilhaX,
        y + 5,
        { width: trilhaLargura + COLUNA_VALOR },
      );
    return;
  }

  doc.roundedRect(trilhaX, trilhaY, trilhaLargura, 10, 5).fill(COR.cremeClaro);
  const preenchido = Math.max(10, (dimensao.pontuacao / 100) * trilhaLargura);
  const faixa = FAIXAS[dimensao.faixa];
  doc.roundedRect(trilhaX, trilhaY, preenchido, 10, 5).fill(faixa.barra);
  for (const corte of [
    relatorio.configuracao.faixas.corteInferior,
    relatorio.configuracao.faixas.corteSuperior,
  ]) {
    const x = trilhaX + (corte / 100) * trilhaLargura;
    doc
      .moveTo(x, trilhaY - 3)
      .lineTo(x, trilhaY + 13)
      .lineWidth(1)
      .stroke(COR.suave);
  }

  doc
    .font('negrito')
    .fontSize(12)
    .fillColor(COR.tinta)
    .text(numero(dimensao.pontuacao), valorX, y + 2, { lineBreak: false });
  doc
    .font('negrito')
    .fontSize(8.5)
    .fillColor(faixa.texto)
    .text(faixa.rotulo, valorX, y + 18, { lineBreak: false });
}

/** Régua 0–100 com os cortes das faixas, uma vez no topo da lista de cada página. */
function desenharEixo(doc: Documento, relatorio: RelatorioDoProjeto, y: number): number {
  const trilhaX = MARGEM + COLUNA_NOME;
  const trilhaLargura = LARGURA_UTIL - COLUNA_NOME - COLUNA_VALOR;
  const { corteInferior, corteSuperior } = relatorio.configuracao.faixas;
  rotuloPequeno(doc, 'Dimensão', MARGEM, y, COLUNA_NOME - 10);
  rotuloPequeno(doc, 'Pontuação', trilhaX + trilhaLargura + 14, y, COLUNA_VALOR - 14);
  doc.font('regular').fontSize(7.5).fillColor(COR.suave);
  for (const marca of [0, corteInferior, corteSuperior, 100]) {
    const x = trilhaX + (marca / 100) * trilhaLargura;
    const texto = marca === 0 || marca === 100 ? String(marca) : numero(marca);
    const largura = doc.widthOfString(texto);
    const inicio = Math.min(Math.max(x - largura / 2, trilhaX), trilhaX + trilhaLargura - largura);
    doc.text(texto, inicio, y, { lineBreak: false });
  }
  return y + 18;
}

function desenharRodapes(doc: Documento): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const margemOriginal = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .moveTo(MARGEM, RODAPE_Y - 8)
      .lineTo(A4.largura - MARGEM, RODAPE_Y - 8)
      .lineWidth(0.5)
      .stroke(COR.linha);
    doc
      .font('regular')
      .fontSize(8)
      .fillColor(COR.suave)
      .text('Respostas anônimas e agregadas · Voir arteterapia', MARGEM, RODAPE_Y, {
        lineBreak: false,
      })
      .text(`Página ${String(i - start + 1)} de ${String(count)}`, MARGEM, RODAPE_Y, {
        width: LARGURA_UTIL,
        align: 'right',
        lineBreak: false,
      });
    doc.page.margins.bottom = margemOriginal;
  }
}

function rotuloPequeno(doc: Documento, texto: string, x: number, y: number, largura: number) {
  doc
    .font('negrito')
    .fontSize(7.5)
    .fillColor(COR.suave)
    .text(texto.toUpperCase(), x, y, { width: largura, characterSpacing: 0.6, lineBreak: false });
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
