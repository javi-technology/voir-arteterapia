import { contratoRepositorioColeta } from './repositorio.contrato';
import {
  criarRepositorioColetaMemoria,
  type RepositorioColetaMemoria,
} from './repositorio-memoria';

describe('RepositorioColeta em memória (falso dos testes)', () => {
  let repo: RepositorioColetaMemoria;

  contratoRepositorioColeta({
    criar: (semente) => {
      repo = criarRepositorioColetaMemoria(semente);
      return Promise.resolve(repo);
    },
    respostasGravadas: (empresaId, projetoId) =>
      Promise.resolve(repo.respostas(empresaId, projetoId)),
  });

  it('não compartilha estado com a semente (cópia profunda)', async () => {
    const semente = {
      empresas: { e: { nomeFantasia: 'E', ativa: true } },
      projetos: {
        e: {
          p: {
            nome: 'P',
            inicioColeta: '2027-01-01',
            fimColeta: '2027-01-02',
            status: 'ativo' as const,
          },
        },
      },
    };
    const outro = criarRepositorioColetaMemoria(semente);

    await outro.abrirColeta('e', 'p', 'c'.repeat(43), new Date('2027-01-01T15:00:00Z'));

    expect(semente.projetos.e.p).not.toHaveProperty('coleta');
  });
});
