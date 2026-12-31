import type { Projeto } from './projeto';

/**
 * Situação derivada do projeto, calculada a cada leitura (não é gravada).
 *
 * PENDENTE (Vinicius): regra a confirmar.
 * - status 'encerrado' (à mão)            → "encerrado", motivo "equipe";
 * - status 'ativo' e hoje < inicioColeta  → "agendado";
 * - status 'ativo' e início ≤ hoje ≤ fim  → "em-coleta" (fim inclusivo até 23:59:59);
 * - status 'ativo' e hoje > fimColeta     → "encerrado", motivo "prazo".
 * - empresa encerrada e o projeto seria "agendado" ou "em-coleta" → "pausado" (a coleta volta
 *   se a empresa for reativada; decidido pelo Vinicius: empresa inativa fica só leitura).
 * "Hoje" é o dia em America/Sao_Paulo segundo o `relogio` das dependências.
 *
 * Contrato com a issue #4: a coleta só aceita respostas quando a situação é "em-coleta" E o
 * link do projeto está aberto (`coleta.aberta`). Fora disso, a página pública recusa.
 */
export type SituacaoProjeto = 'agendado' | 'em-coleta' | 'encerrado' | 'pausado';

/** O que vem de fora do projeto. Sem `empresaAtiva`, a empresa conta como ativa. */
export interface ContextoSituacao {
  empresaAtiva?: boolean;
}
export type MotivoEncerramento = 'equipe' | 'prazo';

export interface Situacao {
  situacao: SituacaoProjeto;
  /** Só quando `situacao` é "encerrado". */
  motivoEncerramento: MotivoEncerramento | null;
}

const DIA_SP = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Dia (YYYY-MM-DD) do instante no fuso America/Sao_Paulo. */
export function diaEmSaoPaulo(agora: Date): string {
  const partes = Object.fromEntries(
    DIA_SP.formatToParts(agora).map((p) => [p.type, p.value] as const),
  ) as Partial<Record<Intl.DateTimeFormatPartTypes, string>>;
  return `${partes.year ?? ''}-${partes.month ?? ''}-${partes.day ?? ''}`;
}

export function situacaoProjeto(
  projeto: Pick<Projeto, 'status' | 'inicioColeta' | 'fimColeta'>,
  agora: Date,
  contexto: ContextoSituacao = {},
): Situacao {
  if (projeto.status === 'encerrado') {
    return { situacao: 'encerrado', motivoEncerramento: 'equipe' };
  }
  const hoje = diaEmSaoPaulo(agora);
  if (hoje > projeto.fimColeta) return { situacao: 'encerrado', motivoEncerramento: 'prazo' };
  if (contexto.empresaAtiva === false) return { situacao: 'pausado', motivoEncerramento: null };
  if (hoje < projeto.inicioColeta) return { situacao: 'agendado', motivoEncerramento: null };
  return { situacao: 'em-coleta', motivoEncerramento: null };
}

export type ProjetoComSituacao<P extends Projeto = Projeto> = P &
  Situacao & {
    /** A empresa dona está ativa? Inativa: o projeto só pode ser lido (e encerrado). */
    empresaAtiva: boolean;
  };

/** Projeto como a `api` devolve: campos gravados + situação derivada + empresa ativa. */
export function comSituacao<P extends Projeto>(
  projeto: P,
  agora: Date,
  contexto: ContextoSituacao = {},
): ProjetoComSituacao<P> {
  return {
    ...projeto,
    ...situacaoProjeto(projeto, agora, contexto),
    empresaAtiva: contexto.empresaAtiva ?? true,
  };
}
