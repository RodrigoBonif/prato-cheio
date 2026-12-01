# Integração — Prato Cheio

*Trabalho 3 · o que pesquisamos sobre integração de software e como aplicamos no projeto*

## 1. Pesquisa

### Integração Contínua (CI)
Integração contínua é a prática de juntar o código de todos na branch principal **com frequência**
(várias vezes por semana, ou por dia). Cada integração é verificada por um **build automático com
testes**. O objetivo é descobrir cedo que duas mudanças não combinam, enquanto a diferença ainda é
pequena e fácil de corrigir. Sem CI, cada um trabalha isolado por semanas e a integração vira um
evento doloroso no fim ("inferno da integração"). Três ingredientes:
1. **um repositório único**, com uma branch principal sempre funcionando (`main`);
2. **build e testes automáticos** a cada push ou Pull Request, num ambiente limpo (não "na minha
   máquina funciona");
3. **um combinado do time**: o build quebrado é prioridade e ninguém integra sobre um build vermelho.

**Entrega contínua (CD)** é o passo seguinte. Todo commit que passou no CI vira um artefato pronto
para publicar. No nosso caso, a imagem Docker no `ghcr.io` (`cd.yml`).

### Pull Requests (PR)
Um PR é um pedido para integrar uma branch na `main`. Ele junta, num lugar só, o **diff**, a
**discussão/revisão** de outro integrante e o **resultado do CI** daquela combinação exata. Boas
práticas que adotamos: um PR por história, PR pequeno, template com checklist
(`.github/pull_request_template.md`) e só integrar com o CI verde e ao menos uma revisão.

### Merges
- **Merge commit** (`--no-ff`): cria um commit com dois pais. O histórico mostra que existiu uma
  branch e quando ela entrou. É o padrão do botão "Merge pull request" do GitHub.
- **Squash merge**: junta todos os commits do PR em um só. O histórico fica limpo, mas perde os
  passos intermediários.
- **Rebase/fast-forward**: reaplica os commits em cima da `main`. O histórico fica linear e sem
  commit de merge.

Escolhemos **merge commit**, porque a atividade pede **histórico de merges** visível
(`git log --graph`) e porque cada PR já tem commits pequenos e com significado.

### Conflitos de código
Um conflito acontece quando duas branches alteram **as mesmas linhas** (ou uma apaga o que a outra
alterou) e o Git não consegue decidir sozinho. Ele marca o arquivo com `<<<<<<<`, `=======` e
`>>>>>>>`, e uma pessoa precisa escolher o resultado, rodar os testes e concluir o merge. Para ter
menos conflitos: branches curtas, integrar cedo, **atualizar a branch com a `main` antes de abrir o
PR** e não misturar reformatação com mudança de regra. Um conflito resolvido "no olho" sem rodar os
testes é a origem clássica de bug de integração. Por isso o CI roda de novo depois do merge.

### Testes de integração
Testes unitários verificam uma peça isolada. Testes de **integração** verificam se as peças
**funcionam juntas**: rota → middleware de autenticação → regra → repositório → **banco real**.
Eles pegam erros que nenhum teste isolado pega: tipos que o driver devolve diferente, uma transação
concorrente, uma regra de uma história que quebra a de outra. Acima deles fica o **teste de ponta a
ponta (E2E) / fumaça**, que sobe o servidor de verdade e fala com ele por HTTP, como o navegador faz.

## 2. Como aplicamos no Prato Cheio

| Prática | Onde está |
|---|---|
| Branch principal protegida por combinado: só entra por PR com CI verde | `main` + `.github/pull_request_template.md` |
| CI a cada push na `main` e a cada PR | `.github/workflows/ci.yml` |
| CI com **PostgreSQL 16 real** (service container), igual ao ambiente de desenvolvimento | `services.postgres` no `ci.yml`, `docker-compose.yml` |
| Testes de regra + integração no banco real (61 testes) | `tests/*.test.js` (ver `tests/integracao.test.js`) |
| Teste de fumaça E2E no servidor rodando, também no CI | `scripts/smoke.mjs` (`npm run smoke`) |
| Relatório de testes guardado como artefato de cada execução do CI | passo "Guardar o relatório dos testes" no `ci.yml` (artefato `relatorio-testes`) |
| CD: imagem publicada só depois do CI verde na `main` | `.github/workflows/cd.yml` |

### Pipeline do CI (cada push/PR)

```mermaid
flowchart LR
    A[push / PR] --> B[sobe PostgreSQL 16<br/>service container]
    B --> C[npm ci]
    C --> D[npm run db:migrar<br/>cria o schema]
    D --> E[vitest: 61 testes<br/>no PostgreSQL]
    E --> F[relatório JUnit<br/>artefato]
    E --> G[npm start + /api/saude<br/>consulta o banco]
    G --> H[npm run smoke<br/>11 passos HTTP]
    H --> I{verde?}
    I -- sim, na main --> J[CD: imagem no ghcr.io]
    I -- não --> K[PR não é integrado]
```

### Como a integração da Unidade 3 foi feita

Quatro incrementos, um por integrante, cada um numa branch e num PR, integrados **nesta ordem**:
cada branch nasceu da `main` já atualizada com o PR anterior.

| Ordem | Branch / PR | Responsável | O que integra | Testes na `main` depois do merge |
|:--:|---|---|---|:--:|
| — | (estado inicial da `main`) | — | MVP + H1 | 30 |
| 1 | `feature/h2-cancelar-doacao` | Vinícius | H2 — cancelar doação | 40 |
| 2 | `feature/h3-confirmar-retirada` | Bianca | H3 — confirmar retirada | 49 |
| 3 | `refactor/migracao-postgresql` | Ruan | SQLite → PostgreSQL, CI com Postgres | 55 |
| 4 | `test/integracao-e-validacao` | Rodrigo | testes de integração, fumaça, validação, demo | 61 |

**Por que nessa ordem:** H2 e H3 mexem nos mesmos arquivos (`doacoes.js`, `repositorio.js`,
`app.js`, `ui.js`). Integrar uma de cada vez evita conflito. A migração entrou **depois** das duas
histórias de propósito: assim os 49 testes do SQLite serviram de prova de que o comportamento não
mudou no PostgreSQL (o critério de pronto do ADR 0001). Os testes de integração vieram por último,
porque cruzam as funcionalidades de todos.

**Problemas de integração que encontramos** (detalhes na retrospectiva 3):
- As histórias H2 e H3 estavam **documentadas como prontas** (README, `projeto.md`, ADR 0002,
  diagramas citavam `tests/cancelamento.test.js` e `tests/retirada.test.js`), mas **não existiam na
  `main`**: a suíte tinha 30 testes, não 49. O trabalho provavelmente se perdeu num push sem merge.
  Sem conferir os documentos contra o código, isso teria passado despercebido.
- Duas branches antigas no remoto (`master` e `feature/doacoes-restaurante`) ainda têm a estrutura
  de pastas anterior (`prato-cheio/src/...`). Todo o conteúdo delas já está na `main`, e fazer merge
  delas apagaria metade do projeto. A decisão foi **excluí-las**, não integrá-las.
- No PostgreSQL, `DATE` voltava como objeto `Date` e `COUNT(*)` como texto, e testes de arquivos
  diferentes apagavam os dados uns dos outros. Os três casos foram resolvidos no `db.js` e no
  `vitest.config.js` (ver `docs/refatoracoes.md`).

### Evidências

| Evidência | Arquivo |
|---|---|
| Suíte antes da migração (SQLite): 49 passando | [`evidencias/testes-antes-sqlite.txt`](evidencias/testes-antes-sqlite.txt) |
| Suíte depois da migração (PostgreSQL): 55 passando | [`evidencias/testes-depois-postgresql.txt`](evidencias/testes-depois-postgresql.txt) |
| Suíte completa com integração: 61 passando | [`evidencias/testes-integracao.txt`](evidencias/testes-integracao.txt) |
| Fumaça E2E no servidor real: 11/11 | [`evidencias/smoke.txt`](evidencias/smoke.txt) |
| Caso de erro: banco fora do ar | [`evidencias/banco-fora-do-ar.txt`](evidencias/banco-fora-do-ar.txt) |
| Limitação: fuso horário | [`evidencias/fuso-horario.txt`](evidencias/fuso-horario.txt) |
| Telas do fluxo e do erro pela interface | [`evidencias/telas/`](evidencias/telas/) |
| Histórico de merges | `git log --graph --oneline` (colar a saída abaixo após os merges) |
| Execuções do CI | aba **Actions** do repositório (colar os links dos 4 PRs abaixo) |

```
(colar aqui: git log --graph --oneline -15)
```

- CI PR 1 (H2): (link)
- CI PR 2 (H3): (link)
- CI PR 3 (PostgreSQL): (link)
- CI PR 4 (integração): (link)
