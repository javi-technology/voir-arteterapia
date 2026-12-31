import { HttpErrorResponse } from '@angular/common/http';
import {
  descricaoSituacao,
  motivoEncerramentoTexto,
  rotuloSituacao,
  cnpjFormatado,
  dataBR,
  diaDoInstante,
  errosDeCampo,
  mensagemDeErro,
  MENSAGENS_CAMPO,
} from './formatos';

describe('formatos da área de empresas', () => {
  it('dataBR mostra YYYY-MM-DD como dd/mm/aaaa sem passar por fuso horário', () => {
    expect(dataBR('2027-03-01')).toBe('01/03/2027');
    expect(dataBR('2027-12-31')).toBe('31/12/2027');
  });

  it('diaDoInstante mostra o dia em America/Sao_Paulo', () => {
    expect(diaDoInstante('2027-01-15T12:00:00.000Z')).toBe('15/01/2027');
    expect(diaDoInstante('2027-01-16T02:00:00.000Z')).toBe('15/01/2027');
  });

  it('rotuloSituacao dá o texto de cada situação derivada', () => {
    expect(rotuloSituacao('agendado')).toBe('Agendado');
    expect(rotuloSituacao('em-coleta')).toBe('Em coleta');
    expect(rotuloSituacao('encerrado')).toBe('Encerrado');
    expect(rotuloSituacao('pausado')).toBe('Pausado');
  });

  it('projeto pausado (empresa encerrada) explica a pausa no lugar do motivo', () => {
    expect(
      motivoEncerramentoTexto({
        fimColeta: '2027-03-31',
        motivoEncerramento: null,
        situacao: 'pausado',
      }),
    ).toBe('Coleta pausada: empresa encerrada');
  });

  it('descricaoSituacao vai para o nome acessível do cartão, com a pausa explicada', () => {
    expect(descricaoSituacao({ situacao: 'em-coleta' })).toBe('em coleta');
    expect(descricaoSituacao({ situacao: 'pausado' })).toBe('coleta pausada: empresa encerrada');
  });

  it('motivoEncerramentoTexto explica por que o projeto está encerrado', () => {
    const base = { fimColeta: '2027-03-31' };
    expect(motivoEncerramentoTexto({ ...base, motivoEncerramento: 'equipe' })).toBe(
      'Encerrado pela equipe',
    );
    expect(motivoEncerramentoTexto({ ...base, motivoEncerramento: 'prazo' })).toBe(
      'Coleta terminou em 31/03/2027',
    );
    expect(motivoEncerramentoTexto({ ...base, motivoEncerramento: null })).toBeNull();
  });

  it('cnpjFormatado aplica a máscara e mostra "Não informado" quando ausente', () => {
    expect(cnpjFormatado('11222333000181')).toBe('11.222.333/0001-81');
    expect(cnpjFormatado(null)).toBe('Não informado');
  });

  it('errosDeCampo traduz os códigos da api por campo', () => {
    const erro = new HttpErrorResponse({
      status: 400,
      error: { erro: 'dados_invalidos', campos: { cnpj: 'cnpj_invalido', nome: 'codigo_novo' } },
    });

    expect(errosDeCampo(erro)).toEqual({
      cnpj: MENSAGENS_CAMPO['cnpj_invalido'],
      nome: 'Valor inválido.',
    });
    expect(errosDeCampo(new HttpErrorResponse({ status: 500 }))).toEqual({});
  });

  it('mensagemDeErro explica o problema em linguagem simples', () => {
    const msg = (status: number, erro?: string) =>
      mensagemDeErro(new HttpErrorResponse({ status, error: erro ? { erro } : null }));

    expect(msg(0)).toMatch(/conexão/i);
    expect(msg(401)).toMatch(/sessão expirou/i);
    expect(msg(403)).toMatch(/não tem permissão/i);
    expect(msg(404)).toMatch(/não encontrad/i);
    expect(msg(409, 'empresa_inativa')).toBe(
      'A empresa está encerrada e fica só para consulta: reative a empresa antes de alterar os dados ou os projetos dela.',
    );
    expect(msg(400, 'dados_invalidos')).toMatch(/revise os campos/i);
    expect(msg(500)).toMatch(/tente de novo/i);
  });
});
