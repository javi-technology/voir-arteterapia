import { CONFIGURACAO_RELATORIO_PADRAO, validarConfiguracaoRelatorio } from './configuracao';

describe('configuração do relatório (PENDENTE de DoR)', () => {
  it('centraliza os rótulos das faixas: a faixa de pior resultado se chama "Atenção" (decisão do Vinicius)', () => {
    expect(CONFIGURACAO_RELATORIO_PADRAO.rotulosFaixas.risco).toBe('Atenção');
  });

  it('usa limiar mínimo de 5 respondentes e cortes em terços por padrão', () => {
    expect(CONFIGURACAO_RELATORIO_PADRAO).toEqual({
      limiarMinimoRespondentes: 5,
      faixas: { corteInferior: 33.3, corteSuperior: 66.7 },
      rotulosFaixas: { favoravel: 'Favorável', intermediario: 'Intermediário', risco: 'Atenção' },
    });
    expect(validarConfiguracaoRelatorio(CONFIGURACAO_RELATORIO_PADRAO)).toEqual([]);
  });

  it('recusa limiar que não é inteiro positivo', () => {
    const { faixas, rotulosFaixas } = CONFIGURACAO_RELATORIO_PADRAO;
    expect(
      validarConfiguracaoRelatorio({ limiarMinimoRespondentes: 0, faixas, rotulosFaixas }),
    ).toContain('limiarMinimoRespondentes deve ser inteiro maior ou igual a 1');
    expect(
      validarConfiguracaoRelatorio({ limiarMinimoRespondentes: 2.5, faixas, rotulosFaixas }),
    ).toHaveLength(1);
  });

  it('recusa cortes fora de 0–100 ou com o inferior maior ou igual ao superior', () => {
    const base = {
      limiarMinimoRespondentes: 5,
      rotulosFaixas: CONFIGURACAO_RELATORIO_PADRAO.rotulosFaixas,
    };
    expect(
      validarConfiguracaoRelatorio({ ...base, faixas: { corteInferior: 70, corteSuperior: 30 } }),
    ).toContain('corteInferior deve ser menor que corteSuperior, ambos entre 0 e 100');
    expect(
      validarConfiguracaoRelatorio({ ...base, faixas: { corteInferior: -1, corteSuperior: 50 } }),
    ).toHaveLength(1);
    expect(
      validarConfiguracaoRelatorio({ ...base, faixas: { corteInferior: 10, corteSuperior: 101 } }),
    ).toHaveLength(1);
  });
});
