/** Relatório COPSOQ de um projeto como a `api` entrega (espelho de functions/src/relatorio/tipos.ts). */
export type Faixa = 'favoravel' | 'intermediario' | 'risco';
export type Sentido = 'maior-melhor' | 'maior-pior';

export interface ResultadoDimensao {
  id: string;
  nome: string;
  sentido: Sentido;
  pontuacao: number | null;
  faixa: Faixa | null;
  respondentes: number;
}

export type ResultadoRelatorio =
  | {
      status: 'bloqueado';
      /** `coleta_em_andamento`: decidido pelo Vinicius, a empresa só vê o relatório com o projeto encerrado. */
      motivo: 'limiar' | 'coleta_em_andamento' | 'coleta_pausada';
      totalRespondentes: number;
      limiarMinimo: number;
    }
  | {
      status: 'liberado';
      totalRespondentes: number;
      dimensoes: ResultadoDimensao[];
      resumo: Record<Faixa, number>;
    };

export interface RelatorioDoProjeto {
  empresa: { id: string; nomeFantasia: string };
  projeto: {
    id: string;
    nome: string;
    inicioColeta: string;
    fimColeta: string;
    status: 'ativo' | 'encerrado';
    /** Situação derivada pela api (regra da #3): é ela que decide a etiqueta da coleta. */
    situacao: 'agendado' | 'em-coleta' | 'encerrado' | 'pausado';
  };
  questionario: { id: string; versao: string };
  configuracao: {
    limiarMinimoRespondentes: number;
    faixas: { corteInferior: number; corteSuperior: number };
    /** Rótulos das faixas, vindos da configuração da api (ponto único). */
    rotulosFaixas: Record<Faixa, string>;
  };
  geradoEm: string;
  resultado: ResultadoRelatorio;
}

/** Quem está vendo: o admin escolhe a empresa pela rota; a empresa é sempre a do token. */
export type AlvoRelatorio =
  | { papel: 'admin'; empresaId: string; projetoId: string }
  | { papel: 'empresa'; projetoId: string };
