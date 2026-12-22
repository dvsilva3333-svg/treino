// Regra da meta. Só contas: não lê o banco nem mexe na tela.
//
// serie:     { tipo, repsMin, repsMax, cargaAntiga, pesoCorporal, drop }
//            tipo é 'top', 'backoff', 'restpause' ou 'normal'.
//            repsMin e repsMax são null quando a planilha diz "Falha".
// registro:  { carga, reps: [n, ...], readaptacao }
//            No rest-pause, reps tem três partes e só a primeira vale aqui.
import { faseDeReadaptacao } from './programa.js';

export const INCREMENTO_HALTER = 2;
export const INCREMENTO_PADRAO = 2.5;

const semErro = (n) => Math.round(n * 1000) / 1000;

// Vale para cargas calculadas por percentual. Cargas que você digitou não são
// arredondadas, porque são pesos que existem na sua academia.
export function arredondarCarga(carga, incremento) {
  return semErro(Math.max(1, Math.round(semErro(carga / incremento))) * incremento);
}

export function cargaDoBackoff(cargaTop, percentual, incremento) {
  return arredondarCarga(cargaTop * percentual, incremento);
}

export function cargaDoDrop(cargaFeita, reducao, incremento) {
  return arredondarCarga(cargaFeita * (1 - reducao), incremento);
}

// Devolve { carga, reps, alternativa, pedirCarga, reserva, tecnica }.
//   carga null:       série de peso corporal, ou carga ainda desconhecida
//   pedirCarga true:  a pessoa precisa confirmar ou digitar a carga
//   reps null:        sem faixa e sem histórico
//   tecnica:          'restpause', 'drop' ou null (série normal)
//
// historico: registros desta mesma série, do mais antigo ao mais novo.
export function calcularMeta({ serie, incremento, semana, config, historico = [], cargaTopHoje = null }) {
  const fase = faseDeReadaptacao(semana, config);
  const tecnica = fase?.simplificar ? null
    : serie.tipo === 'restpause' ? 'restpause'
    : serie.drop ? 'drop'
    : null;
  const base = {
    carga: null, reps: null, alternativa: null, pedirCarga: false,
    reserva: fase?.reserva ?? null, tecnica,
  };
  const ultimo = historico.at(-1) ?? null;
  // Depois da readaptação, as cargas leves não servem de referência.
  const ultimoPraValer = historico.filter((r) => !r.readaptacao).at(-1) ?? null;
  const { repsMin, repsMax } = serie;

  if (serie.pesoCorporal) {
    if (fase) return { ...base, reps: repsMax ?? ultimo?.reps[0] ?? null };
    return { ...base, reps: ultimoPraValer ? ultimoPraValer.reps[0] + 1 : ultimo?.reps[0] ?? repsMin };
  }

  if (serie.tipo === 'backoff' && cargaTopHoje) {
    const carga = cargaDoBackoff(cargaTopHoje, config.percentualBackoff, incremento);
    if (fase) return { ...base, carga, reps: repsMax };
    const mesmaCarga = ultimoPraValer?.carga === carga;
    return { ...base, carga, reps: mesmaCarga ? maisUma(ultimoPraValer.reps[0], repsMin, repsMax) : repsMin };
  }

  if (fase) {
    if (serie.cargaAntiga) {
      return { ...base, carga: arredondarCarga(serie.cargaAntiga * fase.percentual, incremento), reps: repsMax };
    }
    return { ...base, carga: ultimo?.carga ?? null, reps: repsMax, pedirCarga: !ultimo?.carga };
  }

  if (!ultimoPraValer) {
    if (serie.cargaAntiga) return { ...base, carga: serie.cargaAntiga, reps: repsMin };
    return { ...base, carga: ultimo?.carga ?? null, reps: repsMin, pedirCarga: true };
  }

  const { carga } = ultimoPraValer;
  const reps = ultimoPraValer.reps[0];
  if (repsMax === null) return { ...base, carga, reps: reps + 1 };
  // O back-off só chega aqui se o top set de hoje foi pulado. A carga dele
  // depende do top set, então não sobe por conta própria.
  if (serie.tipo === 'backoff') return { ...base, carga, reps: maisUma(reps, repsMin, repsMax) };

  const subir = { carga: semErro(carga + incremento), reps: repsMin };
  if (reps >= repsMax) return { ...base, ...subir };
  return {
    ...base, carga, reps: maisUma(reps, repsMin, repsMax),
    alternativa: reps === repsMax - 1 ? subir : null,
  };
}

function maisUma(reps, repsMin, repsMax) {
  return reps < repsMin ? repsMin : Math.min(reps + 1, repsMax);
}

export function caiu(anterior, atual) {
  if (atual.carga < anterior.carga) return atual.reps[0] <= anterior.reps[0];
  return atual.carga === anterior.carga && atual.reps[0] < anterior.reps[0];
}

// topSets: uma lista por exercício com top set daquele treino, do mais antigo ao
// mais novo. Sugere folga se algum deles caiu nos dois últimos treinos.
export function sugerirFolga(topSets) {
  return topSets.some((lista) => {
    const [a, b, c] = lista.filter((r) => !r.readaptacao).slice(-3);
    return Boolean(c) && caiu(a, b) && caiu(b, c);
  });
}
