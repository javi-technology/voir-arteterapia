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
/** 10/03/2027 12:00 em São Paulo: dentro do período do PROJETO. */
const DENTRO = new Date('2027-03-10T15:00:00Z');
const ANTES = new Date('2027-02-20T15:00:00Z');
const DEPOIS = new Date('2027-04-02T15:00:00Z');
const RESPOSTA = {
  respostas: { 'ritmo-1': 2, 'apoio-1': 4 },
  dia: '2027-03-10',
  versaoQuestionario: 'placeholder-1',
};
const ALVO_A = { empresaId: 'empresa-a', projetoId: 'projeto-a', token: TOKEN_1 };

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
    const resultado = await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);
    const coleta = { token: TOKEN_1, aberta: true };

    expect(resultado).toEqual({ ok: true, coleta, projeto: { ...PROJETO, coleta } });
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toEqual(coleta);
    expect(await repo.resolverToken(TOKEN_1)).toEqual({
      empresaId: 'empresa-a',
      projetoId: 'projeto-a',
    });
  });

  it('reabrir mantém o mesmo token (o link já distribuído continua valendo)', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);
    await repo.encerrarColeta('empresa-a', 'projeto-a');

    const resultado = await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_2, DENTRO);

    expect(resultado).toMatchObject({ ok: true, coleta: { token: TOKEN_1, aberta: true } });
    expect(await repo.resolverToken(TOKEN_2)).toBeNull();
  });

  it('encerrar marca aberta=false sem apagar o token', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);

    const resultado = await repo.encerrarColeta('empresa-a', 'projeto-a');
    const coleta = { token: TOKEN_1, aberta: false };

    // Projeto e empresa lidos na mesma transação da escrita (S1 da rodada 2).
    expect(resultado).toEqual({
      ok: true,
      coleta,
      projeto: { ...PROJETO, coleta },
      empresaAtiva: true,
    });
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toEqual(coleta);
  });

  it('encerrar devolve a empresa como estava na transação (inativa)', async () => {
    const coleta = { token: TOKEN_1, aberta: true };
    repo = await fixture.criar({
      empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'Empresa A', ativa: false } },
      projetos: { ...SEMENTE.projetos, 'empresa-a': { 'projeto-a': { ...PROJETO, coleta } } },
    });

    expect(await repo.encerrarColeta('empresa-a', 'projeto-a')).toMatchObject({
      ok: true,
      empresaAtiva: false,
    });
  });

  it('encerrar projeto ou empresa inexistente: projeto_nao_encontrado', async () => {
    expect(await repo.encerrarColeta('empresa-a', 'projeto-x')).toEqual({
      ok: false,
      erro: 'projeto_nao_encontrado',
    });
    expect(await repo.encerrarColeta('empresa-x', 'projeto-a')).toEqual({
      ok: false,
      erro: 'projeto_nao_encontrado',
    });
  });

  it('encerrar projeto sem link devolve sem_link e não cria nada', async () => {
    expect(await repo.encerrarColeta('empresa-a', 'projeto-a')).toEqual({
      ok: false,
      erro: 'sem_link',
    });
    expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toBeUndefined();
  });

  it('resolverToken devolve null para token desconhecido', async () => {
    expect(await repo.resolverToken(TOKEN_2)).toBeNull();
  });

  it('registra a resposta só no projeto indicado, exatamente com respostas, dia e versão', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);

    expect(await repo.registrarResposta(ALVO_A, RESPOSTA, DENTRO)).toBe(true);

    expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toEqual([RESPOSTA]);
    expect(await fixture.respostasGravadas('empresa-b', 'projeto-b')).toEqual([]);
  });

  it('cada resposta vira um documento próprio (id automático, sem agrupar por pessoa)', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);

    await repo.registrarResposta(ALVO_A, RESPOSTA, DENTRO);
    await repo.registrarResposta(ALVO_A, RESPOSTA, DENTRO);

    expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toHaveLength(2);
  });

  it('grava só os três campos do contrato, mesmo que receba outros', async () => {
    await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);

    await repo.registrarResposta(ALVO_A, { ...RESPOSTA, ip: '203.0.113.7' } as never, DENTRO);

    expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toEqual([RESPOSTA]);
  });

  describe('abrir revalida empresa e projeto na mesma operação (S1)', () => {
    it('projeto ou empresa inexistente: projeto_nao_encontrado, sem criar coletas/{token}', async () => {
      expect(await repo.abrirColeta('empresa-a', 'projeto-x', TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'projeto_nao_encontrado',
      });
      expect(await repo.abrirColeta('empresa-x', 'projeto-a', TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'projeto_nao_encontrado',
      });
      expect(await repo.resolverToken(TOKEN_1)).toBeNull();
    });

    it('empresa inativa: empresa_inativa, sem gerar link (só leitura, decidido pelo Vinicius)', async () => {
      repo = await fixture.criar({
        ...SEMENTE,
        empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'Empresa A', ativa: false } },
      });

      expect(await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
      expect(await repo.resolverToken(TOKEN_1)).toBeNull();
      expect((await repo.obterProjeto('empresa-a', 'projeto-a'))?.coleta).toBeUndefined();
    });

    it('projeto encerrado (pelo status ou depois do fim): projeto_encerrado', async () => {
      expect(await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DEPOIS)).toEqual({
        ok: false,
        erro: 'projeto_encerrado',
      });
      repo = await fixture.criar({
        ...SEMENTE,
        projetos: {
          ...SEMENTE.projetos,
          'empresa-a': { 'projeto-a': { ...PROJETO, status: 'encerrado' } },
        },
      });
      expect(await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'projeto_encerrado',
      });
      expect(await repo.resolverToken(TOKEN_1)).toBeNull();
    });

    it('antes do início pode abrir (o link já pode ser distribuído)', async () => {
      expect(await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, ANTES)).toMatchObject({
        ok: true,
      });
    });
  });

  describe('registrar revalida a coleta na mesma operação da gravação (S1)', () => {
    const recusa = async (alvo = ALVO_A, agora = DENTRO) => {
      expect(await repo.registrarResposta(alvo, RESPOSTA, agora)).toBe(false);
      expect(await fixture.respostasGravadas('empresa-a', 'projeto-a')).toEqual([]);
    };

    it('sem link, link fechado ou token diferente do projeto: não grava', async () => {
      await recusa();
      await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);
      await recusa({ ...ALVO_A, token: TOKEN_2 });
      await repo.encerrarColeta('empresa-a', 'projeto-a');
      await recusa();
    });

    it('antes do início ou depois do fim: não grava', async () => {
      await repo.abrirColeta('empresa-a', 'projeto-a', TOKEN_1, DENTRO);
      await recusa(ALVO_A, ANTES);
      await recusa(ALVO_A, DEPOIS);
    });

    it('empresa inativa ou projeto encerrado depois de aberto o link: não grava', async () => {
      const coleta = { token: TOKEN_1, aberta: true };
      repo = await fixture.criar({
        ...SEMENTE,
        empresas: { ...SEMENTE.empresas, 'empresa-a': { nomeFantasia: 'Empresa A', ativa: false } },
        projetos: { ...SEMENTE.projetos, 'empresa-a': { 'projeto-a': { ...PROJETO, coleta } } },
      });
      await recusa();
      repo = await fixture.criar({
        ...SEMENTE,
        projetos: {
          ...SEMENTE.projetos,
          'empresa-a': { 'projeto-a': { ...PROJETO, status: 'encerrado', coleta } },
        },
      });
      await recusa();
    });

    it('projeto ou empresa inexistente: não grava', async () => {
      expect(
        await repo.registrarResposta({ ...ALVO_A, projetoId: 'projeto-x' }, RESPOSTA, DENTRO),
      ).toBe(false);
      expect(
        await repo.registrarResposta({ ...ALVO_A, empresaId: 'empresa-x' }, RESPOSTA, DENTRO),
      ).toBe(false);
    });
  });

  it('projeto da semente que já tem link: o token resolve para ele', async () => {
    repo = await fixture.criar({
      ...SEMENTE,
      projetos: {
        ...SEMENTE.projetos,
        'empresa-a': { 'projeto-a': { ...PROJETO, coleta: { token: TOKEN_1, aberta: true } } },
      },
    });

    expect(await repo.resolverToken(TOKEN_1)).toEqual({
      empresaId: 'empresa-a',
      projetoId: 'projeto-a',
    });
    expect(await repo.registrarResposta(ALVO_A, RESPOSTA, DENTRO)).toBe(true);
  });

  describe('IDs fora do formato de segmento único (I2)', () => {
    const invalidos = ['a/b', 'projeto-a/respostas/r1', '.', '..', '__x__', '', 'x'.repeat(129)];

    it.each(invalidos)('%j é tratado como inexistente em toda operação', async (id) => {
      expect(await repo.obterProjeto('empresa-a', id)).toBeNull();
      expect(await repo.obterProjeto(id, 'projeto-a')).toBeNull();
      expect(await repo.obterEmpresa(id)).toBeNull();
      expect(await repo.abrirColeta('empresa-a', id, TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'projeto_nao_encontrado',
      });
      expect(await repo.abrirColeta(id, 'projeto-a', TOKEN_1, DENTRO)).toEqual({
        ok: false,
        erro: 'projeto_nao_encontrado',
      });
      expect(await repo.encerrarColeta('empresa-a', id)).toEqual({
        ok: false,
        erro: 'projeto_nao_encontrado',
      });
      expect(await repo.registrarResposta({ ...ALVO_A, projetoId: id }, RESPOSTA, DENTRO)).toBe(
        false,
      );
      expect(await repo.resolverToken(TOKEN_1)).toBeNull();
    });
  });
}
