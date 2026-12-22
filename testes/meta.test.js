import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arredondarCarga, calcularMeta, cargaDoBackoff, cargaDoDrop, sugerirFolga,
} from '../js/regras/meta.js';
import { CONFIG_PADRAO, semanaDoPrograma, proximoTreino } from '../js/regras/programa.js';

const top = { tipo: 'top', repsMin: 6, repsMax: 8, cargaAntiga: null };
const feito = (carga, ...reps) => ({ carga, reps, readaptacao: false });
const leve = (carga, ...reps) => ({ carga, reps, readaptacao: true });
const meta = (serie, historico = [], extra = {}) =>
  calcularMeta({ serie, historico, incremento: 2, semana: 3, config: CONFIG_PADRAO, ...extra });
const resumo = ({ carga, reps }) => [carga, reps];

test('32 x 7 na faixa 6-8: 32 x 8, ou 34 x 6', () => {
  const m = meta(top, [feito(32, 7)]);
  assert.deepEqual(resumo(m), [32, 8]);
  assert.deepEqual(m.alternativa, { carga: 34, reps: 6 });
});
test('32 x 8 na faixa 6-8: 34 x 6', () => {
  const m = meta(top, [feito(32, 8)]);
  assert.deepEqual(resumo(m), [34, 6]);
  assert.equal(m.alternativa, null);
});
test('acima do máximo também sobe só um incremento', () =>
  assert.deepEqual(resumo(meta(top, [feito(32, 12)])), [34, 6]));
test('no mínimo da faixa: 1 rep a mais, sem alternativa', () => {
  const m = meta(top, [feito(32, 6)]);
  assert.deepEqual(resumo(m), [32, 7]);
  assert.equal(m.alternativa, null);
});
test('abaixo do mínimo: mesma carga, buscando o mínimo', () =>
  assert.deepEqual(resumo(meta(top, [feito(32, 3)])), [32, 6]));
test('incremento de 2,5 kg', () =>
  assert.deepEqual(resumo(meta(top, [feito(32.5, 8)], { incremento: 2.5 })), [35, 6]));
test('vale o registro mais recente', () =>
  assert.deepEqual(resumo(meta(top, [feito(40, 8), feito(32, 7)])), [32, 8]));

test('sem histórico: carga antiga; sem ela, pede a carga', () => {
  assert.deepEqual(resumo(meta({ ...top, cargaAntiga: 32 })), [32, 6]);
  const m = meta(top);
  assert.equal(m.pedirCarga, true);
  assert.equal(m.carga, null);
});

test('rest-pause usa só a primeira parte', () => {
  const rp = { tipo: 'restpause', repsMin: 10, repsMax: 12 };
  assert.deepEqual(resumo(meta(rp, [feito(20, 10, 4, 3)])), [20, 11]);
  assert.deepEqual(resumo(meta(rp, [feito(20, 12, 4, 3)])), [22, 10]);
});

test('back-off sai do top set de hoje', () => {
  assert.equal(cargaDoBackoff(40, 0.8, 2), 32);
  assert.equal(cargaDoBackoff(40, 0.8, 2.5), 32.5);
  const bo = { tipo: 'backoff', repsMin: 10, repsMax: 12 };
  assert.deepEqual(resumo(meta(bo, [feito(32, 10)], { cargaTopHoje: 40 })), [32, 11]);
  assert.deepEqual(resumo(meta(bo, [feito(32, 12)], { cargaTopHoje: 40 })), [32, 12]);
  assert.deepEqual(resumo(meta(bo, [feito(30, 12)], { cargaTopHoje: 40 })), [32, 10]);
});
test('back-off não sobe sozinho quando o top set foi pulado', () => {
  const bo = { tipo: 'backoff', repsMin: 10, repsMax: 12 };
  assert.deepEqual(resumo(meta(bo, [feito(32, 12)])), [32, 12]);
});
test('drop com 30% a menos', () => assert.equal(cargaDoDrop(40, 0.3, 2), 28));
test('arredondamento sem sobras decimais e nunca zero', () => {
  assert.equal(arredondarCarga(22.4, 2), 22);
  assert.equal(arredondarCarga(32 * 0.85, 2.5), 27.5);
  assert.equal(arredondarCarga(0.4, 2), 2);
});

