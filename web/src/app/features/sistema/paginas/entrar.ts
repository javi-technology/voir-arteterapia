import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { obrigatorio, VALIDADORES_EMAIL } from '../../../shared/validacao';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService, ErroEntrar } from '../../../core/auth/auth.service';
import { LINKS_SITE } from '../../../shared/links';
import { focarPrimeiroInvalido } from '../foco-inicial';
import { MarcaSistema } from '../../../shared/marca';

const MENSAGENS_ERRO: Record<string, string> = {
  credenciais_invalidas: 'E-mail ou senha incorretos.',
  conta_desativada: 'Este acesso foi desativado. Fale com a equipe Voir.',
  muitas_tentativas: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
  sem_conexao: 'Sem conexão com a internet. Verifique e tente de novo.',
  erro_desconhecido: 'Não foi possível entrar agora. Tente de novo em instantes.',
};

const AVISOS: Record<string, string> = {
  'sessao-expirada': 'Sua sessão expirou. Entre de novo para continuar.',
  saiu: 'Você saiu do sistema.',
};

const AREAS_COM_RETORNO = new Set(['/sistema/admin', '/sistema/empresa']);

/**
 * Só aceita retorno para dentro da área autenticada do próprio papel (`/sistema/admin` ou
 * `/sistema/empresa`). Recusa URL externa, `//`, barra invertida, caracteres de controle e
 * áreas como login ou acesso negado (evita redirecionamento aberto e laço de login).
 */
export function retornoSeguro(valor: string | null, area: string): string | null {
  if (!valor || !AREAS_COM_RETORNO.has(area)) return null;
  // eslint-disable-next-line no-control-regex -- recusar caracteres de controle é o objetivo
  if (valor.includes('\\') || /[\u0000-\u001f\u007f]/.test(valor)) return null;
  return valor === area || valor.startsWith(`${area}/`) || valor.startsWith(`${area}?`)
    ? valor
    : null;
}

/** Login do sistema (Admin e Empresa). Sem cadastro público: contas são criadas pelo admin. */
@Component({
  selector: 'app-entrar',
  imports: [ReactiveFormsModule, MarcaSistema],
  template: `
    <div class="flex min-h-dvh flex-col bg-creme">
      <header class="escuro bg-verde-profundo text-creme-claro">
        <div class="conteiner flex items-center py-3.5">
          <app-marca-sistema class="text-xl" />
        </div>
      </header>
      <main
        id="principal"
        class="conteiner flex flex-1 items-start justify-center py-10 tablet:py-16"
      >
        <div
          class="w-full max-w-[26rem] rounded-folha bg-creme-claro px-6 py-8 tablet:px-9 tablet:py-10"
        >
          <span class="rotulo text-verde-texto">Área restrita</span>
          <h1 class="text-[2rem] text-tinta">Entrar no sistema</h1>
          <p class="mt-2 text-suave">Para a equipe Voir e as empresas parceiras.</p>

          <p
            role="status"
            [class]="aviso() ? 'mt-5 rounded-gota bg-azul-claro px-4 py-3 text-tinta' : ''"
          >
            {{ aviso() }}
          </p>

          <form
            class="mt-6 flex flex-col gap-5"
            [formGroup]="form"
            (ngSubmit)="enviar()"
            novalidate
          >
            <div class="flex flex-col gap-1.5">
              <label for="entrar-email" class="font-bold">E-mail</label>
              <input
                id="entrar-email"
                type="email"
                autocomplete="username"
                inputmode="email"
                formControlName="email"
                class="campo"
                [attr.aria-invalid]="erroEmail() ? 'true' : null"
                [attr.aria-describedby]="erroEmail() ? 'entrar-email-erro' : null"
              />
              @if (erroEmail()) {
                <p id="entrar-email-erro" class="text-sm font-bold text-vinho">
                  Informe um e-mail válido.
                </p>
              }
            </div>
            <div class="flex flex-col gap-1.5">
              <label for="entrar-senha" class="font-bold">Senha</label>
              <div class="relative">
                <input
                  id="entrar-senha"
                  [type]="senhaVisivel() ? 'text' : 'password'"
                  autocomplete="current-password"
                  formControlName="senha"
                  class="campo pr-36"
                  [attr.aria-invalid]="erroSenha() ? 'true' : null"
                  [attr.aria-describedby]="erroSenha() ? 'entrar-senha-erro' : null"
                />
                <button
                  type="button"
                  class="absolute inset-y-0 right-1 my-auto inline-flex min-h-11 min-w-11 items-center rounded-full px-3 text-sm font-bold text-verde-texto underline"
                  aria-controls="entrar-senha"
                  [attr.aria-pressed]="senhaVisivel()"
                  (click)="senhaVisivel.set(!senhaVisivel())"
                >
                  Mostrar senha
                </button>
              </div>
              @if (erroSenha()) {
                <p id="entrar-senha-erro" class="text-sm font-bold text-vinho">Informe a senha.</p>
              }
            </div>

            <p
              role="alert"
              [class]="
                erro() ? 'rounded-gota bg-vinho/10 px-4 py-3 font-bold text-vinho-escuro' : ''
              "
            >
              {{ erro() }}
            </p>

            <button type="submit" class="btn btn-primario w-full" [disabled]="enviando()">
              {{ enviando() ? 'Entrando…' : 'Entrar' }}
            </button>
          </form>

          <p class="mt-6 text-sm text-suave">
            Primeiro acesso ou esqueceu a senha? Fale com a equipe Voir
            <a class="font-bold text-verde-texto underline" data-placeholder [href]="links.whatsapp"
              >pelo WhatsApp</a
            >.
          </p>
        </div>
      </main>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Entrar {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', VALIDADORES_EMAIL],
    senha: ['', obrigatorio],
  });
  protected readonly enviando = signal(false);
  protected readonly senhaVisivel = signal(false);
  protected readonly links = LINKS_SITE;
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly erro = signal('');
  private readonly tentouEnviar = signal(false);
  private readonly mudancas = toSignal(this.form.valueChanges);

  private readonly parametros = toSignal(this.rota.queryParamMap.pipe(map((p) => p)));
  protected readonly aviso = computed(() => AVISOS[this.parametros()?.get('motivo') ?? ''] ?? '');

  protected readonly erroEmail = computed(() => {
    this.mudancas();
    return this.tentouEnviar() && this.form.controls.email.invalid;
  });
  protected readonly erroSenha = computed(() => {
    this.mudancas();
    return this.tentouEnviar() && this.form.controls.senha.invalid;
  });

  protected async enviar(): Promise<void> {
    this.tentouEnviar.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      focarPrimeiroInvalido(
        this.raiz,
        ['entrar-email', 'entrar-senha'],
        [this.form.controls.email.invalid, this.form.controls.senha.invalid],
      );
      return;
    }
    if (this.enviando()) return;
    this.enviando.set(true);
    const { email, senha } = this.form.getRawValue();
    try {
      await this.auth.entrar(email, senha);
      await this.auth.pronto();
      const inicial = this.auth.paginaInicial();
      const retorno = retornoSeguro(this.rota.snapshot.queryParamMap.get('retorno'), inicial);
      await this.router.navigateByUrl(retorno ?? inicial);
    } catch (erro) {
      const codigo = erro instanceof ErroEntrar ? erro.codigo : 'erro_desconhecido';
      this.erro.set(MENSAGENS_ERRO[codigo] ?? MENSAGENS_ERRO['erro_desconhecido'] ?? '');
    } finally {
      this.enviando.set(false);
    }
  }
}
