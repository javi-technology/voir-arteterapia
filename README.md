# VoirArteterapia

Base do projeto VoirArteterapia: site institucional e, em entregas futuras, gestão de empresas
clientes, projetos e relatórios COPSOQ. Projeto Firebase: `voirarteterapia`.

## Stack

- **Frontend** (`web/`): Angular 22 (componentes standalone) com Tailwind CSS 4. Hoje serve o
  site institucional (página única em pt-BR); os tokens de design (cores da marca, fonte Avenir,
  raios e quebras) ficam só no `@theme` de `web/src/styles/styles.css`. A Avenir ainda não tem licença web;
  até lá, o fallback é a Nunito Sans (OFL), hospedada em `web/src/assets/fontes/nunito-sans/` com o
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
│   ├── src/app/            # raiz: app, app.config, app.routes
│   ├── src/app/core/       # infraestrutura única: auth (guards, interceptor, provedores) e config do Firebase
│   ├── src/app/shared/     # reutilizável entre áreas: espiral, figuras, links, logo, marca, transicao, validação
│   ├── src/app/features/   # uma pasta por área: site/ (institucional, por seção), coleta/, sistema/ (admin, empresas, relatorio, paginas, layout)
│   ├── src/environments/   # environment.ts (desenvolvimento, emulador) e environment.prod.ts (produção, via angular.json)
│   ├── src/styles/         # styles.css: tokens de design (@theme) e utilities do site
│   └── src/assets/         # marca (SVGs), fontes e presentes servidos como /marca, /fontes, ...
├── functions/              # Cloud Functions (workspace npm)
│   └── src/
│       ├── app.ts          # app Express com todas as rotas HTTP
│       ├── dependencias.ts # dependências da api (reais em produção, falsas nos testes)
│       ├── auth/           # middlewares de autenticação/papéis e contas de empresa
│       ├── scripts/        # script do primeiro admin (fora do deploy)
│       └── index.ts        # exporta somente a função `api`
├── tests/rules/            # testes das regras do Firestore e do Storage no emulador
├── tests/implantacao/      # firebase.json, workflows e ambiente de produção (sem acesso real)
├── firestore.rules         # regras do Firestore (fechadas)
├── firestore.indexes.json  # índices do Firestore
├── storage.rules           # regras do Storage (fechadas)
├── firebase.json           # Hosting, Functions, Firestore, Storage e emuladores
├── .github/workflows/ci.yml     # verificação em PR e na main (sem credenciais)
└── .github/workflows/deploy.yml # deploy por WIF depois do CI verde na main
```

## Rotas da API

| Método | Caminho                             | Quem        | Resposta                                    |
| ------ | ----------------------------------- | ----------- | ------------------------------------------- |
| GET    | `/api/health`                       | público     | `200 {"ok":true}`                           |
| GET    | `/api/auth/eu`                      | autenticado | `200 { uid, papel, empresaId? }`            |
| GET    | `/api/admin/contas[?empresaId=]`    | admin       | `200 { contas: [...] }`                     |
| POST   | `/api/admin/contas`                 | admin       | `201 { conta, linkDefinicaoSenha }`         |
| PATCH  | `/api/admin/contas/:uid`            | admin       | `200 { conta }` (corpo `{ "ativa": bool }`) |
| POST   | `/api/admin/contas/:uid/link-senha` | admin       | `200 { linkDefinicaoSenha }`                |
| \*     | outro caminho                       | —           | `404 {"ok":false,...}`                      |

### Empresas e projetos (issue #3)

| Método     | Caminho                                              | Quem    | Resposta                       |
| ---------- | ---------------------------------------------------- | ------- | ------------------------------ |
| GET, POST  | `/api/admin/empresas`                                | admin   | `{ empresas }` / `{ empresa }` |
| GET, PATCH | `/api/admin/empresas/:empresaId`                     | admin   | `{ empresa }`                  |
| GET, POST  | `/api/admin/empresas/:empresaId/projetos`            | admin   | `{ projetos }` / `{ projeto }` |
| GET, PATCH | `/api/admin/empresas/:empresaId/projetos/:projetoId` | admin   | `{ projeto }`                  |
| GET        | `/api/empresa`                                       | empresa | `{ empresa }` (a do token)     |
| GET        | `/api/empresa/projetos[/:projetoId]`                 | empresa | `{ projetos }` / `{ projeto }` |

Regras de empresa (decidido pelo Vinicius):

- campos mínimos: nome fantasia, razão social, CNPJ opcional e contato (nome e e-mail);
- empresa inativa fica só leitura: continua vendo os próprios projetos, mas não recebe projeto
  novo nem reabre projeto (`409 empresa_inativa`);
- encerrar empresa só a marca como inativa: não encerra os projetos nem desativa as contas.

O projeto grava só o `status` manual (`ativo` | `encerrado`). A `api` devolve também a
**situação derivada** (`functions/src/dominio/situacao-projeto.ts`), calculada pelo dia em
America/Sao_Paulo segundo o `relogio` das dependências:

- `status: 'encerrado'` → `situacao: 'encerrado'`, `motivoEncerramento: 'equipe'`;
- `status: 'ativo'` antes de `inicioColeta` → `'agendado'`;
- `status: 'ativo'` de `inicioColeta` (00:00) a `fimColeta` (23:59:59), inclusive → `'em-coleta'`;
- `status: 'ativo'` depois de `fimColeta` → `'encerrado'`, `motivoEncerramento: 'prazo'`.
- empresa encerrada e o projeto seria `'agendado'` ou `'em-coleta'` → `'pausado'` (volta se a
  empresa for reativada).

**Coleta (issue #4):** a página pública só aceita respostas quando a situação do projeto é
`em-coleta` **e** o link do projeto está aberto. Em qualquer outra situação, recusa.
PENDENTE (Vinicius): regra da situação a confirmar.

Erros de acesso respondem em JSON `{ "erro": "..." }`: `401` sem token ou com token inválido,
expirado, revogado ou de conta desativada; `403` sem permissão (papel errado ou empresa alheia).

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
- Empresa inativa fica só leitura (decidido pelo Vinicius): com o projeto agendado ou em coleta
  (situação "pausado" da #3), a coleta não recebe respostas e o admin não gera nem reabre o link
  (`409 empresa_inativa`). Projeto encerrado vence (`409 projeto_encerrado`). No público, ambos
  respondem o mesmo `410 coleta_encerrada`, neutro.
- **Anonimato**: cada resposta é um documento `empresas/{e}/projetos/{p}/respostas/{auto}` com
  exatamente `{ respostas, dia, versaoQuestionario }`. Sem IP, user-agent, nome, e-mail, login ou
  horário exato; a página pública só tem rádios e usa `Referrer-Policy: no-referrer`.
- Questionário em código, orientado a dados, em `functions/src/questionario/definicao.ts`.
  **PENDENTE**: hoje é um placeholder (textos de exemplo) até chegar o material oficial do COPSOQ II.

### Relatório COPSOQ do projeto (issue #5)

| Método | Caminho                                                        | Quem    | Resposta                                      |
| ------ | -------------------------------------------------------------- | ------- | --------------------------------------------- |
| GET    | `/api/admin/empresas/:empresaId/projetos/:projetoId/relatorio` | admin   | relatório em JSON (liberado ou bloqueado)     |
| GET    | `.../relatorio/pdf`                                            | admin   | PDF como anexo (`409 relatorio_bloqueado`)    |
| GET    | `/api/empresa/projetos/:projetoId/relatorio`                   | empresa | o do próprio projeto (empresaId vem do login) |
| GET    | `/api/empresa/projetos/:projetoId/relatorio/pdf`               | empresa | PDF do próprio projeto                        |

- Cálculo puro em `functions/src/relatorio/calculo.ts`: cada resposta é levada a 0–100 pela
  escala do item (itens invertidos espelhados), a média de cada pessoa por dimensão e depois a
  média entre pessoas. Faixas favorável, intermediário e risco conforme o `sentido` da dimensão.
  Só entram respostas da `versaoQuestionario` atual.
- **Anonimato**: abaixo do limiar mínimo de respondentes o relatório fica `bloqueado` (só a
  contagem aparece); dimensão respondida por menos pessoas que o limiar também fica escondida.
- O PDF é gerado na hora pela própria `api` (pdfkit, logo oficial e Nunito Sans em
  `functions/assets`), com `Cache-Control: private, no-store`. Nada vai para o Cloud Storage.
- Telas: `/sistema/admin/empresas/:empresaId/projetos/:projetoId/relatorio` e
  `/sistema/empresa/projetos/:projetoId/relatorio` (link "Ver relatório" no detalhe do projeto).
- **PENDENTE**: fórmula e faixas oficiais do COPSOQ II, limiar mínimo e revisão do Admin antes
  de liberar para a empresa. Padrão atual em `functions/src/relatorio/configuracao.ts`: limiar 5
  e cortes em 33,3 e 66,7.

A função atende tanto em `/api/...` (via rewrite do Hosting) quanto na raiz (URL direta).

**Cabeçalho `X-Powered-By` no emulador.** Nosso app desliga o cabeçalho, e o handler exportado
não o envia (teste em `functions/src/index.spec.ts`). Mesmo assim, no emulador de Functions a
resposta traz `X-Powered-By: Express`: o runtime do emulador (`firebase-tools`) embrulha a
função no próprio app Express, que deixa esse padrão ligado, e o Express só acrescenta o
cabeçalho, nunca o remove. No runtime real (Cloud Functions 2nd Gen, com o
`@google-cloud/functions-framework`), o app externo chama `app.disable('x-powered-by')`, então
o cabeçalho não aparece. É uma diferença só do ambiente local.

## Autenticação e papéis

Só a equipe Voir (admin) e as empresas clientes têm login; quem responde o questionário não entra
no sistema. O login é por **e-mail e senha** no Firebase Auth, e o papel fica nas **custom
claims** do usuário:

- `{ papel: 'admin' }`: acesso total.
- `{ papel: 'empresa', empresaId: '<id>' }`: só os dados da própria empresa.

**Backend** (`functions/src/auth/`): `exigirAutenticacao(verificador)` confere o ID token (com
checagem de revogação e de conta desativada) e preenche `req.usuario = { uid, papel, empresaId? }`;
`exigirPapel('admin' | 'empresa')` exige o papel; `exigirAcessoEmpresa(req => req.params.empresaId)`
deixa passar o admin e a empresa dona do id. As dependências da `api` ficam em
`functions/src/dependencias.ts` (`createApp(deps?)`): reais em produção, falsas nos testes
(`criarVerificadorFalso()` e `TOKENS_TESTE` em `auth/verificador-falso.ts` cobrem admin, empresa A
e empresa B). As regras do Firestore continuam fechadas para todo mundo, inclusive admin e
empresas: o isolamento é garantido na `api`.

**Contas de empresa**: não há cadastro público. O admin cria a conta em `/sistema/admin/contas`
(ou `POST /api/admin/contas`) e recebe um link para a pessoa definir a senha. Desativar a conta
revoga as sessões abertas. A URL de volta depois de definir a senha vem de `URL_DEFINICAO_SENHA`
(ambiente da função); sem ela, o Firebase usa a página padrão dele.

**Frontend** (`web/src/app/sistema/`): rotas em `/sistema` (carregadas sob demanda):
`/sistema/entrar`, `/sistema/admin/**` (`adminGuard`), `/sistema/empresa/**` (`empresaGuard`) e
`/sistema/acesso-negado`. O `AuthService` lê o papel das claims; o `authInterceptor` manda o
token só nas chamadas para `/api` e, em `401`, encerra a sessão e volta ao login com o aviso de
sessão expirada. Novas telas entram como rotas filhas em `sistema.routes.ts`.

### Primeiro admin

O admin nunca é criado por endpoint. Crie o usuário com e-mail e senha no console do Firebase
(Authentication) e rode, com credenciais de quem administra o projeto
(`gcloud auth application-default login`):

```sh
npm run definir-admin -w functions -- --projeto voirarteterapia --email <email-do-admin>
```

O script exige `--projeto` explícito, recusa contas de empresa e revoga as sessões do usuário
para o papel valer no próximo login. Contra o emulador, defina antes
`FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9199` e use `--projeto demo-voirarteterapia`.

### Pendências de definição

- **PENDENTE**: envio do link de definição de senha por e-mail (hoje o admin copia e repassa).

**Configuração web do Firebase** (`web/src/app/sistema/config.ts`): em desenvolvimento e nos
testes o sistema usa o projeto demo e o emulador do Auth; no build de produção lê a configuração
do próprio Hosting em `/__/firebase/init.json` (sem chave no repositório e sem emulador). A URL
de volta depois de definir a senha em produção fica em `functions/.env.voirarteterapia`
(`https://voir-arteterapia.web.app/sistema/entrar`), lida pelo `firebase deploy`; esse arquivo
só aceita configuração pública (teste em `tests/implantacao/`).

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
npm run test:implantacao # configuração de implantação (firebase.json, workflows, ambiente)
npm run test:integracao # repositórios e contas contra os emuladores (Firestore e Auth)
npm run build          # build de produção do Angular (web/dist) e das functions (functions/lib)
npm run emulators      # build (web em development) + emuladores locais (Hosting, Functions, Firestore, Storage)
npm start -w web       # servidor de desenvolvimento do Angular em http://localhost:4200
```

Portas dos emuladores (em `firebase.json`): Hosting 5022, Functions 5021, Firestore 8180,
Storage 9299, Auth 9199, interface 4020. Com os emuladores no ar, `http://127.0.0.1:5022/api/health`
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
formatação, lint, tipos, testes (incluindo as regras no emulador) e build. Não tem credenciais
nem publica nada.

## Deploy

O workflow `.github/workflows/deploy.yml` publica no projeto `voirarteterapia` (site
`voir-arteterapia`, domínio `https://voir-arteterapia.web.app`) num único job: `npm ci`,
`npm run build`, autenticação e, na ordem, regras e índices do Firestore e regras do Storage, a
função `api` e o Hosting. Ele só dispara quando o CI termina com sucesso num push na `main` deste
repositório (nunca em pull request, em outra branch ou à mão), e o job ainda exige:

- a variável do repositório `DEPLOY_HABILITADO` igual a `true` (desligado por padrão);
- aprovação no ambiente protegido `producao` do GitHub.

A autenticação é por Workload Identity Federation: o workflow pede um token OIDC e troca por
credenciais temporárias da service account de deploy. Nenhuma chave fica no GitHub ou no
repositório; o provedor e a conta vêm das variáveis `GCP_WORKLOAD_IDENTITY_PROVIDER` e
`GCP_SERVICE_ACCOUNT` do ambiente `producao`. A autenticação só acontece depois do build. Os testes em `tests/implantacao/` (`npm run test:implantacao`) travam
essas garantias.

Regras e índices: o cliente não acessa o Firestore nem o Storage diretamente (tudo passa pela
`api`, com o Admin SDK), então as regras negam tudo; `tests/rules/` cobre cada caminho para
respondente, usuário sem papel, empresa dona, outra empresa e admin. A única consulta com
filtro (respostas por `versaoQuestionario`) usa o índice automático de campo único, por isso
`firestore.indexes.json` não tem índices compostos.
