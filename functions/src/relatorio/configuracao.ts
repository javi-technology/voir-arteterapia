import type { ConfiguracaoRelatorio } from './tipos';

/**
 * PENDENTE (DoR da issue #5, Vinicius/cliente): fórmula oficial e faixas do COPSOQ II e limiar
 * mínimo de respondentes. Enquanto não chegam, vale este padrão: pontuação 0–100 por dimensão
 * (média dos itens normalizados), faixas em terços e relatório bloqueado abaixo de 5 pessoas.
 * Para trocar, mude só este objeto; os testes de `validarConfiguracaoRelatorio` protegem a forma.
 */
export const CONFIGURACAO_RELATORIO_PADRAO: ConfiguracaoRelatorio = {
  limiarMinimoRespondentes: 5,
  faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
  // Decisão do Vinicius: a faixa `risco` aparece como "Atenção" (o id interno continua `risco`).
  rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
};

/** Lista os problemas da configuração (vazia quando ela é válida). */
export function validarConfiguracaoRelatorio(config: ConfiguracaoRelatorio): string[] {
  const erros: string[] = [];
  if (!Number.isInteger(config.limiarMinimoRespondentes) || config.limiarMinimoRespondentes < 1) {
    erros.push('limiarMinimoRespondentes deve ser inteiro maior ou igual a 1');
  }
  const { corteInferior, corteSuperior } = config.faixas;
  if (!(corteInferior >= 0 && corteSuperior <= 100 && corteInferior < corteSuperior)) {
    erros.push('corteInferior deve ser menor que corteSuperior, ambos entre 0 e 100');
  }
  return erros;
}
