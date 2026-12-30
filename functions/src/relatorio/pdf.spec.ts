import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { gerarPdfRelatorio, nomeArquivoPdf } from './pdf';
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
  await documento.destroy();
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
  },
  questionario: { id: 'copsoq-ii-placeholder', versao: 'placeholder-1' },
  configuracao: {
    limiarMinimoRespondentes: 5,
    faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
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
      'quanto maior, pior',
      'Risco',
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
        resultado: { status: 'bloqueado', totalRespondentes: 2, limiarMinimo: 5 },
      }),
    ).rejects.toThrow('Relatório bloqueado');
  });
});

describe('nomeArquivoPdf', () => {
  it('monta um nome seguro a partir do nome do projeto', () => {
    expect(nomeArquivoPdf('Clima e Saúde 2026 / RH')).toBe(
      'relatorio-copsoq-clima-e-saude-2026-rh.pdf',
    );
    expect(nomeArquivoPdf('***')).toBe('relatorio-copsoq.pdf');
  });
});
