import type { Route } from '@angular/router';
import { AdminEmpresaDetalhe } from './admin-empresa-detalhe';
import { AdminEmpresasLista } from './admin-empresas-lista';
import { EmpresaFormulario } from './empresa-formulario';
import { EmpresaPainel } from './empresa-painel';
import { ROTAS_ADMIN_EMPRESAS, ROTAS_EMPRESA_PROJETOS } from './empresas.routes';
import { ProjetoDetalhe } from './projeto-detalhe';
import { ProjetoFormulario } from './projeto-formulario';

async function componente(rotas: Route[], caminho: string): Promise<unknown> {
  const rota = rotas.find((r) => r.path === caminho);
  if (!rota?.loadComponent) throw new Error(`rota ${caminho} sem loadComponent`);
  return rota.loadComponent();
}

describe('rotas de empresas e projetos', () => {
  it('admin (filhas de /sistema/admin, sob adminGuard): cada tela carrega sob demanda', async () => {
    expect(ROTAS_ADMIN_EMPRESAS.map((r) => r.path)).toEqual([
      'empresas',
      'empresas/nova',
      'empresas/:empresaId',
      'empresas/:empresaId/editar',
      'empresas/:empresaId/projetos/novo',
      'empresas/:empresaId/projetos/:projetoId',
      'empresas/:empresaId/projetos/:projetoId/editar',
    ]);
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas')).toBe(AdminEmpresasLista);
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/nova')).toBe(EmpresaFormulario);
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/:empresaId')).toBe(AdminEmpresaDetalhe);
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/:empresaId/editar')).toBe(
      EmpresaFormulario,
    );
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/:empresaId/projetos/novo')).toBe(
      ProjetoFormulario,
    );
    expect(await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/:empresaId/projetos/:projetoId')).toBe(
      ProjetoDetalhe,
    );
    expect(
      await componente(ROTAS_ADMIN_EMPRESAS, 'empresas/:empresaId/projetos/:projetoId/editar'),
    ).toBe(ProjetoFormulario);
    expect(ROTAS_ADMIN_EMPRESAS.every((r) => typeof r.title === 'string')).toBe(true);
  });

  it('empresa (filhas de /sistema/empresa, sob empresaGuard): painel e detalhe só leitura', async () => {
    expect(ROTAS_EMPRESA_PROJETOS.map((r) => r.path)).toEqual(['', 'projetos/:projetoId']);
    expect(await componente(ROTAS_EMPRESA_PROJETOS, '')).toBe(EmpresaPainel);
    expect(await componente(ROTAS_EMPRESA_PROJETOS, 'projetos/:projetoId')).toBe(ProjetoDetalhe);
    expect(ROTAS_EMPRESA_PROJETOS[1]?.data).toEqual({ area: 'empresa' });
  });
});
