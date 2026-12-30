import { Router } from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { validarAlteracaoEmpresa, validarNovaEmpresa } from '../dominio/empresa';
import { validarAlteracaoProjeto, validarNovoProjeto } from '../dominio/projeto';
import type { Projeto } from '../dominio/projeto';
import { comSituacao } from '../dominio/situacao-projeto';
import { assincrono, naoEncontrado, param, validado } from './http';

/** `/admin/empresas...`: o admin cadastra, consulta, edita e encerra empresas e projetos. */
export function rotasAdminEmpresas(deps: DependenciasApp): Router {
  const r = Router();
  const repo = () => deps.repositorioEmpresas;
  const emSituacao = (projetos: Projeto[]) => {
    const agora = deps.relogio();
    return projetos.map((p) => comSituacao(p, agora));
  };
  r.use('/admin/empresas', exigirAutenticacao(deps.verificador), exigirPapel('admin'));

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
      const empresa = await repo().alterarEmpresa(param(req, 'empresaId'), alteracao);
      if (!empresa) {
        naoEncontrado(res);
        return;
      }
      res.json({ empresa });
    }),
  );

  r.get(
    '/admin/empresas/:empresaId/projetos',
    assincrono(async (req, res) => {
      const empresaId = param(req, 'empresaId');
      if (!(await repo().obterEmpresa(empresaId))) {
        naoEncontrado(res);
        return;
      }
      res.json({ projetos: emSituacao(await repo().listarProjetos(empresaId)) });
    }),
  );

  r.post(
    '/admin/empresas/:empresaId/projetos',
    assincrono(async (req, res) => {
      const empresaId = param(req, 'empresaId');
      const empresa = await repo().obterEmpresa(empresaId);
      if (!empresa) {
        naoEncontrado(res);
        return;
      }
      // Decidido pelo Vinicius: empresa inativa fica só leitura e não recebe projeto novo (409).
      if (!empresa.ativa) {
        res.status(409).json({ erro: 'empresa_inativa' });
        return;
      }
      const dados = validado(res, validarNovoProjeto(req.body));
      if (!dados) return;
      res
        .status(201)
        .json({
          projeto: comSituacao(await repo().criarProjeto(empresaId, dados), deps.relogio()),
        });
    }),
  );

  r.get(
    '/admin/empresas/:empresaId/projetos/:projetoId',
    assincrono(async (req, res) => {
      const projeto = await repo().obterProjeto(param(req, 'empresaId'), param(req, 'projetoId'));
      if (!projeto) {
        naoEncontrado(res);
        return;
      }
      res.json({ projeto: comSituacao(projeto, deps.relogio()) });
    }),
  );

  r.patch(
    '/admin/empresas/:empresaId/projetos/:projetoId',
    assincrono(async (req, res) => {
      const empresaId = param(req, 'empresaId');
      const projetoId = param(req, 'projetoId');
      const [empresa, atual] = await Promise.all([
        repo().obterEmpresa(empresaId),
        repo().obterProjeto(empresaId, projetoId),
      ]);
      if (!empresa || !atual) {
        naoEncontrado(res);
        return;
      }
      const alteracao = validado(res, validarAlteracaoProjeto(req.body, atual));
      if (!alteracao) return;
      // Decidido pelo Vinicius: empresa inativa fica só leitura e não reabre projeto (409).
      if (!empresa.ativa && alteracao.status === 'ativo' && atual.status !== 'ativo') {
        res.status(409).json({ erro: 'empresa_inativa' });
        return;
      }
      const projeto = await repo().alterarProjeto(empresaId, projetoId, alteracao);
      if (!projeto) {
        naoEncontrado(res);
        return;
      }
      res.json({ projeto: comSituacao(projeto, deps.relogio()) });
    }),
  );

  return r;
}
