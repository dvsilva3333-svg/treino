import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lerXlsx } from '../js/dados/xlsx.js';
import { interpretarPlanilha, sugerirAjustes } from '../js/dados/importador.js';
import { aplicarCatalogo, prepararImportacao } from '../js/dados/importacao.js';

const ler = async (caminho) => interpretarPlanilha(await lerXlsx(await readFile(caminho)));
const ficticia = () => ler(new URL('planilha-ficticia.xlsx', import.meta.url));
const vazio = { programas: [], treinos: [], exercicios: [], sessoes: [] };
const contador = () => { let n = 0; return () => `id${++n}`; };
const novoId = contador();
const juntar = (a, g) => Object.fromEntries(Object.keys(g).map((t) => {
  const mapa = new Map((a[t] ?? []).map((x) => [x.id, x]));
  g[t].forEach((x) => mapa.set(x.id, x));
  return [t, [...mapa.values()]];
}));
// Monta uma aba à mão: aba('X', ['a', 'b'], [1, 2])
const aba = (nome, ...linhas) => ({
  nome, desvio: 0,
  celulas: new Map(linhas.flatMap((l, i) => l.map((v, j) => [`${String.fromCharCode(65 + j)}${i + 1}`, { valor: v, formula: null }]).filter(([, c]) => c.valor !== null))),
});
const CAB = ['Exercício', 'Série', 'Reps', 'Carga antiga (kg)'];

test('lê treinos, datas e percentuais sem valores calculados', async () => {
  const r = await ficticia();
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.treinos.map((t) => [t.letra, t.exercicios.flatMap((e) => e.series).length]), [['A', 5], ['B', 3], ['C', 3]]);
  assert.equal(r.datas.length, 25);
  assert.equal(r.datas[0].dia, '2025-12-22');
  assert.equal(r.datas[24].dia, '2026-01-23');
  assert.match(r.datas.find((d) => d.dia === '2025-12-25').aviso, /Feriado/);
  assert.equal(r.config.readaptacao[1].percentual, 0.85);
  assert.equal(r.regras.length, 1);
});
test('junta as séries e reconhece os tipos', async () => {
  const [a, b] = (await ficticia()).treinos;
  assert.deepEqual(a.exercicios.map((e) => e.nome), ['Supino com halteres', 'Crucifixo na polia', 'Tríceps & corda']);
  assert.deepEqual(a.exercicios.flatMap((e) => e.series.map((s) => s.chave)), ['top:1', 'backoff:1', 'restpause:1', 'normal:1', 'normal:2']);
  assert.equal(a.exercicios[2].series[1].drop, true);
  assert.equal(a.exercicios[0].series[1].cargaAntiga, 32);
  assert.equal(a.exercicios[2].series[0].cargaAntiga, null);
  const prancha = b.exercicios[1].series[0];
  assert.deepEqual([prancha.pesoCorporal, prancha.repsMin, prancha.repsMax], [true, null, null]);
});
test('traz os registros das colunas de data', async () => {
  const [a, b] = (await ficticia()).treinos;
  assert.deepEqual(a.registros.map((r) => [r.dia, r.carga, r.reps, r.repsDrop]), [
    ['2025-12-22', 28, [8], null], ['2025-12-22', 22, [12], null], ['2025-12-22', 10.5, [12, 4, 3], null],
    ['2025-12-22', 20, [12], null], ['2025-12-22', 20, [12], 6],
  ]);
  assert.deepEqual(b.registros[1], { dia: '2025-12-23', exercicio: 1, serie: 0, carga: null, reps: [20], repsDrop: null });
});
test('o ano do registro vem da aba Plano, na virada do ano', () => {
  const r = interpretarPlanilha([
    aba('Plano', ['Data', 'Treino'], ['31/12/2026', 'A'], ['03/01/2027', 'A']),
    aba('A', [...CAB, '03/01 kg', '03/01 reps', '31/12 kg', '31/12 reps'], ['Remada', 'Série 1', '8-10', null, 50, 9, 48, 10]),
  ]);
  assert.deepEqual(r.treinos[0].registros.map((x) => x.dia), ['2027-01-03', '2026-12-31']);
});
test('acha as colunas pelo nome, em qualquer ordem', () => {
  const r = interpretarPlanilha([aba('Costas', ['Reps', 'Como fazer', 'SÉRIE', 'exercicio'], ['8 a 10', 'Devagar', '1', 'Remada'])]);
  const [e] = r.treinos[0].exercicios;
  assert.deepEqual([e.nome, e.series[0].repsMin, e.series[0].repsMax, e.series[0].comoFazer], ['Remada', 8, 10, 'Devagar']);
  assert.equal(r.treinos[0].letra, 'A');
});
test('conta o que não entendeu, sem travar', () => {
  const r = interpretarPlanilha([
    aba('Plano', ['Data', 'Treino'], ['04/01/2027', 'A']),
    aba('A', [...CAB, '04/01 kg', '04/01 reps', '09/09 kg'],
      ['Remada', 'Gigante', 'muitas', 'pesado', 40, 'x', 30], ['Remada', 'Série 1', '8-10', null, null, 8], ['Remada', 'Série 2', '8-10', null, 40, null]),
    aba('Compras', ['arroz']),
  ]);
  const textos = r.avisos.map((a) => a.texto).join('\n');
  for (const t of ['Gigante', 'muitas', 'pesado', 'Reps "x"', 'não tem carga', 'não tem reps', '9/09', 'não parece um treino']) assert.ok(textos.includes(t), t);
  assert.equal(r.treinos[0].exercicios[0].series.length, 3);
});
test('arquivo que não é planilha dá erro claro', () =>
  assert.rejects(lerXlsx(new TextEncoder().encode('isto não é um zip, é só um texto qualquer')), /não é uma planilha/));

