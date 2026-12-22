import { FUSO } from '../config.js';

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
});

// Dia no fuso de São Paulo, como "2026-12-28".
export function diaEmSaoPaulo(quando = new Date()) {
  const p = Object.fromEntries(formato.formatToParts(quando).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Contas com dias do calendário. UTC evita surpresas de fuso e horário de verão.
const comoData = (dia) => new Date(`${dia}T00:00:00Z`);

export function somarDias(dia, quantos) {
  const d = comoData(dia);
  d.setUTCDate(d.getUTCDate() + quantos);
  return d.toISOString().slice(0, 10);
}

// A semana vai de segunda a domingo e é identificada pela segunda-feira.
export const segundaDaSemana = (dia) => somarDias(dia, -((comoData(dia).getUTCDay() + 6) % 7));

export const escreverDia = (dia, opcoes = { weekday: 'long', day: 'numeric', month: 'long' }) => {
  const texto = comoData(dia).toLocaleDateString('pt-BR', { ...opcoes, timeZone: 'UTC' });
  return texto[0].toUpperCase() + texto.slice(1);
};
