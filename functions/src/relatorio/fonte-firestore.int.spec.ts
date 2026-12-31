import { deleteApp, initializeApp, type App } from 'firebase-admin/app';
import { type Firestore, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { RepositorioEmpresasFirestore } from '../dominio/repositorio-firestore';
import { criarFonteRelatorioFirestore } from './fonte-firestore';

const PROJECT_ID = 'demo-voirarteterapia';

async function limparFirestore(): Promise<void> {
  const host = process.env['FIRESTORE_EMULATOR_HOST'];
  await fetch(
    `http://${String(host)}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
}

describe('FonteRelatorio no Firestore (emulador)', () => {
  let app: App;
  let db: Firestore;

  beforeAll(() => {
    if (!process.env['FIRESTORE_EMULATOR_HOST']) {
      throw new Error('Rode com o emulador do Firestore: npm run test:integracao');
    }
    app = initializeApp({ projectId: PROJECT_ID }, 'relatorio-int');
    db = getFirestore(app);
  });

  afterAll(async () => {
    await deleteApp(app);
  });

  beforeEach(async () => {
    await limparFirestore();
    const empresaA = db.collection('empresas').doc('emp-a');
    const empresaB = db.collection('empresas').doc('emp-b');
    await empresaA.set({
      nomeFantasia: 'Padaria Aurora',
      razaoSocial: 'Aurora Ltda',
      ativa: true,
      criadaEm: Timestamp.now(),
    });
    await empresaB.set({
      nomeFantasia: 'Oficina Boreal',
      razaoSocial: 'Boreal SA',
      ativa: true,
      criadaEm: Timestamp.now(),
    });
    await empresaA
      .collection('projetos')
      .doc('proj-a')
      .set({
        nome: 'Clima 2026',
        inicioColeta: '2026-03-01',
        fimColeta: '2026-03-31',
        status: 'encerrado',
        criadoEm: Timestamp.now(),
        coleta: { token: 'segredo', aberta: false },
      });
    await empresaB.collection('projetos').doc('proj-b').set({
      nome: 'Projeto da B',
      inicioColeta: '2026-03-01',
      fimColeta: '2026-03-31',
      status: 'ativo',
      criadoEm: Timestamp.now(),
    });
    const respostasA = empresaA.collection('projetos').doc('proj-a').collection('respostas');
    await respostasA.add({ respostas: { a1: 4 }, dia: '2026-03-02', versaoQuestionario: 'v2' });
    await respostasA.add({ respostas: { a1: 2 }, dia: '2026-03-03', versaoQuestionario: 'v2' });
    await respostasA.add({ respostas: { a1: 0 }, dia: '2026-03-03', versaoQuestionario: 'v1' });
    await empresaB
      .collection('projetos')
      .doc('proj-b')
      .collection('respostas')
      .add({ respostas: { a1: 1 }, dia: '2026-03-02', versaoQuestionario: 'v2' });
  });

  const fonte = () =>
    criarFonteRelatorioFirestore(
      () => new RepositorioEmpresasFirestore(db, () => new Date()),
      () => db,
    );

  it('lê empresa e projeto só com os campos do cabeçalho do relatório', async () => {
    await expect(fonte().buscarProjeto('emp-a', 'proj-a')).resolves.toEqual({
      empresa: { id: 'emp-a', nomeFantasia: 'Padaria Aurora' },
      empresaAtiva: true,
      projeto: {
        id: 'proj-a',
        nome: 'Clima 2026',
        inicioColeta: '2026-03-01',
        fimColeta: '2026-03-31',
        status: 'encerrado',
      },
    });
  });

  it('S5. empresa inativa com projeto encerrado continua lendo o relatório (inativa é só leitura)', async () => {
    await db.collection('empresas').doc('emp-a').update({ ativa: false });

    const dados = await fonte().buscarProjeto('emp-a', 'proj-a');

    expect(dados?.projeto.status).toBe('encerrado');
    expect(dados?.empresaAtiva).toBe(false);
    await expect(fonte().listarRespostas('emp-a', 'proj-a', 'v2')).resolves.toHaveLength(2);
  });

  it('não acha projeto de outra empresa pelo caminho da empresa A', async () => {
    await expect(fonte().buscarProjeto('emp-a', 'proj-b')).resolves.toBeNull();
    await expect(fonte().buscarProjeto('emp-inexistente', 'proj-a')).resolves.toBeNull();
  });

  it('lista só as respostas da versão pedida, só do projeto da empresa, sem o dia', async () => {
    const respostas = await fonte().listarRespostas('emp-a', 'proj-a', 'v2');

    expect(respostas).toHaveLength(2);
    expect(respostas).toEqual(expect.arrayContaining([{ a1: 4 }, { a1: 2 }]));
    await expect(fonte().listarRespostas('emp-a', 'proj-b', 'v2')).resolves.toEqual([]);
  });
});
