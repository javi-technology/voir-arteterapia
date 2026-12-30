import { ehObjeto, lerTexto, TAMANHO_MAXIMO_TEXTO, type Validacao } from './validacao';

/**
 * Documento `empresas/{empresaId}` (contrato da issue #3).
 * Decidido pelo Vinicius: campos mínimos são nome fantasia, razão social, CNPJ opcional e
 * contato (nome e e-mail). Empresa inativa fica só leitura, sem projeto novo (409); encerrar
 * empresa só marca como inativa, sem encerrar os projetos nem desativar as contas.
 */
export interface Empresa {
  id: string;
  nomeFantasia: string;
  razaoSocial: string;
  /** Só dígitos; `null` quando não informado. */
  cnpj: string | null;
  contatoNome: string;
  contatoEmail: string;
  ativa: boolean;
  /** ISO 8601. */
  criadaEm: string;
}

export type DadosEmpresa = Omit<Empresa, 'id' | 'ativa' | 'criadaEm'>;
export type AlteracaoEmpresa = Partial<DadosEmpresa & { ativa: boolean }>;

const CAMPOS_TEXTO = ['nomeFantasia', 'razaoSocial', 'contatoNome'] as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** CNPJ com 14 dígitos e dígitos verificadores corretos (aceita máscara). */
export function cnpjValido(valor: string): boolean {
  if (!/^[\d./-]+$/.test(valor)) return false;
  const d = valor.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string): number => {
    const pesos =
      base.length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((acc, p, i) => acc + p * Number(base[i]), 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = digito(d.slice(0, 12));
  const dv2 = digito(d.slice(0, 12) + String(dv1));
  return d.endsWith(`${String(dv1)}${String(dv2)}`);
}

function lerEmail(valor: unknown): { texto: string } | { erro: string } {
  const r = lerTexto(valor);
  if ('erro' in r) return r;
  const email = r.texto.toLowerCase();
  if (email.length > TAMANHO_MAXIMO_TEXTO) return { erro: 'muito_longo' };
  return EMAIL.test(email) ? { texto: email } : { erro: 'email_invalido' };
}

function lerCnpj(valor: unknown): { cnpj: string | null } | { erro: string } {
  if (valor === undefined || valor === null) return { cnpj: null };
  if (typeof valor !== 'string') return { erro: 'cnpj_invalido' };
  if (valor.trim() === '') return { cnpj: null };
  return cnpjValido(valor.trim()) ? { cnpj: valor.replace(/\D/g, '') } : { erro: 'cnpj_invalido' };
}

/** Valida os campos editáveis presentes em `corpo`; `exigirTodos` torna os obrigatórios necessários. */
function validarCampos(
  corpo: Record<string, unknown>,
  exigirTodos: boolean,
): Validacao<AlteracaoEmpresa> {
  const erros: Record<string, string> = {};
  const valor: AlteracaoEmpresa = {};

  for (const campo of CAMPOS_TEXTO) {
    if (!exigirTodos && !(campo in corpo)) continue;
    const r = lerTexto(corpo[campo]);
    if ('erro' in r) erros[campo] = r.erro;
    else valor[campo] = r.texto;
  }
  if (exigirTodos || 'contatoEmail' in corpo) {
    const r = lerEmail(corpo['contatoEmail']);
    if ('erro' in r) erros['contatoEmail'] = r.erro;
    else valor.contatoEmail = r.texto;
  }
  if (exigirTodos || 'cnpj' in corpo) {
    const r = lerCnpj(corpo['cnpj']);
    if ('erro' in r) erros['cnpj'] = r.erro;
    else valor.cnpj = r.cnpj;
  }

  return Object.keys(erros).length > 0 ? { ok: false, erros } : { ok: true, valor };
}

/** Valida o cadastro de uma empresa. Campos do servidor (ativa, criadaEm, id) são ignorados. */
export function validarNovaEmpresa(corpo: unknown): Validacao<DadosEmpresa> {
  if (!ehObjeto(corpo)) return { ok: false, erros: { corpo: 'invalido' } };
  const r = validarCampos(corpo, true);
  if (!r.ok) return r;
  const v = r.valor as DadosEmpresa;
  return {
    ok: true,
    valor: {
      nomeFantasia: v.nomeFantasia,
      razaoSocial: v.razaoSocial,
      cnpj: v.cnpj,
      contatoNome: v.contatoNome,
      contatoEmail: v.contatoEmail,
    },
  };
}

/** Valida uma alteração parcial; `ativa: false` encerra a empresa e `ativa: true` reativa. */
export function validarAlteracaoEmpresa(corpo: unknown): Validacao<AlteracaoEmpresa> {
  if (!ehObjeto(corpo)) return { ok: false, erros: { corpo: 'invalido' } };
  const r = validarCampos(corpo, false);
  const erros = r.ok ? {} : { ...r.erros };
  const valor = r.ok ? r.valor : {};

  if ('ativa' in corpo) {
    if (typeof corpo['ativa'] === 'boolean') valor.ativa = corpo['ativa'];
    else erros['ativa'] = 'invalido';
  }
  if (Object.keys(erros).length > 0) return { ok: false, erros };
  if (Object.keys(valor).length === 0) return { ok: false, erros: { corpo: 'sem_alteracoes' } };
  return { ok: true, valor };
}
