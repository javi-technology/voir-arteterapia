import type { RepositorioColeta } from './repositorio';
import type { ProjetoColeta } from './situacao';

/** Dados iniciais que o contrato precisa gravar antes de cada teste. */
export interface Semente {
  empresas: Record<string, { nomeFantasia: string; ativa: boolean }>;
  projetos: Record<string, Record<string, ProjetoColeta>>;
}

export interface Fixture {
  criar(semente: Semente): Promise<RepositorioColeta>;
  /** Lê os documentos gravados em `empresas/{e}/projetos/{p}/respostas` (sem o id). */
  respostasGravadas(empresaId: string, projetoId: string): Promise<object[]>;
}

const PROJETO: ProjetoColeta = {
  nome: 'Clima 2027',
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
  status: 'ativo',
};

export const SEMENTE: Semente = {
  empresas: {
    'empresa-a': { nomeFantasia: 'Empresa A', ativa: true },
    'empresa-b': { nomeFantasia: 'Empresa B', ativa: true },
  },
  projetos: {
    'empresa-a': { 'projeto-a': PROJETO },
    'empresa-b': { 'projeto-b': { ...PROJETO, nome: 'Projeto B' } },
  },
};

const TOKEN_1 = 'a'.repeat(43);
const TOKEN_2 = 'b'.repeat(43);

/** Contrato único do repositório: roda contra a memória (unitário) e o Firestore (emulador). */
export function contratoRepositorioColeta(fixture: Fixture): void {
  let repo: RepositorioColeta;

  beforeEach(async () => {
    repo = await fixture.criar(SEMENTE);
  });

  it('lê o projeto da empresa e devolve null para projeto de outra empresa ou inexistente', async () => {
    expect(await repo.obterProjeto('empresa-a', 'projeto-a')).toEqual(PROJETO);
    expect(await repo.obterProjeto('empresa-a', 'projeto-b')).toBeNull();
    expect(await repo.obterProjeto('empresa-x', 'projeto-a')).toBeNull();
  });

  it('lê a empresa e devolve null quando não existe', async () => {
    expect(await repo.obterEmpresa('empresa-a')).toEqual({
      nomeFantasia: 'Empresa A',
      ativa: true,
    });
    expect(await repo.obterEmpresa('empresa-x')).toBeNull();
  });

  it('abrir gera o link com o token novo, grava coletas/{token} e marca aberta', async () => {
    const coleta = await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1);

    expect(coleta).toEqual({ token: TOKEN_1, aberta: true });
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toEqual(coleta);
    expect(await repo.resolverToken(TOKEN_1)).toEqual({
      empresaId: 'empresa-a',
      projetoId: 'projeto-a',
    });
  });

  it('reabrir mantém o mesmo token (o link já distribuído continua valendo)', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1);
    await repo.encerrarColeta('empresa-a', 'projeto-a');

    const coleta = await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_2);

    expect(coleta).toEqual({ token: TOKEN_1, aberta: true });
    expect(await repo.resolverToken(TOKEN_2)).toBeNull();
  });

  it('encerrar marca aberta=false sem apagar o token', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1);

    const coleta = await repo.encerrarColeta('empresa-a', 'projeto-a');

    expect(coleta).toEqual({ token: TOKEN_1, aberta: false });
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toEqual(coleta);
  });

  it('encerrar projeto sem link devolve null e não cria nada', async () => {
    expect(await repo.encerrarColeta('empresa-a', 'projeto-a')).toBeNull();
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toBeUndefined();
  });

  it('resolverToken devolve null para token desconhecido', async () => {
    expect(await repo.resolverToken(TOKEN_2)).toBeNull();
  });

  it('registra a resposta só no projeto indicado, exatamente com respostas, dia e versão', async () => {
    const resposta = {
      respostas: { 'ritmo-1': 2, 'apoio-1': 4 },
      dia: '2027-03-10',
      versaoQuestionario: 'placeholder-1',
    };

    await repo.registrarResposta('empresa-a', 'projeto-a', resposta);

    expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toEqual([resposta]);
    expect(await fixture.respostasGravadas('empresa-b', 'projeto-b')).toEqual([]);
  });

  it('cada resposta vira um documento próprio (id automático, sem agrupar por pessoa)', async () => {
    const resposta = { respostas: { 'ritmo-1': 1 }, dia: '2027-03-10', versaoQuestionario: 'v' };

    await repo.registrarResposta('empresa-a', 'projeto-a', resposta);
    await repo.registrarResposta('empresa-a', 'projeto-a', resposta);

    expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toHaveLength(2);
  });
}
