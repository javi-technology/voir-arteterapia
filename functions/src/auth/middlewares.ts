import type { Request, RequestHandler, Response } from 'express';
import type { Papel, UsuarioAutenticado, VerificadorToken } from './tipos';

function negar(res: Response, status: 401 | 403, erro: string): void {
  res.status(status).json({ erro });
}

function extrairBearer(cabecalho: string | undefined): string | null {
  const partes = /^Bearer (\S+)$/.exec(cabecalho ?? '');
  return partes?.[1] ?? null;
}

/**
 * Exige um ID token válido em `Authorization: Bearer <token>` e preenche `req.usuario`.
 * 401 `nao_autenticado` sem token; 401 `token_invalido` se a verificação falhar.
 */
export function exigirAutenticacao(verificador: VerificadorToken): RequestHandler {
  return async (req, res, next) => {
    const token = extrairBearer(req.headers.authorization);
    if (!token) {
      negar(res, 401, 'nao_autenticado');
      return;
    }
    let usuario: UsuarioAutenticado;
    try {
      usuario = await verificador.verificar(token);
    } catch {
      negar(res, 401, 'token_invalido');
      return;
    }
    req.usuario = usuario;
    next();
  };
}

/** Exige o papel indicado (403 `sem_permissao` caso contrário). Use depois de exigirAutenticacao. */
export function exigirPapel(papel: Papel): RequestHandler {
  return (req, res, next) => {
    if (!req.usuario) {
      negar(res, 401, 'nao_autenticado');
      return;
    }
    if (req.usuario.papel !== papel) {
      negar(res, 403, 'sem_permissao');
      return;
    }
    next();
  };
}

/** Regra única de isolamento: admin acessa tudo; empresa só a própria. */
export function podeAcessarEmpresa(
  usuario: UsuarioAutenticado,
  empresaId: string | undefined,
): boolean {
  if (!empresaId) return false;
  // Lista explícita de papéis: qualquer papel novo começa sem acesso.
  switch (usuario.papel) {
    case 'admin':
      return true;
    case 'empresa':
      return !!usuario.empresaId && usuario.empresaId === empresaId;
    default:
      return false;
  }
}

/**
 * Exige acesso à empresa cujo id é lido da requisição por `obterEmpresaId` (em geral um
 * parâmetro da rota). Admin passa; empresa só se for a dela (403 `sem_permissao`).
 */
export function exigirAcessoEmpresa(obterEmpresaId: (req: Request) => unknown): RequestHandler {
  return (req, res, next) => {
    if (!req.usuario) {
      negar(res, 401, 'nao_autenticado');
      return;
    }
    const empresaId = obterEmpresaId(req);
    if (typeof empresaId !== 'string' || !podeAcessarEmpresa(req.usuario, empresaId)) {
      negar(res, 403, 'sem_permissao');
      return;
    }
    next();
  };
}
