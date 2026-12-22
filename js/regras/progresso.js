// XP, nível e sequência. Tudo sai do histórico: corrigir uma série recalcula.
import { segundaDaSemana, somarDias } from '../datas.js';
import { XP, nivelDoXp, tituloDoNivel, xpDoNivel } from './niveis.js';
import { acharRecordes } from './recordes.js';
import { contaComoFeito } from './sessao.js';

export const META_PADRAO = 5;

export const ordenarSessoes = (sessoes) => [...sessoes].sort((a, b) =>
  a.dia.localeCompare(b.dia) || (a.inicio ?? '').localeCompare(b.inicio ?? '') || a.numero - b.numero);

// metas: [{ aPartirDe: segunda-feira, meta }]
export function metaDaSemana(metas, segunda) {
  return [...metas].sort((a, b) => a.aPartirDe.localeCompare(b.aPartirDe))
    .findLast((m) => m.aPartirDe <= segunda)?.meta ?? META_PADRAO;
}

// Vale da semana seguinte em diante. Antes do primeiro treino, vale já.
export function mudarMeta(metas, meta, hoje, jaTreinou) {
  if (!jaTreinou) return [{ aPartirDe: '0000-01-01', meta }];
  const aPartirDe = somarDias(segundaDaSemana(hoje), 7);
  return [...metas.filter((m) => m.aPartirDe < aPartirDe), { aPartirDe, meta }];
}

export function calcularProgresso({ sessoes, registrosDe, metas = [], hoje }) {
  const todas = ordenarSessoes(sessoes);
  const feitas = todas.filter((s) => contaComoFeito(s, registrosDe(s.id).length));
  const recordes = acharRecordes(todas, registrosDe);
  const xpPorSessao = new Map();
  const diasPorSemana = new Map();
  let xp = 0;

  const diasComXp = new Set();
  for (const s of feitas) {
    if (diasComXp.has(s.dia)) { xpPorSessao.set(s.id, { treino: 0, recordes: 0, meta: 0 }); continue; }
    diasComXp.add(s.dia);
    const segunda = segundaDaSemana(s.dia);
    const dias = (diasPorSemana.get(segunda) ?? 0) + 1;
    diasPorSemana.set(segunda, dias);
    const ganho = {
      treino: XP.treino,
      recordes: Math.min(recordes.get(s.id)?.length ?? 0, XP.maxRecordesPorTreino) * XP.recorde,
      meta: dias === metaDaSemana(metas, segunda) ? XP.metaDaSemana : 0,
    };
    xpPorSessao.set(s.id, ganho);
    xp += ganho.treino + ganho.recordes + ganho.meta;
  }

  const nivel = nivelDoXp(xp);
  const [de, ate] = [xpDoNivel(nivel), xpDoNivel(nivel + 1)];
  const estaSemana = segundaDaSemana(hoje);
  return {
    xp, nivel, titulo: tituloDoNivel(nivel), falta: ate - xp, fracao: (xp - de) / (ate - de),
    feitas, recordes, xpPorSessao,
    semana: {
      feitos: diasPorSemana.get(estaSemana) ?? 0, meta: metaDaSemana(metas, estaSemana),
      letras: letrasDaSemana(feitas, estaSemana),
    },
    ...calcularSequencia(feitas[0]?.dia, diasPorSemana, metas, estaSemana),
  };
}

function letrasDaSemana(feitas, segunda) {
  const porDia = new Map();
  for (const s of feitas) if (segundaDaSemana(s.dia) === segunda && !porDia.has(s.dia)) porDia.set(s.dia, s.letra);
  return [...porDia.values()];
}

function calcularSequencia(primeiroDia, diasPorSemana, metas, estaSemana) {
  let sequencia = 0;
  let protegidas = [];
  if (!primeiroDia) return { sequencia, protegidas };
  const primeira = segundaDaSemana(primeiroDia);
  const mesesUsados = new Set();
  for (let semana = primeira; semana <= estaSemana; semana = somarDias(semana, 7)) {
    if ((diasPorSemana.get(semana) ?? 0) >= metaDaSemana(metas, semana)) { sequencia++; continue; }
    if (semana === estaSemana) continue; // ainda dá tempo
    if (semana === primeira && primeiroDia !== primeira) continue; // começou no meio da semana
    const mes = semana.slice(0, 7);
    if (sequencia > 0 && !mesesUsados.has(mes)) { mesesUsados.add(mes); protegidas.push(semana); continue; }
    sequencia = 0;
  }
  return { sequencia, protegidas };
}
