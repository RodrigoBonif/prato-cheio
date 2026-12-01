// Teste de fumaça ponta a ponta: fala com o servidor DE VERDADE por HTTP (não usa supertest),
// do mesmo jeito que o navegador. Precisa do servidor no ar:  npm start  e, em outro terminal,
//   npm run smoke                      (ou BASE_URL=https://... npm run smoke)
// Cada passo imprime o esperado e o obtido; termina com código 1 se algum falhar (CI usa isso).
const BASE = process.env.BASE_URL || 'http://localhost:3000';
const sufixo = Date.now(); // e-mails únicos: pode rodar várias vezes no mesmo banco
let falhas = 0;

async function chamar(metodo, caminho, { token, corpo } = {}) {
  const res = await fetch(`${BASE}/api${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: corpo ? JSON.stringify(corpo) : undefined
  });
  return { status: res.status, corpo: await res.json().catch(() => ({})) };
}

function passo(descricao, esperado, obtido, detalhe = '') {
  const ok = esperado === obtido;
  if (!ok) falhas++;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${descricao.padEnd(58)} esperado ${esperado} · obtido ${obtido}${detalhe ? ` · ${detalhe}` : ''}`);
}

const amanha = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE');
console.log(`Prato Cheio — teste de fumaça em ${BASE}\n`);

const saude = await chamar('GET', '/saude');
passo('1. aplicação no ar e banco alcançável (/api/saude)', 200, saude.status, saude.corpo.banco);

const rest = await chamar('POST', '/cadastro', { corpo: {
  nome: 'Cantina Fumaça', email: `cantina${sufixo}@smoke.dev`, senha: 'segredo123',
  papel: 'restaurante', endereco: 'Rua das Flores, 10'
} });
passo('2. restaurante se cadastra', 201, rest.status);
const ong = await chamar('POST', '/cadastro', { corpo: {
  nome: 'ONG Fumaça', email: `ong${sufixo}@smoke.dev`, senha: 'segredo123', papel: 'ong'
} });
passo('3. ONG se cadastra', 201, ong.status);

const doacao = await chamar('POST', '/doacoes', { token: rest.corpo.token, corpo: {
  tipo: 'Marmitas', quantidade: '20 porções', validade: amanha, retirada: '18h às 20h'
} });
passo('4. restaurante publica doação', 201, doacao.status, `id ${doacao.corpo.id}`);
const id = doacao.corpo.id;

const vencida = await chamar('POST', '/doacoes', { token: rest.corpo.token, corpo: {
  tipo: 'Sopa', quantidade: '1', validade: '2020-01-01'
} });
passo('5. [erro] validade no passado é recusada', 400, vencida.status, vencida.corpo.erro);

const feed = await chamar('GET', '/doacoes', { token: ong.corpo.token });
passo('6. ONG vê a doação no feed', true, feed.corpo.some?.((d) => d.id === id));

const reserva = await chamar('POST', `/doacoes/${id}/reservar`, { token: ong.corpo.token });
passo('7. ONG reserva a doação', 200, reserva.status, reserva.corpo.status);

const cancelar = await chamar('POST', `/doacoes/${id}/cancelar`, { token: rest.corpo.token });
passo('8. [erro] restaurante tenta cancelar doação reservada', 409, cancelar.status, cancelar.corpo.erro);

const retirada = await chamar('POST', `/doacoes/${id}/retirada`, { token: ong.corpo.token });
passo('9. ONG confirma a retirada', 200, retirada.status, retirada.corpo.status);

const painel = await chamar('GET', '/doacoes/minhas', { token: rest.corpo.token });
const final = painel.corpo.find?.((d) => d.id === id);
passo('10. restaurante vê "retirada" e quem retirou', 'retirada', final?.status, final?.ong_nome);

const semLogin = await chamar('POST', `/doacoes/${id}/reservar`);
passo('11. [erro] ação sem login é bloqueada', 401, semLogin.status);

console.log(`\n${falhas ? `${falhas} passo(s) falharam` : 'todos os passos passaram'}`);
process.exit(falhas ? 1 : 0);
