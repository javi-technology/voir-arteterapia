/**
 * ID vindo da rota (`empresaId`, `projetoId`) que pode virar `doc(id)` no Firestore. Usa o
 * validador estrito da #3 (`idDocumentoValido`): um único segmento, sem `/`, `.`, `..` nem
 * reservados `__x__`. Ponto de aplicação único do relatório.
 */
export { idDocumentoValido as idDeRotaValido } from '../dominio/validacao';
