# Validação — Prato Cheio

*Trabalho 3 · confronto do produto com os critérios de aceite*

> **De onde vêm os critérios.** O `docs/analise.md` do repositório ficou **só com o modelo em branco**:
> o documento da Unidade 1 foi entregue fora do Git. Por isso, os critérios da **Unidade 1** abaixo
> (C1–C10) foram reconstruídos do escopo do MVP registrado no README e no código da Unidade 1
> (cadastro, publicação, reserva e a regra "doação reservada não fica disponível para outra ONG").
> Os da **Entrega 2** (H1–H3) estão copiados de `docs/projeto.md`. **Se o critério da Unidade 1
> que vocês entregaram tiver outra redação, substituam a coluna "Critério" mantendo a evidência.**

Legenda: ✅ atende · 🟡 atende parcialmente · ❌ não atende.
Testes: `npm test` (61 testes, PostgreSQL 16). Saída completa em
[`evidencias/testes-integracao.txt`](evidencias/testes-integracao.txt). Telas em
[`evidencias/telas/`](evidencias/telas/).

## Unidade 1 — MVP

| # | Critério de aceite | Atende? | Evidência |
|:--:|---|:--:|---|
| C1 | **Dado** um visitante, **quando** se cadastra como `restaurante` ou `ong` com nome, e-mail válido e senha ≥ 6, **então** a conta é criada e ele já entra logado. | ✅ | `auth.test.js` "cadastra um restaurante…", "cadastra uma ONG"; tela `01-cadastro-restaurante.png` |
| C2 | **Dado** um e-mail já cadastrado, papel inválido ou senha curta, **quando** tenta se cadastrar, **então** recebe erro (409/400) e nada é criado. | ✅ | `auth.test.js` "recusa e-mail já cadastrado", "recusa papel…", "recusa senha curta" |
| C3 | **Dado** um usuário cadastrado, **quando** entra com e-mail e senha corretos, **então** recebe uma sessão; com senha errada, recebe 401. | ✅ | `auth.test.js` "entra com as credenciais corretas", "recusa senha errada" |
| C4 | **Dado** um usuário logado, **quando** sai, **então** o token deixa de valer. | ✅ | `fluxo.test.js` "a sessão termina no logout"; `integracao.test.js` Cenário 4 |
| C5 | A senha **nunca** é gravada nem devolvida em texto puro. | ✅ | `auth.test.js` "grava a senha como hash scrypt com sal…" (lê a coluna no PostgreSQL: formato `sal:hash` e sal diferente para a mesma senha) e "cadastra um restaurante…" (a resposta não traz `senha`). Esse teste foi acrescentado na validação: antes, só o código garantia isso. |
| C6 | **Dado** um restaurante logado, **quando** publica com tipo, quantidade e validade, **então** a doação fica `disponivel`; sem esses campos, recebe 400. | ✅ | `doacoes.test.js` "o restaurante publica…", "recusa doação sem os campos…"; tela `02-erro-campos-obrigatorios.png` |
| C7 | Só o perfil restaurante publica (ONG → 403, sem login → 401). | ✅ | `doacoes.test.js` "bloqueia ONG publicando", "exige login"; `integracao.test.js` Cenário 4 |
| C8 | **Dado** doações disponíveis, **quando** a ONG abre o feed, **então** vê cada doação com nome, endereço e contato do restaurante. | ✅ | `doacoes.test.js` "a ONG vê a doação…"; `integracao.test.js` Cenário 1; tela `04-ong-feed.png` |
| C9 | **Dado** uma doação disponível, **quando** a ONG reserva, **então** ela sai do feed de **todas** as ONGs, e uma segunda tentativa recebe 409 — **inclusive se as duas clicarem ao mesmo tempo**. | ✅ | `doacoes.test.js` "recusa reservar…já reservada"; `integracao.test.js` Cenário 2: 3 ONGs × 10 rodadas simultâneas no PostgreSQL, sempre `[200, 409, 409]` |
| C10 | O restaurante vê no painel quem reservou e o contato. | ✅ | `fluxo.test.js` passo 5; `integracao.test.js` Cenário 1 (`ong_telefone`); tela `06-…png` ("Reservada por Mãos Amigas · 47 98888-0000") |
| C11 | A interface funciona no celular. | 🟡 | Layout testado com Chrome em uma tela de 480 px de largura (telas em `evidencias/telas/`). **Não** foi testado em aparelho real, nem em Safari/iOS. |

