import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  getMetadata,
  listAll,
  ref,
  updateMetadata,
  uploadString,
} from 'firebase/storage';
import { createRulesTestEnvironment } from './env';
import { CONTEXTOS } from './matriz';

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

  // Issue #7: o sistema não usa o Storage (o PDF do relatório é gerado na api e não é gravado);
  // toda operação do cliente fica negada, em qualquer caminho.
  describe('matriz de produção (issue #7): nenhum caminho aberto ao cliente', () => {
    const ARQUIVOS = [
      'relatorios/emp-a/p1.pdf',
      'empresas/emp-a/logo.png',
      'publico/marca.svg',
      'raiz.txt',
    ];

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        for (const caminho of ARQUIVOS) {
          await uploadString(ref(ctx.storage(), caminho), 'conteúdo');
        }
      });
    });

    describe.each(CONTEXTOS)('$nome', ({ criar }) => {
      it.each(ARQUIVOS)('nega ler, gravar, alterar metadados e apagar %s', async (caminho) => {
        const arquivo = ref(criar(env).storage(), caminho);
        await assertFails(getBytes(arquivo));
        await assertFails(getDownloadURL(arquivo));
        await assertFails(getMetadata(arquivo));
        await assertFails(uploadString(arquivo, 'invadido'));
        await assertFails(updateMetadata(arquivo, { contentType: 'text/html' }));
        await assertFails(deleteObject(arquivo));
      });

      it.each(['', 'relatorios', 'empresas/emp-a'])('nega listar "%s"', async (pasta) => {
        await assertFails(listAll(ref(criar(env).storage(), pasta)));
      });
    });
  });
});
