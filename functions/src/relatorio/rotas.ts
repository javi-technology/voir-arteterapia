import { type NextFunction, type Request, type Response, Router } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { situacaoProjeto } from '../dominio/situacao-projeto';
import { calcularRelatorio } from './calculo';
import { idDeRotaValido } from './ids';
import { modeloDoQuestionario } from './modelo';
import { gerarPdfRelatorio, nomeArquivoPdf } from './pdf';
import type { RelatorioDoProjeto, ResultadoRelatorio } from './tipos';

type DependenciasRelatorio = Pick<
  DependenciasApp,
  'verificador' | 'relogio' | 'fonteRelatorio' | 'questionarioRelatorio' | 'configuracaoRelatorio'
>;

/** Quem pede o relatório: o admin vê o parcial; a empresa só com o projeto encerrado. */
export type Leitor = 'admin' | 'empresa';

/**
 * Monta o relatório de um projeto, sempre lendo dentro da empresa informada.
 *
 * Consistência: só há leituras (nenhuma escrita), então não há TOCTOU de gravação. A decisão de
 * liberar (situação do projeto e limiar) usa os mesmos dados que saem no relatório: a situação
 * vem do projeto lido aqui, e o limiar é contado sobre a mesma lista de respostas que gera as
 * médias. A versão do questionário filtra a consulta, então respostas de versões antigas nunca
 * entram na contagem.
 */
export async function montarRelatorio(
  deps: DependenciasRelatorio,
  empresaId: string,
  projetoId: string,
  leitor: Leitor = 'admin',
): Promise<RelatorioDoProjeto | null> {
  const dados = await deps.fonteRelatorio.buscarProjeto(empresaId, projetoId);
  if (!dados) return null;
  const agora = deps.relogio();
  const { situacao } = situacaoProjeto(dados.projeto, agora, { empresaAtiva: dados.empresaAtiva });
  const questionario = deps.questionarioRelatorio;
  const respostas = await deps.fonteRelatorio.listarRespostas(
    empresaId,
    projetoId,
    questionario.versao,
  );
  const calculado = calcularRelatorio(
    modeloDoQuestionario(questionario),
    respostas,
    deps.configuracaoRelatorio,
  );
  // Decidido pelo Vinicius: para a empresa, nada de resultado parcial durante a coleta.
  const resultado: ResultadoRelatorio =
    leitor === 'empresa' && situacao !== 'encerrado'
      ? {
          status: 'bloqueado',
          motivo: situacao === 'pausado' ? 'coleta_pausada' : 'coleta_em_andamento',
          totalRespondentes: calculado.totalRespondentes,
          limiarMinimo: deps.configuracaoRelatorio.limiarMinimoRespondentes,
        }
      : calculado;
  return {
    empresa: dados.empresa,
    projeto: { ...dados.projeto, situacao },
    questionario: { id: questionario.id, versao: questionario.versao },
    configuracao: deps.configuracaoRelatorio,
    geradoEm: agora.toISOString(),
    resultado,
  };
}

/**
 * Respostas autenticadas do relatório nunca vão para cache (nem as de erro) e não passam por
 * MIME sniffing (JSON, erro e PDF).
 */
function semCache(_req: Request, res: Response, next: NextFunction): void {
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}

/**
 * Rotas do relatório (issue #5):
 * - admin: /admin/empresas/:empresaId/projetos/:projetoId/relatorio[/pdf]
 * - empresa: /empresa/projetos/:projetoId/relatorio[/pdf] (empresa sempre a do token)
 *
 * IDs da rota passam por `idDeRotaValido` antes de qualquer leitura (404 se inválidos). Conta de
 * empresa sem `empresaId` válido nas claims recebe 403 `sem_empresa`.
 */
export function criarRotasRelatorio(deps: DependenciasRelatorio): Router {
  const rotas = Router();
  const autenticado = exigirAutenticacao(deps.verificador);

  const responder =
    (formato: 'json' | 'pdf', leitor: Leitor) => async (req: Request, res: Response) => {
      const empresaId = leitor === 'admin' ? req.params['empresaId'] : req.usuario?.empresaId;
      const projetoId = req.params['projetoId'];
      if (leitor === 'empresa' && !idDeRotaValido(empresaId)) {
        res.status(403).json({ erro: 'sem_empresa' });
        return;
      }
      if (!idDeRotaValido(empresaId) || !idDeRotaValido(projetoId)) {
        res.status(404).json({ erro: 'projeto_nao_encontrado' });
        return;
      }
      const relatorio = await montarRelatorio(deps, empresaId, projetoId, leitor);
      if (!relatorio) {
        res.status(404).json({ erro: 'projeto_nao_encontrado' });
        return;
      }
      if (formato === 'json') {
        res.status(200).json(relatorio);
        return;
      }
      if (relatorio.resultado.status !== 'liberado') {
        res.status(409).json({ erro: 'relatorio_bloqueado' });
        return;
      }
      const pdf = await gerarPdfRelatorio(relatorio);
      res
        .status(200)
        .type('application/pdf')
        .set('Content-Disposition', `attachment; filename="${nomeArquivoPdf(relatorio)}"`)
        .send(pdf);
    };

  const admin = '/admin/empresas/:empresaId/projetos/:projetoId/relatorio';
  const empresa = '/empresa/projetos/:projetoId/relatorio';
  for (const [rota, papel] of [
    [admin, 'admin'],
    [empresa, 'empresa'],
  ] as const) {
    rotas.get(rota, semCache, autenticado, exigirPapel(papel), responder('json', papel));
    rotas.get(`${rota}/pdf`, semCache, autenticado, exigirPapel(papel), responder('pdf', papel));
  }

  return rotas;
}
