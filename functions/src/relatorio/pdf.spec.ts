import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { CORES_SOBRETITULO, gerarPdfRelatorio, nomeArquivoPdf } from './pdf';
import type { RelatorioDoProjeto, ResultadoDimensao } from './tipos';

async function extrairPaginas(pdf: Buffer): Promise<string[]> {
  const documento = await getDocument({ data: new Uint8Array(pdf), useSystemFonts: false }).promise;
  const paginas: string[] = [];
  for (let numero = 1; numero <= documento.numPages; numero++) {
    const pagina = await documento.getPage(numero);
    const conteudo = await pagina.getTextContent();
    paginas.push(
      conteudo.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' '),
    );
  }
  await documento.cleanup();
  return paginas;
}

function dimensao(
  id: string,
  pontuacao: number | null,
  extra: Partial<ResultadoDimensao> = {},
): ResultadoDimensao {
  return {
    id,
    nome: `Dimensão ${id}`,
    sentido: 'maior-melhor',
    pontuacao,
    faixa: pontuacao === null ? null : pontuacao >= 66.7 ? 'favoravel' : 'intermediario',
    respondentes: pontuacao === null ? 2 : 12,
    ...extra,
  };
}

const base: Omit<RelatorioDoProjeto, 'resultado'> = {
  empresa: { id: 'emp-a', nomeFantasia: 'Padaria Aurora' },
  projeto: {
    id: 'proj-a',
    nome: 'Clima e saúde 2026',
    inicioColeta: '2026-03-01',
    fimColeta: '2026-03-31',
    status: 'encerrado',
    situacao: 'encerrado',
  },
  questionario: { id: 'copsoq-ii-placeholder', versao: 'placeholder-1' },
  configuracao: {
    limiarMinimoRespondentes: 5,
    faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
    rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
  },
  geradoEm: '2026-04-02T15:00:00.000Z',
};

describe('gerarPdfRelatorio', () => {
  it('gera um PDF com identidade, dados do projeto, resumo e cada dimensão com faixa', async () => {
    const pdf = await gerarPdfRelatorio({
      ...base,
      resultado: {
        status: 'liberado',
        totalRespondentes: 12,
        dimensoes: [
          dimensao('apoio', 81.3),
          dimensao('ritmo', 72.5, {
            nome: 'Ritmo de trabalho',
            sentido: 'maior-pior',
            faixa: 'risco',
          }),
          dimensao('sentido', 50),
          dimensao('pequena', null),
        ],
        resumo: { favoravel: 1, intermediario: 1, risco: 1 },
      },
    });

    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const texto = (await extrairPaginas(pdf)).join(' ');
    for (const esperado of [
      'Voir arteterapia',
      'Relatório COPSOQ II',
      'Clima e saúde 2026',
      'Padaria Aurora',
      '01/03/2026 a 31/03/2026',
      '12 respondentes',
      'Dimensão apoio',
      '81,3',
      'Favorável',
      'Ritmo de trabalho',
      'maior é pior',
      'maior é melhor',
      'Atenção',
      'Intermediário',
      'Dados insuficientes para preservar o anonimato',
      'PENDENTE',
    ]) {
      expect(texto).toContain(esperado);
    }
  });

  it('pagina listas longas de dimensões e numera as páginas', async () => {
    const dimensoes = Array.from({ length: 40 }, (_, i) => dimensao(`d${String(i + 1)}`, 70));
    const pdf = await gerarPdfRelatorio({
      ...base,
      resultado: {
        status: 'liberado',
        totalRespondentes: 12,
        dimensoes,
        resumo: { favoravel: 40, intermediario: 0, risco: 0 },
      },
    });

    const paginas = await extrairPaginas(pdf);
    expect(paginas.length).toBeGreaterThan(1);
    paginas.forEach((pagina, i) => {
      expect(pagina).toContain(`Página ${String(i + 1)} de ${String(paginas.length)}`);
    });
    const todas = paginas.join(' ');
    expect(todas).toContain('Dimensão d1 ');
    expect(todas).toContain('Dimensão d40');
  });

  it('recusa gerar PDF de relatório bloqueado', async () => {
    await expect(
      gerarPdfRelatorio({
        ...base,
        resultado: { status: 'bloqueado', motivo: 'limiar', totalRespondentes: 2, limiarMinimo: 5 },
      }),
    ).rejects.toThrow('Relatório bloqueado');
  });
});