## Entrega 2 — ciclo de vida da doação

| # | Critério de aceite (`docs/projeto.md`) | Atende? | Evidência |
|:--:|---|:--:|---|
| H1.1 | Validade no passado → 400 e nada é gravado. | ✅ | `validade.test.js` "recusa validade no passado", "não grava nada…"; `smoke.txt` passo 5 |
| H1.2 | Formato fora de `AAAA-MM-DD` ou data inexistente → 400. | ✅ | `validade.test.js` "fora do formato", "data que não existe" |
| H1.3 | Validade igual a hoje é aceita (201). | 🟡 | `validade.test.js` "aceita validade para hoje". **Mas** o "hoje" é calculado no fuso do servidor: em UTC (contêiner/CI), das 21h às 23h59 de Brasília a regra recusa "hoje". Mitigamos com `TZ=America/Sao_Paulo` no `Dockerfile`/compose; ver [`evidencias/fuso-horario.txt`](evidencias/fuso-horario.txt). |
| H1.4 | Doação vencida some do feed, mas continua no painel do restaurante. | ✅ | `validade.test.js` (2 testes); `integracao.test.js` Cenário 1 |
| H2.1 | Cancelar doação disponível minha → `cancelada`, sai do feed e fica no painel com o selo "Cancelada". | ✅ | `cancelamento.test.js` (3 testes); tela `07-restaurante-cancelou-paes.png` |
| H2.2 | Cancelar doação reservada/cancelada/retirada → 409, estado não muda. | ✅ | `cancelamento.test.js` "recusa cancelar…reservada", "duas vezes"; `retirada.test.js` "não cancela…retirada"; `integracao.test.js` Cenário 3; tela `06-erro-cancelar-reservada-409.png` |
| H2.3 | Doação de outro restaurante → 403. | ✅ | `cancelamento.test.js` "…de outro restaurante (403)" |
| H2.4 | ONG ou sem login → 403/401. | ✅ | `cancelamento.test.js` (2 testes) |
| H2.5 | Doação cancelada não pode ser reservada (409). | ✅ | `cancelamento.test.js`; `integracao.test.js` Cenário 2 (cancelar × reservar simultâneos, 10 rodadas, nunca "cancelada com ONG") |
| H3.1 | A ONG que reservou confirma → `retirada`, com data registrada, e o restaurante vê isso. | ✅ | `retirada.test.js` (2 testes); telas `09-…` e `10-restaurante-ve-retirada.png` |
| H3.2 | Doação reservada por outra ONG → 403. | ✅ | `retirada.test.js`; `integracao.test.js` Cenário 4 |
| H3.3 | Confirmar duas vezes → 409. | ✅ | `retirada.test.js` "recusa confirmar duas vezes" |
| H3.4 | Restaurante cancelar doação retirada → 409. | ✅ | `retirada.test.js` |
| H3.5 | Restaurante chamando a rota, ou doação inexistente → 403/404. | ✅ | `retirada.test.js` (2 testes) |

## Requisitos da Unidade 3 (integração)

