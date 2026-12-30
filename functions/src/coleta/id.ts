/**
 * ID de documento seguro como segmento único de caminho do Firestore: letras, números, `_` e
 * `-`, até 128 caracteres, sem `/`, `.`, `..` nem nomes reservados (`__...__`).
 *
 * PROVISÓRIO: quando a #3 publicar o validador estrito de IDs em `dominio/validacao.ts`,
 * trocar por ele.
 */
const ID_SEGURO = /^[A-Za-z0-9_-]{1,128}$/;
const RESERVADO = /^__.*__$/;

export function idSeguro(id: string): boolean {
  return ID_SEGURO.test(id) && !RESERVADO.test(id);
}
