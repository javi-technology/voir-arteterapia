/**
 * Script do primeiro admin (veja "Primeiro admin" no README). Não faz parte da função `api`.
 * Usa as credenciais padrão do Google (gcloud auth application-default login) ou, com
 * FIREBASE_AUTH_EMULATOR_HOST definido, o emulador do Auth.
 */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { definirAdmin, lerArgumentos } from '../auth/admin-inicial';

try {
  const { projeto, email } = lerArgumentos(process.argv.slice(2));
  const app = initializeApp({ projectId: projeto });
  const uid = await definirAdmin(getAuth(app), email);
  console.log(`Papel admin definido para o uid ${uid} no projeto ${projeto}.`);
} catch (erro) {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exitCode = 1;
}
