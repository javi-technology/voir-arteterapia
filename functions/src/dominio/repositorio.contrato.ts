import type { RepositorioEmpresas } from './repositorio';

const dadosEmpresa = (nome: string) => ({
  nomeFantasia: nome,
  razaoSocial: `${nome} Ltda`,
  cnpj: null,
  contatoNome: 'Contato',
  contatoEmail: 'contato@exemplo.com',
});

const dadosProjeto = (nome: string) => ({
  nome,
  inicioColeta: '2027-03-01',
  fimColeta: '2027-03-31',
});

/**
 * Suíte de contrato do repositório: toda implementação (memória e Firestore) precisa passar.
 * `criar` recebe o instante fixo que o repositório deve usar como data de criação e, quando
 * informado, o limite defensivo das listagens.
 */
export function contratoRepositorioEmpresas(
  criar: (
    agora: Date,
    limiteListagem?: number,
  ) => Promise<RepositorioEmpresas> | RepositorioEmpresas,
): void {
  const agora = new Date('2027-01-15T12:00:00.000Z');
  let repo: RepositorioEmpresas;

  beforeEach(async () => {
    repo = await criar(agora);
  });

  it('cria empresa ativa com id e criadaEm do relógio, e a consulta pelo id', async () => {
    const criada = await repo.criarEmpresa(dadosEmpresa('Alfa'));

    expect(criada).toEqual({
      ...dadosEmpresa('Alfa'),
      id: expect.any(String) as string,
      ativa: true,
      criadaEm: agora.toISOString(),
    });
    expect(await repo.obterEmpresa(criada.id)).toEqual(criada);
  });

  it('devolve null para empresa inexistente', async () => {
    expect(await repo.obterEmpresa('nao-existe')).toBeNull();
  });

  it('lista empresas em ordem alfabética de nome fantasia', async () => {
    await repo.criarEmpresa(dadosEmpresa('Gama'));
    await repo.criarEmpresa(dadosEmpresa('alfa'));
    await repo.criarEmpresa(dadosEmpresa('Beta'));

    expect((await repo.listarEmpresas()).map((e) => e.nomeFantasia)).toEqual([
      'alfa',
      'Beta',
      'Gama',
    ]);
  });

  it('altera campos parcialmente (inclusive encerrar) e devolve o estado novo', async () => {
    const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));

    const alterada = await repo.alterarEmpresa(e.id, { ativa: false, contatoNome: 'Novo' });

    expect(alterada).toEqual({ ok: true, valor: { ...e, ativa: false, contatoNome: 'Novo' } });
    expect(await repo.obterEmpresa(e.id)).toEqual({ ...e, ativa: false, contatoNome: 'Novo' });
  });

  it('alterar empresa inexistente devolve nao_encontrado e não cria nada', async () => {
    expect(await repo.alterarEmpresa('nao-existe', { ativa: false })).toEqual({
      ok: false,
      erro: 'nao_encontrado',
    });
    expect(await repo.listarEmpresas()).toEqual([]);
  });

  it('cria projeto ativo vinculado à empresa e o consulta só pela empresa dona', async () => {
    const a = await repo.criarEmpresa(dadosEmpresa('A'));
    const b = await repo.criarEmpresa(dadosEmpresa('B'));

    const p = await criarProjetoOk(a.id, dadosProjeto('Clima'));

    expect(p).toEqual({
      ...dadosProjeto('Clima'),
      id: expect.any(String) as string,
      empresaId: a.id,
      status: 'ativo',
      criadoEm: agora.toISOString(),
    });
    expect(await repo.obterProjeto(a.id, p.id)).toEqual(p);
    expect(await repo.obterProjeto(b.id, p.id)).toBeNull();
  });

  it('lista só os projetos da empresa pedida, do mais recente para o mais antigo por início', async () => {
    const a = await repo.criarEmpresa(dadosEmpresa('A'));
    const b = await repo.criarEmpresa(dadosEmpresa('B'));
    await criarProjetoOk(a.id, { ...dadosProjeto('Antigo'), inicioColeta: '2026-01-01' });
    await criarProjetoOk(a.id, dadosProjeto('Novo'));
    await criarProjetoOk(b.id, dadosProjeto('Da B'));

    expect((await repo.listarProjetos(a.id)).map((p) => p.nome)).toEqual(['Novo', 'Antigo']);
    expect((await repo.listarProjetos(b.id)).map((p) => p.nome)).toEqual(['Da B']);
  });

  it('altera projeto só pela empresa dona', async () => {
    const a = await repo.criarEmpresa(dadosEmpresa('A'));
    const b = await repo.criarEmpresa(dadosEmpresa('B'));
    const p = await criarProjetoOk(a.id, dadosProjeto('Clima'));

    expect(await repo.alterarProjeto(b.id, p.id, { status: 'encerrado' })).toEqual({
      ok: false,
      erro: 'nao_encontrado',
    });
    expect((await repo.obterProjeto(a.id, p.id))?.status).toBe('ativo');

    const alterado = await repo.alterarProjeto(a.id, p.id, { status: 'encerrado' });
    expect(alterado).toEqual({
      ok: true,
      valor: { ...p, status: 'encerrado' },
      empresaAtiva: true,
    });
  });

  describe('empresa inativa fica só leitura (decidido pelo Vinicius), checado na transação', () => {
    it('empresa inativa só aceita reativar (ativa: true)', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      await repo.alterarEmpresa(e.id, { ativa: false });

      expect(await repo.alterarEmpresa(e.id, { contatoNome: 'Outro' })).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
      expect(await repo.alterarEmpresa(e.id, { ativa: false })).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
      expect((await repo.obterEmpresa(e.id))?.contatoNome).toBe('Contato');

      expect(await repo.alterarEmpresa(e.id, { ativa: true })).toEqual({
        ok: true,
        valor: { ...e, ativa: true },
      });
    });

    it('criar projeto: empresa inexistente dá nao_encontrado e inativa dá empresa_inativa', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      await repo.alterarEmpresa(e.id, { ativa: false });

      expect(await repo.criarProjeto('nao-existe', dadosProjeto('X'))).toEqual({
        ok: false,
        erro: 'nao_encontrado',
      });
      expect(await repo.criarProjeto(e.id, dadosProjeto('X'))).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
      expect(await repo.listarProjetos(e.id)).toEqual([]);
    });

    it('projeto de empresa inativa: não edita, não estende prazo nem reabre; só encerra', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      const p = await criarProjetoOk(e.id, dadosProjeto('Clima'));
      await repo.alterarEmpresa(e.id, { ativa: false });

      for (const alteracao of [
        { nome: 'Outro' },
        { fimColeta: '2028-12-31' },
        { status: 'ativo' as const },
        { status: 'encerrado' as const, nome: 'Outro' },
      ]) {
        expect(await repo.alterarProjeto(e.id, p.id, alteracao)).toEqual({
          ok: false,
          erro: 'empresa_inativa',
        });
      }
      expect(await repo.obterProjeto(e.id, p.id)).toEqual(p);

      expect(await repo.alterarProjeto(e.id, p.id, { status: 'encerrado' })).toEqual({
        ok: true,
        valor: { ...p, status: 'encerrado' },
        empresaAtiva: false,
      });
      expect(await repo.alterarProjeto(e.id, p.id, { status: 'ativo' })).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
    });
  });

  describe('período validado contra o valor gravado, dentro da transação', () => {
    it('recusa alteração que deixa o fim antes do início (periodo_invalido), sem gravar', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      const p = await criarProjetoOk(e.id, dadosProjeto('Clima'));

      expect(await repo.alterarProjeto(e.id, p.id, { fimColeta: '2027-02-01' })).toEqual({
        ok: false,
        erro: 'periodo_invalido',
      });
      expect(await repo.alterarProjeto(e.id, p.id, { inicioColeta: '2027-04-01' })).toEqual({
        ok: false,
        erro: 'periodo_invalido',
      });
      expect(await repo.obterProjeto(e.id, p.id)).toEqual(p);
    });

    it('concorrência: duas edições de período que só se invertem juntas, uma é recusada', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      const p = await criarProjetoOk(e.id, dadosProjeto('Clima'));

      const resultados = await Promise.all([
        repo.alterarProjeto(e.id, p.id, { inicioColeta: '2027-03-20' }),
        repo.alterarProjeto(e.id, p.id, { fimColeta: '2027-03-10' }),
      ]);

      expect(resultados.filter((r) => r.ok)).toHaveLength(1);
      expect(resultados.filter((r) => !r.ok)).toEqual([{ ok: false, erro: 'periodo_invalido' }]);
      const final = await repo.obterProjeto(e.id, p.id);
      expect(final && final.fimColeta >= final.inicioColeta).toBe(true);
    });

    it('concorrência: encerrar a empresa e editar o projeto ao mesmo tempo nunca deixa edição depois do encerramento', async () => {
      const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
      const p = await criarProjetoOk(e.id, dadosProjeto('Clima'));

      const [encerrar, editar] = await Promise.all([
        repo.alterarEmpresa(e.id, { ativa: false }),
        repo.alterarProjeto(e.id, p.id, { nome: 'Editado' }),
      ]);

      expect(encerrar.ok).toBe(true);
      const final = await repo.obterProjeto(e.id, p.id);
      expect(final?.nome).toBe(editar.ok ? 'Editado' : 'Clima');
      if (!editar.ok) expect(editar.erro).toBe('empresa_inativa');
      // Depois do encerramento, nenhuma edição passa.
      expect(await repo.alterarProjeto(e.id, p.id, { nome: 'Tarde' })).toEqual({
        ok: false,
        erro: 'empresa_inativa',
      });
    });
  });

  describe('ids malformados nunca viram caminho aninhado (B1)', () => {
    it.each(['e1/projetos/p1', 'a/b', '..', '.', '__name__', ''])(
      'id %j: consulta devolve null e alteração devolve nao_encontrado, sem gravar',
      async (id) => {
        const e = await repo.criarEmpresa(dadosEmpresa('Alfa'));
        const p = await criarProjetoOk(e.id, dadosProjeto('Clima'));
        const aninhado = `${e.id}/projetos/${p.id}`;

        expect(await repo.obterEmpresa(id)).toBeNull();
        expect(await repo.obterEmpresa(aninhado)).toBeNull();
        expect(await repo.obterProjeto(e.id, id)).toBeNull();
        expect(await repo.obterProjeto(id, p.id)).toBeNull();
        expect(await repo.listarProjetos(id)).toEqual([]);
        expect(await repo.alterarEmpresa(aninhado, { contatoNome: 'Invasor' })).toEqual({
          ok: false,
          erro: 'nao_encontrado',
        });
        expect(await repo.alterarEmpresa(id, { contatoNome: 'Invasor' })).toEqual({
          ok: false,
          erro: 'nao_encontrado',
        });
        expect(await repo.alterarProjeto(e.id, id, { nome: 'Invasor' })).toEqual({
          ok: false,
          erro: 'nao_encontrado',
        });
        expect(await repo.criarProjeto(id, dadosProjeto('X'))).toEqual({
          ok: false,
          erro: 'nao_encontrado',
        });
        expect(await repo.obterProjeto(e.id, p.id)).toEqual(p);
      },
    );
  });

  it('listagens respeitam o limite defensivo', async () => {
    const limitado = await criar(agora, 2);
    const e = await limitado.criarEmpresa(dadosEmpresa('A'));
    await limitado.criarEmpresa(dadosEmpresa('B'));
    await limitado.criarEmpresa(dadosEmpresa('C'));
    for (const nome of ['P1', 'P2', 'P3']) {
      const r = await limitado.criarProjeto(e.id, dadosProjeto(nome));
      expect(r.ok).toBe(true);
    }

    expect(await limitado.listarEmpresas()).toHaveLength(2);
    expect(await limitado.listarProjetos(e.id)).toHaveLength(2);
  });

  async function criarProjetoOk(empresaId: string, dados: ReturnType<typeof dadosProjeto>) {
    const r = await repo.criarProjeto(empresaId, dados);
    if (!r.ok) throw new Error(`criarProjeto falhou: ${r.erro}`);
    return r.valor;
  }
}
