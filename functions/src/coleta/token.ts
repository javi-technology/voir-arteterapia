import { randomBytes } from 'node:crypto';

/** 256 bits em base64url: 43 caracteres sem preenchimento. */
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Token aleatório e não adivinhável do link de coleta. */
export function gerarToken(): string {
  return randomBytes(32).toString('base64url');
}
