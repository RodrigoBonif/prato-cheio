// Refatoração 1 (Unidade 3) — garantias específicas da migração para PostgreSQL.
// Os 49 testes anteriores provam que o COMPORTAMENTO não mudou; estes provam que
// as diferenças entre SQLite e PostgreSQL previstas no ADR 0001 foram tratadas.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { criarApp } from '../src/app.js';
import { migrar, limparBanco, encerrar, query, converterMarcadores } from '../src/db.js';
import * as repo from '../src/repositorio.js';
import { emDias } from './apoio.js';

const app = criarApp();

beforeEach(async () => { await migrar(); await limparBanco(); });
afterAll(async () => { await encerrar(); });

async function restaurante() {
  const res = await request(app).post('/api/cadastro').send({
    nome: 'Cantina da Praça', email: 'cantina@teste.com', senha: 'segredo123', papel: 'restaurante'
  });
  return res.body;
}

describe('migração para PostgreSQL', () => {
  it('a verificação de saúde consulta o banco de verdade', async () => {
    const res = await request(app).get('/api/saude');
    expect(res.status).toBe(200);
    expect(res.body.banco).toBe('postgresql');
  });

  it('converte os marcadores ? em $n, sem mexer em ? dentro de texto', () => {
    expect(converterMarcadores('SELECT * FROM t WHERE a = ? AND b = ?'))
      .toBe('SELECT * FROM t WHERE a = $1 AND b = $2');
    expect(converterMarcadores("SELECT '?' AS x WHERE a = ?")).toBe("SELECT '?' AS x WHERE a = $1");
  });

  it('validade (DATE) volta como texto AAAA-MM-DD, sem deslocar o dia pelo fuso', async () => {
    const r = await restaurante();
    const res = await request(app).post('/api/doacoes').set('Authorization', `Bearer ${r.token}`)
      .send({ tipo: 'Pães', quantidade: '30 unidades', validade: emDias(1) });
    expect(res.body.validade).toBe(emDias(1));
  });

  it('COUNT(*) (bigint) volta como número', async () => {
    const { rows } = await query('SELECT COUNT(*) AS total FROM doacoes');
    expect(rows[0].total).toBe(0);
  });

  it('o banco recusa um status fora da máquina de estados (CHECK)', async () => {
    const r = await restaurante();
    const d = await repo.inserir({
      restaurante_id: r.usuario.id, tipo: 'Sopa', quantidade: '10 litros', validade: emDias(1)
    });
    await expect(query("UPDATE doacoes SET status = 'perdida' WHERE id = ?", [d.id]))
      .rejects.toThrow(/check constraint/);
  });

  it('id que não é número na URL continua dando 404 (e não erro de tipo do PostgreSQL)', async () => {
    const ong = await request(app).post('/api/cadastro').send({
      nome: 'Mãos Amigas', email: 'ong@teste.com', senha: 'segredo123', papel: 'ong'
    });
    const res = await request(app).post('/api/doacoes/abc/reservar')
      .set('Authorization', `Bearer ${ong.body.token}`);
    expect(res.status).toBe(404);
  });
});
