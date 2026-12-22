import { listarSeries } from './sessao.js';

const valeRecorde = (r) => !r.readaptacao && (r.tipo === 'top' || r.tipo === 'restpause' || r.chave === 'normal:1');

// sessoes em ordem; registrosDe(sessaoId) devolve os registros em ordem.
// Devolve Map: sessaoId -> [ids dos registros que foram recorde].
export function acharRecordes(sessoes, registrosDe) {
  const melhor = new Map(); // exercicioId -> { carga, reps }; reps null = carga antiga
  const recordes = new Map();
  for (const sessao of sessoes) {
    const doTreino = [];
    const antigas = new Map(listarSeries(sessao).map(({ serie }) => [serie.id, serie.cargaAntiga]));
    for (const r of registrosDe(sessao.id)) {
      if (!valeRecorde(r)) continue;
      const antiga = antigas.get(r.serieId);
      if (antiga && antiga > (melhor.get(r.exercicioId)?.carga ?? 0)) melhor.set(r.exercicioId, { carga: antiga, reps: null });

      const atual = { carga: r.carga ?? 0, reps: r.reps[0] };
      const m = melhor.get(r.exercicioId);
      if (!m) { melhor.set(r.exercicioId, atual); continue; }
      const maisCarga = atual.carga > m.carga && atual.reps >= (r.repsMin ?? 1);
      const maisReps = atual.carga === m.carga && m.reps !== null && atual.reps > m.reps;
      if (maisCarga || maisReps) doTreino.push(r.id);
      if (maisCarga || maisReps || (atual.carga === m.carga && m.reps === null)) melhor.set(r.exercicioId, atual);
    }
    if (doTreino.length) recordes.set(sessao.id, doTreino);
  }
  return recordes;
}
