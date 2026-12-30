import express, { type Express, Router } from 'express';
import { type DependenciasApp, resolverDependencias } from './dependencias';
import { criarRotasRelatorio } from './relatorio/rotas';

/**
 * Aplicação HTTP única do backend. Toda rota HTTP do sistema entra aqui e é exposta pela
 * Cloud Function `api` (regra de função única).
 *
 * As rotas atendem tanto em `/api/...` (rewrite do Firebase Hosting, que preserva o caminho)
 * quanto na raiz (chamada direta pela URL da função).
 */
export function createApp(parcial: Partial<DependenciasApp> = {}): Express {
  const deps = resolverDependencias(parcial);
  const app = express();
  app.disable('x-powered-by');

  const routes = Router();
  routes.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  routes.use(criarRotasRelatorio(deps));

  app.use('/api', routes);
  app.use(routes);

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'not_found' });
  });

  return app;
}
