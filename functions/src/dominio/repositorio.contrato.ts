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
 * `criar` recebe o instante fixo que o repositório deve usar como data de criação.
 */
export function contratoRepositorioEmpresas(
  criar: (agora: Date) => Promise<RepositorioEmpresas> | RepositorioEmpresas,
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

    expect(alterada).toEqual({ ...e, ativa: false, contatoNome: 'Novo' });
    expect(await repo.obterEmpresa(e.id)).toEqual(alterada);
  });

  it('alterar empresa inexistente devolve null e não cria nada', async () => {
    expect(await repo.alterarEmpresa('nao-existe', { ativa: false })).toBeNull();
    expect(await repo.listarEmpresas()).toEqual([]);
  });

  it('cria projeto ativo vinculado à empresa e o consulta só pela empresa dona', async () => {
    const a = await repo.criarEmpresa(dadosEmpresa('A'));
    const b = await repo.criarEmpresa(dadosEmpresa('B'));

    const p = await repo.criarProjeto(a.id, dadosProjeto('Clima'));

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
    await repo.criarProjeto(a.id, { ...dadosProjeto('Antigo'), inicioColeta: '2026-01-01' });
    await repo.criarProjeto(a.id, dadosProjeto('Novo'));
    await repo.criarProjeto(b.id, dadosProjeto('Da B'));

    expect((await repo.listarProjetos(a.id)).map((p) => p.nome)).toEqual(['Novo', 'Antigo']);
    expect((await repo.listarProjetos(b.id)).map((p) => p.nome)).toEqual(['Da B']);
  });

  it('altera projeto só pela empresa dona', async () => {
    const a = await repo.criarEmpresa(dadosEmpresa('A'));
    const b = await repo.criarEmpresa(dadosEmpresa('B'));
    const p = await repo.criarProjeto(a.id, dadosProjeto('Clima'));

    expect(await repo.alterarProjeto(b.id, p.id, { status: 'encerrado' })).toBeNull();
    expect((await repo.obterProjeto(a.id, p.id))?.status).toBe('ativo');

    const alterado = await repo.alterarProjeto(a.id, p.id, { status: 'encerrado' });
    expect(alterado).toEqual({ ...p, status: 'encerrado' });
  });
}
