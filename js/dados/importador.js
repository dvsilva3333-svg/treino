// Transforma as abas lidas em treinos, datas e registros. Não grava nada: o
// resultado alimenta a prévia, com a lista do que não foi entendido.
import { lerNumero } from '../numeros.js';
import { INCREMENTO_HALTER, INCREMENTO_PADRAO } from '../regras/meta.js';
import { CONFIG_PADRAO } from '../regras/programa.js';

export const simplificar = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim();

// "A Push" e "Treino A" dão a letra A, que define a cor.
export const letraDoNome = (nome) => nome.match(/^(?:Treino )?([A-Z])(?:\s|$)/)?.[1] ?? null;

// Abas de ajuda do modelo, que não são treinos.
const AJUDA = /^(como preencher|exemplo)/;

export function interpretarPlanilha(abas) {
  const avisos = [];
  const avisar = (onde, texto) => avisos.push({ onde, texto });
  const folhas = abas.map(criarFolha);

  const folhaPlano = folhas.find((f) => simplificar(f.nome) === 'plano');
  const plano = folhaPlano ? lerPlano(folhaPlano, avisar) : { config: structuredClone(CONFIG_PADRAO), datas: [] };
  if (!folhaPlano) avisar('Plano', 'Aba não encontrada. O programa vai começar com duas semanas leves.');

  const treinos = [];
  let regras = [];
  for (const folha of folhas) {
    if (folha === folhaPlano || AJUDA.test(simplificar(folha.nome))) continue;
    const cabecalho = folha.acharLinha(['exercicio', 'serie', 'reps']);
    if (cabecalho) {
      // O modelo traz abas a mais: as que ficaram em branco não viram treino.
      const treino = lerTreino(folha, cabecalho, treinos.length, plano, avisar);
      if (treino.exercicios.length) treinos.push(treino);
    }
    else if (folha.acharLinha(['tema', 'regra'])) regras = lerRegras(folha);
    else avisar(folha.nome, 'Aba ignorada: não parece um treino.');
  }
  if (!treinos.length) avisar('Planilha', 'Nenhum treino encontrado.');
  for (const nome of new Set(plano.datas.map((d) => d.treino))) {
    if (!treinos.some((t) => simplificar(t.nome) === simplificar(nome))) {
      avisar('Plano', `O treino "${nome}" não tem uma aba com o mesmo nome.`);
    }
  }
  return { ...plano, treinos, regras, avisos };
}

function criarFolha({ nome, celulas, desvio }) {
  const linhas = new Map();
  for (const [ref, celula] of celulas) {
    const [, coluna, linha] = ref.match(/^([A-Z]+)(\d+)$/);
    if (!linhas.has(+linha)) linhas.set(+linha, new Map());
    linhas.get(+linha).set(coluna, celula);
  }
  const numeros = [...linhas.keys()].sort((a, b) => a - b);
  return {
    nome, linhas, numeros, desvio,
    celula: (coluna, linha) => linhas.get(linha)?.get(coluna) ?? { valor: null, formula: null },
    // Procura a linha que tem todos os cabeçalhos e devolve onde está cada um.
    acharLinha(nomes) {
      for (const linha of numeros) {
        const colunas = new Map([...linhas.get(linha)].map(([c, { valor }]) => [simplificar(valor), c]));
        if (nomes.every((n) => colunas.has(n))) {
          return { linha, coluna: (inicio) => [...colunas].find(([n]) => n.startsWith(inicio))?.[1] ?? null };
        }
      }
      return null;
    },
  };
}

