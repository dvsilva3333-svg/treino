// Backup em JSON e histórico em CSV. Só monta e confere os textos.
import { formatarNumero } from '../numeros.js';
import { MIGRACOES } from './banco.js';

const TABELAS = ['programas', 'treinos', 'exercicios', 'sessoes', 'registros', 'ajustes'];

export const criarBackup = (tabelas, agora = new Date().toISOString()) =>
  JSON.stringify({ app: 'treino', versao: MIGRACOES.length, exportadoEm: agora, tabelas });

// Confere tudo ANTES de tocar nos dados do aparelho.
export function lerBackup(texto) {
  let b;
  try { b = JSON.parse(texto); } catch { throw new Error('Este arquivo não é um backup do app.'); }
  if (b?.app !== 'treino' || !b.tabelas) throw new Error('Este arquivo não é um backup do app.');
  if (b.versao > MIGRACOES.length) throw new Error('Este backup é de uma versão mais nova. Atualize o app antes.');
  const tabelas = {};
  for (const t of TABELAS) {
    const lista = b.tabelas[t] ?? [];
    const chave = t === 'ajustes' ? 'chave' : 'id';
    if (!Array.isArray(lista) || !lista.every((x) => typeof x?.[chave] === 'string')) throw new Error('Este backup está danificado.');
    tabelas[t] = lista;
  }
  const sessoes = new Set(tabelas.sessoes.map((s) => s.id));
  const ok = tabelas.registros.every((r) => sessoes.has(r.sessaoId) && Array.isArray(r.reps))
    && tabelas.sessoes.every((s) => Array.isArray(s.exercicios) && /^\d{4}-\d\d-\d\d$/.test(s.dia))
    && tabelas.treinos.every((t) => Array.isArray(t.exercicios));
  if (!ok) throw new Error('Este backup está danificado.');
  return { exportadoEm: b.exportadoEm, tabelas };
}

// Ponto e vírgula e vírgula decimal: abre certo no Excel e no Numbers em português.
export function criarCsv(sessoes, registrosDe) {
  const linhas = [['Data', 'Treino', 'Semana do programa', 'Exercício', 'Série', 'Carga (kg)', 'Reps', 'Reps extras do rest-pause', 'Carga do drop (kg)', 'Reps do drop']];
  const n = (x) => (x === null || x === undefined ? '' : formatarNumero(x));
  for (const s of sessoes) {
    const series = new Map(s.exercicios.flatMap((e) => e.series.map((x) => [x.id, { e, x }])));
    for (const r of registrosDe(s.id)) {
      const { e, x } = series.get(r.serieId);
      const nome = { top: 'Top set', backoff: 'Back-off', restpause: 'Rest-pause' }[x.tipo] ?? `Série ${x.chave.split(':')[1]}`;
      linhas.push([s.dia, s.treinoNome, s.semana, e.nome, nome, r.pesoCorporal ? 'Peso corporal' : n(r.carga), r.reps[0], r.reps.slice(1).join(' + '), n(r.drop?.carga), n(r.drop?.reps)]);
    }
  }
  // Um nome que começa com "=" seria executado como fórmula pelo Excel.
  const celula = (v) => { const t = String(v).replace(/^[=+\-@]/, "'$&"); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return `\ufeff${linhas.map((l) => l.map(celula).join(';')).join('\r\n')}\r\n`;
}
