import { type Request, type Response, Router } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { calcularRelatorio } from './calculo';
import { modeloDoQuestionario } from './modelo';
import { gerarPdfRelatorio, nomeArquivoPdf } from './pdf';
import type { RelatorioDoProjeto } from './tipos';

type DependenciasRelatorio = Pick<
  DependenciasApp,
  'verificador' | 'relogio' | 'fonteRelatorio' | 'questionarioRelatorio' | 'configuracaoRelatorio'
>;

/** Monta o relatório de um projeto, sempre lendo dentro da empresa informada. */
export async function montarRelatorio(
  deps: DependenciasRelatorio,
  empresaId: string,
  projetoId: string,
): Promise<RelatorioDoProjeto | null> {
  const dados = await deps.fonteRelatorio.buscarProjeto(empresaId, projetoId);
  if (!dados) return null;
  const questionario = deps.questionarioRelatorio;
  const respostas = await deps.fonteRelatorio.listarRespostas(
    empresaId,
    projetoId,
    questionario.versao,
  );
  return {
    ...dados,
    questionario: { id: questionario.id, versao: questionario.versao },
    configuracao: deps.configuracaoRelatorio,
    geradoEm: deps.relogio().toISOString(),
    resultado: calcularRelatorio(
      modeloDoQuestionario(questionario),
      respostas,
      deps.configuracaoRelatorio,
    ),
  };
}

/**
 * Rotas do relatório (issue #5):
 * - admin: /admin/empresas/:empresaId/projetos/:projetoId/relatorio[/pdf]
 * - empresa: /empresa/projetos/:projetoId/relatorio[/pdf] (empresa sempre a do token)
 */
export function criarRotasRelatorio(deps: DependenciasRelatorio): Router {
  const rotas = Router();
  const autenticado = exigirAutenticacao(deps.verificador);

  const responder =
    (formato: 'json' | 'pdf', empresaDaRequisicao: (req: Request) => string | undefined) =>
    async (req: Request, res: Response) => {
      res.set('Cache-Control', 'private, no-store');
      const empresaId = empresaDaRequisicao(req);
      const projetoId = req.params['projetoId'];
      if (!empresaId || typeof projetoId !== 'string') {
        res.status(403).json({ erro: 'sem_permissao' });
        return;
      }
      const relatorio = await montarRelatorio(deps, empresaId, projetoId);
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
        .set(
          'Content-Disposition',
          `attachment; filename="${nomeArquivoPdf(relatorio.projeto.nome)}"`,
        )
        .send(pdf);
    };

  const daRota = (req: Request) => {
    const empresaId = req.params['empresaId'];
    return typeof empresaId === 'string' ? empresaId : undefined;
  };
  const doToken = (req: Request) => req.usuario?.empresaId;

  const admin = '/admin/empresas/:empresaId/projetos/:projetoId/relatorio';
  rotas.get(admin, autenticado, exigirPapel('admin'), responder('json', daRota));
  rotas.get(`${admin}/pdf`, autenticado, exigirPapel('admin'), responder('pdf', daRota));

  const empresa = '/empresa/projetos/:projetoId/relatorio';
  rotas.get(empresa, autenticado, exigirPapel('empresa'), responder('json', doToken));
  rotas.get(`${empresa}/pdf`, autenticado, exigirPapel('empresa'), responder('pdf', doToken));

  return rotas;
}
