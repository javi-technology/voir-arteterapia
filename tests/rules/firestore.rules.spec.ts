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

  describe('coleta anônima (issue #4): só a api acessa, pelo Admin SDK', () => {
    const TOKEN = 'a'.repeat(43);
    const RESPOSTAS = 'empresas/e1/projetos/p1/respostas';

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), `coletas/${TOKEN}`), {
          empresaId: 'e1',
          projetoId: 'p1',
        });
        await setDoc(doc(ctx.firestore(), `${RESPOSTAS}/r1`), {
          respostas: { 'ritmo-1': 1 },
          dia: '2027-03-10',
          versaoQuestionario: 'placeholder-1',
        });
      });
    });

    it('nega ao respondente (sem login) ler o link e gravar resposta direto no banco', async () => {
      const db = env.unauthenticatedContext().firestore();
      await assertFails(getDoc(doc(db, `coletas/${TOKEN}`)));
      await assertFails(setDoc(doc(db, `${RESPOSTAS}/r2`), { respostas: {} }));
    });

    it('nega à empresa ler respostas individuais do próprio projeto', async () => {
      const db = env
        .authenticatedContext('u-empresa', { papel: 'empresa', empresaId: 'e1' })
        .firestore();
      await assertFails(getDocs(collection(db, RESPOSTAS)));
      await assertFails(getDoc(doc(db, `${RESPOSTAS}/r1`)));
    });

    it('nega listar os links de coleta', async () => {
      const db = env.authenticatedContext('u-admin', { papel: 'admin' }).firestore();
      await assertFails(getDocs(collection(db, 'coletas')));
    });
  });
});
