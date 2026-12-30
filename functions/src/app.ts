import express, { type ErrorRequestHandler, type Express, Router } from 'express';
import { type DependenciasApp, resolverDependencias } from './dependencias';
import { rotasAdminEmpresas } from './rotas/admin-empresas';
import { rotasEmpresa } from './rotas/empresa';

/**
 * Aplicação HTTP única do backend. Toda rota HTTP do sistema entra aqui e é exposta pela
 * Cloud Function `api` (regra de função única).
 *
 * As rotas atendem tanto em `/api/...` (rewrite do Firebase Hosting, que preserva o caminho)
 * quanto na raiz (chamada direta pela URL da função).
 */
export function createApp(parciais?: Partial<DependenciasApp>): Express {
  const deps = resolverDependencias(parciais);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));

  const routes = Router();
  routes.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  routes.use(rotasAdminEmpresas(deps));
  routes.use(rotasEmpresa(deps));

  app.use('/api', routes);
  app.use(routes);

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'not_found' });
  });

  // O Express reconhece o tratador de erros pela aridade 4, por isso `_next` fica na assinatura.
  const tratarErro: ErrorRequestHandler = (
    err: { status?: number; type?: string },
    _req,
    res,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _next,
  ) => {
    if (err.status === 400 || err.type === 'entity.parse.failed') {
      res.status(400).json({ erro: 'json_invalido' });
      return;
    }
    if (err.status === 413) {
      res.status(413).json({ erro: 'corpo_grande_demais' });
      return;
    }
    // Sem dados da requisição no log: só o tipo do erro.
    console.error('erro_interno', err instanceof Error ? err.name : 'desconhecido');
    res.status(500).json({ erro: 'erro_interno' });
  };
  app.use(tratarErro);

  return app;
}
