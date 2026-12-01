// Camada de dados do Prato Cheio — acesso ao banco.
// Marcador de parâmetro é `?` (SQL parametrizado evita injeção).
import { query } from './db.js';

/** Insere a doação e devolve a linha criada. */
export async function inserir({ restaurante_id, tipo, quantidade, validade, descricao, retirada }) {
  const { rows } = await query(
    `INSERT INTO doacoes (restaurante_id, tipo, quantidade, validade, descricao, retirada)
     VALUES (?, ?, ?, ?, ?, ?)
     RETURNING *`,
    [restaurante_id, tipo, quantidade, validade, descricao || null, retirada || null]
  );
  return rows[0];
}

/** Busca uma doação pelo id (undefined se não existir). */
export async function buscarPorId(id) {
  const { rows } = await query('SELECT * FROM doacoes WHERE id = ?', [id]);
  return rows[0];
}

/** Doações publicadas por um restaurante, das mais recentes para as mais antigas. */
export async function listarPorRestaurante(restauranteId) {
  const { rows } = await query(
    `SELECT d.*, o.nome AS ong_nome, o.telefone AS ong_telefone
       FROM doacoes d
       LEFT JOIN usuarios o ON o.id = d.ong_id
      WHERE d.restaurante_id = ?
      ORDER BY d.id DESC`,
    [restauranteId]
  );
  return rows;
}

/**
 * Doações ainda disponíveis e dentro da validade, com os dados do restaurante.
 * `hoje` vem da regra de negócio (AAAA-MM-DD); a comparação de texto funciona
 * porque o formato ISO ordena igual à data.
 */
export async function listarDisponiveis(hoje) {
  const { rows } = await query(
    `SELECT d.*, r.nome AS restaurante_nome, r.endereco AS restaurante_endereco,
            r.telefone AS restaurante_telefone
       FROM doacoes d
       LEFT JOIN usuarios r ON r.id = d.restaurante_id
      WHERE d.status = 'disponivel'
        AND d.validade >= ?
      ORDER BY d.validade ASC, d.id DESC`,
    [hoje]
  );
  return rows;
}

/** Doações já reservadas por uma ONG. */
export async function listarPorOng(ongId) {
  const { rows } = await query(
    `SELECT d.*, r.nome AS restaurante_nome, r.endereco AS restaurante_endereco,
            r.telefone AS restaurante_telefone
       FROM doacoes d
       LEFT JOIN usuarios r ON r.id = d.restaurante_id
      WHERE d.ong_id = ?
      ORDER BY d.reservada_em DESC`,
    [ongId]
  );
  return rows;
}

/**
 * Reserva a doação para a ONG e devolve a linha atualizada.
 * O filtro `status = 'disponivel'` dentro do UPDATE é o que impede duas ONGs
 * de reservarem a mesma doação: a segunda não altera nenhuma linha.
 * `quando` vem da aplicação (agoraIso) — nada de datetime('now'), que só existe no SQLite.
 */
export async function reservar(id, ongId, quando) {
  const { rows } = await query(
    `UPDATE doacoes
        SET status = 'reservada', ong_id = ?, reservada_em = ?
      WHERE id = ? AND status = 'disponivel'
      RETURNING *`,
    [ongId, quando, id]
  );
  return rows[0];
}

/**
 * H2 — Cancela a doação (status vira 'cancelada') e devolve a linha atualizada.
 * Guarda no WHERE: só o restaurante dono, e só enquanto estiver disponível.
 * Se uma ONG reservar no mesmo instante, só um dos dois UPDATEs encontra a linha.
 */
export async function cancelar(id, restauranteId, quando) {
  const { rows } = await query(
    `UPDATE doacoes
        SET status = 'cancelada', cancelada_em = ?
      WHERE id = ? AND restaurante_id = ? AND status = 'disponivel'
      RETURNING *`,
    [quando, id, restauranteId]
  );
  return rows[0];
}

/**
 * H3 — Marca a doação como retirada. Guarda: só a ONG que reservou, e só se 'reservada'.
 */
export async function confirmarRetirada(id, ongId, quando) {
  const { rows } = await query(
    `UPDATE doacoes
        SET status = 'retirada', retirada_em = ?
      WHERE id = ? AND ong_id = ? AND status = 'reservada'
      RETURNING *`,
    [quando, id, ongId]
  );
  return rows[0];
}