const LIBERADO: RelatorioDoProjeto = {
  ...base,
  resultado: {
    status: 'liberado',
    totalRespondentes: 12,
    dimensoes: [
      dimensao('apoio', 81.3),
      dimensao('ritmo', 72.5, { nome: 'Ritmo de trabalho', sentido: 'maior-pior', faixa: 'risco' }),
      dimensao('ultima', 50, { nome: 'Última dimensão' }),
    ],
    resumo: { favoravel: 1, intermediario: 1, risco: 1 },
  },
};

const FRASE_FAIXAS =
  'As faixas indicam por onde começar a conversa na empresa; não são um diagnóstico de pessoas.';

describe('PDF: ajustes do Ateliê', () => {
  it('traz a legenda das três faixas e a frase de contexto antes do gráfico', async () => {
    const texto = (await extrairPaginas(await gerarPdfRelatorio(LIBERADO))).join(' ');

    const legenda = texto.indexOf(FRASE_FAIXAS);
    expect(legenda).toBeGreaterThan(-1);
    expect(legenda).toBeLessThan(texto.indexOf('Dimensão apoio'));
    expect(texto.indexOf('Legenda: Favorável Intermediário Atenção')).toBeLessThan(legenda);
  });

  it('deixa o texto longo de "Como ler este relatório" no fim, depois das dimensões', async () => {
    const texto = (await extrairPaginas(await gerarPdfRelatorio(LIBERADO))).join(' ');

    expect(texto.indexOf('Como ler este relatório')).toBeGreaterThan(
      texto.indexOf('Última dimensão'),
    );
    expect(texto).toContain('PENDENTE');
  });

  it('usa os rótulos das faixas da configuração (ponto único para trocar)', async () => {
    const texto = (
      await extrairPaginas(
        await gerarPdfRelatorio({
          ...LIBERADO,
          configuracao: {
            ...LIBERADO.configuracao,
            rotulosFaixas: { ...LIBERADO.configuracao.rotulosFaixas, risco: 'Alerta' },
          },
        }),
      )
    ).join(' ');

    expect(texto).toContain('Legenda: Favorável Intermediário Alerta');
    expect(texto).not.toContain('Atenção');
  });

  it('usa "Atenção" como rótulo e deixa "risco" só na explicação de "Como ler este relatório"', async () => {
    const texto = (await extrairPaginas(await gerarPdfRelatorio(LIBERADO))).join(' ');
    const comoLer = texto.indexOf('Como ler este relatório');

    expect(texto.slice(0, comoLer)).toMatch(/Ritmo de trabalho.*Atenção/s);
    expect(texto.slice(0, comoLer)).not.toMatch(/risco/i);
    expect(texto.slice(comoLer)).toMatch(/é risco \(faixa “Atenção”\)/);
  });

  it('não tem texto menor que 9,5 pt (corpo em torno de 10 pt)', async () => {
    const documento = await getDocument({ data: new Uint8Array(await gerarPdfRelatorio(LIBERADO)) })
      .promise;
    const pagina = await documento.getPage(1);
    const itens = (await pagina.getTextContent()).items.filter(
      (item) => 'str' in item && item.str.trim() !== '',
    );
    const menores = itens
      .map((item) => ('transform' in item ? Math.abs(Number(item.transform[3])) : 0))
      .filter((tamanho) => tamanho < 9.5);
    expect(menores).toEqual([]);
    await documento.cleanup();
  });

  it('sai com lang pt-BR, título nos metadados e estrutura tagged', async () => {
    const documento = await getDocument({ data: new Uint8Array(await gerarPdfRelatorio(LIBERADO)) })
      .promise;

    const { info } = (await documento.getMetadata()) as { info: Record<string, unknown> };
    expect(info['Title']).toBe('Relatório COPSOQ II · Clima e saúde 2026 · Padaria Aurora');
    expect(info['Language']).toBe('pt-BR');
    const marcacao: unknown = await documento.getMarkInfo();
    expect(marcacao instanceof Map ? marcacao.get('Marked') : marcacao).toBe(true);
    const arvore = JSON.stringify(await (await documento.getPage(1)).getStructTree());
    expect(arvore).toContain('"role":"H1"');
    expect(arvore).toContain('"role":"P"');
    await documento.cleanup();
  });

  it('não carrega nada do usuário logado nos metadados (só marca, projeto e empresa)', async () => {
    const documento = await getDocument({ data: new Uint8Array(await gerarPdfRelatorio(LIBERADO)) })
      .promise;

    const { info } = (await documento.getMetadata()) as { info: Record<string, unknown> };
    const campos = Object.keys(info).filter(
      (campo) =>
        ![
          'PDFFormatVersion',
          'Language',
          'IsLinearized',
          'IsAcroFormPresent',
          'IsXFAPresent',
          'IsCollectionPresent',
          'IsSignaturesPresent',
          'EncryptFilterName',
        ].includes(campo),
    );
    expect(campos.sort()).toEqual([
      'Author',
      'CreationDate',
      'Creator',
      'Producer',
      'Subject',
      'Title',
    ]);
    expect(info['Author']).toBe('Voir arteterapia');
    expect(info['Subject']).toBe('Resultados agregados e anônimos de Padaria Aurora');
    expect(info['Creator']).toBe('PDFKit');
    expect(info['Producer']).toBe('PDFKit');
    // A função só recebe o relatório (sem usuário, uid, e-mail ou token).
    expect(gerarPdfRelatorio.length).toBe(1);
    await documento.cleanup();
  });
});