test('sugere compostos e incrementos', () => {
  const s = (n) => Object.values(sugerirAjustes(n));
  assert.deepEqual(s('Supino inclinado (halteres)'), [true, 2]);
  assert.deepEqual(s('Tríceps pulley (barra reta)'), [false, 2.5]);
  assert.deepEqual(s('Panturrilha no leg press'), [false, 2.5]);
  assert.deepEqual(s('Pullover na polia'), [false, 2.5]);
});

test('primeira importação cria o histórico, com a semana certa', async () => {
  const g = prepararImportacao(await ficticia(), vazio, 'novo', { novoId });
  assert.equal(g.treinos.length, 3);
  // Dois treinos com registro e um só marcado como feito.
  assert.deepEqual(g.sessoes.map((s) => [s.treinoNome, s.numero, s.semana, s.readaptacao]),
    [['A Push', 1, 1, true], ['B Pull', 2, 1, true], ['C Perna', 3, 1, true]]);
  assert.equal(g.registros.length, 7);
});
test('reimportar não duplica nem altera o histórico, e mantém os ajustes', async () => {
  let dados = juntar(vazio, prepararImportacao(await ficticia(), vazio, 'novo', { novoId }));
  dados.registros[0].carga = 99;
  dados.exercicios[0].incremento = 1;
  dados.exercicios[0].descanso = 240;
  dados.treinos[2].exercicios[0].series[0].cargaAntiga = 77;
  dados.sessoes.push({ id: 'app', programaId: dados.programas[0].id, dia: '2025-12-26', treinoNome: 'A Push', estado: 'concluida' });
  const antes = structuredClone(dados);

  const leitura = aplicarCatalogo(await ficticia(), dados.exercicios);
  const g = prepararImportacao(leitura, dados, 'atualizar', { novoId });
  assert.deepEqual([g.sessoes, g.registros], [[], []]);
  dados = juntar(dados, g);
  assert.deepEqual(dados.sessoes, antes.sessoes);
  assert.deepEqual(dados.registros, antes.registros);
  assert.deepEqual(dados.exercicios, antes.exercicios);
  assert.deepEqual(dados.treinos, antes.treinos);
  assert.equal(dados.programas.length, 1);
});
test('programa novo guarda o anterior e reaproveita os exercícios', async () => {
  const dados = juntar(vazio, prepararImportacao(await ficticia(), vazio, 'novo', { novoId }));
  const depois = juntar(dados, prepararImportacao(await ficticia(), dados, 'novo', { novoId }));
  assert.deepEqual(depois.programas.map((p) => p.ativo), [false, true]);
  assert.equal(depois.exercicios.length, dados.exercicios.length);
  assert.equal(depois.treinos.length, 6);
  assert.deepEqual(depois.sessoes, dados.sessoes);
});
test('treino que saiu da planilha é arquivado, não apagado', async () => {
  const dados = juntar(vazio, prepararImportacao(await ficticia(), vazio, 'novo', { novoId }));
  const leitura = await ficticia();
  leitura.treinos.pop();
  const depois = juntar(dados, prepararImportacao(leitura, dados, 'atualizar', { novoId }));
  assert.deepEqual(depois.treinos.map((t) => t.arquivado), [false, false, true]);
});

