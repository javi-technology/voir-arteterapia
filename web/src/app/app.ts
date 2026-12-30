import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Casca do app: o site institucional na raiz e o sistema em /sistema (app.routes.ts).
 * STUB da issue #2 (dona do router); no merge vale a versão da #2.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `<router-outlet />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
