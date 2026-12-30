import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Carga } from './carga';
import { EmpresasApi, type Projeto } from './empresas.api';
import { errosDeCampo, mensagemDeErro } from './formatos';
import { Campo, type DefinicaoCampo, erroDoControle, validadores } from './formulario';
import { aoMudarParametros, tituloDaAba } from './pagina';
import { AvisoCarga } from './ui';

type NomeCampo = 'nome' | 'inicioColeta' | 'fimColeta';
/** Na ordem da tela (usada para focar o primeiro campo com erro). */
const CAMPOS: Record<NomeCampo, DefinicaoCampo> = {
  nome: { nome: 'nome', rotulo: 'Nome do projeto', tipo: 'text', obrigatorio: true },
  inicioColeta: {
    nome: 'inicioColeta',
    rotulo: 'Início da coleta',
    tipo: 'date',
    obrigatorio: true,
  },
  fimColeta: { nome: 'fimColeta', rotulo: 'Fim da coleta', tipo: 'date', obrigatorio: true },
};

/** O fim não pode ser antes do início (datas YYYY-MM-DD comparam como texto). */
function fimDepoisDoInicio(c: AbstractControl): ValidationErrors | null {
  const inicio = String(c.parent?.get('inicioColeta')?.value ?? '');
  const fim = String(c.value ?? '');
  return inicio && fim && fim < inicio ? { codigo: 'antes_do_inicio' } : null;
}

/**
 * `/sistema/admin/empresas/:empresaId/projetos/novo` e `.../:projetoId/editar`.
 * Datas no fuso America/Sao_Paulo: início a partir de 00:00, fim inclusivo até 23:59:59.
 */