test('modelo em branco não cria treinos; o exemplo dele é válido', async () => {
  const abas = await lerXlsx(await readFile(new URL('../modelo/modelo-treino.xlsx', import.meta.url)));
  const branco = interpretarPlanilha(abas);
  assert.deepEqual([branco.treinos, branco.avisos.map((a) => a.texto)], [[], ['Nenhum treino encontrado.']]);
  // A mesma aba de exemplo, com nome de treino.
  abas.find((a) => a.nome === 'Exemplo').nome = 'Treino B';
  const r = interpretarPlanilha(abas.filter((a) => a.nome !== 'Treino B' || a.celulas.size > 5));
  assert.deepEqual(r.avisos, []);
  assert.deepEqual(r.config.readaptacao, []);
  assert.equal(r.treinos[0].letra, 'B');
  const [supino, ombro, , triceps, prancha] = r.treinos[0].exercicios;
  assert.deepEqual(supino.series.map((s) => [s.chave, s.repsMin, s.repsMax, s.cargaAntiga]), [['top:1', 6, 8, 60], ['backoff:1', 10, 12, 48]]);
  assert.deepEqual(ombro.series.map((s) => [s.chave, s.cargaAntiga]), [['normal:1', 14], ['normal:2', 14], ['normal:3', 14]]);
  assert.deepEqual(triceps.series.map((s) => [s.chave, s.drop]), [['normal:1', false], ['normal:2', false], ['normal:3', true]]);
  assert.deepEqual(prancha.series.map((s) => [s.pesoCorporal, s.repsMin]), Array(3).fill([true, null]));
});
test('semanas leves: só com "Sim"', () => {
  const com = (v) => interpretarPlanilha([aba('Plano', ['Semanas leves no começo', v], ['Carga na semana 1', 0.6], ['Carga na semana 2', '80%'], ['Back-off (do top set)', 0.8]), aba('A', CAB, ['Remada', '3x', '10', null])]);
  assert.deepEqual(com('Sim').config.readaptacao.map((s) => s.percentual), [0.6, 0.8]);
  for (const v of ['Não', 'nao', null]) assert.deepEqual(com(v).config.readaptacao, []);
  assert.deepEqual(com('Sim').avisos, []);
});
test('avisa quando o Excel troca as reps por uma data', () => {
  const r = interpretarPlanilha([aba('A', CAB, ['Remada', '3 séries', 46364, null], [null, 'Top set', '6-8', null])]);
  assert.match(r.avisos.map((a) => a.texto).join(), /viraram uma data/);
  assert.equal(r.treinos[0].exercicios.length, 1);
  assert.deepEqual(r.treinos[0].exercicios[0].series.map((s) => s.repsMin), [null, null, null, 6]);
});

// A planilha pessoal fica fora do repositório: PLANILHA=/caminho/arquivo.xlsx npm test
test('planilha real', { skip: !process.env.PLANILHA }, async () => {
  const r = await ler(process.env.PLANILHA);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.datas.length, 25);
  assert.deepEqual(r.treinos.map((t) => t.exercicios.flatMap((e) => e.series).length), [10, 17, 16]);
});
