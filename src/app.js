import express from 'express';
import * as doacoes from './doacoes.js';
import * as usuarios from './usuarios.js';
import { encerrarSessao, exigirLogin, exigirPapel } from './auth.js';
import { query } from './db.js';

/**
 * Erros de regra (erroHttp) têm `status` e mensagem pensada para o usuário.
 * Qualquer outro erro (ex.: falha do banco) é inesperado: vira 500 com mensagem genérica,
 * para não vazar detalhes internos — antes ele saía como 400 com a mensagem crua.
 */
function responderErro(res, erro) {
  if (erro.status) return res.status(erro.status).json({ erro: erro.message });
  console.error('[api] erro inesperado:', erro);
  return res.status(500).json({ erro: 'erro interno, tente novamente' });
}

export function criarApp() {
  const app = express();
  app.use(express.json());
  app.use(express.static('public'));

  // Verificação de saúde: usada pelo CI para provar que a aplicação sobe E alcança o banco.
  app.get('/api/saude', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true, banco: 'postgresql' });
    } catch (erro) {
      res.status(503).json({ ok: false, erro: 'banco de dados indisponível' });
    }
  });

  // ----- Cadastro, login e sessão -------------------------------------------
  app.post('/api/cadastro', async (req, res) => {
    try {
      res.status(201).json(await usuarios.cadastrar(req.body || {}));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  app.post('/api/login', async (req, res) => {
    try {
      res.json(await usuarios.entrar(req.body || {}));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  app.post('/api/logout', exigirLogin(), async (req, res) => {
    try {
      await encerrarSessao((req.get('authorization') || '').slice(7).trim());
      res.json({ ok: true });
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  app.get('/api/eu', exigirLogin(), (req, res) => res.json(req.usuario));

  // ----- Doações -------------------------------------------------------------
  // Feed de doações disponíveis (visível para quem está logado).
  app.get('/api/doacoes', exigirLogin(), async (req, res) => {
    try {
      res.json(await doacoes.listarDisponiveis());
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  // Só o perfil Restaurante publica doações.
  app.post('/api/doacoes', exigirPapel('restaurante'), async (req, res) => {
    try {
      res.status(201).json(await doacoes.criarDoacao(req.body || {}, req.usuario));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  // Painel do restaurante: as doações que ele mesmo publicou.
  app.get('/api/doacoes/minhas', exigirPapel('restaurante'), async (req, res) => {
    try {
      res.json(await doacoes.listarDoRestaurante(req.usuario.id));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  // Só o perfil ONG reserva.
  const reservarDoacao = async (req, res) => {
    try {
      res.json(await doacoes.reservar(req.params.id, req.usuario));
    } catch (erro) {
      responderErro(res, erro);
    }
  };

  app.post('/api/doacoes/:id/reservar', exigirPapel('ong'), reservarDoacao);
  app.post('/api/doacoes/:id/aceitar', exigirPapel('ong'), reservarDoacao); // rota antiga

  // H2 — o restaurante dono cancela uma doação ainda disponível.
  app.post('/api/doacoes/:id/cancelar', exigirPapel('restaurante'), async (req, res) => {
    try {
      res.json(await doacoes.cancelar(req.params.id, req.usuario));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  // H3 — a ONG que reservou confirma a retirada.
  app.post('/api/doacoes/:id/retirada', exigirPapel('ong'), async (req, res) => {
    try {
      res.json(await doacoes.confirmarRetirada(req.params.id, req.usuario));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  // Painel da ONG: o que ela já reservou.
  app.get('/api/reservas', exigirPapel('ong'), async (req, res) => {
    try {
      res.json(await doacoes.listarReservas(req.usuario.id));
    } catch (erro) {
      responderErro(res, erro);
    }
  });

  return app;
}
