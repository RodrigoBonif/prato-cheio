// História H3 — Confirmar retirada: a ONG que reservou fecha o ciclo da doação.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { criarApp } from '../src/app.js';
import { migrar, limparBanco, encerrar } from '../src/db.js';
import { emDias } from './apoio.js';

const app = criarApp();

async function conta(nome, email, papel) {
  const res = await request(app).post('/api/cadastro')
    .send({ nome, email, senha: 'segredo123', papel });
  return res.body.token;
}
const restaurante = () => conta('Cantina da Praça', 'cantina@teste.com', 'restaurante');
const ong = () => conta('Mãos Amigas', 'ong@teste.com', 'ong');

async function publicar(token) {
  const res = await request(app).post('/api/doacoes').set('Authorization', `Bearer ${token}`)
    .send({ tipo: 'Pães', quantidade: '30 unidades', validade: emDias(2) });
  return res.body.id;
}
const reservar = (id, token) =>
  request(app).post(`/api/doacoes/${id}/reservar`).set('Authorization', `Bearer ${token}`);
const retirar = (id, token) => {
  const req = request(app).post(`/api/doacoes/${id}/retirada`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

/** Cenário comum: restaurante publica e a ONG reserva. */
async function doacaoReservada() {
  const r = await restaurante();
  const id = await publicar(r);
  const o = await ong();
  await reservar(id, o);
  return { r, o, id };
}

beforeEach(async () => { await migrar(); await limparBanco(); });
afterAll(async () => { await encerrar(); });

describe('H3 — confirmar retirada', () => {
  it('a ONG que reservou confirma a retirada', async () => {
    const { o, id } = await doacaoReservada();
    const res = await retirar(id, o);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('retirada');
    expect(res.body.retirada_em).toBeTruthy();
  });

  it('o restaurante vê a doação como retirada no painel', async () => {
    const { r, o, id } = await doacaoReservada();
    await retirar(id, o);
    const minhas = await request(app).get('/api/doacoes/minhas').set('Authorization', `Bearer ${r}`);
    expect(minhas.body[0].status).toBe('retirada');
    expect(minhas.body[0].ong_nome).toBe('Mãos Amigas');
  });

  it('a reserva registra a data pela aplicação (reservada_em em ISO)', async () => {
    const { o } = await doacaoReservada();
    const reservas = await request(app).get('/api/reservas').set('Authorization', `Bearer ${o}`);
    expect(Number.isNaN(Date.parse(reservas.body[0].reservada_em))).toBe(false);
  });

  it('recusa confirmar retirada de doação reservada por outra ONG (403)', async () => {
    const { id } = await doacaoReservada();
    const outra = await conta('Casa do Pão', 'ong2@teste.com', 'ong');
    const res = await retirar(id, outra);
    expect(res.status).toBe(403);
  });

  it('recusa confirmar duas vezes (409)', async () => {
    const { o, id } = await doacaoReservada();
    await retirar(id, o);
    const res = await retirar(id, o);
    expect(res.status).toBe(409);
    expect(res.body.erro).toMatch(/retirada/);
  });

  it('o restaurante não cancela doação já retirada (409)', async () => {
    const { r, o, id } = await doacaoReservada();
    await retirar(id, o);
    const res = await request(app).post(`/api/doacoes/${id}/cancelar`)
      .set('Authorization', `Bearer ${r}`);
    expect(res.status).toBe(409);
  });

  it('bloqueia restaurante chamando a rota de retirada (403)', async () => {
    const { r, id } = await doacaoReservada();
    const res = await retirar(id, r);
    expect(res.status).toBe(403);
  });

  it('exige login para confirmar retirada (401)', async () => {
    const { id } = await doacaoReservada();
    const res = await retirar(id);
    expect(res.status).toBe(401);
  });

  it('devolve 404 para doação inexistente', async () => {
    const o = await ong();
    const res = await retirar(999, o);
    expect(res.status).toBe(404);
  });
});