test('treinos 1 a 10: percentual da carga antiga, sem progressão', () => {
  const serie = { ...top, cargaAntiga: 40 };
  for (let feitos = 0; feitos < 10; feitos++) {
    const semana = semanaDoPrograma(feitos);
    const m = meta(serie, [leve(60, 20)], { semana });
    assert.equal(m.carga, feitos < 5 ? 28 : 34);
    assert.equal(m.alternativa, null);
  }
  assert.equal(semanaDoPrograma(10), 3);
});
test('readaptação sem carga antiga: pede uma vez e depois repete', () => {
  assert.equal(meta(top, [], { semana: 1 }).pedirCarga, true);
  const m = meta(top, [leve(20, 8)], { semana: 2 });
  assert.deepEqual([m.carga, m.pedirCarga], [20, false]);
});
test('rest-pause e drop viram série normal só na semana 1', () => {
  const rp = { ...top, tipo: 'restpause' };
  const drop = { ...top, tipo: 'normal', drop: true };
  assert.deepEqual([1, 2, 3].map((semana) => meta(rp, [], { semana }).tecnica), [null, 'restpause', 'restpause']);
  assert.deepEqual([1, 2, 3].map((semana) => meta(drop, [], { semana }).tecnica), [null, 'drop', 'drop']);
  assert.deepEqual([1, 2, 3].map((semana) => meta(rp, [], { semana }).reserva), ['2 a 3', '1 a 2', null]);
});
test('semana 3 volta à carga antiga, não à leve', () => {
  assert.deepEqual(resumo(meta({ ...top, cargaAntiga: 40 }, [leve(34, 8)])), [40, 6]);
  const m = meta(top, [leve(34, 8)]);
  assert.deepEqual([m.carga, m.pedirCarga], [34, true]);
});
test('segunda vez na semana 3 já progride', () =>
  assert.deepEqual(resumo(meta({ ...top, cargaAntiga: 40 }, [leve(34, 8), feito(40, 7)])), [40, 8]));

test('peso corporal até a falha', () => {
  const s = { tipo: 'normal', repsMin: null, repsMax: null, pesoCorporal: true };
  assert.deepEqual(resumo(meta(s)), [null, null]);
  assert.deepEqual(resumo(meta(s, [leve(null, 15)], { semana: 2 })), [null, 15]);
  assert.deepEqual(resumo(meta(s, [feito(null, 15)])), [null, 16]);
  assert.equal(meta(s).pedirCarga, false);
});

test('folga só com duas quedas seguidas depois da readaptação', () => {
  assert.equal(sugerirFolga([[feito(40, 8), feito(40, 7), feito(38, 7)]]), true);
  assert.equal(sugerirFolga([[feito(40, 8), feito(40, 7), feito(40, 7)]]), false);
  assert.equal(sugerirFolga([[feito(40, 6), feito(38, 8), feito(36, 9)]]), false);
  assert.equal(sugerirFolga([[leve(40, 8), feito(40, 7), feito(38, 7)]]), false);
  assert.equal(sugerirFolga([[], [feito(40, 8)]]), false);
});

test('rodízio segue o último treino feito', () => {
  const t = [{ id: 'c', ordem: 2 }, { id: 'a', ordem: 0 }, { id: 'b', ordem: 1 }];
  assert.equal(proximoTreino(t, null).id, 'a');
  assert.equal(proximoTreino(t, 'a').id, 'b');
  assert.equal(proximoTreino(t, 'c').id, 'a');
  assert.equal(proximoTreino([], null), null);
});
