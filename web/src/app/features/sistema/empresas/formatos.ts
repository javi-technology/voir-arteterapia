import { HttpErrorResponse } from '@angular/common/http';
import type { MotivoEncerramento, SituacaoProjeto } from './empresas.api';

/** YYYY-MM-DD → dd/mm/aaaa, sem `Date` (evita deslocamento de fuso). */
export function dataBR(dia: string): string {
  const [ano, mes, d] = dia.split('-');
  return `${d ?? ''}/${mes ?? ''}/${ano ?? ''}`;
}

const DIA_SP = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' });

/** Instante ISO 8601 → dd/mm/aaaa no fuso de São Paulo. */
export function diaDoInstante(iso: string): string {
  return DIA_SP.format(new Date(iso));
}

export function cnpjFormatado(cnpj: string | null): string {
  if (!cnpj) return 'Não informado';
  return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

/** Códigos de erro por campo devolvidos pela `api` (functions/src/dominio). */
export const MENSAGENS_CAMPO: Readonly<Record<string, string>> = {
  obrigatorio: 'Preencha este campo.',
  muito_longo: 'Use no máximo 200 caracteres.',
  email_invalido: 'Informe um e-mail válido, como nome@empresa.com.br.',
  cnpj_invalido: 'CNPJ inválido. Confira os 14 números ou deixe em branco.',
  data_invalida: 'Informe uma data válida.',
  antes_do_inicio: 'O fim da coleta não pode ser antes do início.',
  invalido: 'Valor inválido.',
};

export function mensagemDeCampo(codigo: string): string {
  return MENSAGENS_CAMPO[codigo] ?? 'Valor inválido.';
}

function corpoDoErro(erro: unknown): { erro?: unknown; campos?: unknown } {
  if (erro instanceof HttpErrorResponse && typeof erro.error === 'object' && erro.error) {
    return erro.error as { erro?: unknown; campos?: unknown };
  }
  return {};
}

/** Erros por campo de uma resposta 400 da `api`, já em texto. */
export function errosDeCampo(erro: unknown): Record<string, string> {
  const campos = corpoDoErro(erro).campos;
  if (typeof campos !== 'object' || campos === null) return {};
  return Object.fromEntries(
    Object.entries(campos as Record<string, unknown>).map(([campo, codigo]) => [
      campo,
      mensagemDeCampo(String(codigo)),
    ]),
  );
}

/** Mensagem geral para qualquer falha de chamada à `api`. */
export function mensagemDeErro(erro: unknown): string {
  const status = erro instanceof HttpErrorResponse ? erro.status : -1;
  const codigo = corpoDoErro(erro).erro;
  if (status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  if (status === 401) return 'Sua sessão expirou. Entre de novo para continuar.';
  if (status === 403) return 'Você não tem permissão para ver ou alterar estas informações.';
  if (status === 404)
    return 'Não encontrado. O item pode ter sido removido ou o endereço está errado.';
  if (codigo === 'empresa_inativa') {
    return 'A empresa está encerrada e fica só para consulta: reative a empresa antes de alterar os dados ou os projetos dela.';
  }
  if (status === 400) return 'Alguns dados não estão certos. Revise os campos indicados.';
  return 'Algo deu errado do nosso lado. Tente de novo em instantes.';
}

/** Mesmo critério da `api`: 14 dígitos (máscara opcional) com dígitos verificadores corretos. */
export function cnpjValido(valor: string): boolean {
  if (!/^[\d./-]+$/.test(valor)) return false;
  const d = valor.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string): number => {
    const pesos =
      base.length === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const resto = pesos.reduce((acc, p, i) => acc + p * Number(base[i]), 0) % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const dv1 = digito(d.slice(0, 12));
  const dv2 = digito(d.slice(0, 12) + String(dv1));
  return d.endsWith(`${String(dv1)}${String(dv2)}`);
}

const ROTULOS_SITUACAO: Record<SituacaoProjeto, string> = {
  agendado: 'Agendado',
  'em-coleta': 'Em coleta',
  encerrado: 'Encerrado',
  pausado: 'Pausado',
};

export function rotuloSituacao(situacao: SituacaoProjeto): string {
  return ROTULOS_SITUACAO[situacao];
}

/**
 * Motivo do encerramento (ou da pausa) em texto; null quando a coleta não está parada.
 * `pausado`: a empresa está encerrada (só leitura), então a coleta fica parada até reativar.
 */
export function motivoEncerramentoTexto(p: {
  fimColeta: string;
  motivoEncerramento: MotivoEncerramento | null;
  situacao?: SituacaoProjeto;
}): string | null {
  if (p.situacao === 'pausado') return 'Coleta pausada: empresa encerrada';
  if (p.motivoEncerramento === 'equipe') return 'Encerrado pela equipe';
  if (p.motivoEncerramento === 'prazo') return `Coleta terminou em ${dataBR(p.fimColeta)}`;
  return null;
}

/** Situação para o nome acessível do cartão; a pausa vem com o motivo. */
export function descricaoSituacao(p: { situacao: SituacaoProjeto }): string {
  return p.situacao === 'pausado'
    ? 'coleta pausada: empresa encerrada'
    : rotuloSituacao(p.situacao).toLowerCase();
}
