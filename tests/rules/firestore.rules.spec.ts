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

  // Issue #3: empresas e projetos só pela `api` (Admin SDK), nem a própria empresa lê direto.
  it('nega à empresa ler a própria empresa e os próprios projetos direto no Firestore', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'empresas/e1'), { nomeFantasia: 'E1', ativa: true });
      await setDoc(doc(ctx.firestore(), 'empresas/e1/projetos/p1'), { nome: 'P1' });
    });
    const db = env
      .authenticatedContext('usuario-e1', { papel: 'empresa', empresaId: 'e1' })
      .firestore();
    await assertFails(getDoc(doc(db, 'empresas/e1')));
    await assertFails(getDoc(doc(db, 'empresas/e1/projetos/p1')));
    await assertFails(getDocs(collection(db, 'empresas/e1/projetos')));
  });

  it('nega escrita direta em projetos até para admin (escrita só pela api)', async () => {
    const db = env.authenticatedContext('admin-1', { papel: 'admin' }).firestore();
    await assertFails(setDoc(doc(db, 'empresas/e1/projetos/p1'), { nome: 'P1' }));
    await assertFails(getDocs(collection(db, 'empresas')));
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
