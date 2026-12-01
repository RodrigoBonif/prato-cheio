// Peças de interface compartilhadas pelos dois painéis.

/** Impede que texto digitado pelo usuário quebre (ou injete) HTML na tela. */
export function escapar(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const SELOS = {
  disponivel: 'Disponível',
  reservada: 'Reservada',
  cancelada: 'Cancelada',
  retirada: 'Retirada'
};

export function selo(status) {
  const classe = SELOS[status] ? status : 'disponivel';
  return `<span class="selo ${classe}">${SELOS[classe]}</span>`;
}

export function vazio(mensagem) {
  return `<div class="cartao vazio">${escapar(mensagem)}</div>`;
}

export function carregando() {
  return '<div class="cartao vazio">Carregando…</div>';
}

/** Mostra a data no formato brasileiro; se vier vazia ou inválida, devolve o original. */
export function dataBr(iso) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : escapar(iso);
}

/** Data e hora (ISO) no formato brasileiro, no fuso de quem está vendo. */
export function dataHoraBr(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? escapar(iso) : d.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}
