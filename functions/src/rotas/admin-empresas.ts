import { type Response, Router } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { validarAlteracaoEmpresa, validarNovaEmpresa } from '../dominio/empresa';
import { validarAlteracaoProjeto, validarNovoProjeto } from '../dominio/projeto';
import type { Projeto } from '../dominio/projeto';
import { comSituacao } from '../dominio/situacao-projeto';
import type { ResultadoAlterarProjeto, ResultadoCriarProjeto } from '../dominio/repositorio';
import { assincrono, exigirIdValido, naoEncontrado, param, semCache, validado } from './http';

/** `/admin/empresas...`: o admin cadastra, consulta, edita e encerra empresas e projetos. */
export function rotasAdminEmpresas(deps: DependenciasApp): Router {
  const r = Router();
  const repo = () => deps.repositorioEmpresas;
  const emSituacao = (projetos: Projeto[], empresaAtiva: boolean) => {
    const agora = deps.relogio();
    return projetos.map((p) => comSituacao(p, agora, { empresaAtiva }));
  };
  /** A situação depende da empresa (encerrada pausa a coleta); lida só para exibir. */
  const empresaAtiva = async (empresaId: string) =>
    (await repo().obterEmpresa(empresaId))?.ativa ?? true;
  r.use('/admin/empresas', semCache, exigirAutenticacao(deps.verificador), exigirPapel('admin'));
  r.param('empresaId', exigirIdValido);
  r.param('projetoId', exigirIdValido);

  /** Recusas do repositório (decididas na transação) viram o status HTTP do contrato. */
  const responderProjeto = async (
    res: Response,
    r: ResultadoCriarProjeto | ResultadoAlterarProjeto,
    status = 200,
  ) => {
    if (r.ok) {
      const contexto = { empresaAtiva: await empresaAtiva(r.valor.empresaId) };
      res.status(status).json({ projeto: comSituacao(r.valor, deps.relogio(), contexto) });
    } else if (r.erro === 'nao_encontrado') {
      naoEncontrado(res);
    } else if (r.erro === 'empresa_inativa') {
      // Decidido pelo Vinicius: empresa inativa fica só leitura (409).
      res.status(409).json({ erro: 'empresa_inativa' });
    } else {
      res.status(400).json({ erro: 'dados_invalidos', campos: { fimColeta: 'antes_do_inicio' } });
    }
  };

  r.get(
    '/admin/empresas',
    assincrono(async (_req, res) => {
      res.json({ empresas: await repo().listarEmpresas() });
    }),
  );

  r.post(
    '/admin/empresas',
    assincrono(async (req, res) => {
      const dados = validado(res, validarNovaEmpresa(req.body));
      if (!dados) return;
      res.status(201).json({ empresa: await repo().criarEmpresa(dados) });
    }),
  );

  r.get(
    '/admin/empresas/:empresaId',
    assincrono(async (req, res) => {
      const empresa = await repo().obterEmpresa(param(req, 'empresaId'));
      if (!empresa) {
        naoEncontrado(res);
        return;
      }
      res.json({ empresa });
    }),
  );

  r.patch(
    '/admin/empresas/:empresaId',
    assincrono(async (req, res) => {
      const alteracao = validado(res, validarAlteracaoEmpresa(req.body));
      if (!alteracao) return;
      const r = await repo().alterarEmpresa(param(req, 'empresaId'), alteracao);
      if (r.ok) res.json({ empresa: r.valor });
      else if (r.erro === 'nao_encontrado') naoEncontrado(res);
      // Decidido pelo Vinicius: empresa inativa fica só leitura; só pode ser reativada (409).
      else res.status(409).json({ erro: 'empresa_inativa' });
    }),
  );

  r.get(
    '/admin/empresas/:empresaId/projetos',
    assincrono(async (req, res) => {
      const empresaId = param(req, 'empresaId');
      const empresa = await repo().obterEmpresa(empresaId);
      if (!empresa) {
        naoEncontrado(res);
        return;
      }
      res.json({ projetos: emSituacao(await repo().listarProjetos(empresaId), empresa.ativa) });
    }),
  );

  r.post(
    '/admin/empresas/:empresaId/projetos',
    assincrono(async (req, res) => {
      const dados = validado(res, validarNovoProjeto(req.body));
      if (!dados) return;
      // Existência e empresa ativa são conferidas na transação que cria o projeto.
      await responderProjeto(res, await repo().criarProjeto(param(req, 'empresaId'), dados), 201);
    }),
  );

  r.get(
    '/admin/empresas/:empresaId/projetos/:projetoId',
    assincrono(async (req, res) => {
      const empresaId = param(req, 'empresaId');
      const [empresa, projeto] = await Promise.all([
        repo().obterEmpresa(empresaId),
        repo().obterProjeto(empresaId, param(req, 'projetoId')),
      ]);
      if (!empresa || !projeto) {
        naoEncontrado(res);
        return;
      }
      res.json({ projeto: comSituacao(projeto, deps.relogio(), { empresaAtiva: empresa.ativa }) });
    }),
  );

  r.patch(
    '/admin/empresas/:empresaId/projetos/:projetoId',
    assincrono(async (req, res) => {
      const alteracao = validado(res, validarAlteracaoProjeto(req.body));
      if (!alteracao) return;
      // Empresa ativa e período (contra o valor gravado) são conferidos na transação da escrita.
      await responderProjeto(
        res,
        await repo().alterarProjeto(param(req, 'empresaId'), param(req, 'projetoId'), alteracao),
      );
    }),
  );

  return r;
}
