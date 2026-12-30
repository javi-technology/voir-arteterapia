import { getApps } from 'firebase-admin/app';
import { resolverDependencias } from './dependencias';
import type { VerificadorToken } from './auth/tipos';

describe('resolverDependencias', () => {
  it('usa as dependências passadas no lugar dos padrões', () => {
    const verificador: VerificadorToken = { verificar: vi.fn() };
    const relogio = () => new Date('2026-01-02T03:04:05Z');
    const gerarToken = () => 'fixo';

    const deps = resolverDependencias({ verificador, relogio, gerarToken });

    expect(deps.verificador).toBe(verificador);
    expect(deps.relogio()).toEqual(new Date('2026-01-02T03:04:05Z'));
    expect(deps.gerarToken()).toBe('fixo');
  });

  it('padrões: relógio na hora atual e token de coleta aleatório', () => {
    const deps = resolverDependencias();
    const antes = Date.now();

    expect(deps.relogio().getTime()).toBeGreaterThanOrEqual(antes);
    expect(deps.gerarToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('não inicializa o firebase-admin enquanto ninguém usa o banco (lazy)', () => {
    const deps = resolverDependencias();

    expect(deps.repositorioColeta).toBeDefined();
    expect(getApps()).toHaveLength(0);
  });
});
