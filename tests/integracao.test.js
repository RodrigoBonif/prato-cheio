// Testes de INTEGRAÇÃO (Trabalho 3): cada cenário atravessa várias funcionalidades
// desenvolvidas por pessoas diferentes — cadastro/sessão (auth), publicação e validade (H1),
// reserva (MVP), cancelamento (H2) e retirada (H3) — passando por rota, regra, repositório
// e um PostgreSQL de verdade. Os cenários estão registrados em docs/validacao.md.
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { criarApp } from '../src/app.js';
import { migrar, limparBanco, encerrar, query } from '../src/db.js';
import * as repo from '../src/repositorio.js';
import { emDias } from './apoio.js';

const app = criarApp();

async function cadastrar(nome, email, papel, extra = {}) {
  const res = await request(app).post('/api/cadastro')
    .send({ nome, email, senha: 'segredo123', papel, ...extra });
  expect(res.status).toBe(201);
  return res.body; // { usuario, token }
}

const com = (token) => ({ Authorization: `Bearer ${token}` });

async function publicar(token, dados = {}) {
  const res = await request(app).post('/api/doacoes').set(com(token))
    .send({ tipo: 'Marmitas', quantidade: '20 porções', validade: emDias(2), ...dados });
  expect(res.status).toBe(201);
  return res.body;
}

beforeEach(async () => { await migrar(); await limparBanco(); });
afterAll(async () => { await encerrar(); });

describe('Cenário 1 — ciclo completo da doação (auth + H1 + reserva + H3)', () => {
  it('cadastro → publicação → feed sem vencidas → reserva → retirada, visto pelos dois lados', async () => {
    const cantina = await cadastrar('Cantina da Praça', 'cantina@teste.com', 'restaurante',
      { telefone: '47 99999-0000', endereco: 'Rua das Flores, 10' });
    const ong = await cadastrar('Mãos Amigas', 'ong@teste.com', 'ong', { telefone: '47 98888-0000' });

    // H1: uma doação válida publicada agora e uma antiga que já venceu
    const marmitas = await publicar(cantina.token, { retirada: 'hoje, 18h–20h' });
    await repo.inserir({
      restaurante_id: cantina.usuario.id, tipo: 'Sopa', quantidade: '10 litros', validade: emDias(-1)
    });

    // o feed da ONG mostra só a válida, com os dados de contato do restaurante (JOIN)
    const feed = await request(app).get('/api/doacoes').set(com(ong.token));
    expect(feed.body.map((d) => d.tipo)).toEqual(['Marmitas']);
    expect(feed.body[0].restaurante_endereco).toBe('Rua das Flores, 10');

    // reserva
    const reserva = await request(app).post(`/api/doacoes/${marmitas.id}/reservar`).set(com(ong.token));
    expect(reserva.status).toBe(200);
    expect(reserva.body.status).toBe('reservada');

    // o restaurante vê quem reservou e o telefone para combinar a retirada
    let painel = await request(app).get('/api/doacoes/minhas').set(com(cantina.token));
    const noPainel = painel.body.find((d) => d.id === marmitas.id);
    expect(noPainel.ong_nome).toBe('Mãos Amigas');
    expect(noPainel.ong_telefone).toBe('47 98888-0000');

    // H3: a ONG confirma a retirada
    const retirada = await request(app).post(`/api/doacoes/${marmitas.id}/retirada`).set(com(ong.token));
    expect(retirada.status).toBe(200);
    expect(retirada.body.status).toBe('retirada');

    // fim do ciclo nos dois painéis; a vencida continua no histórico do restaurante
    painel = await request(app).get('/api/doacoes/minhas').set(com(cantina.token));
    expect(painel.body.map((d) => [d.tipo, d.status])).toEqual([
      ['Sopa', 'disponivel'], ['Marmitas', 'retirada']
    ]);
    const reservas = await request(app).get('/api/reservas').set(com(ong.token));
    expect(reservas.body[0].status).toBe('retirada');
    expect(reservas.body[0].retirada_em).toBeTruthy();
  });
});

