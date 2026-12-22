// A semana conta pelos treinos feitos, não pelo calendário.
export const TREINOS_POR_SEMANA_DO_PROGRAMA = 5;

export const CONFIG_PADRAO = {
  // Uma entrada por semana de readaptação. Programa montado à mão usa [].
  readaptacao: [
    { percentual: 0.7, reserva: '2 a 3', simplificar: true },
    { percentual: 0.85, reserva: '1 a 2', simplificar: false },
  ],
  percentualBackoff: 0.8,
  reducaoDrop: 0.3,
};

export function semanaDoPrograma(treinosFeitos) {
  return Math.floor(treinosFeitos / TREINOS_POR_SEMANA_DO_PROGRAMA) + 1;
}

// null quando a readaptação já acabou.
export function faseDeReadaptacao(semana, config) {
  return config.readaptacao[semana - 1] ?? null;
}

// O próximo do rodízio é o que vem depois do último treino feito.
export function proximoTreino(treinos, ultimoTreinoId) {
  if (!treinos.length) return null;
  const ordenados = [...treinos].sort((a, b) => a.ordem - b.ordem);
  const i = ordenados.findIndex((t) => t.id === ultimoTreinoId);
  return ordenados[(i + 1) % ordenados.length];
}
