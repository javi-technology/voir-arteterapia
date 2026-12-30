import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { createRulesTestEnvironment } from './env';

describe('regras do Firestore (fechadas por padrão)', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await createRulesTestEnvironment();
  });

  afterAll(async () => {
    await env.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
  });

  it('nega leitura anônima de documento', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'qualquer/coisa')));
  });

  it('nega escrita anônima de documento', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'qualquer/coisa'), { a: 1 }));
  });

  it('nega listagem para usuário autenticado', async () => {
    const db = env.authenticatedContext('usuario-teste').firestore();
    await assertFails(getDocs(collection(db, 'empresas')));
  });

  it('nega escrita para usuário autenticado', async () => {
    const db = env.authenticatedContext('usuario-teste').firestore();
    await assertFails(setDoc(doc(db, 'empresas/e1'), { nome: 'Teste' }));
  });

  it('nega leitura de documento existente para usuário autenticado', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'empresas/e1'), { nome: 'Teste' });
    });
    const db = env.authenticatedContext('usuario-teste').firestore();
    await assertFails(getDoc(doc(db, 'empresas/e1')));
  });

  describe('com papéis do sistema (custom claims): o acesso é só pela api', () => {
    const ADMIN = { papel: 'admin' };
    const EMPRESA_A = { papel: 'empresa', empresaId: 'emp-a' };

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'empresas/emp-a'), { nomeFantasia: 'A' });
        await setDoc(doc(ctx.firestore(), 'empresas/emp-b'), { nomeFantasia: 'B' });
      });
    });

    it('nega ao admin leitura e escrita direta', async () => {
      const db = env.authenticatedContext('uid-admin', ADMIN).firestore();
      await assertFails(getDoc(doc(db, 'empresas/emp-a')));
      await assertFails(getDocs(collection(db, 'empresas')));
      await assertFails(setDoc(doc(db, 'empresas/emp-a'), { nomeFantasia: 'X' }));
    });

    it('nega à empresa A ler ou alterar a própria empresa diretamente', async () => {
      const db = env.authenticatedContext('uid-a', EMPRESA_A).firestore();
      await assertFails(getDoc(doc(db, 'empresas/emp-a')));
      await assertFails(setDoc(doc(db, 'empresas/emp-a'), { nomeFantasia: 'X' }));
    });

    it('nega à empresa A ler ou alterar a empresa B', async () => {
      const db = env.authenticatedContext('uid-a', EMPRESA_A).firestore();
      await assertFails(getDoc(doc(db, 'empresas/emp-b')));
      await assertFails(setDoc(doc(db, 'empresas/emp-b/projetos/p1'), { nome: 'X' }));
    });
  });
});
