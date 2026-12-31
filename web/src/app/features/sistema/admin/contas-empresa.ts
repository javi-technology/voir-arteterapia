import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { obrigatorio, VALIDADORES_EMAIL } from '../../../shared/validacao';
import { firstValueFrom } from 'rxjs';
import { RouterLink } from '@angular/router';
import { EmpresasApi, type Empresa } from '../empresas/empresas.api';
import { FocoInicial, focarPrimeiroInvalido } from '../foco-inicial';
import { ContasApi, type ContaEmpresa, type LinkSenha } from './contas.api';

interface Confirmacao {
  conta: ContaEmpresa;
  origem: HTMLElement | null;
}

function mensagemDeErro(erro: unknown): string {
  if (erro instanceof HttpErrorResponse) {
    const codigo = (erro.error as { erro?: unknown } | null)?.erro;
    if (codigo === 'empresa_inexistente') {
      return 'Empresa não encontrada. Atualize a página e escolha a empresa de novo.';
    }
    if (codigo === 'empresa_inativa') {
      return 'Esta empresa está encerrada. Reative a empresa antes de criar uma conta para ela.';
    }
    if (erro.status === 409) return 'Este e-mail já tem uma conta.';
    if (erro.status === 400) return 'Confira os dados informados.';
    if (erro.status === 404) return 'Conta não encontrada.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}

/**
 * Admin habilita o acesso de empresas: cria a conta (sem cadastro público) e repassa o link
 * para a pessoa definir a senha. Também desativa, reativa e gera novo link.
 */
@Component({
  selector: 'app-contas-empresa',
  imports: [ReactiveFormsModule, FocoInicial, RouterLink],
  template: `
    <span class="rotulo text-verde-texto">Equipe Voir</span>
    <h1 class="titulo-secao text-tinta">Contas de acesso das empresas</h1>
    <p class="mt-2 max-w-[44rem] text-suave">
      Crie o acesso de quem acompanha os projetos na empresa. A pessoa define a própria senha pelo
      link gerado aqui.
    </p>

    <div class="mt-8 grid gap-8 desktop:grid-cols-[22rem_1fr] desktop:items-start">
      <section aria-labelledby="nova-conta-titulo" class="rounded-folha bg-creme-claro px-6 py-7">
        <h2 id="nova-conta-titulo" class="text-[1.5rem]">Nova conta</h2>
        <form class="mt-4 flex flex-col gap-4" [formGroup]="form" (ngSubmit)="criar()" novalidate>
          <div class="flex flex-col gap-1.5">
            <label for="conta-email" class="font-bold">E-mail da pessoa</label>
            <input
              id="conta-email"
              type="email"
              autocomplete="off"
              formControlName="email"
              class="campo"
              [attr.aria-invalid]="erroEmail() ? 'true' : null"
              [attr.aria-describedby]="erroEmail() ? 'conta-email-erro' : null"
            />
            @if (erroEmail()) {
              <p id="conta-email-erro" class="text-sm font-bold text-vinho">
                Informe um e-mail válido.
              </p>
            }
          </div>
          <div class="flex flex-col gap-1.5">
            <label for="conta-empresa" class="font-bold">Empresa</label>
            <select
              id="conta-empresa"
              formControlName="empresaId"
              class="campo"
              [attr.aria-invalid]="erroEmpresa() ? 'true' : null"
              [attr.aria-describedby]="erroEmpresa() ? 'conta-empresa-erro' : 'conta-empresa-ajuda'"
            >
              <option value="">Selecione a empresa</option>
              @for (e of empresasAtivas(); track e.id) {
                <option [value]="e.id">{{ e.nomeFantasia }}</option>
              }
            </select>
            @if (erroEmpresa()) {
              <p id="conta-empresa-erro" class="text-sm font-bold text-vinho">
                Selecione a empresa.
              </p>
            } @else {
              <p id="conta-empresa-ajuda" class="text-sm text-suave">
                Só empresas ativas. Cadastre a empresa antes em
                <a routerLink="/sistema/admin/empresas" class="text-verde-texto underline"
                  >Empresas</a
                >.
              </p>
            }
          </div>
          <p
            role="alert"
            [class]="erro() ? 'rounded-gota bg-vinho/10 px-4 py-3 font-bold text-vinho-escuro' : ''"
          >
            {{ erro() }}
          </p>
          @if (estadoEmpresas() === 'carregando') {
            <p id="conta-motivo-desativado" class="m-0 text-sm text-suave">Carregando empresas…</p>
          } @else if (estadoEmpresas() === 'erro') {
            <div class="flex flex-col items-start gap-2 rounded-gota bg-branco px-4 py-3">
              <p id="conta-motivo-desativado" class="m-0 text-sm font-bold text-tinta">
                Não foi possível carregar as empresas.
              </p>
              <button type="button" class="btn btn-secundario" (click)="carregarEmpresas()">
                Tentar de novo
              </button>
            </div>
          }
          @if (semEmpresaAtiva()) {
            <div class="flex flex-col items-start gap-2 rounded-gota bg-branco px-4 py-3">
              <p id="conta-sem-empresa" class="m-0 text-sm font-bold text-tinta">
                Ainda não há empresa ativa. Cadastre uma empresa antes de criar a conta.
              </p>
              <a routerLink="/sistema/admin/empresas/nova" class="font-bold text-vinho underline"
                >Cadastrar empresa</a
              >
            </div>
          }
          <button
            type="submit"
            class="btn"
            [class.btn-primario]="!semPreRequisito()"
            [class.btn-desativado]="semPreRequisito()"
            [disabled]="ocupado() || semPreRequisito()"
            [attr.aria-describedby]="motivoDesativado()"
          >
            Criar conta
          </button>
        </form>
      </section>

      <div class="flex min-w-0 flex-col gap-6">
        <p
          role="status"
          [class]="mensagem() ? 'rounded-gota bg-azul-claro px-4 py-3 text-tinta' : ''"
        >
          {{ mensagem() }}
        </p>

        @if (link(); as atual) {
          <section
            aria-labelledby="link-titulo"
            class="rounded-folha-invertida border-2 border-verde px-6 py-6"
          >
            <h2 id="link-titulo" class="text-[1.35rem]">Link de definição de senha</h2>
            <p class="mt-1 text-sm text-suave" data-pendente>
              O envio automático por e-mail ainda não está ativo: copie o link e envie à pessoa.
            </p>
            <p id="link-senha-validade" class="mt-2 text-sm font-bold text-tinta">
              Vale por {{ atual.validadeLinkHoras }}
              {{ atual.validadeLinkHoras === 1 ? 'hora' : 'horas'
              }}{{ atual.linkUsoUnico ? ' e só pode ser usado uma vez.' : '.' }}
              Não compartilhe em grupos.
            </p>
            <label for="link-senha" class="sr-only">Link de definição de senha</label>
            <div class="mt-3 flex flex-col gap-3 tablet:flex-row">
              <input
                id="link-senha"
                class="campo min-w-0 flex-1 select-all"
                readonly
                aria-describedby="link-senha-validade"
                [value]="atual.linkDefinicaoSenha"
                (focus)="selecionar($event)"
              />
              <button type="button" class="botao-contorno" (click)="copiar()">Copiar link</button>
            </div>
            <p role="status" class="mt-2 min-h-5 text-sm text-verde-texto">
              {{ copiado() }}
            </p>
          </section>
        }

        <section aria-labelledby="lista-titulo">
          <h2 id="lista-titulo" class="text-[1.5rem]">Contas cadastradas</h2>
          @if (contas().length === 0) {
            <p class="mt-3 text-suave">
              {{ carregando() ? 'Carregando…' : 'Nenhuma conta de empresa ainda.' }}
            </p>
          } @else {
            <div class="mt-3 rounded-gota bg-creme-claro">
              <table class="w-full border-collapse text-left max-tablet:block">
                <caption class="sr-only">
                  Contas de acesso das empresas
                </caption>
                <thead class="max-tablet:sr-only">
                  <tr class="border-b-2 border-verde-texto/30">
                    <th scope="col" class="px-4 py-3">E-mail</th>
                    <th scope="col" class="px-4 py-3">Empresa</th>
                    <th scope="col" class="px-4 py-3">Situação</th>
                    <th scope="col" class="px-4 py-3">Ações</th>
                  </tr>
                </thead>
                <tbody class="max-tablet:block">
                  @for (conta of contas(); track conta.uid) {
                    <tr
                      class="border-b border-verde-texto/15 last:border-0 max-tablet:block max-tablet:px-1 max-tablet:py-3"
                    >
                      <td
                        class="px-4 py-3 font-bold wrap-anywhere max-tablet:block max-tablet:py-1 tablet:font-normal"
                      >
                        {{ conta.email }}
                      </td>
                      <td class="px-4 py-3 max-tablet:block max-tablet:py-1">
                        <span class="tablet:hidden" aria-hidden="true">Empresa: </span
                        >{{ nomeDaEmpresa(conta.empresaId) }}
                      </td>
                      <td class="px-4 py-3 max-tablet:block max-tablet:py-1">
                        <span class="tablet:hidden" aria-hidden="true">Situação: </span>
                        <span
                          [class]="
                            conta.ativa ? 'font-bold text-verde-texto' : 'font-bold text-vinho'
                          "
                        >
                          {{ conta.ativa ? 'Ativa' : 'Desativada' }}
                        </span>
                      </td>
                      <td class="px-4 py-3 max-tablet:block max-tablet:pt-2">
                        <div class="flex flex-wrap gap-2">
                          <button
                            type="button"
                            [class]="conta.ativa ? 'botao-risco' : 'botao-contorno'"
                            [attr.aria-label]="
                              (conta.ativa ? 'Desativar ' : 'Reativar ') + conta.email
                            "
                            [disabled]="ocupado()"
                            (click)="
                              conta.ativa ? pedirDesativacao(conta, $event) : alternar(conta)
                            "
                          >
                            {{ conta.ativa ? 'Desativar' : 'Reativar' }}
                          </button>
                          <button
                            type="button"
                            class="botao-contorno"
                            [attr.aria-label]="'Novo link de senha para ' + conta.email"
                            [disabled]="ocupado()"
                            (click)="novoLink(conta)"
                          >
                            Novo link de senha
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>
      </div>
    </div>

    @if (confirmacao(); as pedido) {
      <div class="fixed inset-0 z-50 flex items-center justify-center bg-tinta/55 p-5">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="desativar-titulo"
          aria-describedby="desativar-descricao"
          class="w-full max-w-[26rem] rounded-folha bg-creme-claro px-6 py-7 shadow-tela"
          (keydown)="teclaNoDialogo($event)"
        >
          <h2 id="desativar-titulo" class="text-[1.4rem] wrap-anywhere">
            Desativar {{ pedido.conta.email }}?
          </h2>
          <p id="desativar-descricao" class="mt-2 text-suave">
            A pessoa perde o acesso agora. Pode reativar depois.
          </p>
          <div class="mt-6 flex flex-wrap justify-between gap-3">
            <button
              type="button"
              class="botao-contorno focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-vinho"
              appFocoInicial
              (click)="fecharConfirmacao()"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="btn btn-primario"
              [disabled]="ocupado()"
              (click)="confirmarDesativacao()"
            >
              Desativar
            </button>
          </div>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContasEmpresa {
  private readonly api = inject(ContasApi);
  private readonly empresas = signal<Empresa[]>([]);
  protected readonly empresasAtivas = computed(() => this.empresas().filter((e) => e.ativa));
  protected readonly estadoEmpresas = signal<'carregando' | 'ok' | 'erro'>('carregando');
  /** Só depois de carregar: sem empresa ativa não há para quem criar conta. */
  protected readonly semEmpresaAtiva = computed(
    () => this.estadoEmpresas() === 'ok' && this.empresasAtivas().length === 0,
  );
  /** Criar conta só com as empresas carregadas e ao menos uma ativa; o motivo fica em texto. */
  protected readonly semPreRequisito = computed(
    () => this.estadoEmpresas() !== 'ok' || this.semEmpresaAtiva(),
  );
  protected readonly motivoDesativado = computed(() => {
    if (this.estadoEmpresas() !== 'ok') return 'conta-motivo-desativado';
    return this.semEmpresaAtiva() ? 'conta-sem-empresa' : null;
  });
  private readonly empresasApi = inject(EmpresasApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', VALIDADORES_EMAIL],
    empresaId: ['', [obrigatorio]],
  });
  protected readonly contas = signal<ContaEmpresa[]>([]);
  protected readonly carregando = signal(true);
  protected readonly ocupado = signal(false);
  protected readonly link = signal<LinkSenha | null>(null);
  protected readonly copiado = signal('');
  protected readonly confirmacao = signal<Confirmacao | null>(null);
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly mensagem = signal('');
  protected readonly erro = signal('');
  private readonly tentou = signal(false);
  private readonly mudancas = toSignal(this.form.valueChanges);

  protected readonly erroEmail = computed(() => {
    this.mudancas();
    return this.tentou() && this.form.controls.email.invalid;
  });
  protected readonly erroEmpresa = computed(() => {
    this.mudancas();
    return this.tentou() && this.form.controls.empresaId.invalid;
  });

  /** Nome fantasia da empresa da conta (ou o id, se a empresa não estiver na lista). */
  protected nomeDaEmpresa(empresaId: string): string {
    return this.empresas().find((e) => e.id === empresaId)?.nomeFantasia ?? empresaId;
  }

  constructor() {
    this.carregarEmpresas();
    this.api
      .listar()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (contas) => {
          this.contas.set(contas);
          this.carregando.set(false);
        },
        error: (erro: unknown) => {
          this.carregando.set(false);
          this.erro.set(mensagemDeErro(erro));
        },
      });
  }

  protected carregarEmpresas(): void {
    this.estadoEmpresas.set('carregando');
    this.empresasApi
      .listarEmpresas()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (empresas) => {
          this.empresas.set(empresas);
          this.estadoEmpresas.set('ok');
        },
        error: () => {
          this.estadoEmpresas.set('erro');
        },
      });
  }

  protected async criar(): Promise<void> {
    this.tentou.set(true);
    this.erro.set('');
    if (this.form.invalid) {
      focarPrimeiroInvalido(
        this.raiz,
        ['conta-email', 'conta-empresa'],
        [this.form.controls.email.invalid, this.form.controls.empresaId.invalid],
      );
      return;
    }
    const { email, empresaId } = this.form.getRawValue();
    await this.executar(async () => {
      const criada = await firstValueFrom(this.api.criar({ email: email.trim(), empresaId }));
      this.contas.update((lista) => [...lista, criada.conta]);
      this.mostrarLink(criada);
      this.mensagem.set(`Conta criada para ${criada.conta.email}. Envie o link abaixo à pessoa.`);
      this.form.reset();
      this.tentou.set(false);
    });
  }

  protected async alternar(conta: ContaEmpresa): Promise<void> {
    await this.executar(async () => {
      const atualizada = await firstValueFrom(this.api.definirAtiva(conta.uid, !conta.ativa));
      this.contas.update((lista) => lista.map((c) => (c.uid === conta.uid ? atualizada : c)));
      this.mensagem.set(
        atualizada.ativa
          ? `Acesso de ${conta.email} reativado.`
          : `Acesso de ${conta.email} desativado e sessões encerradas.`,
      );
    });
  }

  protected async novoLink(conta: ContaEmpresa): Promise<void> {
    await this.executar(async () => {
      this.mostrarLink(await firstValueFrom(this.api.gerarLink(conta.uid)));
      this.mensagem.set(`Novo link de senha gerado para ${conta.email}.`);
    });
  }

  protected pedirDesativacao(conta: ContaEmpresa, evento: Event): void {
    const origem = evento.currentTarget instanceof HTMLElement ? evento.currentTarget : null;
    this.confirmacao.set({ conta, origem });
  }

  protected fecharConfirmacao(): void {
    const origem = this.confirmacao()?.origem;
    this.confirmacao.set(null);
    origem?.focus();
  }

  protected async confirmarDesativacao(): Promise<void> {
    const pedido = this.confirmacao();
    if (!pedido) return;
    this.fecharConfirmacao();
    await this.alternar(pedido.conta);
  }

  /** Esc cancela; Tab e Shift+Tab ficam presos entre os botões do diálogo. */
  protected teclaNoDialogo(evento: KeyboardEvent): void {
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.fecharConfirmacao();
      return;
    }
    if (evento.key !== 'Tab') return;
    const dialogo = evento.currentTarget as HTMLElement;
    const botoes = [...dialogo.querySelectorAll<HTMLElement>('button')];
    const primeiro = botoes[0];
    const ultimo = botoes[botoes.length - 1];
    if (!primeiro || !ultimo) return;
    if (evento.shiftKey && document.activeElement === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!evento.shiftKey && document.activeElement === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }

  protected selecionar(evento: Event): void {
    if (evento.target instanceof HTMLInputElement) evento.target.select();
  }

  protected async copiar(): Promise<void> {
    const atual = this.link();
    if (!atual) return;
    try {
      await navigator.clipboard.writeText(atual.linkDefinicaoSenha);
      this.copiado.set('Link copiado');
    } catch {
      this.copiado.set('Não deu para copiar automaticamente: selecione o link e copie.');
    }
  }

  private mostrarLink(link: LinkSenha): void {
    this.copiado.set('');
    this.link.set(link);
  }

  private async executar(acao: () => Promise<void>): Promise<void> {
    if (this.ocupado()) return;
    this.erro.set('');
    this.ocupado.set(true);
    try {
      await acao();
    } catch (erro) {
      this.erro.set(mensagemDeErro(erro));
    } finally {
      this.ocupado.set(false);
    }
  }
}
