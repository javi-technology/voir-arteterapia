/** Resultado de validação: valor normalizado ou erros por campo (códigos estáveis para a UI). */
export type Validacao<T> = { ok: true; valor: T } | { ok: false; erros: Record<string, string> };

export const TAMANHO_MAXIMO_TEXTO = 200;

export function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/** Lê um texto obrigatório aparado; devolve o código de erro quando inválido. */
export function lerTexto(valor: unknown): { texto: string } | { erro: string } {
  if (typeof valor !== 'string' || valor.trim() === '') return { erro: 'obrigatorio' };
  const texto = valor.trim();
  if (texto.length > TAMANHO_MAXIMO_TEXTO) return { erro: 'muito_longo' };
  return { texto };
}

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Data de dia no formato YYYY-MM-DD (interpretada em America/Sao_Paulo) e existente no calendário. */
export function dataDiaValida(valor: string): boolean {
  const m = DATA_ISO.exec(valor);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

const ID_DOCUMENTO = /^[A-Za-z0-9_-]{1,128}$/;
const ID_RESERVADO = /^__.*__$/;

/**
 * Id de documento do Firestore aceito vindo de fora (rota, corpo ou token): letras, dígitos,
 * `_` e `-`, até 128 caracteres, sem os reservados `__...__`. Recusa `/`, `.` e `..`, que fariam
 * `doc(id)` endereçar outro caminho ou lançar erro (compatível com os auto-ids do Firestore).
 */
export function idDocumentoValido(id: unknown): id is string {
  return typeof id === 'string' && ID_DOCUMENTO.test(id) && !ID_RESERVADO.test(id);
}
