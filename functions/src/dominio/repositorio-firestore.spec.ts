import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { contratoRepositorioEmpresas } from './repositorio.contrato';
import { RepositorioEmpresasFirestore } from './repositorio-firestore';

/** Projeto demo: o emulador nunca toca recursos reais. */
const PROJECT_ID = 'demo-voirarteterapia';
const host = process.env['FIRESTORE_EMULATOR_HOST'];

// Roda só dentro do emulador (`npm run test:rules` na raiz); fora dele, fica de fora.
describe.skipIf(!host)('RepositorioEmpresasFirestore (emulador)', () => {
  let app: App;

  beforeAll(() => {
    app = initializeApp({ projectId: PROJECT_ID }, 'repositorio-firestore-spec');
  });

  afterAll(async () => {
    await deleteApp(app);
  });

  contratoRepositorioEmpresas(async (agora, limite) => {
    const res = await fetch(
      `http://${String(host)}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      { method: 'DELETE' },
    );
    expect(res.ok).toBe(true);
    return new RepositorioEmpresasFirestore(getFirestore(app), () => agora, limite);
  });
});
