import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularProgresso, mudarMeta, metaDaSemana } from '../js/regras/progresso.js';
import { acharRecordes } from '../js/regras/recordes.js';
import { criarSessao, contaComoFeito, fazerAgora, pularSeries, segundosRestantes, serieDaVez } from '../js/regras/sessao.js';
import { CONFIG_PADRAO } from '../js/regras/programa.js';
import { segundaDaSemana, somarDias } from '../js/datas.js';
import { nivelDoXp, xpDoNivel } from '../js/regras/niveis.js';

const programa = { id: 'p', config: CONFIG_PADRAO };
const serie = (chave, extra = {}) => ({ chave, tipo: chave.split(':')[0], repsMin: 6, repsMax: 8, cargaAntiga: null, ...extra });
const treinoCom = (...exercicios) => ({ id: 't', nome: 'A', letra: 'A', exercicios: exercicios.map(([exercicioId, ...series]) => ({ exercicioId, nome: exercicioId, series })) });
const simples = treinoCom(['sup', serie('top:1')]);

// Cada item: [dia, carga, reps]. A partir do treino 11 por padrão (semana 3).
function historia(itens, { treino = simples, primeiro = 11 } = {}) {
  const registros = {};
  const sessoes = itens.map(([dia, carga, reps], i) => {
    const s = criarSessao({ id: `s${i}`, treino, programa, numero: primeiro + i, dia, estado: 'concluida' });
    const base = treino.exercicios[0].series[0];
    registros[s.id] = carga === undefined ? [{ id: `r${i}`, serieId: '0:top:1', exercicioId: 'x', tipo: 'backoff', chave: 'backoff:1', reps: [1] }]
      : [{ id: `r${i}`, serieId: `0:${base.chave}`, exercicioId: 'sup', tipo: base.tipo, chave: base.chave, repsMin: 6, carga, reps: [reps], readaptacao: s.readaptacao }];
    return s;
  });
  return { sessoes, registrosDe: (id) => registros[id] ?? [] };
}
const recordes = (itens, opcoes) => {
  const h = historia(itens, opcoes);
  return [...acharRecordes(h.sessoes, h.registrosDe).keys()].map((s) => Number(s.slice(1)));
};
const dia = (n) => somarDias('2027-01-04', n); // uma segunda-feira

test('recorde: mais carga no mínimo da faixa, ou mais reps com a carga recorde', () => {
  assert.deepEqual(recordes([[dia(0), 32, 7], [dia(1), 32, 8], [dia(2), 34, 6], [dia(3), 36, 5], [dia(4), 34, 6], [dia(5), 32, 12]]), [1, 2]);
});
test('a primeira vez não é recorde', () => assert.deepEqual(recordes([[dia(0), 50, 8]]), []));
test('a carga antiga serve de referência', () => {
  const treino = treinoCom(['sup', serie('top:1', { cargaAntiga: 40 })]);
  assert.deepEqual(recordes([[dia(0), 40, 8], [dia(1), 40, 9], [dia(2), 42, 6]], { treino }), [1, 2]);
  assert.deepEqual(recordes([[dia(0), 42, 6]], { treino }), [0]);
  assert.deepEqual(recordes([[dia(0), 38, 8]], { treino }), []);
});
test('treinos 1 a 10 não geram recorde nem servem de referência', () => {
  const itens = Array.from({ length: 12 }, (_, i) => [dia(i), 20 + i, 8]);
  assert.deepEqual(recordes(itens, { primeiro: 1 }), [11]);
});
test('back-off e série 2 não contam', () => {
  for (const chave of ['backoff:1', 'normal:2']) {
    assert.deepEqual(recordes([[dia(0), 20, 8], [dia(1), 30, 8]], { treino: treinoCom(['sup', serie(chave)]) }), []);
  }
  assert.deepEqual(recordes([[dia(0), 20, 8], [dia(1), 30, 8]], { treino: treinoCom(['sup', serie('normal:1')]) }), [1]);
});
test('peso corporal: mais reps é recorde', () => {
  const treino = treinoCom(['sup', serie('normal:1', { pesoCorporal: true })]);
  assert.deepEqual(recordes([[dia(0), null, 15], [dia(1), null, 15], [dia(2), null, 16]], { treino }), [2]);
});

const progresso = (itens, metas, hoje) => calcularProgresso({ ...historia(itens), metas, hoje });
const meta = (n) => [{ aPartirDe: '0000-01-01', meta: n }];

test('XP: treino, recorde e meta, com um treino por dia', () => {
  const p = progresso([[dia(0), 30, 8], [dia(0), 60, 8], [dia(1), 70, 8], [dia(2)]], meta(3), dia(2));
  // 3 dias x 100, 1 recorde x 40, meta 150. O segundo treino do dia não dá XP.
  assert.equal(p.xp, 490);
  assert.deepEqual([p.semana.feitos, p.semana.meta, p.sequencia], [3, 3, 1]);
});
test('passar da meta não dá XP extra de meta', () =>
  assert.equal(progresso([0, 1, 2, 3].map((i) => [dia(i)]), meta(3), dia(3)).xp, 550));
