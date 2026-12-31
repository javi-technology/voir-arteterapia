import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Carga } from './carga';
import { EmpresasApi, type Empresa } from './empresas.api';
import { cnpjFormatado, errosDeCampo, mensagemDeErro } from './formatos';
import { Campo, type DefinicaoCampo, erroDoControle, validadores } from './formulario';
import { aoMudarParametros, tituloDaAba } from './pagina';
import { AvisoCarga } from './ui';

const CAMPOS: DefinicaoCampo[] = [
  {
    nome: 'nomeFantasia',
    rotulo: 'Nome fantasia',
    tipo: 'text',
    obrigatorio: true,
    autocomplete: 'organization',
  },
  { nome: 'razaoSocial', rotulo: 'Razão social', tipo: 'text', obrigatorio: true },
  {
    nome: 'cnpj',
    rotulo: 'CNPJ',
    tipo: 'text',
    obrigatorio: false,
    dica: 'Com ou sem pontuação, por exemplo 11.222.333/0001-81.',
  },
  {
    nome: 'contatoNome',
    rotulo: 'Nome do contato',
    tipo: 'text',
    obrigatorio: true,
    autocomplete: 'name',
  },
  {
    nome: 'contatoEmail',
    rotulo: 'E-mail do contato',
    tipo: 'email',
    obrigatorio: true,
    autocomplete: 'email',
  },
];

type NomeCampo = 'nomeFantasia' | 'razaoSocial' | 'cnpj' | 'contatoNome' | 'contatoEmail';

/** `/sistema/admin/empresas/nova` e `/sistema/admin/empresas/:empresaId/editar`. */
@Component({
  selector: 'app-empresa-formulario',
  imports: [ReactiveFormsModule, RouterLink, Campo, AvisoCarga],
  template: `
    <div class="max-w-3xl">
      <a
        class="inline-flex min-h-11 items-center text-verde-texto underline"
        [routerLink]="voltar()"
      >
        ← {{ empresaId() ? 'Voltar para a empresa' : 'Todas as empresas' }}
      </a>
      <span class="rotulo mt-4 text-verde-texto">Equipe Voir</span>
      <h1 class="titulo-secao m-0 text-tinta">{{ titulo() }}</h1>

      @if (empresaId() && carga.estado().tipo !== 'ok') {
        <app-aviso-carga
          textoCarregando="Carregando dados da empresa…"
          [erro]="erroCarga()"
          (tentarDeNovo)="carga.carregar()"
        />
      } @else {
        <form
          [formGroup]="form"
          (ngSubmit)="salvar()"
          novalidate
          class="mt-6 flex flex-col gap-5 rounded-folha bg-branco p-5 shadow-tela tablet:p-8"
        >
          <p class="m-0 text-sm text-suave">Todos os campos são obrigatórios, exceto o CNPJ.</p>
          @for (c of campos; track c.nome) {
            <app-campo
              [def]="c"
              [idCampo]="'empresa-' + c.nome"
              [controle]="controle(c.nome)"
              [erro]="erroDe(c.nome)"
            />
          }
          @if (erroGeral(); as mensagem) {
            <p role="alert" class="m-0 rounded-xl bg-creme-claro p-4 font-bold text-vinho">
              {{ mensagem }}
            </p>
          }
          <div class="flex flex-wrap items-center gap-3">
            <button type="submit" class="btn btn-primario" [disabled]="salvando()">
              {{
                salvando() ? 'Salvando…' : empresaId() ? 'Salvar alterações' : 'Cadastrar empresa'
              }}
            </button>
            <a class="btn btn-secundario text-verde-texto" [routerLink]="voltar()">Cancelar</a>
          </div>
        </form>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmpresaFormulario {
  private readonly api = inject(EmpresasApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly empresaId = signal<string | null>(null);
  protected readonly campos = CAMPOS;

  protected readonly form = new FormGroup({
    nomeFantasia: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, validadores.tamanho],
    }),
    razaoSocial: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, validadores.tamanho],
    }),
    cnpj: new FormControl('', { nonNullable: true, validators: [validadores.cnpj] }),
    contatoNome: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, validadores.tamanho],
    }),
    contatoEmail: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, validadores.tamanho, validadores.email],
    }),
  });

  private readonly valores = toSignal(this.form.valueChanges);
  protected readonly tentouEnviar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosServidor = signal<Record<string, string>>({});
  protected readonly erroGeral = signal<string | null>(null);
  private readonly tituloAba = tituloDaAba();
  protected readonly titulo = signal('Cadastrar empresa');

  protected readonly carga = new Carga<Empresa>(
    () => this.api.obterEmpresa(this.empresaId() ?? ''),
    (e) => {
      this.preencher(e);
    },
  );

  constructor() {
    aoMudarParametros((params) => {
      const id = params.get('empresaId');
      this.empresaId.set(id);
      this.titulo.set(id ? 'Editar empresa' : 'Cadastrar empresa');
      this.form.reset();
      this.tentouEnviar.set(false);
      this.salvando.set(false);
      this.errosServidor.set({});
      this.erroGeral.set(null);
      if (id) this.carga.carregar();
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (Object.keys(this.errosServidor()).length) this.errosServidor.set({});
    });
  }

  private preencher(e: Empresa): void {
    this.titulo.set(`Editar ${e.nomeFantasia}`);
    this.tituloAba(`Editar ${e.nomeFantasia}`);
    this.form.setValue({
      nomeFantasia: e.nomeFantasia,
      razaoSocial: e.razaoSocial,
      cnpj: e.cnpj ? cnpjFormatado(e.cnpj) : '',
      contatoNome: e.contatoNome,
      contatoEmail: e.contatoEmail,
    });
  }

  protected voltar(): string {
    const id = this.empresaId();
    return id ? `/sistema/admin/empresas/${id}` : '/sistema/admin/empresas';
  }

  protected controle(nome: string): FormControl<string> {
    return this.form.controls[nome as NomeCampo];
  }

  protected erroCarga(): string | null {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  }

  protected erroDe(nome: string): string | null {
    this.valores();
    const servidor = this.errosServidor()[nome];
    if (servidor) return servidor;
    return this.tentouEnviar() ? erroDoControle(this.controle(nome)) : null;
  }

  protected salvar(): void {
    if (this.salvando()) return;
    this.tentouEnviar.set(true);
    this.erroGeral.set(null);
    if (this.form.invalid) {
      const primeiro = CAMPOS.find((c) => this.controle(c.nome).invalid);
      if (primeiro)
        this.host.nativeElement.querySelector<HTMLElement>(`#empresa-${primeiro.nome}`)?.focus();
      return;
    }
    this.salvando.set(true);
    const dados = this.form.getRawValue();
    const id = this.empresaId();
    const pedido = id ? this.api.alterarEmpresa(id, dados) : this.api.criarEmpresa(dados);
    // Sair da tela com o envio em voo cancela a requisição: a resposta não navega de volta.
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (empresa) => {
        void this.router.navigate(['/sistema/admin/empresas', empresa.id], {
          state: { aviso: id ? 'Empresa atualizada.' : 'Empresa criada.' },
        });
      },
      error: (erro: unknown) => {
        this.salvando.set(false);
        this.errosServidor.set(errosDeCampo(erro));
        this.erroGeral.set(mensagemDeErro(erro));
      },
    });
  }
}
