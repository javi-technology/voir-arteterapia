import { contratoRepositorioEmpresas } from './repositorio.contrato';
import { RepositorioEmpresasEmMemoria } from './repositorio-memoria';

describe('RepositorioEmpresasEmMemoria', () => {
  contratoRepositorioEmpresas(
    (agora, limite) => new RepositorioEmpresasEmMemoria(() => agora, limite),
  );
});

describe('RepositorioEmpresasEmMemoria.semear (só testes)', () => {
  it('grava empresa com id fixo, para casar com os TOKENS_TESTE da #2', async () => {
    const repo = new RepositorioEmpresasEmMemoria();
    const empresa = {
      id: 'emp-a',
      nomeFantasia: 'A',
      razaoSocial: 'A Ltda',
      cnpj: null,
      contatoNome: 'C',
      contatoEmail: 'c@a.com',
      ativa: true,
      criadaEm: '2027-01-01T00:00:00.000Z',
    };

    repo.semear(empresa);

    expect(await repo.obterEmpresa('emp-a')).toEqual(empresa);
    expect(await repo.listarProjetos('emp-a')).toEqual([]);
  });
});
