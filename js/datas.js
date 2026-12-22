import { FUSO } from '../config.js';

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
});

// Dia no fuso de São Paulo, como "2026-12-28".
export function diaEmSaoPaulo(quando = new Date()) {
  const p = Object.fromEntries(formato.formatToParts(quando).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
