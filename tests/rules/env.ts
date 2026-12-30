import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';

/** Projeto demo: o emulador nunca toca recursos reais. */
export const PROJECT_ID = 'demo-voirarteterapia';

/** Sobe o ambiente de teste lendo as regras versionadas no repositório. */
export function createRulesTestEnvironment(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, '../../firestore.rules'), 'utf8'),
    },
    storage: { rules: readFileSync(resolve(import.meta.dirname, '../../storage.rules'), 'utf8') },
  });
}