| # | Requisito | Atende? | Evidência |
|:--:|---|:--:|---|
| U3.1 | Sistema completo rodando em PostgreSQL. | ✅ | `src/db.js` (`pg`); `evidencias/smoke.txt` (servidor + PostgreSQL 16, com a consulta `psql` no fim) |
| U3.2 | Os testes existentes provam que a migração não mudou o comportamento. | ✅ | 49 antes ([SQLite](evidencias/testes-antes-sqlite.txt)) → os mesmos 49 depois ([PostgreSQL](evidencias/testes-depois-postgresql.txt)), sem alterar nenhum teste |
| U3.3 | CI verde, com o banco real. | 🟡 | O `ci.yml` sobe o PostgreSQL 16 e roda schema, testes, saúde e fumaça. Ele foi validado localmente com os mesmos comandos. **Colar o link do Actions** depois dos PRs ([integracao.md](integracao.md#evidências)). |
| U3.4 | Pelo menos dois cenários de integração entre funcionalidades diferentes, incluindo erro. | ✅ | `tests/integracao.test.js`: 4 cenários (2 de sucesso, 2 de erro) + `scripts/smoke.mjs` (11 passos, 3 de erro) |

## Cenários de integração — esperado × obtido

| Cenário | Funcionalidades | Resultado esperado | Resultado obtido | Evidência |
|---|---|---|---|---|
| **1. Ciclo completo** | cadastro/sessão + H1 + reserva + H3 | A ONG só vê a doação válida (a vencida fica de fora). Depois da reserva, o restaurante vê nome e telefone da ONG. Depois da retirada, os dois painéis mostram `retirada`, e a vencida continua no histórico. | Igual ao esperado | `integracao.test.js` ✓ · telas 03–10 |
| **2a. Corrida entre ONGs** | reserva × reserva (ADR 0002) no PostgreSQL | Em cada rodada, 3 ONGs reservam ao mesmo tempo e recebem exatamente `[200, 409, 409]`. O banco grava a ONG que recebeu 200. | `[200, 409, 409]` nas 10 rodadas | `integracao.test.js` ✓ |
| **2b. Corrida entre cancelar e reservar** | H2 × reserva | Exatamente um 200 e um 409. Uma doação cancelada nunca tem `ong_id`, e uma reservada nunca tem `cancelada_em`. | Igual nas 10 rodadas | `integracao.test.js` ✓ |
| **3. Erro: cancelar reservada** | H2 × reserva × H3 | 409 "não é possível cancelar: a doação já está reservada". A linha no banco fica idêntica, e a ONG ainda consegue retirar. | Igual, também pela interface com a tela desatualizada | `integracao.test.js` ✓ · tela `06-erro-cancelar-reservada-409.png` · `smoke.txt` passo 8 |
| **4. Erro: sessão e perfis** | auth × reserva × H3 × publicação | Token depois do logout → 401. Login de novo → reserva 200. Outra ONG retirando → 403. ONG publicando → 403. Só 1 doação no banco. | Igual | `integracao.test.js` ✓ |
| **5. Erro: banco fora do ar** | infraestrutura × auth × saúde | `/api/saude` e rotas logadas respondem 503 na hora, o servidor não cai e volta sozinho quando o banco volta. | Igual (antes da correção, o servidor **caía**) | [`evidencias/banco-fora-do-ar.txt`](evidencias/banco-fora-do-ar.txt) |

## Critérios que não atendem ou atendem parcialmente — por quê

- **C11 (celular): 🟡.** Só testamos uma tela estreita no Chrome. Seria preciso abrir em um
  Android e em um iPhone reais durante a demo.
- **H1.3 (validade = hoje): 🟡.** A regra depende do fuso do servidor. Corrigimos para a
  implantação (TZ fixo), mas o certo seria o cliente mandar o fuso dele ou a validade passar a
  ter horário. Isso muda o contrato da API e ficou como próximo passo.
- **U3.3 (link do CI): 🟡** até os PRs rodarem no GitHub. O pipeline foi executado localmente,
  passo a passo.

## Mudanças de critério ao longo do semestre

- **"Doação vencida" deixou de ser um estado.** No começo pensamos em um status `expirada`.
  Percebemos que nenhum processo mudaria o status na hora certa, e que bastava o feed filtrar por
  `validade >= hoje` (diagrama de estados, Problema 1 em `docs/diagramas/README.md`).
- **"Uma doação reservada não fica disponível"** ganhou uma segunda metade: nem para outra ONG,
  **nem para cancelamento** do restaurante. A ONG pode já estar a caminho (H2.2).
- **A regra da corrida entre duas ONGs**, que na Unidade 1 era um teste sequencial, só foi
  provada de verdade com concorrência real no PostgreSQL (Cenário 2).
- **Aprendemos que "data de hoje" não é um critério completo** sem dizer em que fuso (H1.3).

## Uso de IA

- **Gerado com IA (Claude):** rascunho do código da H2/H3, da camada PostgreSQL do `db.js`, dos
  testes de integração e de fumaça, e destes documentos.
- **O que verificamos:** rodamos a suíte antes e depois de cada incremento (30 → 40 → 49 → 55 →
  61), executamos o servidor com o PostgreSQL, a fumaça e o fluxo pela interface, derrubamos o
  banco de propósito e conferimos cada afirmação dos documentos contra o código. Foi nessa
  conferência que apareceu que H2/H3 estavam documentadas mas não existiam.
- **O que alteramos:** <!-- cada integrante: escreva algo concreto que mudou ou rejeitou -->
