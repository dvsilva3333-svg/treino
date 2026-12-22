// Aceita "32,5", "32.5" e "32". Devolve null quando não é um número válido.
export function lerNumero(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto) && texto >= 0 ? texto : null;
  const limpo = String(texto ?? '').trim().replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(limpo) ? Number(limpo) : null;
}

export function formatarNumero(numero) {
  return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false });
}
