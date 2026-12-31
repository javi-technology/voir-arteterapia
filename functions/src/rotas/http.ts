import type { Request, RequestHandler, Response, NextFunction } from 'express';
import { idDocumentoValido, type Validacao } from '../dominio/validacao';

/** Encaminha erros de handlers assíncronos ao tratador de erros do Express. */
export const assincrono =
  (fn: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

export function naoEncontrado(res: Response): void {
  res.status(404).json({ erro: 'nao_encontrado' });
}

/** Responde 400 com os erros por campo quando a validação falha; devolve o valor quando passa. */
export function validado<T>(res: Response, r: Validacao<T>): T | undefined {
  if (r.ok) return r.valor;
  res.status(400).json({ erro: 'dados_invalidos', campos: r.erros });
  return undefined;
}

/** Parâmetro de rota como texto (Express 5 tipa como string | string[]). */
export const param = (req: Request, nome: string): string => String(req.params[nome]);

/** Respostas autenticadas (dados pessoais e de projetos) nunca vão para cache. */
export const semCache: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/**
 * Para `router.param`: id de rota malformado (`/`, `.`, `..`, `__x__`, longo demais) responde
 * 404 antes de chegar ao repositório, como um documento que não existe.
 */
export const exigirIdValido = (req: Request, res: Response, next: NextFunction, id: unknown) => {
  if (idDocumentoValido(id)) {
    next();
    return;
  }
  naoEncontrado(res);
};
