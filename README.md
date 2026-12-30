# VoirArteterapia

Base do projeto VoirArteterapia: site institucional e, em entregas futuras, gestão de empresas
clientes, projetos e relatórios COPSOQ. Projeto Firebase: `voirarteterapia`.

## Stack

- **Frontend** (`web/`): Angular 22 (componentes standalone) com Tailwind CSS 4. Hoje serve o
  site institucional (página única em pt-BR); os tokens de design (cores da marca, fonte Avenir,
  raios e quebras) ficam só no `@theme` de `web/src/styles.css`. A Avenir ainda não tem licença web;
  até lá, o fallback é a Nunito Sans (OFL), hospedada em `web/public/fontes/nunito-sans/` com o
  `OFL.txt`, sem CDN externa.
- **Backend** (`functions/`): Cloud Functions 2nd Gen em TypeScript (Node 22), com uma **única
  função HTTP, `api`** (app Express). Toda rota HTTP nova entra nessa função; só processos
  separados e exclusivos (gatilhos, agendamentos) viram functions novas.
- **Firestore** com regras fechadas (nega tudo) e **Cloud Storage** preparado, também com regras
  fechadas. O acesso a dados passa pela `api`.
- **Firebase Hosting** serve o Angular e encaminha `/api/**` para a função `api`.

## Estrutura

```text
.
├── web/                    # Angular + Tailwind (workspace npm)
│   ├── src/styles.css      # tokens de design (@theme) e utilities do site
│   ├── src/app/site/       # seções do site institucional (placeholders em links.ts)
│   └── public/marca/       # SVGs da marca (por ora, arquivos *-placeholder.svg)
├── functions/              # Cloud Functions (workspace npm)
│   └── src/
│       ├── app.ts          # app Express com todas as rotas HTTP
│       └── index.ts        # exporta somente a função `api`
├── tests/rules/            # testes das regras do Firestore e do Storage no emulador
├── firestore.rules         # regras do Firestore (fechadas)
├── firestore.indexes.json  # índices do Firestore
├── storage.rules           # regras do Storage (fechadas)
├── firebase.json           # Hosting, Functions, Firestore, Storage e emuladores
└── .github/workflows/ci.yml
```

## Rotas da API

| Método | Caminho       | Resposta               |
| ------ | ------------- | ---------------------- |
| GET    | `/api/health` | `200 {"ok":true}`      |
| \*     | outro caminho | `404 {"ok":false,...}` |

### Coleta anônima do questionário (issue #4)

| Método | Caminho                                                     | Quem    | Resposta                                                  |
| ------ | ----------------------------------------------------------- | ------- | --------------------------------------------------------- |
| GET    | `/api/admin/empresas/:empresaId/projetos/:projetoId/coleta` | admin   | `{ token, aberta, situacao, caminho }`                    |
| POST   | `.../coleta/abrir`                                          | admin   | gera o link (1ª vez) ou reabre com o mesmo token          |
| POST   | `.../coleta/encerrar`                                       | admin   | fecha mantendo o token (`409 sem_link` se não há link)    |
| GET    | `/api/empresa/projetos/:projetoId/coleta`                   | empresa | o link do próprio projeto (empresaId vem do login)        |
| GET    | `/api/coleta/:token`                                        | público | `{ empresa, projeto, questionario }`                      |
| POST   | `/api/coleta/:token/respostas`                              | público | corpo `{ respostas: { idItem: valor } }`, `201 {ok:true}` |

- Erros em `{ "erro": "<codigo>" }`: `401` sem token ou token inválido, `403 sem_permissao`,
  `404 projeto_nao_encontrado` / `coleta_nao_encontrada`, `409 coleta_nao_iniciada`,
  `410 coleta_encerrada`, `400` para envio incompleto (`respostas_incompletas` com `faltando`),
  valor fora da escala, item desconhecido ou campo extra, e `413` para corpo grande demais.
