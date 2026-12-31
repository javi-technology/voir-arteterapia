import { Router, type Request } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import type { Projeto } from '../dominio/projeto';
import { comSituacao } from '../dominio/situacao-projeto';
import { assincrono, exigirIdValido, naoEncontrado, param, semCache } from './http';

/**
 * `/empresa...`: área da empresa, só leitura. O `empresaId` vem sempre do token (nunca da
 * rota nem do corpo), então uma empresa só alcança os próprios dados.
 */
export function rotasEmpresa(deps: DependenciasApp): Router {
  const r = Router();
  const repo = () => deps.repositorioEmpresas;
  const emSituacao = (projetos: Projeto[], empresaAtiva: boolean) => {
    const agora = deps.relogio();
    return projetos.map((p) => comSituacao(p, agora, { empresaAtiva }));
  };
  r.use(
    '/empresa',
    semCache,
    exigirAutenticacao(deps.verificador),
    exigirPapel('empresa'),
    (req, res, next) => {
      if (!req.usuario?.empresaId) {
        res.status(403).json({ erro: 'sem_empresa' });
        return;
      }
      next();
    },
  );
  r.param('projetoId', exigirIdValido);
  const empresaDoToken = (req: Request): string => String(req.usuario?.empresaId);

  r.get(
    '/empresa',
    assincrono(async (req, res) => {
      const empresa = await repo().obterEmpresa(empresaDoToken(req));
      if (!empresa) {
        naoEncontrado(res);
        return;
      }
      res.json({ empresa });
    }),
  );

  r.get(
    '/empresa/projetos',
    assincrono(async (req, res) => {
      const empresaId = empresaDoToken(req);
      const [empresa, projetos] = await Promise.all([
        repo().obterEmpresa(empresaId),
        repo().listarProjetos(empresaId),
      ]);
      res.json({ projetos: emSituacao(projetos, empresa?.ativa ?? true) });
    }),
  );

  r.get(
    '/empresa/projetos/:projetoId',
    assincrono(async (req, res) => {
      const empresaId = empresaDoToken(req);
      const [empresa, projeto] = await Promise.all([
        repo().obterEmpresa(empresaId),
        repo().obterProjeto(empresaId, param(req, 'projetoId')),
      ]);
      if (!projeto) {
        naoEncontrado(res);
        return;
      }
      const empresaAtiva = empresa?.ativa ?? true;
      res.json({ projeto: comSituacao(projeto, deps.relogio(), { empresaAtiva }) });
    }),
  );

  return r;
}
