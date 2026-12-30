import { Router, type Request } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { assincrono, naoEncontrado, param } from './http';

/**
 * `/empresa...`: área da empresa, só leitura. O `empresaId` vem sempre do token (nunca da
 * rota nem do corpo), então uma empresa só alcança os próprios dados.
 */
export function rotasEmpresa(deps: DependenciasApp): Router {
  const r = Router();
  const repo = () => deps.repositorioEmpresas;
  r.use(
    '/empresa',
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
      res.json({ projetos: await repo().listarProjetos(empresaDoToken(req)) });
    }),
  );

  r.get(
    '/empresa/projetos/:projetoId',
    assincrono(async (req, res) => {
      const projeto = await repo().obterProjeto(empresaDoToken(req), param(req, 'projetoId'));
      if (!projeto) {
        naoEncontrado(res);
        return;
      }
      res.json({ projeto });
    }),
  );

  return r;
}