- Link: token aleatório de 256 bits (base64url) em `coletas/{token}` → `{ empresaId, projetoId }`;
  o projeto guarda `coleta: { token, aberta }`. Datas `inicioColeta`/`fimColeta` (YYYY-MM-DD) valem
  em America/Sao_Paulo, do início às 00:00 até o fim às 23:59:59.
- **Anonimato**: cada resposta é um documento `empresas/{e}/projetos/{p}/respostas/{auto}` com
  exatamente `{ respostas, dia, versaoQuestionario }`. Sem IP, user-agent, nome, e-mail, login ou
  horário exato; a página pública só tem rádios e usa `Referrer-Policy: no-referrer`.
- Questionário em código, orientado a dados, em `functions/src/questionario/definicao.ts`.
  **PENDENTE**: hoje é um placeholder (textos de exemplo) até chegar o material oficial do COPSOQ II.

A função atende tanto em `/api/...` (via rewrite do Hosting) quanto na raiz (URL direta).

**Cabeçalho `X-Powered-By` no emulador.** Nosso app desliga o cabeçalho, e o handler exportado
não o envia (teste em `functions/src/index.spec.ts`). Mesmo assim, no emulador de Functions a
resposta traz `X-Powered-By: Express`: o runtime do emulador (`firebase-tools`) embrulha a
função no próprio app Express, que deixa esse padrão ligado, e o Express só acrescenta o
cabeçalho, nunca o remove. No runtime real (Cloud Functions 2nd Gen, com o
`@google-cloud/functions-framework`), o app externo chama `app.disable('x-powered-by')`, então
o cabeçalho não aparece. É uma diferença só do ambiente local.

## Pré-requisitos

- Node.js 22 (veja `.nvmrc`) e npm 10.
- Java 25 ou superior, para os emuladores do Firebase (exigência do `firebase-tools` 16).

Nenhuma credencial é necessária para desenvolver: testes e emuladores usam o projeto demo
`demo-voirarteterapia`, que nunca acessa recursos reais.

## Comandos

```sh
npm ci                 # instala as dependências de todos os workspaces
npm run lint           # ESLint (TypeScript, Angular e acessibilidade dos templates)
npm run format:check   # Prettier (npm run format corrige)
npm run typecheck      # checagem de tipos de web, functions e testes de regras
npm test               # testes de web e functions + testes de regras no emulador
npm run test:rules     # só os testes de regras (sobe Firestore e Storage no emulador)
npm run test:integracao # repositórios contra os emuladores (projeto demo)
npm run build          # build de produção do Angular (web/dist) e das functions (functions/lib)
npm run emulators      # build + emuladores locais (Hosting, Functions, Firestore, Storage)
npm start -w web       # servidor de desenvolvimento do Angular em http://localhost:4200
```

Portas dos emuladores (em `firebase.json`): Hosting 5022, Functions 5021, Firestore 8180,
Storage 9299, interface 4020. Com os emuladores no ar, `http://127.0.0.1:5022/api/health`
responde `{"ok":true}`.

## Fluxo de trabalho

- Toda entrega tem uma issue (Contexto, DoR e DoD), branch `issue-<número>` e PR com
  `Closes #<número>`.
- TDD obrigatório: teste falhando antes de cada código de produção (RED, GREEN, REFACTOR).
- Commits em Conventional Commits com o número da issue no escopo, por exemplo
  `feat(#12): adiciona cadastro de empresas`.
- Para abrir um caminho no Firestore ou no Storage, escreva antes o teste de regra em
  `tests/rules/`.

## CI

O workflow `.github/workflows/ci.yml` roda em todo pull request e em push na `main`:
formatação, lint, tipos, testes (incluindo as regras no emulador) e build. Não há deploy
automatizado.

## Deploy (fora do escopo atual)

O deploy ainda não está configurado e depende de autorização do Vinicius em issue própria. A
ideia é um workflow manual que use uma conta de serviço guardada como segredo do GitHub (nunca
no repositório) e rode `firebase deploy --project voirarteterapia`.
