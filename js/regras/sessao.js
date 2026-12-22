// Um treino em andamento: qual é a série da vez, pular, trocar a ordem, descanso.
import { faseDeReadaptacao, semanaDoPrograma } from './programa.js';

export const PARTES_REST_PAUSE = 3;
export const DESCANSO_ENTRE_PARTES = 15;
export const DESCANSO_PADRAO = { composto: 180, isolado: 90 };
export const DESCANSO_MAXIMO = 240;

// Copia o plano do dia: editar o treino depois não muda esta sessão.
export function criarSessao({ id, treino, programa, numero, dia, inicio = null, estado = 'andamento', origem = 'app' }) {
  const semana = semanaDoPrograma(numero - 1);
  const exercicios = structuredClone(treino.exercicios);
  exercicios.forEach((e, i) => e.series.forEach((s) => { s.id = `${i}:${s.chave}`; }));
  return {
    id, programaId: programa.id, treinoId: treino.id, treinoNome: treino.nome, letra: treino.letra,
    dia, inicio, fim: null, estado, numero, semana,
    readaptacao: faseDeReadaptacao(semana, programa.config) !== null, exercicios, origem,
    // Enquanto o treino acontece:
    descanso: null, // { fim: milissegundos, total: segundos, entrePartes }
    parcial: null, // { serieId, carga, reps: [10, 4] } no rest-pause; { serieId, registroId, drop: true } no drop
  };
}

export const listarSeries = (sessao) =>
  sessao.exercicios.flatMap((exercicio) => exercicio.series.map((serie) => ({ exercicio, serie })));

export function serieDaVez(sessao, registros) {
  const feitas = new Set(registros.map((r) => r.serieId));
  return listarSeries(sessao).find(({ serie }) => !serie.pulada && !feitas.has(serie.id)) ?? null;
}

// Traz um exercício para agora, na frente dos que ainda faltam.
export function fazerAgora(sessao, registros, indice) {
  const feitas = new Set(registros.map((r) => r.serieId));
  const exercicios = structuredClone(sessao.exercicios);
  const [escolhido] = exercicios.splice(indice, 1);
  escolhido.series.forEach((s) => { delete s.pulada; });
  const antes = exercicios.findIndex((e) => e.series.some((s) => !s.pulada && !feitas.has(s.id)));
  exercicios.splice(antes === -1 ? exercicios.length : antes, 0, escolhido);
  return { ...sessao, exercicios };
}

export function pularSeries(sessao, ids) {
  const exercicios = structuredClone(sessao.exercicios);
  exercicios.forEach((e) => e.series.forEach((s) => { if (ids.includes(s.id)) s.pulada = true; }));
  return { ...sessao, exercicios };
}

// Vale como treino feito com pelo menos metade das séries. Um treino marcado
// como feito na planilha vale mesmo sem registros.
export function contaComoFeito(sessao, quantasFeitas) {
  if (sessao.estado !== 'concluida') return false;
  return sessao.origem === 'planilha' || quantasFeitas * 2 >= listarSeries(sessao).length;
}

export const descansoDoExercicio = (exercicio, padrao = DESCANSO_PADRAO) =>
  exercicio.descanso ?? (exercicio.composto ? padrao.composto : padrao.isolado);

// O tempo sai do horário de término: continua certo depois de sair do app.
export const segundosRestantes = (descanso, agora) => Math.max(0, Math.ceil((descanso.fim - agora) / 1000));

// Mantém 'top:1', 'normal:2'... corretos depois de editar as séries.
export function numerarSeries(series) {
  const contagem = {};
  return series.map((s) => {
    contagem[s.tipo] = (contagem[s.tipo] ?? 0) + 1;
    return { ...s, chave: `${s.tipo}:${contagem[s.tipo]}` };
  });
}
