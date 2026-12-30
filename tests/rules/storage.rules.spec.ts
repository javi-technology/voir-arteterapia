import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { getBytes, ref, uploadString } from 'firebase/storage';
import { createRulesTestEnvironment } from './env';

describe('regras do Cloud Storage (fechadas por padrão)', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnvironment();
  });

  afterAll(async () => {
    await env.cleanup();
  });

  beforeEach(async () => {
    await env.clearStorage();
  });

  it('nega upload anônimo', async () => {
    const storage = env.unauthenticatedContext().storage();
    await assertFails(uploadString(ref(storage, 'arquivos/a.txt'), 'oi'));
  });

  it('nega upload de usuário autenticado', async () => {
    const storage = env.authenticatedContext('usuario-teste').storage();
    await assertFails(uploadString(ref(storage, 'relatorios/r.txt'), 'oi'));
  });

  it('nega leitura de arquivo existente para usuário autenticado', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await uploadString(ref(ctx.storage(), 'relatorios/r.txt'), 'conteúdo');
    });
    const storage = env.authenticatedContext('usuario-teste').storage();
    await assertFails(getBytes(ref(storage, 'relatorios/r.txt')));
  });
});
