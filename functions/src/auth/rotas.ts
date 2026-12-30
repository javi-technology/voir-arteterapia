import {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
  Router,
} from 'express';
import type { DependenciasApp } from '../dependencias';
import { idDocumentoValido } from '../dominio/validacao';
import { ErroContas, LINK_USO_UNICO, VALIDADE_LINK_HORAS } from './contas';

const VALIDADE = { validadeLinkHoras: VALIDADE_LINK_HORAS, linkUsoUnico: LINK_USO_UNICO };
import { exigirAutenticacao, exigirPapel } from './middlewares';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Handler = (req: Request, res: Response) => Promise<void>;

/** Encaminha erros de contas para o status certo; o resto vai para o tratador geral. */
function tratar(handler: Handler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res).catch((erro: unknown) => {
      if (erro instanceof ErroContas && erro.codigo === 'email_invalido') {
        res.status(400).json({ erro: 'dados_invalidos', campos: ['email'] });
        return;
      }
      if (erro instanceof ErroContas) {
        const status =
          erro.codigo === 'email_em_uso' || erro.codigo === 'empresa_inativa' ? 409 : 404;
        res.status(status).json({ erro: erro.codigo });
        return;
      }
      next(erro);
    });
  };
}

/** Respostas com dados pessoais e links de senha nunca vão para cache. */
const semCache: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

function corpo(req: Request): Record<string, unknown> {
  const valor: unknown = req.body;
  return typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : {};
}

/** Rotas de sessão: quem sou eu (papel e empresa), a partir do token. */
export function rotasAuth(deps: DependenciasApp): Router {
  const rotas = Router();
  rotas.get('/auth/eu', semCache, exigirAutenticacao(deps.verificador), (req, res) => {
    res.json(req.usuario);
  });
  return rotas;
}

/** Gestão de contas de empresa, só para o admin. Não há rota que crie admin. */
export function rotasAdminContas(deps: DependenciasApp): Router {
  const rotas = Router();
  rotas.use('/admin/contas', semCache, exigirAutenticacao(deps.verificador), exigirPapel('admin'));

  rotas.get(
    '/admin/contas',
    tratar(async (req, res) => {
      const { empresaId } = req.query;
      const filtro = typeof empresaId === 'string' && empresaId ? { empresaId } : {};
      res.json({ contas: await deps.contas.listarContasEmpresa(filtro) });
    }),
  );

  rotas.post(
    '/admin/contas',
    tratar(async (req, res) => {
      const { email, empresaId } = corpo(req);
      const emailNormalizado = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const campos: string[] = [];
      if (emailNormalizado.length > 254 || !EMAIL.test(emailNormalizado)) campos.push('email');
      if (!idDocumentoValido(empresaId)) campos.push('empresaId');
      if (campos.length || typeof empresaId !== 'string') {
        res.status(400).json({ erro: 'dados_invalidos', campos });
        return;
      }
      // Issue #3: só cria conta para empresa cadastrada e ativa (decidido pelo Vinicius).
      const empresa = await deps.repositorioEmpresas.obterEmpresa(empresaId);
      if (!empresa) {
        res.status(404).json({ erro: 'empresa_inexistente' });
        return;
      }
      if (!empresa.ativa) {
        res.status(409).json({ erro: 'empresa_inativa' });
        return;
      }
      // Corrida com o encerramento da empresa: o serviço cria o usuário desativado e revalida antes
      // das claims, do link e da ativação. Se a empresa ficou inativa no meio, a conta é apagada
      // (409); se não der para apagar, fica desativada e sem claims e a resposta é 500. Encerrar
      // depois disso não afeta a conta (decidido pelo Vinicius: encerrar não desativa contas).
      const criada = await deps.contas.criarContaEmpresa(
        { email: emailNormalizado, empresaId },
        {
          revalidarAntesDoLink: async () => {
            const atual = await deps.repositorioEmpresas.obterEmpresa(empresaId);
            if (!atual?.ativa) throw new ErroContas('empresa_inativa');
          },
        },
      );
      res.status(201).json({ ...criada, ...VALIDADE });
    }),
  );

  rotas.patch(
    '/admin/contas/:uid',
    tratar(async (req, res) => {
      const { ativa } = corpo(req);
      if (typeof ativa !== 'boolean') {
        res.status(400).json({ erro: 'dados_invalidos', campos: ['ativa'] });
        return;
      }
      const conta = await deps.contas.definirAtiva(String(req.params['uid']), ativa);
      res.json({ conta });
    }),
  );

  rotas.post(
    '/admin/contas/:uid/link-senha',
    tratar(async (req, res) => {
      const link = await deps.contas.gerarLinkDefinicaoSenha(String(req.params['uid']));
      res.json({ linkDefinicaoSenha: link, ...VALIDADE });
    }),
  );

  return rotas;
}
