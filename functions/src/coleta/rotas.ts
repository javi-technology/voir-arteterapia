import express, {
  Router,
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { exigirAutenticacao, exigirPapel } from '../auth/middlewares';
import type { DependenciasApp } from '../dependencias';
import { QUESTIONARIO } from '../questionario/definicao';
import { validarRespostas } from '../questionario/validacao';
import { diaEmSaoPaulo, situacaoColeta, type ProjetoColeta, type SituacaoColeta } from './situacao';
import { MINIMO_RESPONDENTES } from './anonimato';
import { FORMATO_TOKEN } from './token';
import { idDocumentoValido } from '../dominio/validacao';

type Deps = Pick<DependenciasApp, 'verificador' | 'relogio' | 'repositorioColeta' | 'gerarToken'>;

/** Limite do corpo do envio público: o questionário completo cabe com folga. */
const LIMITE_CORPO = '16kb';
const LIMITE_CORPO_BYTES = 16 * 1024;

/** Resposta das rotas de link (admin e empresa). */
interface VisaoColeta {
  token: string | null;
  aberta: boolean;
  situacao: SituacaoColeta;
  caminho: string | null;
}

/** Parâmetro de rota (inclusive os herdados com mergeParams), ou vazio. */
function parametro(req: Request, nome: string): string {
  return (req.params as Record<string, string | undefined>)[nome] ?? '';
}

function erro(res: Response, status: number, codigo: string, extra: object = {}): void {
  res.status(status).json({ erro: codigo, ...extra });
}

function visao(projeto: ProjetoColeta, empresaAtiva: boolean, agora: Date): VisaoColeta {
  const token = projeto.coleta?.token ?? null;
  return {
    token,
    aberta: projeto.coleta?.aberta ?? false,
    situacao: situacaoColeta(projeto, empresaAtiva, agora),
    caminho: token ? `/responder/${token}` : null,
  };
}

/** Erros do express.json: JSON malformado (400) e corpo grande demais (413). */
const errosDoCorpo: ErrorRequestHandler = (err: { type?: string }, _req, res, next) => {
  if (err.type === 'entity.too.large') {
    erro(res, 413, 'corpo_grande_demais');
    return;
  }
  if (err.type === 'entity.parse.failed') {
    erro(res, 400, 'corpo_invalido');
    return;
  }
  next(err);
};

/**
 * No Cloud Functions v2 o corpo chega já lido (`rawBody`) e o express.json não aplica o limite;
 * confere o tamanho antes de qualquer acesso ao banco.
 */
const limiteDoCorpoPreLido: RequestHandler = (req, res, next) => {
  const bruto = (req as Request & { rawBody?: Buffer }).rawBody;
  if (bruto && bruto.byteLength > LIMITE_CORPO_BYTES) {
    erro(res, 413, 'corpo_grande_demais');
    return;
  }
  next();
};

/** O token da coleta é segredo (libera o envio sem login): nada de cache, nem no navegador. */
const semCache: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/**
 * Rotas da coleta (issue #4):
 * - admin gera/reabre (`POST .../coleta/abrir`), encerra (`POST .../coleta/encerrar`) e consulta;
 * - empresa só consulta o link do próprio projeto (o empresaId vem do token, nunca da rota);
 * - público, sem login: `GET /coleta/:token` e `POST /coleta/:token/respostas`.
 *
 * Anonimato: as rotas públicas não leem cabeçalhos nem IP, e a resposta gravada tem só
 * respostas, dia e versão do questionário. Nada é registrado em log.
 */
export function criarRotasColeta(deps: Deps): Router {
  const rotas = Router();
  const repo = deps.repositorioColeta;
  const autenticado = exigirAutenticacao(deps.verificador);

  rotas.use(
    [
      '/admin/empresas/:empresaId/projetos/:projetoId/coleta',
      '/empresa/projetos/:projetoId/coleta',
      '/coleta/:token',
    ],
    semCache,
  );

  async function carregar(empresaId: string, projetoId: string) {
    const [projeto, empresa] = await Promise.all([
      repo.obterProjeto(empresaId, projetoId),
      repo.obterEmpresa(empresaId),
    ]);
    return projeto && empresa ? { projeto, empresa } : null;
  }

  // Admin
  const admin = Router({ mergeParams: true });
  admin.use(autenticado, exigirPapel('admin'), (req, res, next) => {
    // IDs fora do formato nunca chegam ao Firestore (evita caminhos com `/`, `..` etc.).
    if (
      !idDocumentoValido(parametro(req, 'empresaId')) ||
      !idDocumentoValido(parametro(req, 'projetoId'))
    ) {
      erro(res, 404, 'projeto_nao_encontrado');
      return;
    }
    next();
  });

  admin.get('/', async (req, res) => {
    const alvo = await carregar(parametro(req, 'empresaId'), parametro(req, 'projetoId'));
    if (!alvo) {
      erro(res, 404, 'projeto_nao_encontrado');
      return;
    }
    res.json(visao(alvo.projeto, alvo.empresa.ativa, deps.relogio()));
  });

  admin.post('/abrir', async (req, res) => {
    const agora = deps.relogio();
    // Empresa ativa e projeto não encerrado são conferidos na transação (sem corrida).
    const resultado = await repo.abrirColeta(
      parametro(req, 'empresaId'),
      parametro(req, 'projetoId'),
      deps.gerarToken(),
      agora,
    );
    if (!resultado.ok) {
      erro(res, resultado.erro === 'projeto_nao_encontrado' ? 404 : 409, resultado.erro);
      return;
    }
    res.json(visao(resultado.projeto, true, agora));
  });

  admin.post('/encerrar', async (req, res) => {
    const empresaId = parametro(req, 'empresaId');
    const projetoId = parametro(req, 'projetoId');
    const alvo = await carregar(empresaId, projetoId);
    if (!alvo) {
      erro(res, 404, 'projeto_nao_encontrado');
      return;
    }
    const coleta = await repo.encerrarColeta(empresaId, projetoId);
    if (!coleta) {
      erro(res, 409, 'sem_link');
      return;
    }
    res.json(visao({ ...alvo.projeto, coleta }, alvo.empresa.ativa, deps.relogio()));
  });

  rotas.use('/admin/empresas/:empresaId/projetos/:projetoId/coleta', admin);

  // Empresa: o empresaId vem só do token verificado, então não há como pedir o de outra.
  rotas.get(
    '/empresa/projetos/:projetoId/coleta',
    autenticado,
    exigirPapel('empresa'),
    async (req, res) => {
      const empresaId = req.usuario?.empresaId;
      if (!empresaId) {
        erro(res, 403, 'sem_empresa');
        return;
      }
      const projetoId = parametro(req, 'projetoId');
      const alvo =
        idDocumentoValido(empresaId) &&
        idDocumentoValido(projetoId) &&
        (await carregar(empresaId, projetoId));
      if (!alvo) {
        erro(res, 404, 'projeto_nao_encontrado');
        return;
      }
      res.json(visao(alvo.projeto, alvo.empresa.ativa, deps.relogio()));
    },
  );

  // Público (sem login)
  const publico = Router({ mergeParams: true });

  /** Resolve o link e confere se a coleta aceita respostas; responde o erro se não aceitar. */
  async function coletaAberta(token: string, res: Response) {
    const referencia = FORMATO_TOKEN.test(token) ? await repo.resolverToken(token) : null;
    const alvo = referencia && (await carregar(referencia.empresaId, referencia.projetoId));
    if (!referencia || !alvo || alvo.projeto.coleta?.token !== token) {
      erro(res, 404, 'coleta_nao_encontrada');
      return null;
    }
    const situacao = situacaoColeta(alvo.projeto, alvo.empresa.ativa, deps.relogio());
    if (situacao === 'nao_iniciada') {
      // Só a data de início: nada que identifique a empresa ou o projeto.
      erro(res, 409, 'coleta_nao_iniciada', { inicioColeta: alvo.projeto.inicioColeta });
      return null;
    }
    if (situacao !== 'aberta') {
      erro(res, 410, 'coleta_encerrada');
      return null;
    }
    return { ...referencia, ...alvo };
  }

  publico.get('/', async (req, res) => {
    const alvo = await coletaAberta(parametro(req, 'token'), res);
    if (!alvo) return;
    res.json({
      empresa: alvo.empresa.nomeFantasia,
      projeto: alvo.projeto.nome,
      questionario: QUESTIONARIO,
      minimoRespondentes: MINIMO_RESPONDENTES,
    });
  });

  publico.use(
    '/respostas',
    limiteDoCorpoPreLido,
    express.json({ limit: LIMITE_CORPO, strict: false }),
    errosDoCorpo,
  );
  publico.post('/respostas', async (req, res) => {
    const alvo = await coletaAberta(parametro(req, 'token'), res);
    if (!alvo) return;
    const validacao = validarRespostas(QUESTIONARIO, req.body);
    if (!validacao.ok) {
      // Devolve o código e o detalhe (item ou itens faltando), sem o `ok` interno.
      res
        .status(400)
        .json(Object.fromEntries(Object.entries(validacao).filter(([k]) => k !== 'ok')));
      return;
    }
    const agora = deps.relogio();
    // A coleta é conferida de novo na transação da gravação: se fechou no meio, nada é gravado.
    const gravou = await repo.registrarResposta(
      { empresaId: alvo.empresaId, projetoId: alvo.projetoId, token: parametro(req, 'token') },
      {
        respostas: validacao.respostas,
        dia: diaEmSaoPaulo(agora),
        versaoQuestionario: QUESTIONARIO.versao,
      },
      agora,
    );
    if (!gravou) {
      erro(res, 410, 'coleta_encerrada');
      return;
    }
    res.status(201).json({ ok: true });
  });

  rotas.use('/coleta/:token', publico);
  return rotas;
}