function lerPlano(folha, avisar) {
  const config = structuredClone(CONFIG_PADRAO);
  const valorAoLado = (rotulo, linhaPadrao) => {
    const linha = folha.numeros.find((n) => simplificar(folha.celula('A', n).valor).startsWith(rotulo)) ?? linhaPadrao;
    return folha.celula('B', linha).valor;
  };
  const percentual = (rotulo, linhaPadrao, padrao) => {
    let n = lerNumero(String(valorAoLado(rotulo, linhaPadrao) ?? '').replace('%', ''));
    if (n > 1.5) n /= 100;
    if (n > 0) return n;
    avisar('Plano', `Não entendi o percentual de "${rotulo}". Usei ${Math.round(padrao * 100)}%.`);
    return padrao;
  };
  const pergunta = folha.numeros.find((n) => simplificar(folha.celula('A', n).valor).startsWith('semanas leves'));
  if (pergunta && !/^(sim|s)$/.test(simplificar(folha.celula('B', pergunta).valor))) config.readaptacao = [];
  else {
    config.readaptacao[0].percentual = percentual('carga na semana 1', 4, config.readaptacao[0].percentual);
    config.readaptacao[1].percentual = percentual('carga na semana 2', 5, config.readaptacao[1].percentual);
  }
  config.percentualBackoff = percentual('back-off', 6, config.percentualBackoff);

  const datas = [];
  const cabecalho = folha.acharLinha(['data', 'treino']);
  if (!cabecalho) return { config, datas }; // as datas são opcionais
  const primeira = valorAoLado('primeiro treino', 3);
  const c = (nome) => cabecalho.coluna(nome);
  const ler = (nome, linha) => (c(nome) ? folha.celula(c(nome), linha).valor : null);
  for (const linha of folha.numeros.filter((n) => n > cabecalho.linha)) {
    const treino = ler('treino', linha);
    if (!treino) continue;
    const { valor, formula } = folha.celula(c('data'), linha);
    // Sem valor calculado, refaz a conta "=$B$3+7".
    const soma = formula?.match(/^\$?B\$?3(?:\s*\+\s*(\d+))?$/);
    const dia = lerDia(valor ?? (soma && typeof primeira === 'number' ? primeira + Number(soma[1] ?? 0) : null), folha.desvio);
    if (!dia) { avisar(`Plano, linha ${linha}`, 'Não entendi a data.'); continue; }
    datas.push({
      linha, dia, treino: String(treino), feito: ler('feito', linha) === true,
      comoTreinar: ler('como treinar', linha), aviso: ler('aviso', linha) || feriado(dia),
    });
  }
  return { config, datas };
}

const feriado = (dia) => (/-(12-25|01-01)$/.test(dia) ? 'Feriado: se a academia fechar, faça no dia seguinte' : null);

// Aceita o número de série do Excel, dd/mm/aaaa e aaaa-mm-dd.
function lerDia(valor, desvio) {
  if (typeof valor === 'number') {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(valor + desvio) * 86400000).toISOString().slice(0, 10);
  }
  const br = String(valor ?? '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  return String(valor ?? '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}

