import express, { type ErrorRequestHandler, type Express, Router } from 'express';
import { criarRotasColeta } from './coleta/rotas';
import { type DependenciasApp, resolverDependencias } from './dependencias';
import { criarRotasRelatorio } from './relatorio/rotas';
import { rotasAdminEmpresas } from './rotas/admin-empresas';
import { rotasEmpresa } from './rotas/empresa';

/**
 * Aplicação HTTP única do backend. Toda rota HTTP do sistema entra aqui e é exposta pela
 * Cloud Function `api` (regra de função única).
 *
 * As rotas atendem tanto em `/api/...` (rewrite do Firebase Hosting, que preserva o caminho)
 * quanto na raiz (chamada direta pela URL da função).
 */
export function createApp(parciais: Partial<DependenciasApp> = {}): Express {
  const deps = resolverDependencias(parciais);
  const app = express();
  app.disable('x-powered-by');

  // Coleta (#4) antes do parser global: o envio público tem parser, limite e erros próprios.
  const coleta = criarRotasColeta(deps);
  app.use('/api', coleta);
  app.use(coleta);

  app.use(express.json({ limit: '20kb' }));

  const routes = Router();
  routes.get('/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  routes.use(rotasAdminEmpresas(deps));
  routes.use(rotasEmpresa(deps));
  routes.use(criarRotasRelatorio(deps));

  app.use('/api', routes);
  app.use(routes);

  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: 'not_found' });
  });

  // Erro inesperado: resposta genérica e log só com o tipo do erro (nada de dados pessoais).
  // O Express reconhece o tratador de erros pela aridade 4.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const tratarErro: ErrorRequestHandler = (erro: unknown, _req, res, _next) => {
    const status =
      typeof erro === 'object' && erro !== null && 'status' in erro ? Number(erro.status) : 500;
    if (status >= 400 && status < 500) {
      res.status(status).json({ erro: 'requisicao_invalida' });
      return;
    }
    const codigo =
      typeof erro === 'object' && erro !== null && 'code' in erro ? String(erro.code) : undefined;
    console.error('erro_interno', {
      tipo: erro instanceof Error ? erro.name : typeof erro,
      codigo,
    });
    res.status(500).json({ erro: 'erro_interno' });
  };
  app.use(tratarErro);

  return app;
}