test('no máximo 3 recordes por treino', () => {
  const treino = treinoCom(...['a', 'b', 'c', 'd'].map((e) => [e, serie('top:1')]));
  const sessoes = [0, 1].map((i) => criarSessao({ id: `s${i}`, treino, programa, numero: 11 + i, dia: dia(i), estado: 'concluida' }));
  const registrosDe = (id) => ['a', 'b', 'c', 'd'].map((e, i) => ({ id: id + e, serieId: `${i}:top:1`, exercicioId: e, tipo: 'top', chave: 'top:1', repsMin: 6, carga: id === 's0' ? 30 : 40, reps: [8] }));
  assert.equal(calcularProgresso({ sessoes, registrosDe, metas: meta(5), hoje: dia(1) }).xp, 320);
});

const semanas = (...quantos) => quantos.flatMap((n, s) => Array.from({ length: n }, (_, i) => [dia(s * 7 + i)]));
test('sequência semanal com uma proteção por mês', () => {
  // Segundas: 4, 11, 18, 25 de janeiro.
  assert.equal(progresso(semanas(3, 3), meta(3), dia(13)).sequencia, 2);
  const p = progresso(semanas(3, 1, 3), meta(3), dia(20));
  assert.deepEqual([p.sequencia, p.protegidas], [2, [dia(7)]]);
  assert.equal(p.xp, 7 * 100 + 2 * 150);
  assert.equal(progresso(semanas(3, 1, 0, 3), meta(3), dia(27)).sequencia, 1);
  assert.equal(progresso(semanas(3, 3, 1), meta(3), dia(16)).sequencia, 2, 'a semana atual não quebra');
});
test('a primeira semana, se começou no meio, não quebra nem gasta proteção', () => {
  const p = progresso([[dia(3)], [dia(7)], [dia(8)], [dia(9)]], meta(3), dia(14));
  assert.deepEqual([p.sequencia, p.protegidas], [1, []]);
});
test('mudar a meta vale da semana seguinte e não altera as anteriores', () => {
  const m = mudarMeta(meta(5), 3, dia(2), true);
  assert.deepEqual([metaDaSemana(m, dia(-7)), metaDaSemana(m, dia(0)), metaDaSemana(m, dia(7))], [5, 5, 3]);
  assert.equal(metaDaSemana(mudarMeta(m, 4, dia(2), true), dia(7)), 4);
  assert.equal(metaDaSemana(mudarMeta([], 3, dia(2), false), dia(0)), 3);
});
test('semana de segunda a domingo', () => {
  assert.equal(segundaDaSemana('2027-01-03'), '2026-12-28');
  assert.equal(segundaDaSemana('2027-01-04'), '2027-01-04');
});
test('nível nunca diminui com mais XP', () => {
  for (let n = 1; n < 100; n++) {
    assert.equal(nivelDoXp(xpDoNivel(n)), n);
    assert.ok(xpDoNivel(n + 1) > xpDoNivel(n));
  }
});

const longo = treinoCom(['a', serie('top:1'), serie('backoff:1')], ['b', serie('normal:1')], ['c', serie('normal:1')]);
const nova = () => criarSessao({ id: 's', treino: longo, programa, numero: 1, dia: dia(0) });
test('série da vez, pular e trocar a ordem', () => {
  let s = nova();
  const feita = [{ serieId: '0:top:1' }];
  assert.equal(serieDaVez(s, []).serie.id, '0:top:1');
  assert.equal(serieDaVez(s, feita).serie.id, '0:backoff:1');
  s = fazerAgora(s, feita, 2);
  assert.equal(serieDaVez(s, feita).serie.id, '2:normal:1');
  assert.equal(serieDaVez(s, [...feita, { serieId: '2:normal:1' }]).serie.id, '0:backoff:1');
  s = pularSeries(s, ['2:normal:1', '0:backoff:1']);
  assert.equal(serieDaVez(s, feita).serie.id, '1:normal:1');
  assert.equal(serieDaVez(s, [...feita, { serieId: '1:normal:1' }]), null);
  s = fazerAgora(s, [...feita, { serieId: '1:normal:1' }], s.exercicios.findIndex((e) => e.nome === 'c'));
  assert.equal(serieDaVez(s, [...feita, { serieId: '1:normal:1' }]).serie.id, '2:normal:1');
});
test('metade das séries vale como treino feito', () => {
  const s = { ...nova(), estado: 'concluida' };
  assert.equal(contaComoFeito(s, 1), false);
  assert.equal(contaComoFeito(s, 2), true);
  assert.equal(contaComoFeito(nova(), 4), false);
});
test('o cronômetro sai do horário de término', () => {
  const d = { fim: 180000 };
  assert.deepEqual([0, 500, 179999, 180000, 999999].map((t) => segundosRestantes(d, t)), [180, 180, 1, 0, 0]);
});
