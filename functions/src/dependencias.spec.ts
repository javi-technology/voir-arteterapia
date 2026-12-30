import { getApps } from 'firebase-admin/app';
import { resolverDependencias } from './dependencias';
import { CONFIGURACAO_RELATORIO_PADRAO } from './relatorio/configuracao';
import { QUESTIONARIO } from './questionario/definicao';

describe('resolverDependencias (campos do relatório)', () => {
  it('usa questionário vigente e configuração PENDENTE por padrão', () => {
    const deps = resolverDependencias();

    expect(deps.questionarioRelatorio).toBe(QUESTIONARIO);
    expect(deps.configuracaoRelatorio).toBe(CONFIGURACAO_RELATORIO_PADRAO);
  });

  it('não inicializa o firebase-admin só por montar a fonte do relatório (lazy)', () => {
    const deps = resolverDependencias();

    expect(deps.fonteRelatorio).toBeDefined();
    expect(getApps()).toHaveLength(0);
  });
});
