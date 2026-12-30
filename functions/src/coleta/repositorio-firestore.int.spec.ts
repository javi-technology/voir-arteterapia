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

  it('abrir projeto inexistente falha sem criar coletas/{token}', async () => {
    await limparFirestore();
    const repo = criarRepositorioColetaFirestore(() => db);
    const token = 'z'.repeat(43);

    await expect(repo.abrirColeta('empresa-x', 'projeto-x', token)).rejects.toThrow();
    expect((await db.doc(`coletas/${token}`).get()).exists).toBe(false);
  });

  it('aberturas simultâneas do mesmo projeto geram um único token (transação)', async () => {
    await limparFirestore();
    await db.doc('empresas/e').set({ nomeFantasia: 'E', ativa: true });
    await db
      .doc('empresas/e/projetos/p')
      .set({ nome: 'P', inicioColeta: '2027-01-01', fimColeta: '2027-01-31', status: 'ativo' });
    const repo = criarRepositorioColetaFirestore(() => db);

    const [a, b] = await Promise.all([
      repo.abrirColeta('e', 'p', '1'.repeat(43)),
      repo.abrirColeta('e', 'p', '2'.repeat(43)),
    ]);

    expect(a.token).toBe(b.token);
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
