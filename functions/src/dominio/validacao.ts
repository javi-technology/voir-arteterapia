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
