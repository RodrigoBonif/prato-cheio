// História H2 — Cancelar doação: o restaurante dono desiste de uma doação que ninguém reservou.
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
    .send({ tipo: 'Marmitas', quantidade: '20 porções', validade: emDias(3) });
  return res.body.id;
}

const cancelar = (id, token) => {
  const req = request(app).post(`/api/doacoes/${id}/cancelar`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

beforeEach(async () => { await migrar(); await limparBanco(); });
afterAll(async () => { await encerrar(); });

describe('H2 — cancelar doação', () => {
  it('o restaurante cancela uma doação disponível', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    const res = await cancelar(id, r);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('cancelada');
    expect(res.body.cancelada_em).toBeTruthy();
  });

  it('a doação cancelada sai do feed das ONGs', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    await cancelar(id, r);
    const o = await ong();
    const feed = await request(app).get('/api/doacoes').set('Authorization', `Bearer ${o}`);
    expect(feed.body).toHaveLength(0);
  });

  it('a doação cancelada continua no painel do restaurante', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    await cancelar(id, r);
    const minhas = await request(app).get('/api/doacoes/minhas').set('Authorization', `Bearer ${r}`);
    expect(minhas.body).toHaveLength(1);
    expect(minhas.body[0].status).toBe('cancelada');
  });

  it('recusa cancelar doação já reservada (409) e o estado não muda', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    const o = await ong();
    await request(app).post(`/api/doacoes/${id}/reservar`).set('Authorization', `Bearer ${o}`);

    const res = await cancelar(id, r);
    expect(res.status).toBe(409);
    expect(res.body.erro).toMatch(/reservada/);

    const minhas = await request(app).get('/api/doacoes/minhas').set('Authorization', `Bearer ${r}`);
    expect(minhas.body[0].status).toBe('reservada');
  });

  it('recusa cancelar duas vezes (409)', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    await cancelar(id, r);
    const res = await cancelar(id, r);
    expect(res.status).toBe(409);
    expect(res.body.erro).toMatch(/cancelada/);
  });

  it('uma ONG não consegue reservar a doação cancelada (409)', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    await cancelar(id, r);
    const o = await ong();
    const res = await request(app).post(`/api/doacoes/${id}/reservar`)
      .set('Authorization', `Bearer ${o}`);
    expect(res.status).toBe(409);
  });

  it('recusa cancelar doação de outro restaurante (403)', async () => {
    const dono = await restaurante();
    const id = await publicar(dono);
    const outro = await conta('Bistrô', 'bistro@teste.com', 'restaurante');
    const res = await cancelar(id, outro);
    expect(res.status).toBe(403);
  });

  it('bloqueia ONG chamando a rota de cancelar (403)', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    const o = await ong();
    const res = await cancelar(id, o);
    expect(res.status).toBe(403);
  });

  it('exige login para cancelar (401)', async () => {
    const r = await restaurante();
    const id = await publicar(r);
    const res = await cancelar(id);
    expect(res.status).toBe(401);
  });

  it('devolve 404 para doação inexistente', async () => {
    const r = await restaurante();
    const res = await cancelar(999, r);
    expect(res.status).toBe(404);
  });
});
