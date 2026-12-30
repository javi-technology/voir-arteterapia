import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { obrigatorio, VALIDADORES_EMAIL } from '../validacao';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService, ErroEntrar } from '../auth/auth.service';
import { MarcaSistema } from '../layout/marca';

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

/**
 * Só aceita retorno para dentro da área do próprio papel (evita redirecionamento aberto e
 * mandar a empresa para a área do admin).
 */
function retornoSeguro(valor: string | null, area: string): string | null {
  if (!valor?.startsWith('/sistema/') || valor.startsWith('//')) return null;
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
            class="empty:hidden mt-5 rounded-gota bg-azul-claro px-4 py-3 text-tinta"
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
              <input
                id="entrar-senha"
                type="password"
                autocomplete="current-password"
                formControlName="senha"
                class="campo"
                [attr.aria-invalid]="erroSenha() ? 'true' : null"
                [attr.aria-describedby]="erroSenha() ? 'entrar-senha-erro' : null"
              />
              @if (erroSenha()) {
                <p id="entrar-senha-erro" class="text-sm font-bold text-vinho">Informe a senha.</p>
              }
            </div>

            <p
              role="alert"
              class="empty:hidden rounded-gota bg-vinho/10 px-4 py-3 font-bold text-vinho-escuro"
            >
              {{ erro() }}
            </p>

            <button type="submit" class="btn btn-primario w-full" [disabled]="enviando()">
              {{ enviando() ? 'Entrando…' : 'Entrar' }}
            </button>
          </form>

          <p class="mt-6 text-sm text-suave">
            Primeiro acesso ou esqueceu a senha? Peça um link de definição de senha à equipe Voir.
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
    if (this.form.invalid || this.enviando()) return;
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