describe('Cenário 2 — concorrência real no PostgreSQL (MVP + H2, ADR 0002)', () => {
  it('três ONGs reservam a MESMA doação ao mesmo tempo: exatamente uma vence', async () => {
    const cantina = await cadastrar('Cantina da Praça', 'cantina@teste.com', 'restaurante');
    const ongs = await Promise.all([
      cadastrar('Mãos Amigas', 'ong1@teste.com', 'ong'),
      cadastrar('Casa do Pão', 'ong2@teste.com', 'ong'),
      cadastrar('Sopão Solidário', 'ong3@teste.com', 'ong')
    ]);

    // repete para não depender de sorte no agendamento das requisições
    for (let rodada = 0; rodada < 10; rodada++) {
      const doacao = await publicar(cantina.token);
      const respostas = await Promise.all(ongs.map((o) =>
        request(app).post(`/api/doacoes/${doacao.id}/reservar`).set(com(o.token))));
      const codigos = respostas.map((r) => r.status).sort();
      expect(codigos).toEqual([200, 409, 409]);

      const { rows } = await query('SELECT status, ong_id FROM doacoes WHERE id = ?', [doacao.id]);
      const vencedora = respostas.find((r) => r.status === 200).body.ong_id;
      expect(rows[0]).toEqual({ status: 'reservada', ong_id: vencedora });
    }
  });

  it('restaurante cancela enquanto a ONG reserva: um vence e a doação nunca fica incoerente', async () => {
    const cantina = await cadastrar('Cantina da Praça', 'cantina@teste.com', 'restaurante');
    const ong = await cadastrar('Mãos Amigas', 'ong@teste.com', 'ong');

    for (let rodada = 0; rodada < 10; rodada++) {
      const doacao = await publicar(cantina.token);
      const [cancelar, reservar] = await Promise.all([
        request(app).post(`/api/doacoes/${doacao.id}/cancelar`).set(com(cantina.token)),
        request(app).post(`/api/doacoes/${doacao.id}/reservar`).set(com(ong.token))
      ]);
      expect([cancelar.status, reservar.status].sort()).toEqual([200, 409]);

      const { rows } = await query('SELECT status, ong_id, cancelada_em FROM doacoes WHERE id = ?',
        [doacao.id]);
      if (cancelar.status === 200) {
        expect(rows[0].status).toBe('cancelada');
        expect(rows[0].ong_id).toBeNull(); // cancelada, mas nunca "com dono"
      } else {
        expect(rows[0].status).toBe('reservada');
        expect(rows[0].cancelada_em).toBeNull();
      }
    }
  });
});

describe('Cenário 3 (erro) — restaurante tenta cancelar doação já reservada (H2 × reserva × H3)', () => {
  it('recebe 409 com mensagem clara, nada muda, e a ONG ainda consegue retirar', async () => {
    const cantina = await cadastrar('Cantina da Praça', 'cantina@teste.com', 'restaurante');
    const ong = await cadastrar('Mãos Amigas', 'ong@teste.com', 'ong');
    const doacao = await publicar(cantina.token);
    await request(app).post(`/api/doacoes/${doacao.id}/reservar`).set(com(ong.token));

    const antes = await repo.buscarPorId(doacao.id);
    const res = await request(app).post(`/api/doacoes/${doacao.id}/cancelar`).set(com(cantina.token));
    expect(res.status).toBe(409);
    expect(res.body.erro).toBe('não é possível cancelar: a doação já está reservada');
    expect(await repo.buscarPorId(doacao.id)).toEqual(antes);

    const retirada = await request(app).post(`/api/doacoes/${doacao.id}/retirada`).set(com(ong.token));
    expect(retirada.status).toBe(200);
  });
});

describe('Cenário 4 (erro) — sessão encerrada e acesso cruzado entre perfis (auth × doações)', () => {
  it('token de quem saiu não reserva (401); outra ONG não retira (403); ONG não publica (403)', async () => {
    const cantina = await cadastrar('Cantina da Praça', 'cantina@teste.com', 'restaurante');
    const ongA = await cadastrar('Mãos Amigas', 'ong1@teste.com', 'ong');
    const ongB = await cadastrar('Casa do Pão', 'ong2@teste.com', 'ong');
    const doacao = await publicar(cantina.token);

    await request(app).post('/api/logout').set(com(ongA.token));
    const semSessao = await request(app).post(`/api/doacoes/${doacao.id}/reservar`).set(com(ongA.token));
    expect(semSessao.status).toBe(401);

    // ONG A entra de novo (login) e reserva
    const login = await request(app).post('/api/login').send({ email: 'ong1@teste.com', senha: 'segredo123' });
    expect((await request(app).post(`/api/doacoes/${doacao.id}/reservar`).set(com(login.body.token))).status)
      .toBe(200);

    const outraOng = await request(app).post(`/api/doacoes/${doacao.id}/retirada`).set(com(ongB.token));
    expect(outraOng.status).toBe(403);

    const ongPublicando = await request(app).post('/api/doacoes').set(com(ongB.token))
      .send({ tipo: 'Pães', quantidade: '1', validade: emDias(1) });
    expect(ongPublicando.status).toBe(403);

    const { rows } = await query('SELECT COUNT(*) AS total FROM doacoes');
    expect(rows[0].total).toBe(1);
  });
});
