/**
 * ID vindo da rota (`empresaId`, `projetoId`) que pode virar `doc(id)` no Firestore: um único
 * segmento, só letras ASCII, números, hífen e sublinhado, até 128 caracteres. O Express
 * decodifica `%2F` antes de chegar aqui, então barras, `.`, `..` e IDs reservados (`__x__`)
 * precisam ser recusados antes de qualquer leitura.
 *
 * Ponto de aplicação único do relatório. Quando o validador estrito da #3 chegar em
 * `dominio/validacao.ts`, esta função passa a reexportá-lo.
 */
const SEGMENTO = /^[A-Za-z0-9_-]{1,128}$/;
const RESERVADO = /^__.*__$/;

export function idDeRotaValido(id: unknown): id is string {
  return typeof id === 'string' && SEGMENTO.test(id) && !RESERVADO.test(id);
}
