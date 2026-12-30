import type { Request, RequestHandler } from 'express';
import type { Papel, VerificadorToken } from './tipos';

/**
 * STUB da issue #2 (dona deste arquivo): mesmas assinaturas do contrato da cadeia
 * (401 sem token ou token inválido, 403 sem permissão, corpo { erro }).
 * No merge com a branch issue-2 vale a versão da #2.
 */
export function exigirAutenticacao(verificador: VerificadorToken): RequestHandler {
  return (req, res, next) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) {
      res.status(401).json({ erro: 'nao_autenticado' });
      return;
    }
    verificador.verificar(token).then(
      (usuario) => {
        req.usuario = usuario;
        next();
      },
      () => {
        res.status(401).json({ erro: 'nao_autenticado' });
      },
    );
  };
}

export function exigirPapel(papel: Papel): RequestHandler {
  return (req, res, next) => {
    if (req.usuario?.papel !== papel) {
      res.status(403).json({ erro: 'sem_permissao' });
      return;
    }
    next();
  };
}

export function exigirAcessoEmpresa(
  obterEmpresaId: (req: Request) => string | undefined,
): RequestHandler {
  return (req, res, next) => {
    const usuario = req.usuario;
    const permitido =
      usuario?.papel === 'admin' ||
      (usuario?.papel === 'empresa' && usuario.empresaId === obterEmpresaId(req));
    if (!permitido) {
      res.status(403).json({ erro: 'sem_permissao' });
      return;
    }
    next();
  };
}
