// Conexão com o banco — PostgreSQL (Unidade 3, ADR 0001).
//
// Este é o ÚNICO arquivo que conhece o driver. O resto do código continua chamando
// `query(sql, valores)` com `?` como marcador e recebendo `{ rows, alteradas }`,
// exatamente como na época do SQLite. A conversão `?` -> `$1, $2…` acontece aqui
// (alternativa B do ADR 0001), então regras de negócio e repositório não mudaram.
import pg from 'pg';

const URL_PADRAO = 'postgres://pratocheio:pratocheio@localhost:5432/pratocheio';

// DATE (oid 1082) volta como texto 'AAAA-MM-DD', igual ao SQLite. Sem isso o `pg`
// devolveria um Date em UTC e a validade poderia "andar" um dia por causa do fuso.
pg.types.setTypeParser(1082, (valor) => valor);
// BIGINT (oid 20, ex.: COUNT(*)) volta como número, e não como string.
pg.types.setTypeParser(20, (valor) => Number.parseInt(valor, 10));

let pool;

export function conexao() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL || URL_PADRAO,
      max: 10,
      connectionTimeoutMillis: 5000
    });
    // Erro numa conexão ociosa não pode derrubar o processo inteiro.
    pool.on('error', (erro) => console.error('[db] erro em conexão ociosa:', erro.message));
  }
  return pool;
}

/** Converte os marcadores `?` em `$1, $2…`, ignorando `?` dentro de strings SQL ('...'). */
export function converterMarcadores(sql) {
  let n = 0;
  let dentroDeTexto = false;
  let saida = '';
  for (const c of sql) {
    if (c === "'") dentroDeTexto = !dentroDeTexto;
    saida += c === '?' && !dentroDeTexto ? `$${++n}` : c;
  }
  return saida;
}

/**
 * Executa uma consulta e devolve { rows, alteradas }.
 * Use `?` como marcador de parâmetro (evita injeção de SQL):
 *   query('SELECT * FROM doacoes WHERE id = ?', [id])
 */
export async function query(sql, valores = []) {
  const resultado = await conexao().query(converterMarcadores(sql), valores);
  return { rows: resultado.rows, alteradas: resultado.rowCount };
}

/** Cria o schema, se ainda não existir. Rodado por `npm run db:migrar` e ao subir o servidor. */
export async function migrar() {
  await conexao().query(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      nome       TEXT NOT NULL,
      email      TEXT NOT NULL UNIQUE,
      senha      TEXT NOT NULL,
      papel      TEXT NOT NULL CHECK (papel IN ('restaurante', 'ong')),
      telefone   TEXT,
      endereco   TEXT,
      criado_em  TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS sessoes (
      token       TEXT PRIMARY KEY,
      usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
      criada_em   TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS doacoes (
      id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      restaurante_id  INTEGER REFERENCES usuarios(id),
      tipo            TEXT NOT NULL,
      quantidade      TEXT NOT NULL,
      validade        DATE NOT NULL,
      descricao       TEXT,
      retirada        TEXT,
      status          TEXT NOT NULL DEFAULT 'disponivel'
                      CHECK (status IN ('disponivel', 'reservada', 'cancelada', 'retirada')),
      ong_id          INTEGER REFERENCES usuarios(id),
      reservada_em    TIMESTAMPTZ,
      cancelada_em    TIMESTAMPTZ,
      retirada_em     TIMESTAMPTZ,
      criada_em       TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    -- O feed filtra por status e validade em toda abertura do painel da ONG.
    CREATE INDEX IF NOT EXISTS doacoes_feed_idx ON doacoes (status, validade);
  `);
}

/** Apaga todos os dados e reinicia os ids. Usado pelos testes. */
export async function limparBanco() {
  await conexao().query('TRUNCATE doacoes, sessoes, usuarios RESTART IDENTITY CASCADE');
}

export async function encerrar() {
  if (pool) { await pool.end(); pool = undefined; }
}
