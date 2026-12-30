// STUB da issue #3: este arquivo pertence à issue #2 e será substituído pelo dela no merge.
// Mantém só o contrato combinado: 401 sem token ou token inválido, 403 sem permissão,
// corpo JSON { erro }.
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Papel, VerificadorToken } from './tipos';

export function exigirAutenticacao(verificador: VerificadorToken): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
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
        res.status(401).json({ erro: 'token_invalido' });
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
    const u = req.usuario;
    const empresaId = obterEmpresaId(req);
    if (
      u?.papel === 'admin' ||
      (u?.papel === 'empresa' && !!empresaId && u.empresaId === empresaId)
    ) {
      next();
      return;
    }
    res.status(403).json({ erro: 'sem_permissao' });
  };
}
