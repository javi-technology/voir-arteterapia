import {
  CHAVE_EMULADOR_AUTH,
  configDoHosting,
  configFirebasePadrao,
  obterConfigFirebasePadrao,
  URL_CONFIG_HOSTING,
} from './config';

describe('configFirebasePadrao', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(CHAVE_EMULADOR_AUTH);
  });

  it('usa o emulador do localStorage em desenvolvimento', () => {
    localStorage.setItem(CHAVE_EMULADOR_AUTH, 'http://127.0.0.1:5201');

    expect(configFirebasePadrao().emuladorAuth).toBe('http://127.0.0.1:5201');
  });

  it('com o storage bloqueado (SecurityError), cai no emulador padrão sem quebrar', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });

    expect(configFirebasePadrao().emuladorAuth).toBe('http://127.0.0.1:9199');
  });
});

// Issue #7: em produção a configuração vem do próprio Firebase Hosting (URL reservada
// /__/firebase/init.json), sem chave no repositório e sem emulador.
describe('configDoHosting', () => {
  const resposta = (corpo: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(corpo), { status }));
  const INIT = {
    apiKey: 'chave-publica-web',
    authDomain: 'voirarteterapia.firebaseapp.com',
    projectId: 'voirarteterapia',
    storageBucket: 'voirarteterapia.firebasestorage.app',
  };

  it('lê a configuração da URL reservada do Hosting, sem emulador', async () => {
    const buscar = vi.fn<typeof fetch>(() => resposta(INIT));

    await expect(configDoHosting(buscar)).resolves.toEqual({
      apiKey: 'chave-publica-web',
      authDomain: 'voirarteterapia.firebaseapp.com',
      projectId: 'voirarteterapia',
    });
    expect(buscar).toHaveBeenCalledWith(URL_CONFIG_HOSTING);
    expect(URL_CONFIG_HOSTING).toBe('/__/firebase/init.json');
  });

  it('falha fechado quando o Hosting não entrega a configuração', async () => {
    await expect(configDoHosting(() => resposta({}, 404))).rejects.toThrow();
  });

  it('falha fechado com configuração incompleta', async () => {
    await expect(configDoHosting(() => resposta({ ...INIT, apiKey: '' }))).rejects.toThrow();
    await expect(configDoHosting(() => resposta({ projectId: 'x' }))).rejects.toThrow();
  });
});

describe('obterConfigFirebasePadrao', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('em desenvolvimento usa o projeto demo e o emulador, sem buscar nada', async () => {
    const buscar = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', buscar);

    const config = await obterConfigFirebasePadrao(true)();

    expect(config.projectId).toBe('demo-voirarteterapia');
    expect(config.emuladorAuth).toBe('http://127.0.0.1:9199');
    expect(buscar).not.toHaveBeenCalled();
  });

  it('no build de produção usa a configuração do Hosting e nunca o emulador', async () => {
    const buscar = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ apiKey: 'k', authDomain: 'd.firebaseapp.com', projectId: 'p' }),
        ),
      ),
    );
    vi.stubGlobal('fetch', buscar);

    const config = await obterConfigFirebasePadrao(false)();

    expect(config).toEqual({ apiKey: 'k', authDomain: 'd.firebaseapp.com', projectId: 'p' });
    expect(buscar).toHaveBeenCalledWith(URL_CONFIG_HOSTING);
  });
});