function lerTreino(folha, cabecalho, ordem, plano, avisar) {
  const col = Object.fromEntries(['exercicio', 'serie', 'reps', 'carga antiga', 'semana 1', 'semana 2', 'como fazer']
    .map((n) => [n, cabecalho.coluna(n)]));
  col['carga antiga'] ??= cabecalho.coluna('carga');
  const ler = (nome, linha) => (col[nome] ? folha.celula(col[nome], linha) : { valor: null, formula: null });
  const treino = {
    nome: folha.nome, letra: letraDoNome(folha.nome) ?? String.fromCharCode(65 + ordem),
    ordem, exercicios: [], registros: [],
  };
  const colunasDeData = acharDatas(folha, cabecalho.linha, plano.datas, avisar);

  let nomeAnterior = null;
  for (const linha of folha.numeros.filter((n) => n > cabecalho.linha)) {
    const onde = `${folha.nome}, linha ${linha}`;
    // Nome só na primeira linha: as de baixo continuam o mesmo exercício.
    const nome = ler('exercicio', linha).valor ?? treino.exercicios.at(-1)?.nome;
    const textoSerie = ler('serie', linha).valor;
    if (!ler('exercicio', linha).valor && !textoSerie) continue;
    if (!nome) { avisar(onde, 'Série sem nome de exercício.'); continue; }

    if (simplificar(nome) !== nomeAnterior) {
      nomeAnterior = simplificar(nome);
      treino.exercicios.push({ nome: String(nome), ...sugerirAjustes(nome), series: [] });
    }
    const exercicio = treino.exercicios.at(-1);
    const { quantidade = 1, ...tipo } = lerTipo(textoSerie) ?? {};
    if (!tipo.tipo) avisar(onde, `Tipo de série "${textoSerie ?? ''}" desconhecido. Tratei como série normal.`);
    const serie = {
      tipo: 'normal', drop: false, ...tipo, ...lerFaixa(ler('reps', linha).valor, onde, avisar),
      ...lerCargaAntiga(ler('carga antiga', linha).valor, onde, avisar),
      comoFazer: ler('como fazer', linha).valor,
    };
    if (!serie.cargaAntiga && !serie.pesoCorporal) serie.cargaAntiga = recalcular(serie, exercicio.series, plano.config);
    // "3 séries" em uma linha viram três séries iguais.
    for (let i = 0; i < quantidade; i++) {
      // Identifica a série no histórico mesmo se o treino for editado depois.
      const chave = `${serie.tipo}:${exercicio.series.filter((s) => s.tipo === serie.tipo).length + 1}`;
      exercicio.series.push({ ...serie, chave });
    }

    for (const semana of ['semana 1', 'semana 2']) {
      const { valor, formula } = ler(semana, linha);
      if (valor !== null && !formula) avisar(onde, `Você digitou ${valor} em "${semana}". O app usa o percentual da carga antiga.`);
    }
    for (const { dia, kg, reps } of colunasDeData) {
      const registro = lerRegistro(folha.celula(kg, linha).valor, reps && folha.celula(reps, linha).valor, serie, `${onde}, ${dia.slice(8)}/${dia.slice(5, 7)}`, avisar);
      if (registro && quantidade > 1) avisar(onde, 'Para trazer treinos já feitos, use uma linha por série.');
      else if (registro) treino.registros.push({ dia, exercicio: treino.exercicios.length - 1, serie: exercicio.series.length - 1, ...registro });
    }
  }
  return treino;
}

function lerTipo(texto) {
  const t = simplificar(texto);
  if (/^top ?-?set/.test(t)) return { tipo: 'top' };
  if (/^back ?-?off/.test(t)) return { tipo: 'backoff' };
  if (/^rest ?-?pause/.test(t)) return { tipo: 'restpause' };
  if (/^(serie com )?drop(-?set)?$/.test(t)) return { tipo: 'normal', drop: true };
  const varias = t.match(/^(\d{1,2}) ?(?:series?|x)$/);
  if (varias && +varias[1] >= 1 && +varias[1] <= 20) return { tipo: 'normal', quantidade: +varias[1] };
  if (/^(serie )?\d+( ?\+ ?drop(-?set)?)?$/.test(t)) return { tipo: 'normal', drop: t.includes('drop') };
  return null;
}

function lerFaixa(valor, onde, avisar) {
  const t = simplificar(valor);
  const faixa = t.match(/^(\d+)\s*(?:-|–|a)\s*(\d+)$/);
  if (faixa && +faixa[1] <= +faixa[2]) return { repsMin: +faixa[1], repsMax: +faixa[2] };
  // O Excel troca "8-12" por 8 de dezembro, que é guardado como um número grande.
  if (typeof valor === 'number' && valor > 1000) {
    avisar(onde, 'As reps viraram uma data. Escreva “8 a 12” em vez de “8-12”. Deixei sem faixa.');
    return { repsMin: null, repsMax: null };
  }
  if (/^[1-9]\d*$/.test(t)) return { repsMin: +t, repsMax: +t };
  if (t !== 'falha') avisar(onde, `Faixa de reps "${valor ?? ''}" não entendida. Deixei sem faixa.`);
  return { repsMin: null, repsMax: null };
}

function lerCargaAntiga(valor, onde, avisar) {
  if (valor === null) return { cargaAntiga: null, pesoCorporal: false };
  if (simplificar(valor) === 'peso corporal') return { cargaAntiga: null, pesoCorporal: true };
  const n = lerNumero(String(valor).replace(/\s*kg$/i, ''));
  if (n === null) avisar(onde, `Carga antiga "${valor}" não entendida. O app vai pedir a carga.`);
  return { cargaAntiga: n || null, pesoCorporal: false };
}