describe('nomeArquivoPdf', () => {
  it('monta relatorio-copsoq-<empresa>-<projeto>-<data> em slug ASCII', () => {
    expect(nomeArquivoPdf(LIBERADO)).toBe(
      'relatorio-copsoq-padaria-aurora-clima-e-saude-2026-2026-04-02.pdf',
    );
  });

  it('não deixa passar aspas, quebras de linha ou barras para o Content-Disposition', () => {
    const nome = nomeArquivoPdf({
      ...LIBERADO,
      empresa: { id: 'x', nomeFantasia: 'Ação "RH"\r\nX-Injetado: 1' },
      projeto: { ...LIBERADO.projeto, nome: '../../etc/passwd' },
    });

    expect(nome).toBe('relatorio-copsoq-acao-rh-x-injetado-1-etc-passwd-2026-04-02.pdf');
    expect(nome).toMatch(/^[a-z0-9-]+\.pdf$/);
  });

  it('usa a data do dia em America/Sao_Paulo', () => {
    expect(nomeArquivoPdf({ ...LIBERADO, geradoEm: '2026-04-03T02:00:00.000Z' })).toMatch(
      /-2026-04-02\.pdf$/,
    );
  });
});

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((claro ?? 0) + 0.05) / ((escuro ?? 0) + 0.05);
}

describe('rodada 1 do Prumo (PDF)', () => {
  const longo = (base: string) => `${base} `.repeat(40).slice(0, 200);

  it('S2. nome do arquivo fica abaixo de 255 bytes com nomes de 200 caracteres', () => {
    const nome = nomeArquivoPdf({
      ...LIBERADO,
      empresa: { id: 'x', nomeFantasia: longo('Padaria Aurora Comércio de Pães') },
      projeto: { ...LIBERADO.projeto, nome: longo('Clima e saúde emocional') },
    });

    expect(Buffer.byteLength(nome)).toBeLessThan(255);
    expect(nome).toMatch(
      /^relatorio-copsoq-padaria-aurora[a-z0-9-]*[a-z0-9]-clima-e-saude[a-z0-9-]*[a-z0-9]-2026-04-02\.pdf$/,
    );
  });

  it('S2. nome fantasia longo na capa não passa da margem direita', async () => {
    const documento = await getDocument({
      data: new Uint8Array(
        await gerarPdfRelatorio({
          ...LIBERADO,
          empresa: { id: 'x', nomeFantasia: longo('Padaria Aurora Comércio') },
        }),
      ),
    }).promise;
    const itens = (await (await documento.getPage(1)).getTextContent()).items.filter(
      (item) => 'str' in item && item.str.startsWith('Padaria Aurora Comércio'),
    );

    expect(itens.length).toBeGreaterThan(0);
    for (const item of itens) {
      const x = 'transform' in item ? Number(item.transform[4]) : 0;
      const largura = 'width' in item ? item.width : 0;
      expect(x + largura).toBeLessThanOrEqual(595.28 - 48 + 0.5);
    }
    await documento.cleanup();
  });

  it('S3. falha interna no desenho vira Promise rejeitada, sem lançar de forma síncrona', async () => {
    const quebrado = {
      ...LIBERADO,
      resultado: { ...LIBERADO.resultado, dimensoes: null },
    } as unknown as RelatorioDoProjeto;

    let promessa: Promise<Buffer> | undefined;
    expect(() => {
      promessa = gerarPdfRelatorio(quebrado);
    }).not.toThrow();
    await expect(promessa).rejects.toThrow();
  });

  it('S4. sobretítulo "Relatório COPSOQ II" com contraste de pelo menos 4,5:1 sobre o verde da capa', () => {
    expect(contraste(CORES_SOBRETITULO.texto, CORES_SOBRETITULO.fundo)).toBeGreaterThanOrEqual(4.5);
  });
});
