import { escalaDoItem, type Questionario } from './definicao';

export type Respostas = Record<string, number>;

export type ResultadoValidacao =
  | { ok: true; respostas: Respostas }
  | { ok: false; erro: 'corpo_invalido' | 'campos_nao_permitidos' }
  | { ok: false; erro: 'respostas_incompletas'; faltando: string[] }
  | { ok: false; erro: 'resposta_invalida' | 'item_desconhecido'; item: string };

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

/**
 * Valida o corpo de um envio de respostas contra a definição do questionário. O corpo só pode
 * ter `respostas`: qualquer outro campo é recusado, para nada identificável chegar ao banco.
 * Devolve uma cópia limpa, só com os itens do questionário, na ordem de apresentação.
 */
export function validarRespostas(questionario: Questionario, corpo: unknown): ResultadoValidacao {
  if (!ehObjeto(corpo) || !ehObjeto(corpo['respostas'])) {
    return { ok: false, erro: 'corpo_invalido' };
  }
  if (Object.keys(corpo).some((campo) => campo !== 'respostas')) {
    return { ok: false, erro: 'campos_nao_permitidos' };
  }

  const enviadas = corpo['respostas'];
  const valores = new Map<string, Set<number>>();
  for (const dimensao of questionario.dimensoes) {
    for (const item of dimensao.itens) {
      const escala = escalaDoItem(questionario, dimensao, item);
      valores.set(item.id, new Set(escala.opcoes.map((opcao) => opcao.valor)));
    }
  }

  const desconhecido = Object.keys(enviadas).find((id) => !valores.has(id));
  if (desconhecido !== undefined) {
    return { ok: false, erro: 'item_desconhecido', item: desconhecido };
  }

  const faltando = [...valores.keys()].filter((id) => !Object.hasOwn(enviadas, id));
  if (faltando.length > 0) {
    return { ok: false, erro: 'respostas_incompletas', faltando };
  }

  const respostas: Respostas = {};
  for (const [id, permitidos] of valores) {
    const valor = enviadas[id];
    if (typeof valor !== 'number' || !permitidos.has(valor)) {
      return { ok: false, erro: 'resposta_invalida', item: id };
    }
    respostas[id] = valor;
  }
  return { ok: true, respostas };
}