// As mesmas contas da planilha, para quando o valor calculado não veio.
function recalcular(serie, anteriores, config) {
  if (serie.tipo === 'backoff') {
    const top = anteriores.findLast((s) => s.tipo === 'top');
    return top?.cargaAntiga ? Math.round(top.cargaAntiga * config.percentualBackoff * 100) / 100 : null;
  }
  return serie.tipo === 'normal' ? anteriores.find((s) => s.tipo === 'normal')?.cargaAntiga ?? null : null;
}

function acharDatas(folha, linha, datas, avisar) {
  const achadas = new Map();
  for (const [coluna, { valor, formula }] of folha.linhas.get(linha)) {
    let texto = valor;
    const f = formula?.match(/^TEXT\('?Plano'?!\$?A\$?(\d+),"dd\/mm"\)&" (kg|reps)"$/i);
    if (texto === null && f) {
      const d = datas.find((x) => x.linha === Number(f[1]));
      if (d) texto = `${d.dia.slice(8)}/${d.dia.slice(5, 7)} ${f[2]}`;
    }
    const m = simplificar(texto).match(/^(\d{1,2})\/(\d{1,2}) (kg|reps)$/);
    if (!m) continue;
    const diaMes = `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const mesmoDia = datas.filter((d) => d.dia.endsWith(diaMes));
    const data = mesmoDia.find((d) => simplificar(d.treino) === simplificar(folha.nome)) ?? mesmoDia[0];
    if (!data) {
      const usada = [...folha.linhas].some(([n, l]) => n > linha && l.get(coluna)?.valor != null);
      if (usada) avisar(`${folha.nome}, coluna ${coluna}`, `A data ${m[1]}/${m[2]} não está na aba Plano. Não trouxe os registros.`);
      continue;
    }
    achadas.set(data.dia, { ...achadas.get(data.dia), dia: data.dia, [m[3]]: coluna });
  }
  return [...achadas.values()];
}

// "7", "10+4+3" no rest-pause e "10+6" na série com drop.
function lerRegistro(kg, textoReps, serie, onde, avisar) {
  if (kg === null && (textoReps ?? null) === null) return null;
  const partes = String(textoReps ?? '').split('+').map((p) => lerNumero(p));
  if (partes.some((p) => !Number.isInteger(p) || p === 0) || partes.length > 3) {
    avisar(onde, textoReps ? `Reps "${textoReps}" não entendidas.` : 'Tem carga, mas não tem reps.');
    return null;
  }
  const semCarga = kg === null || simplificar(kg) === 'peso corporal';
  const carga = semCarga ? null : lerNumero(String(kg).replace(/\s*kg$/i, ''));
  if (carga === null && !(semCarga && serie.pesoCorporal)) {
    avisar(onde, semCarga ? 'Tem reps, mas não tem carga.' : `Carga "${kg}" não entendida.`);
    return null;
  }
  if (serie.tipo === 'restpause') return { carga, reps: partes, repsDrop: null };
  if (partes.length > (serie.drop ? 2 : 1)) {
    avisar(onde, `Reps "${textoReps}" têm partes demais para este tipo de série.`);
    return null;
  }
  return { carga, reps: [partes[0]], repsDrop: partes[1] ?? null };
}

function lerRegras(folha) {
  const { linha, coluna } = folha.acharLinha(['tema', 'regra']);
  return folha.numeros.filter((n) => n > linha)
    .map((n) => ({ tema: folha.celula(coluna('tema'), n).valor, regra: folha.celula(coluna('regra'), n).valor }))
    .filter((r) => r.tema && r.regra);
}

const COMPOSTOS = /supino|agachamento|leg ?press|hack|stiff|terra|remada|puxada|barra fixa|desenvolvimento|paralela|mergulho|afundo|passada|bulgaro|elevacao pelvica|hip thrust|flexao de braco/;

export function sugerirAjustes(nome) {
  const n = simplificar(nome);
  return {
    composto: COMPOSTOS.test(n) && !/panturrilha/.test(n),
    incremento: /halter/.test(n) ? INCREMENTO_HALTER : INCREMENTO_PADRAO,
  };
}
