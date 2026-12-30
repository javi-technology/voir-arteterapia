import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Página inicial provisória: só identifica o projeto até o site institucional existir. */
@Component({
  selector: 'app-root',
  template: `
    <main class="flex min-h-dvh items-center justify-center bg-stone-50 px-6 py-16 text-stone-900">
      <div class="max-w-xl text-center">
        <h1 class="text-4xl font-semibold tracking-tight sm:text-5xl">Voir Arteterapia</h1>
        <p class="mt-4 text-lg text-stone-700">Site em construção. Em breve, novidades por aqui.</p>
      </div>
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
