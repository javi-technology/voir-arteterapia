import { afterNextRender, inject, type WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, type ParamMap, Router } from '@angular/router';

/**
 * Lê o aviso passado no `state` da navegação (ex.: "Empresa criada.") e o coloca na região
 * `role="status"` depois da primeira renderização, para o leitor de tela anunciar.
 * Chame no construtor do componente da rota.
 */
export function avisoDaNavegacao(aviso: WritableSignal<string>): void {
  const estado = inject(Router).currentNavigation()?.extras.state;
  const mensagem: unknown = estado?.['aviso'];
  if (typeof mensagem === 'string') {
    afterNextRender(() => {
      aviso.set(mensagem);
    });
  }
}

/** Título de aba próprio da tela, com o nome do item carregado. Chame no construtor. */
export function tituloDaAba(): (pagina: string) => void {
  const titulo = inject(Title);
  return (pagina) => {
    titulo.setTitle(`${pagina} | Voir arteterapia`);
  };
}

/**
 * Acompanha os parâmetros da rota. O Router reaproveita o componente ao trocar só o
 * `:empresaId`/`:projetoId`, então quem usa recarrega e limpa o estado a cada emissão (a
 * primeira vem logo, no construtor). Chame no construtor.
 */
export function aoMudarParametros(aoMudar: (params: ParamMap) => void): void {
  inject(ActivatedRoute)
    .paramMap.pipe(takeUntilDestroyed())
    .subscribe((params) => {
      aoMudar(params);
    });
}
