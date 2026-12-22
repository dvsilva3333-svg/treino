// Curva de níveis. PROPOSTA: ainda precisa da aprovação da simulação.
export const XP = { treino: 100, metaDaSemana: 150, recorde: 40, maxRecordesPorTreino: 3 };

// XP total para chegar a um nível. Cresce mais devagar que o quadrado: sobe
// rápido no começo e não trava depois de anos.
export const xpDoNivel = (nivel) => Math.round((100 * (nivel - 1) ** 1.85) / 10) * 10;

export function nivelDoXp(xp) {
  let nivel = 1;
  while (xpDoNivel(nivel + 1) <= xp) nivel++;
  return nivel;
}

export const TITULOS = [
  [1, 'Primeiros passos'], [5, 'Ritmo'], [10, 'Constância'], [15, 'Disciplina'],
  [20, 'Força'], [30, 'Ferro'], [40, 'Aço'], [50, 'Titânio'], [65, 'Lenda'],
];
export const tituloDoNivel = (nivel) => TITULOS.findLast(([n]) => nivel >= n)[1];
