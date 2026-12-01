# Prato Cheio

Projeto da disciplina **Análise, Projeto e Desenvolvimento Ágil**.
Conecta doadores de alimentos excedentes a ONGs, antes que a comida se perca.

> Este repositório é a base do produto que evolui nas três unidades:
> walking skeleton (U1) → incremento guiado pelo projeto (U2) → produto refatorado (U3).

## Integrantes
- Bianca Barp — @bBarp
- Vinícius Clemente Negherbon — @nnegherbon
- Ruan Pablo de Lima Pereira — @ruanplp123
- Rodrigo Bonifácio Conceição

## Como rodar

Requisitos: **Node.js 22.13 ou superior** e um **PostgreSQL 16** alcançável por `DATABASE_URL`.
O caminho recomendado (ADR 0001) é subir o banco com Docker:

```bash
npm install         # só na primeira vez
cp .env.example .env
npm run db:subir    # sobe o PostgreSQL 16 em contêiner (docker compose up -d db)
npm run db:migrar   # cria o schema no banco "pratocheio"
npm start           # sobe em http://localhost:3000
npm test            # roda os testes no banco separado "pratocheio_teste"
npm run smoke       # teste de fumaça ponta a ponta (com o servidor no ar)
npm run dev         # sobe recarregando a cada alteração
```

Tudo em contêiner (banco + aplicação): `docker compose up --build`.

Sem Docker? Instale o PostgreSQL 16, crie o usuário `pratocheio` (senha `pratocheio`) e os bancos
`pratocheio` e `pratocheio_teste`, ou aponte `DATABASE_URL`/`TEST_DATABASE_URL` para um banco
gerenciado (Neon, Supabase).

> Os testes **apagam as tabelas** a cada caso, por isso usam um banco separado
> (`pratocheio_teste`, criado por `docker/initdb/`) e rodam um arquivo por vez
> (`fileParallelism: false` no `vitest.config.js`).

## O banco: PostgreSQL (migrado na Unidade 3)

| Unidade | Banco | Situação |
|---|---|---|
| 1 — Análise | SQLite (`node:sqlite`, embutido) | walking skeleton |
| 2 — Projeto | SQLite | decisão de migrar registrada no [ADR 0001](docs/adr/0001-migracao-sqlite-postgresql.md) |
| 3 — Construção | **PostgreSQL 16** (driver `pg`) | **migrado** — ver [`docs/refatoracoes.md`](docs/refatoracoes.md) |

A troca ficou contida no `src/db.js`: ele continua expondo `query(sql, valores) → { rows }` com `?`
como marcador e converte para `$1, $2…` por dentro. Regras de negócio, repositório, rotas e os
49 testes que existiam antes da migração **não mudaram** — e passam iguais no PostgreSQL.

O CI (`.github/workflows/ci.yml`) sobe um PostgreSQL 16 como serviço, roda o schema, a suíte de
testes e confere se a aplicação responde em `/api/saude` (que consulta o banco).

## Estrutura

```
src/server.js          entrypoint (npm start)
src/db.js              conexão (PostgreSQL / pg) e schema do banco
src/auth.js            hash de senha, sessão por token e proteção por papel
src/usuarios.js        regras de cadastro e login
src/app.js             rotas da API
src/doacoes.js         regras de negócio das doações
src/repositorio.js     acesso ao banco (SQL)
public/index.html      interface (funciona no celular)
public/estilo.css      estilos
public/js/api.js       cliente HTTP + token da sessão
public/js/auth.js      telas de cadastro e login
public/js/restaurante.js  painel do Restaurante
public/js/ong.js       painel da ONG
public/js/ui.js        peças de interface compartilhadas
tests/                 testes automatizados (npm test)
docker-compose.yml     PostgreSQL 16 (+ app) em contêiner
docker/initdb/         cria o banco de teste na primeira subida
docs/analise.md        documento de análise   (Trabalho 1)
docs/projeto.md        histórias, decisões e RNFs (Entrega 2)
docs/adr/              registros de decisão de arquitetura
docs/retrospectivas/   retrospectivas das iterações
docs/integracao.md     pesquisa e prática de integração (CI, PR, merge, conflitos)
docs/validacao.md      critérios de aceite × evidências
docs/demo.md           roteiro da demonstração de 3 minutos
docs/evidencias/       saídas de testes, fumaça, erros e telas
scripts/smoke.mjs      teste de fumaça HTTP (npm run smoke)
```

## O MVP

Um fluxo, de ponta a ponta:

1. **Cadastro e login** com dois perfis: `restaurante` e `ong`.
2. O **Restaurante** publica uma doação (tipo, quantidade, validade, janela de retirada, descrição).
3. A **ONG** vê as doações disponíveis e **reserva** uma delas — que sai imediatamente do feed das outras ONGs.

### Rotas

| Método | Rota | Quem pode |
|---|---|---|
| GET | `/api/saude` | qualquer um |
| POST | `/api/cadastro` | qualquer um |
| POST | `/api/login` | qualquer um |
| POST | `/api/logout` | logado |
| GET | `/api/eu` | logado |
| GET | `/api/doacoes` | logado (feed de disponíveis) |
| POST | `/api/doacoes` | restaurante |
| GET | `/api/doacoes/minhas` | restaurante |
| POST | `/api/doacoes/:id/reservar` | ong |
| POST | `/api/doacoes/:id/cancelar` | restaurante dono (só se disponível) |
| POST | `/api/doacoes/:id/retirada` | ong que reservou (só se reservada) |
| GET | `/api/reservas` | ong |

Autenticação por token: o cadastro e o login devolvem `token`, enviado depois no cabeçalho
`Authorization: Bearer <token>`. A senha é gravada como hash `scrypt` (`node:crypto`) — nunca em texto puro.

### Ciclo de vida da doação (Entrega 2)

`disponivel → reservada → retirada`, ou `disponivel → cancelada`. Doações com validade no
passado são recusadas na publicação e somem do feed das ONGs. Detalhes e critérios de aceite em
[`docs/projeto.md`](docs/projeto.md); decisões em [`docs/adr/`](docs/adr/).

### Como a corrida entre duas ONGs é evitada

A reserva é um único `UPDATE ... WHERE id = ? AND status = 'disponivel'`. Se duas ONGs
clicarem ao mesmo tempo, a segunda não altera nenhuma linha e recebe `409`.

## Integração e evidências (Unidade 3)

- **61 testes** (`npm test`) contra PostgreSQL 16, incluindo 4 cenários de integração entre
  funcionalidades com concorrência real (`tests/integracao.test.js`).
- **Teste de fumaça** de 11 passos no servidor rodando (`npm run smoke`), também executado no CI.
- Pesquisa e como integramos: [`docs/integracao.md`](docs/integracao.md) ·
  validação dos critérios: [`docs/validacao.md`](docs/validacao.md) ·
  demo: [`docs/demo.md`](docs/demo.md) ·
  retrospectiva: [`docs/retrospectivas/3.md`](docs/retrospectivas/3.md).
