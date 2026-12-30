import { TestBed } from '@angular/core/testing';
import { App } from './app';

async function render(): Promise<HTMLElement> {
  TestBed.configureTestingModule({ imports: [App] });
  const fixture = TestBed.createComponent(App);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('App (página inicial provisória)', () => {
  it('tem um único título principal com o nome do projeto', async () => {
    const el = await render();
    const headings = el.querySelectorAll('h1');

    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent.trim()).toBe('Voir Arteterapia');
  });

  it('coloca o conteúdo dentro do landmark main', async () => {
    const el = await render();

    expect(el.querySelector('main h1')).not.toBeNull();
  });

  it('informa em pt-BR que o site está em construção', async () => {
    const el = await render();

    expect(el.querySelector('main')?.textContent).toContain('Site em construção');
  });
});
