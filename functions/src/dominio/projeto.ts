import { dataDiaValida, ehObjeto, lerTexto, type Validacao } from './validacao';

export const STATUS_PROJETO = ['ativo', 'encerrado'] as const;
export type StatusProjeto = (typeof STATUS_PROJETO)[number];

/** Documento `empresas/{empresaId}/projetos/{projetoId}` (contrato da issue #3). */
export interface Projeto {
  id: string;
  empresaId: string;
  nome: string;
  /** YYYY-MM-DD em America/Sao_Paulo, a partir de 00:00. */
  inicioColeta: string;
  /** YYYY-MM-DD em America/Sao_Paulo, inclusivo até 23:59:59. */
  fimColeta: string;
  status: StatusProjeto;
  /** ISO 8601. */
  criadoEm: string;
}

export type DadosProjeto = Pick<Projeto, 'nome' | 'inicioColeta' | 'fimColeta'>;
export type AlteracaoProjeto = Partial<DadosProjeto & { status: StatusProjeto }>;

function lerData(valor: unknown): { data: string } | { erro: string } {
  if (valor === undefined || valor === null || valor === '') return { erro: 'obrigatorio' };
  if (typeof valor !== 'string' || !dataDiaValida(valor)) return { erro: 'data_invalida' };
  return { data: valor };
}

function validarCampos(
  corpo: Record<string, unknown>,
  exigirTodos: boolean,
): { valor: AlteracaoProjeto; erros: Record<string, string> } {
  const erros: Record<string, string> = {};
  const valor: AlteracaoProjeto = {};

  if (exigirTodos || 'nome' in corpo) {
    const r = lerTexto(corpo['nome']);
    if ('erro' in r) erros['nome'] = r.erro;
    else valor.nome = r.texto;
  }
  for (const campo of ['inicioColeta', 'fimColeta'] as const) {
    if (!exigirTodos && !(campo in corpo)) continue;
    const r = lerData(corpo[campo]);
    if ('erro' in r) erros[campo] = r.erro;
    else valor[campo] = r.data;
  }
  return { valor, erros };
}

function periodoInvertido(inicio: string | undefined, fim: string | undefined): boolean {
  return inicio !== undefined && fim !== undefined && fim < inicio;
}

/** Valida a criação de um projeto. Todo projeto nasce `ativo`; status do cliente é ignorado. */
export function validarNovoProjeto(corpo: unknown): Validacao<DadosProjeto> {
  if (!ehObjeto(corpo)) return { ok: false, erros: { corpo: 'invalido' } };
  const { valor, erros } = validarCampos(corpo, true);
  if (Object.keys(erros).length === 0 && periodoInvertido(valor.inicioColeta, valor.fimColeta)) {
    erros['fimColeta'] = 'antes_do_inicio';
  }
  const { nome, inicioColeta, fimColeta } = valor;
  if (Object.keys(erros).length > 0 || !nome || !inicioColeta || !fimColeta) {
    return { ok: false, erros };
  }
  return { ok: true, valor: { nome, inicioColeta, fimColeta } };
}

/**
 * Valida uma alteração parcial. Com `atual`, confere também o período contra os valores atuais;
 * as rotas não passam `atual`: o repositório confere o período gravado na mesma transação.
 */
export function validarAlteracaoProjeto(
  corpo: unknown,
  atual: Partial<Pick<Projeto, 'inicioColeta' | 'fimColeta'>> = {},
): Validacao<AlteracaoProjeto> {
  if (!ehObjeto(corpo)) return { ok: false, erros: { corpo: 'invalido' } };
  const { valor, erros } = validarCampos(corpo, false);

  if ('status' in corpo) {
    const status = corpo['status'];
    if (STATUS_PROJETO.includes(status as StatusProjeto)) valor.status = status as StatusProjeto;
    else erros['status'] = 'invalido';
  }
  if (
    !erros['inicioColeta'] &&
    !erros['fimColeta'] &&
    periodoInvertido(valor.inicioColeta ?? atual.inicioColeta, valor.fimColeta ?? atual.fimColeta)
  ) {
    erros['fimColeta'] = 'antes_do_inicio';
  }
  if (Object.keys(erros).length > 0) return { ok: false, erros };
  if (Object.keys(valor).length === 0) return { ok: false, erros: { corpo: 'sem_alteracoes' } };
  return { ok: true, valor };
}
