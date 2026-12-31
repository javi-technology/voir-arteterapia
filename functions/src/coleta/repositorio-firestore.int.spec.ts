import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { criarRepositorioColetaFirestore } from './repositorio-firestore';
import { contratoRepositorioColeta } from './repositorio.contrato';

const PROJECT_ID = 'demo-voirarteterapia';

async function limparFirestore(): Promise<void> {
  const host = process.env['FIRESTORE_EMULATOR_HOST'];
  await fetch(
    `http://${String(host)}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
}

describe('RepositorioColeta no Firestore (emulador)', () => {
  let app: App;
  let db: Firestore;

  beforeAll(() => {
    if (!process.env['FIRESTORE_EMULATOR_HOST']) {
      throw new Error('Rode com o emulador do Firestore: npm run test:integracao');
    }
    app = initializeApp({ projectId: PROJECT_ID }, 'coleta-int');
    db = getFirestore(app);
  });

  afterAll(async () => {
    await deleteApp(app);
  });

  contratoRepositorioColeta({
    async criar(semente) {
      await limparFirestore();
      for (const [empresaId, empresa] of Object.entries(semente.empresas)) {
        await db.doc(`empresas/${empresaId}`).set(empresa);
      }
      for (const [empresaId, projetos] of Object.entries(semente.projetos)) {
        for (const [projetoId, projeto] of Object.entries(projetos)) {
          await db.doc(`empresas/${empresaId}/projetos/${projetoId}`).set(projeto);
          if (projeto.coleta) {
            await db.doc(`coletas/${projeto.coleta.token}`).set({ empresaId, projetoId });
          }
        }
      }
      return criarRepositorioColetaFirestore(() => db);
    },
    async respostasGravadas(empresaId, projetoId) {
      const snap = await db
        .collection(`empresas/${empresaId}/projetos/${projetoId}/respostas`)
        .get();
      return snap.docs.map((d) => d.data());
    },
  });

  const DENTRO = new Date('2027-01-10T15:00:00Z');

  it('ID com barras não lê nem grava subdocumentos (sem vazar existência de respostas)', async () => {
    await limparFirestore();
    await db.doc('empresas/e').set({ nomeFantasia: 'E', ativa: true });
    await db
      .doc('empresas/e/projetos/p')
      .set({ nome: 'P', inicioColeta: '2027-01-01', fimColeta: '2027-01-31', status: 'ativo' });
    await db.doc('empresas/e/projetos/p/respostas/r1').set({ respostas: {}, dia: 'x' });
    const repo = criarRepositorioColetaFirestore(() => db);

    expect(await repo.obterProjeto('e', 'p/respostas/r1')).toBeNull();
    expect(await repo.obterProjeto('e', 'a/b')).toBeNull();
    expect(await repo.obterProjeto('e', '..')).toBeNull();
    expect(await repo.abrirColeta('e', 'p/respostas/r1', 'z'.repeat(43), DENTRO)).toEqual({
      ok: false,
      erro: 'projeto_nao_encontrado',
    });
    expect((await db.doc('empresas/e/projetos/p/respostas/r1').get()).data()).toEqual({
      respostas: {},
      dia: 'x',
    });
    expect((await db.collection('coletas').get()).size).toBe(0);
  });

  it('registrar não grava se o link foi encerrado entre a checagem e a gravação', async () => {
    await limparFirestore();
    await db.doc('empresas/e').set({ nomeFantasia: 'E', ativa: true });
    await db
      .doc('empresas/e/projetos/p')
      .set({ nome: 'P', inicioColeta: '2027-01-01', fimColeta: '2027-01-31', status: 'ativo' });
    const repo = criarRepositorioColetaFirestore(() => db);
    const token = 'z'.repeat(43);
    await repo.abrirColeta('e', 'p', token, DENTRO);
    await repo.encerrarColeta('e', 'p');

    const gravou = await repo.registrarResposta(
      { empresaId: 'e', projetoId: 'p', token },
      { respostas: { a: 1 }, dia: '2027-01-10', versaoQuestionario: 'v' },
      DENTRO,
    );

    expect(gravou).toBe(false);
    expect((await db.collection('empresas/e/projetos/p/respostas').get()).size).toBe(0);
  });

  it('aberturas simultâneas do mesmo projeto geram um único token (transação)', async () => {
    await limparFirestore();
    await db.doc('empresas/e').set({ nomeFantasia: 'E', ativa: true });
    await db
      .doc('empresas/e/projetos/p')
      .set({ nome: 'P', inicioColeta: '2027-01-01', fimColeta: '2027-01-31', status: 'ativo' });
    const repo = criarRepositorioColetaFirestore(() => db);

    const [a, b] = await Promise.all([
      repo.abrirColeta('e', 'p', '1'.repeat(43), DENTRO),
      repo.abrirColeta('e', 'p', '2'.repeat(43), DENTRO),
    ]);

    expect(a.ok && b.ok && a.coleta.token === b.coleta.token).toBe(true);
    expect((await db.collection('coletas').get()).size).toBe(1);
  });

  it('ignora campos do projeto que não são da coleta e lê coleta ausente como undefined', async () => {
    await limparFirestore();
    await db.doc('empresas/e/projetos/p').set({
      nome: 'P',
      inicioColeta: '2027-01-01',
      fimColeta: '2027-01-31',
      status: 'ativo',
      criadoEm: '2026-12-01T00:00:00.000Z',
    });
    const repo = criarRepositorioColetaFirestore(() => db);

    expect(await repo.obterProjeto('e', 'p')).toEqual({
      nome: 'P',
      inicioColeta: '2027-01-01',
      fimColeta: '2027-01-31',
      status: 'ativo',
    });
  });
});
