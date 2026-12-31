import { type ValidatorFn, Validators } from '@angular/forms';

/** Campo obrigatório (embrulhado para não soltar o método estático do objeto). */
export const obrigatorio: ValidatorFn = (controle) => Validators.required(controle);

/** E-mail no mesmo formato aceito pela `api`. */
export const VALIDADORES_EMAIL: ValidatorFn[] = [
  obrigatorio,
  Validators.pattern(/^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/),
];
