import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  type AbstractControl,
  type ValidationErrors,
  type ValidatorFn,
  ReactiveFormsModule,
  FormControl,
} from '@angular/forms';
import { cnpjValido, mensagemDeCampo } from './formatos';

/** Configuração de um campo dos formulários do sistema. */
export interface DefinicaoCampo {
  nome: string;
  rotulo: string;
  tipo: 'text' | 'email' | 'date';
  obrigatorio: boolean;
  dica?: string;
  autocomplete?: string;
}

/** Validadores com os mesmos códigos de erro da `api`, para uma única tabela de mensagens. */
export const validadores: Record<'obrigatorio' | 'tamanho' | 'email' | 'cnpj', ValidatorFn> = {
  obrigatorio: (c: AbstractControl): ValidationErrors | null => {
    return String(c.value ?? '').trim() === '' ? { codigo: 'obrigatorio' } : null;
  },
  tamanho: (c: AbstractControl): ValidationErrors | null => {
    return String(c.value ?? '').trim().length > 200 ? { codigo: 'muito_longo' } : null;
  },
  email: (c: AbstractControl): ValidationErrors | null => {
    const v = String(c.value ?? '').trim();
    return v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { codigo: 'email_invalido' } : null;
  },
  cnpj: (c: AbstractControl): ValidationErrors | null => {
    const v = String(c.value ?? '').trim();
    return v && !cnpjValido(v) ? { codigo: 'cnpj_invalido' } : null;
  },
};

/** Primeiro código de erro de um controle, em texto. */
export function erroDoControle(c: AbstractControl): string | null {
  const erros = c.errors;
  if (!erros) return null;
  const codigo = (erros['codigo'] as string | undefined) ?? Object.keys(erros)[0] ?? 'invalido';
  return mensagemDeCampo(codigo);
}

/**
 * Campo com rótulo, dica e erro ligados por `for`/`aria-describedby`, alvo de toque de 48 px.
 * O erro só aparece quando `erro` vem preenchido (depois de tentar enviar ou do retorno da api).
 */
@Component({
  selector: 'app-campo',
  imports: [ReactiveFormsModule],
  template: `
    <div class="flex flex-col gap-1.5">
      <label [for]="idCampo()" class="font-bold">
        {{ def().rotulo }}
        @if (!def().obrigatorio) {
          <span class="font-normal text-suave">(opcional)</span>
        }
      </label>
      @if (def().dica) {
        <p [id]="idCampo() + '-dica'" class="m-0 text-sm text-suave">{{ def().dica }}</p>
      }
      <input
        [id]="idCampo()"
        [type]="def().tipo"
        [formControl]="controle()"
        [required]="def().obrigatorio"
        [attr.autocomplete]="def().autocomplete ?? null"
        [attr.aria-invalid]="erro() ? 'true' : 'false'"
        [attr.aria-describedby]="
          erro() ? idCampo() + '-erro' : def().dica ? idCampo() + '-dica' : null
        "
        class="min-h-12 rounded-xl border-2 bg-branco px-4 py-2 text-tinta"
        [class]="erro() ? 'border-vinho' : 'border-suave/50'"
      />
      @if (erro(); as mensagem) {
        <p [id]="idCampo() + '-erro'" class="m-0 text-sm font-bold text-vinho">{{ mensagem }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Campo {
  readonly def = input.required<DefinicaoCampo>();
  readonly controle = input.required<FormControl<string>>();
  readonly erro = input<string | null>(null);
  /** Id do `input` (não do host), para o `for` do rótulo e o `aria-describedby`. */
  readonly idCampo = input.required<string>();
}
