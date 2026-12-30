import { contratoRepositorioEmpresas } from './repositorio.contrato';
import { RepositorioEmpresasEmMemoria } from './repositorio-memoria';

describe('RepositorioEmpresasEmMemoria', () => {
  contratoRepositorioEmpresas((agora) => new RepositorioEmpresasEmMemoria(() => agora));
});
