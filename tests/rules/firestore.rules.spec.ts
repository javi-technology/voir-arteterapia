import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { createRulesTestEnvironment } from './env';
import { CONTEXTOS } from './matriz';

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

  // Issue #7: matriz completa antes do primeiro deploy. Cada caminho que a `api` usa (auth,
  // empresas, projetos, coleta e relatório) fica fechado para toda operação do cliente.
  describe('matriz de produção (issue #7): nenhum caminho aberto ao cliente', () => {
    const TOKEN = 'b'.repeat(43);
    const DOCUMENTOS: Record<string, Record<string, unknown>> = {
      'empresas/emp-a': { nomeFantasia: 'A', ativa: true },
      'empresas/emp-a/projetos/p1': {
        nome: 'P1',
        situacao: 'em_coleta',
        coleta: { token: TOKEN },
      },
      'empresas/emp-a/projetos/p1/respostas/r1': {
        respostas: { 'ritmo-1': 1 },
        dia: '2027-03-10',
        versaoQuestionario: 'placeholder-1',
      },
      [`coletas/${TOKEN}`]: { empresaId: 'emp-a', projetoId: 'p1' },
      // Caminhos que a api não usa também ficam fechados (padrão negado).
      'usuarios/u-emp-a': { papel: 'admin' },
      'relatorios/p1': { pdf: 'x' },
    };
    const COLECOES = [
      'empresas',
      'empresas/emp-a/projetos',
      'empresas/emp-a/projetos/p1/respostas',
      'coletas',
      'usuarios',
      'relatorios',
    ];

    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        for (const [caminho, dados] of Object.entries(DOCUMENTOS)) {
          await setDoc(doc(ctx.firestore(), caminho), dados);
        }
      });
    });

    describe.each(CONTEXTOS)('$nome', ({ criar }) => {
      it.each(Object.keys(DOCUMENTOS))('nega ler, criar, alterar e apagar %s', async (caminho) => {
        const db = criar(env).firestore();
        const ref = doc(db, caminho);
        await assertFails(getDoc(ref));
        await assertFails(setDoc(ref, { invadido: true }));
        await assertFails(setDoc(ref, { invadido: true }, { merge: true }));
        await assertFails(updateDoc(ref, { invadido: true }));
        await assertFails(deleteDoc(ref));
      });

      it.each(COLECOES)('nega listar e criar em %s', async (caminho) => {
        const db = criar(env).firestore();
        await assertFails(getDocs(collection(db, caminho)));
        await assertFails(addDoc(collection(db, caminho), { invadido: true }));
      });

      it('nega consultas de grupo de coleções (respostas e projetos de todas as empresas)', async () => {
        const db = criar(env).firestore();
        await assertFails(getDocs(collectionGroup(db, 'respostas')));
        await assertFails(getDocs(collectionGroup(db, 'projetos')));
        await assertFails(
          getDocs(
            query(
              collectionGroup(db, 'respostas'),
              where('versaoQuestionario', '==', 'placeholder-1'),
            ),
          ),
        );
      });

      it('nega a consulta do relatório (respostas por versão do questionário)', async () => {
        const db = criar(env).firestore();
        await assertFails(
          getDocs(
            query(
              collection(db, 'empresas/emp-a/projetos/p1/respostas'),
              where('versaoQuestionario', '==', 'placeholder-1'),
            ),
          ),
        );
      });
    });
  });
});
