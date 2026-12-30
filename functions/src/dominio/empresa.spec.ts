import { cnpjValido, validarAlteracaoEmpresa, validarNovaEmpresa } from './empresa';

const valida = {
  nomeFantasia: 'Ateliê Ltda',
  razaoSocial: 'Ateliê Comércio Ltda',
  contatoNome: 'Maria Souza',
  contatoEmail: 'maria@atelie.com.br',
};

describe('cnpjValido', () => {
  it('aceita CNPJ com dígitos verificadores corretos, com ou sem máscara', () => {
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cnpjValido('11222333000181')).toBe(true);
  });

  it('recusa dígito verificador errado, tamanho errado e sequência repetida', () => {
    expect(cnpjValido('11.222.333/0001-82')).toBe(false);
    expect(cnpjValido('1122233300018')).toBe(false);
    expect(cnpjValido('00000000000000')).toBe(false);
    expect(cnpjValido('11.222.333/0001-8a')).toBe(false);
  });
});

describe('validarNovaEmpresa', () => {
  it('aceita os campos mínimos, sem CNPJ, aparando espaços e normalizando o e-mail', () => {
    const r = validarNovaEmpresa({
      ...valida,
      nomeFantasia: '  Ateliê Ltda ',
      contatoEmail: ' Maria@Atelie.com.BR ',
    });

    expect(r).toEqual({ ok: true, valor: { ...valida, cnpj: null } });
  });

  it('guarda o CNPJ só com dígitos quando informado', () => {
    const r = validarNovaEmpresa({ ...valida, cnpj: '11.222.333/0001-81' });

    expect(r).toEqual({ ok: true, valor: { ...valida, cnpj: '11222333000181' } });
  });

  it('trata CNPJ vazio como ausente', () => {
    expect(validarNovaEmpresa({ ...valida, cnpj: '  ' })).toEqual({
      ok: true,
      valor: { ...valida, cnpj: null },
    });
  });

  it('aponta cada campo obrigatório ausente ou vazio', () => {
    const r = validarNovaEmpresa({ nomeFantasia: ' ' });

    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.erros).sort()).toEqual(
        ['contatoEmail', 'contatoNome', 'nomeFantasia', 'razaoSocial'].sort(),
      );
    }
  });

  it('recusa CNPJ inválido e e-mail malformado', () => {
    const r = validarNovaEmpresa({ ...valida, cnpj: '123', contatoEmail: 'maria@' });

    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erros).toEqual({ cnpj: 'cnpj_invalido', contatoEmail: 'email_invalido' });
    }
  });

  it('recusa textos acima de 200 caracteres', () => {
    const r = validarNovaEmpresa({ ...valida, razaoSocial: 'x'.repeat(201) });

    expect(r).toEqual({ ok: false, erros: { razaoSocial: 'muito_longo' } });
  });

  it('recusa corpo que não é objeto e tipos errados', () => {
    expect(validarNovaEmpresa(null).ok).toBe(false);
    expect(validarNovaEmpresa('x').ok).toBe(false);
    const r = validarNovaEmpresa({ ...valida, nomeFantasia: 42 });
    expect(r).toEqual({ ok: false, erros: { nomeFantasia: 'obrigatorio' } });
  });

  it('ignora campos desconhecidos (não deixa o cliente gravar ativa ou criadaEm)', () => {
    const r = validarNovaEmpresa({ ...valida, ativa: false, criadaEm: 'x', empresaId: 'y' });

    expect(r).toEqual({ ok: true, valor: { ...valida, cnpj: null } });
  });
});

describe('validarAlteracaoEmpresa', () => {
  it('aceita alteração parcial, incluindo encerrar (ativa: false) e reativar', () => {
    expect(validarAlteracaoEmpresa({ ativa: false })).toEqual({
      ok: true,
      valor: { ativa: false },
    });
    expect(validarAlteracaoEmpresa({ contatoNome: ' João ', ativa: true })).toEqual({
      ok: true,
      valor: { contatoNome: 'João', ativa: true },
    });
  });

  it('permite remover o CNPJ com null ou vazio', () => {
    expect(validarAlteracaoEmpresa({ cnpj: null })).toEqual({ ok: true, valor: { cnpj: null } });
    expect(validarAlteracaoEmpresa({ cnpj: '' })).toEqual({ ok: true, valor: { cnpj: null } });
  });

  it('recusa alteração vazia, ativa não booleana e campos inválidos', () => {
    expect(validarAlteracaoEmpresa({})).toEqual({ ok: false, erros: { corpo: 'sem_alteracoes' } });
    expect(validarAlteracaoEmpresa({ ativa: 'nao' })).toEqual({
      ok: false,
      erros: { ativa: 'invalido' },
    });
    expect(validarAlteracaoEmpresa({ nomeFantasia: '' })).toEqual({
      ok: false,
      erros: { nomeFantasia: 'obrigatorio' },
    });
  });
});
