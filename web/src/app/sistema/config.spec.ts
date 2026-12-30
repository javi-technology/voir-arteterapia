import { CHAVE_EMULADOR_AUTH, configFirebasePadrao } from './config';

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
