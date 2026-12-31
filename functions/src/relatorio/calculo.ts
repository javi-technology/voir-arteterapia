import type {
  ConfiguracaoRelatorio,
  CortesFaixas,
  DimensaoCalculo,
  EscalaCalculo,
  Faixa,
  ModeloCalculo,
  RespostasIndividuais,
  ResultadoDimensao,
  ResultadoRelatorio,
  Sentido,
} from './tipos';

/**
 * Leva uma resposta da escala do item para 0–100 (primeiro valor = 0, último = 100), espelhando
 * itens invertidos. Valor que não está entre os valores da escala vira `null` e fica fora da média.
 */
export function normalizarResposta(
  valor: unknown,
  escala: EscalaCalculo,
  invertido: boolean,
): number | null {
  const { valores } = escala;
  const min = valores[0];
  const max = valores[valores.length - 1];
  if (typeof valor !== 'number' || min === undefined || max === undefined || min === max) {
    return null;
  }
  if (!valores.includes(valor)) return null;
  const normalizado = ((valor - min) / (max - min)) * 100;
  return invertido ? 100 - normalizado : normalizado;
}

/** Classifica a pontuação 0–100 conforme o sentido da dimensão e os cortes configurados. */
export function classificarFaixa(pontuacao: number, sentido: Sentido, cortes: CortesFaixas): Faixa {
  const alta = pontuacao >= cortes.corteSuperior;
  const baixa = pontuacao <= cortes.corteInferior;
  if (!alta && !baixa) return 'intermediario';
  const favoravel = sentido === 'maior-melhor' ? alta : baixa;
  return favoravel ? 'favoravel' : 'risco';
}

/**
 * Calcula o relatório de um projeto: para cada dimensão, a média dos itens normalizados de cada
 * pessoa e depois a média entre as pessoas (0–100, uma casa). Abaixo do limiar de respondentes
 * nada é exposto além da contagem.
 */
export function calcularRelatorio(
  modelo: ModeloCalculo,
  respostas: readonly RespostasIndividuais[],
  config: ConfiguracaoRelatorio,
): ResultadoRelatorio {
  const mediasPorPessoa = respostas.map((pessoa) =>
    modelo.dimensoes.map((dimensao) => mediaDaPessoa(pessoa, dimensao)),
  );
  const totalRespondentes = mediasPorPessoa.filter((medias) =>
    medias.some((media) => media !== null),
  ).length;
  const limiar = config.limiarMinimoRespondentes;

  if (totalRespondentes < limiar) {
    return { status: 'bloqueado', motivo: 'limiar', totalRespondentes, limiarMinimo: limiar };
  }

  const dimensoes = modelo.dimensoes.map((dimensao, indice): ResultadoDimensao => {
    const medias = mediasPorPessoa
      .map((porDimensao) => porDimensao[indice])
      .filter((media): media is number => typeof media === 'number');
    const base = {
      id: dimensao.id,
      nome: dimensao.nome,
      sentido: dimensao.sentido,
      respondentes: medias.length,
    };
    if (medias.length < limiar) return { ...base, pontuacao: null, faixa: null };
    const pontuacao = arredondar(media(medias));
    return {
      ...base,
      pontuacao,
      faixa: classificarFaixa(pontuacao, dimensao.sentido, config.faixas),
    };
  });

  const resumo: Record<Faixa, number> = { favoravel: 0, intermediario: 0, risco: 0 };
  for (const dimensao of dimensoes) {
    if (dimensao.faixa) resumo[dimensao.faixa] += 1;
  }

  return { status: 'liberado', totalRespondentes, dimensoes, resumo };
}

function mediaDaPessoa(pessoa: RespostasIndividuais, dimensao: DimensaoCalculo): number | null {
  const valores = dimensao.itens
    .map((item) => normalizarResposta(pessoa[item.id], item.escala, item.invertido === true))
    .filter((valor): valor is number => valor !== null);
  return valores.length > 0 ? media(valores) : null;
}

function media(valores: readonly number[]): number {
  return valores.reduce((soma, valor) => soma + valor, 0) / valores.length;
}

function arredondar(valor: number): number {
  return Math.round(valor * 10) / 10;
}
