import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { environment as dev } from './environment';
import { environment as prod } from './environment.prod';

describe('ambientes do web', () => {
  it('desenvolvimento usa o projeto demo e o emulador do Auth', () => {
    expect(dev.producao).toBe(false);
    expect(dev.firebase?.projectId).toBe('demo-voirarteterapia');
    expect(dev.emuladorAuth).toBe('http://127.0.0.1:9199');
  });

  it('produção não traz chave nem emulador: a configuração vem do Hosting', () => {
    expect(prod.producao).toBe(true);
    expect(prod.firebase).toBeNull();
    expect(prod.emuladorAuth).toBeNull();
  });

  it('o build de produção troca environment.ts por environment.prod.ts', () => {
    const angular = JSON.parse(readFileSync(resolve(__dirname, '../../angular.json'), 'utf8')) as {
      projects: { web: { architect: { build: { configurations: { production: unknown } } } } };
    };
    const troca = (
      angular.projects.web.architect.build.configurations.production as {
        fileReplacements: unknown;
      }
    ).fileReplacements;
    expect(troca).toEqual([
      {
        replace: 'src/environments/environment.ts',
        with: 'src/environments/environment.prod.ts',
      },
    ]);
  });
});
