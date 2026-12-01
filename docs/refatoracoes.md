# Refatorações — Prato Cheio

*Trabalho 3 · uma seção por refatoração · o que importa é o motivo e a evidência*

## Refatoração 1 — Migração de SQLite para PostgreSQL

- **Motivo:** decisão do [ADR 0001](adr/0001-migracao-sqlite-postgresql.md). O SQLite aceita
  um escritor por vez e, depois do ciclo de vida (H2/H3), reservar, cancelar e confirmar retirada
  disputam a mesma linha. Além disso, o arquivo do banco some em hospedagem com disco efêmero,
  e a disciplina exige PostgreSQL na Unidade 3, alcançável por `DATABASE_URL`, com CI verde.
- **O que mudou:**
  - `src/db.js`: `node:sqlite` foi trocado por `pg.Pool`. A conversão de `?` para `$n` fica dentro
    de `query()` (alternativa B do ADR). `alteradas` agora vem de `rowCount`. O schema usa
    `GENERATED ALWAYS AS IDENTITY`, `DATE` para a validade, `TIMESTAMPTZ` para os eventos e
    `CHECK` na coluna `status`, e ganhou um índice `(status, validade)` para o feed.
    `garantirColuna`/`PRAGMA` deixou de existir. `limparBanco()` agora faz
    `TRUNCATE … RESTART IDENTITY CASCADE`.
  - Os parsers de tipo do `pg` fazem `DATE` voltar como `'AAAA-MM-DD'` (sem isso, o fuso deslocaria
    o dia) e `BIGINT`/`COUNT(*)` voltar como número.
  - `vitest.config.js`: o banco de teste é separado (`pratocheio_teste`) e usa
    `fileParallelism: false`, que era o risco previsto no ADR.
  - `docker-compose.yml` + `docker/initdb/` (PostgreSQL 16), `.env.example`, `Dockerfile` sem
    volume de SQLite, scripts `db:subir`/`db:migrar` no `package.json`.
  - `.github/workflows/ci.yml`: o serviço `postgres:16-alpine` está ativo, há um passo de schema,
    o relatório JUnit dos testes sai como artefato e a checagem de saúde agora consulta o banco.
  - `src/doacoes.js`: um id não numérico na URL (`/api/doacoes/abc/...`) devolve 404. No SQLite a
    consulta só não achava nada; no PostgreSQL ela dá erro de tipo. A regra antiga se manteve.
- **O que NÃO mudou:** regras de negócio, `src/repositorio.js` (só já não tinha `datetime('now')`
  desde a H3), rotas, interface e **nenhum dos 49 testes existentes**.
- **Evidência de que o comportamento se manteve:**
  - testes antes da mudança (SQLite, commit da H3): **49 passando** (6 arquivos)
  - testes depois da mudança (PostgreSQL 16): **os mesmos 49 passando**, sem editar nenhum teste,
    mais **6 novos** em `tests/postgres.test.js` (saúde consulta o banco, conversão de
    marcadores, `DATE` como texto, `COUNT` como número, `CHECK` de status, id inválido → 404),
    totalizando **55**
  - saída completa das execuções: [`docs/evidencias/`](evidencias/)
  - link da execução do CI verde: *(colar aqui o link do Actions do PR da migração)*

## Refatoração 2 — Erros inesperados e middleware assíncrono

- **Cheiro de código atacado:** tratamento de erro genérico demais. `responderErro` devolvia
  **400** para *qualquer* exceção, com a mensagem crua. Além disso, `exigirLogin`/`exigirPapel`
  eram `async` sem `try/catch`, e o Express 4 não repassa exceções de middleware assíncrono.
- **Qual dor concreta isso resolvia:** com o banco num servidor separado, "banco fora do ar"
  passou a ser um caso real. Antes, uma falha de conexão dentro do middleware virava uma
  *unhandled promise rejection*, e no Node 22 isso **encerra o processo**: o servidor caía para
  todos os usuários. Nas rotas, o mesmo erro voltava como 400 "connect ECONNREFUSED…", como se
  fosse culpa do usuário, e ainda expunha um detalhe interno. Reproduzimos o comportamento antigo
  antes de corrigir (fim do arquivo de evidência).
- **O que mudou:**
  - `src/app.js`: só erros de regra (`erroHttp`, que têm `status`) saem com a própria mensagem.
    Qualquer outro vira **500** "erro interno, tente novamente" e vai para o log. `/api/saude`
    faz `SELECT 1` e responde **503** se o banco não responde.
  - `src/auth.js`: `usuarioDoPedido()` envolve a consulta da sessão em `try/catch` e responde
    **503** "serviço temporariamente indisponível".
  - `src/server.js`: se o banco não está no ar na subida, ele mostra uma mensagem clara (como
    rodar `npm run db:subir`) e encerra com código 1.
- **Evidência (testes verdes antes e depois):** os 55 testes passam. Teste manual registrado em
  [`docs/evidencias/banco-fora-do-ar.txt`](evidencias/banco-fora-do-ar.txt): com o PostgreSQL
  parado, `/api/saude` e `/api/eu` respondem 503 em milissegundos e o servidor continua de pé. Quando o banco
  volta, a aplicação se recupera sozinha, sem reiniciar.

---

**Limitações e o que ficou de fora:**
- **Sessões não expiram.** O token vale até o logout. Uma coluna `expira_em` é simples, mas mudaria
  o contrato do login e ficou para depois.
- **Sem transações.** Continuamos só com `UPDATE` condicional (ADR 0002), porque nenhuma transição
  altera duas tabelas. Agora que estamos no PostgreSQL, se isso mudar, a alternativa 2 do ADR 0002
  (`BEGIN`/`FOR UPDATE`) fica viável.
- **Migração de dados antigos do SQLite não foi feita.** Nenhum dado de produção existia (só bancos
  locais de teste), então o schema é criado do zero no PostgreSQL.
- **A rota legada `/api/doacoes/:id/aceitar`** continua como apelido de `/reservar`, para não quebrar
  clientes antigos. Ela pode sair numa próxima versão.
