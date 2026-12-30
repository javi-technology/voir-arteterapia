import { HttpContextToken } from '@angular/common/http';

/**
 * Marca uma chamada para `/api` como pública: o `authInterceptor` deixa passar sem token,
 * sem renovar sessão e sem redirecionar para o login (ex.: a coleta anônima).
 */
export const REQUISICAO_PUBLICA = new HttpContextToken<boolean>(() => false);