@Component({
  selector: 'app-projeto-formulario',
  imports: [ReactiveFormsModule, RouterLink, Campo, AvisoCarga],
  template: `
    <div class="max-w-3xl">
      <a
        class="inline-flex min-h-11 items-center text-verde-texto underline"
        [routerLink]="voltar()"
      >
        ← {{ projetoId() ? 'Voltar para o projeto' : 'Voltar para a empresa' }}
      </a>
      <span class="rotulo mt-4 text-verde-texto">Equipe Voir</span>
      <h1 class="titulo-secao m-0 text-tinta">{{ titulo() }}</h1>

      @if (projetoId() && carga.estado().tipo !== 'ok') {
        <app-aviso-carga
          textoCarregando="Carregando projeto…"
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
          <p class="m-0 text-sm text-suave">Todos os campos são obrigatórios.</p>
          <app-campo
            [def]="campos.nome"
            idCampo="projeto-nome"
            [controle]="form.controls.nome"
            [erro]="erroDe('nome')"
          />
          <fieldset class="m-0 flex flex-col gap-4 border-0 p-0">
            <legend class="p-0 text-lg font-bold text-verde-profundo">Período de coleta</legend>
            <p class="m-0 text-sm text-suave">
              Datas no horário de Brasília. A coleta começa às 0h do primeiro dia e vai até 23h59 do
              último.
            </p>
            <div class="grid gap-4 tablet:grid-cols-2">
              <app-campo
                [def]="campos.inicioColeta"
                idCampo="projeto-inicioColeta"
                [controle]="form.controls.inicioColeta"
                [erro]="erroDe('inicioColeta')"
              />
              <app-campo
                [def]="campos.fimColeta"
                idCampo="projeto-fimColeta"
                [controle]="form.controls.fimColeta"
                [erro]="erroDe('fimColeta')"
              />
            </div>
          </fieldset>
          @if (erroGeral(); as mensagem) {
            <p role="alert" class="m-0 rounded-xl bg-creme-claro p-4 font-bold text-vinho">
              {{ mensagem }}
            </p>
          }
          <div class="flex flex-wrap items-center gap-3">
            <button type="submit" class="btn btn-primario" [disabled]="salvando()">
              {{ salvando() ? 'Salvando…' : projetoId() ? 'Salvar alterações' : 'Criar projeto' }}
            </button>
            <a class="btn btn-secundario text-verde-texto" [routerLink]="voltar()">Cancelar</a>
          </div>
        </form>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjetoFormulario {
  private readonly api = inject(EmpresasApi);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly empresaId = signal('');
  protected readonly projetoId = signal<string | null>(null);
  protected readonly campos = CAMPOS;

  protected readonly form = new FormGroup({
    nome: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, validadores.tamanho],
    }),
    inicioColeta: new FormControl('', { nonNullable: true, validators: [validadores.obrigatorio] }),
    fimColeta: new FormControl('', {
      nonNullable: true,
      validators: [validadores.obrigatorio, fimDepoisDoInicio],
    }),
  });

  private readonly valores = toSignal(this.form.valueChanges);
  protected readonly tentouEnviar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosServidor = signal<Record<string, string>>({});
  protected readonly erroGeral = signal<string | null>(null);
  private readonly tituloAba = tituloDaAba();
  protected readonly titulo = signal('Novo projeto');

  protected readonly carga = new Carga<Projeto>(
    () => this.api.obterProjeto(this.empresaId(), this.projetoId() ?? ''),
    (p) => {
      this.titulo.set(`Editar ${p.nome}`);
      this.tituloAba(`Editar ${p.nome}`);
      this.form.setValue({ nome: p.nome, inicioColeta: p.inicioColeta, fimColeta: p.fimColeta });
    },
  );

  constructor() {
    aoMudarParametros((params) => {
      const projetoId = params.get('projetoId');
      this.empresaId.set(params.get('empresaId') ?? '');
      this.projetoId.set(projetoId);
      this.titulo.set(projetoId ? 'Editar projeto' : 'Novo projeto');
      this.form.reset();
      this.tentouEnviar.set(false);
      this.salvando.set(false);
      this.errosServidor.set({});
      this.erroGeral.set(null);
      if (projetoId) this.carga.carregar();
    });
    this.form.controls.inicioColeta.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.fimColeta.updateValueAndValidity({ emitEvent: false });
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (Object.keys(this.errosServidor()).length) this.errosServidor.set({});
    });
  }

  protected voltar(): string {
    const empresa = `/sistema/admin/empresas/${this.empresaId()}`;
    const projetoId = this.projetoId();
    return projetoId ? `${empresa}/projetos/${projetoId}` : empresa;
  }

  protected erroCarga(): string | null {
    const e = this.carga.estado();
    return e.tipo === 'erro' ? e.mensagem : null;
  }

  protected erroDe(nome: NomeCampo): string | null {
    this.valores();
    const servidor = this.errosServidor()[nome];
    if (servidor) return servidor;
    return this.tentouEnviar() ? erroDoControle(this.form.controls[nome]) : null;
  }

  protected salvar(): void {
    if (this.salvando()) return;
    this.tentouEnviar.set(true);
    this.erroGeral.set(null);
    this.form.controls.fimColeta.updateValueAndValidity({ emitEvent: false });
    if (this.form.invalid) {
      const primeiro = Object.values(CAMPOS).find(
        (c) => this.form.controls[c.nome as NomeCampo].invalid,
      );
      if (primeiro) {
        this.host.nativeElement.querySelector<HTMLElement>(`#projeto-${primeiro.nome}`)?.focus();
      }
      return;
    }
    this.salvando.set(true);
    const dados = this.form.getRawValue();
    const empresaId = this.empresaId();
    const projetoId = this.projetoId();
    const pedido = projetoId
      ? this.api.alterarProjeto(empresaId, projetoId, dados)
      : this.api.criarProjeto(empresaId, dados);
    // Sair da tela com o envio em voo cancela a requisição: a resposta não navega de volta.
    pedido.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (projeto) => {
        void this.router.navigate(['/sistema/admin/empresas', empresaId, 'projetos', projeto.id], {
          state: { aviso: projetoId ? 'Projeto atualizado.' : 'Projeto criado.' },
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
