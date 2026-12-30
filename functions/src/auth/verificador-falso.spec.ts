import { criarVerificadorFalso, TOKENS_TESTE } from './verificador-falso';

describe('verificador falso (para testes das rotas)', () => {
  const verificador = criarVerificadorFalso();

  it('reconhece os tokens de teste de admin e das empresas A e B', async () => {
    await expect(verificador.verificar(TOKENS_TESTE.admin)).resolves.toEqual({
      uid: 'uid-admin',
      papel: 'admin',
    });
    await expect(verificador.verificar(TOKENS_TESTE.empresaA)).resolves.toEqual({
      uid: 'uid-empresa-a',
      papel: 'empresa',
      empresaId: 'emp-a',
    });
    await expect(verificador.verificar(TOKENS_TESTE.empresaB)).resolves.toEqual({
      uid: 'uid-empresa-b',
      papel: 'empresa',
      empresaId: 'emp-b',
    });
  });

  it('rejeita qualquer outro token', async () => {
    await expect(verificador.verificar('outro')).rejects.toThrow();
  });
});
