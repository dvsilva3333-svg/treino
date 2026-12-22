// Usa o app como uma pessoa usaria, em um navegador do tamanho de um iPhone.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from './navegador.js';
import { gerar } from '../ferramentas/preparar.mjs';

const PLANILHA = fileURLToPath(new URL('planilha-ficticia.xlsx', import.meta.url));
let n;
before(async () => { n = await abrirNavegador(); });
after(() => n.fechar());

async function abrir({ servidor = n, inicio = '2027-01-11T12:00:00-03:00', tamanho = { width: 393, height: 793 }, ...opcoes } = {}) {
  const c = await servidor.navegador.newContext({ viewport: tamanho, hasTouch: true, isMobile: true, serviceWorkers: 'block', acceptDownloads: true, ...opcoes });
  c.setDefaultTimeout(5000);
  const erros = [];
  const novaPagina = async (quando = inicio) => {
    const p = await c.newPage();
    p.on('pageerror', (e) => erros.push(e.stack));
    p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    await p.clock.install({ time: new Date(quando) });
    await p.goto(`${servidor.endereco}/`);
    await p.waitForSelector('#app > *');
    return p;
  };
  return { c, novaPagina, erros, async fim() { await c.close(); assert.deepEqual(erros, []); } };
}
const passar = (p, segundos) => p.clock.runFor(segundos * 1000);
// Toca e espera o app terminar de gravar.
const pronto = async (p) => { await p.waitForSelector('#app:not([aria-busy])'); await passar(p, 0.4); };
const tocar = async (p, acao) => { await p.tap(`#app [data-acao=${acao}]`); await pronto(p); };
const naFolha = async (p, seletor, sobra = 0) => {
  await p.locator('dialog').last().locator(seletor).first().tap();
  await p.waitForFunction((n) => document.querySelectorAll('dialog').length === n, sobra);
  await pronto(p);
};
const texto = (p, seletor) => p.locator(seletor).first().innerText();
const valores = (p) => p.locator('#app .num input').evaluateAll((l) => l.map((x) => x.value));

async function importar(p, arquivo = PLANILHA, origem = '#app [data-acao=importar]') {
  const [escolha] = await Promise.all([p.waitForEvent('filechooser'), p.tap(origem)]);
  await escolha.setFiles(arquivo);
  await p.waitForSelector('.trio');
  await p.tap('#app [data-acao=salvar]');
}
// Grava treinos feitos direto no banco e reabre o app.
async function semear(p, sessoes) {
  await p.evaluate(async (lista) => {
    const L = await import('/js/dados/loja.js');
    const { criarSessao } = await import('/js/regras/sessao.js');
    const programa = L.programaAtivo();
    const treinos = L.treinosDoPrograma();
    for (const [k, { letra, dia, cargas = {} }] of lista.entries()) {
      const treino = treinos.find((t) => t.letra === letra);
      const s = criarSessao({ id: `semente${k}`, treino, programa, numero: L.feitasNoPrograma().length + 1, dia, inicio: `${dia}T12:00:00Z`, estado: 'concluida' });
      await L.salvar('sessoes', s);
      const registros = s.exercicios.flatMap((e) => e.series.map((x) => {
        const [carga, ...reps] = cargas[`${e.nome}/${x.chave}`] ?? [x.pesoCorporal ? null : 20, 8];
        return { id: `${s.id}/${x.id}`, sessaoId: s.id, serieId: x.id, exercicioId: e.exercicioId, chave: x.chave, tipo: x.tipo, repsMin: x.repsMin, repsMax: x.repsMax, pesoCorporal: x.pesoCorporal, readaptacao: s.readaptacao, quando: k * 1000, carga, reps, drop: null };
      }));
      await L.salvar('registros', ...registros);
    }
  }, sessoes);
  await p.reload();
  await p.waitForSelector('#app > *');
}
const diasFeitos = (quantos, cargas) => Array.from({ length: quantos }, (_, i) => ({
  letra: 'ABC'[i % 3], dia: `2027-01-${String(i + 1).padStart(2, '0')}`, cargas,
}));
// Sem os registros que a planilha fictícia já traz.
async function programaLimpo(p) {
  await importar(p);
  await p.waitForSelector('.gigante');
  await p.evaluate(async () => {
    const L = await import('/js/dados/loja.js');
    for (const s of L.sessoesConcluidas()) await L.excluirSessao(s.id);
  });
  await p.reload();
  await p.waitForSelector('.gigante');
}

describe('app', { concurrency: 4 }, () => {
test('treino A inteiro sem internet, com um toque por série', async () => {
  const a = await abrir({ serviceWorkers: 'allow' });
  const p0 = await a.novaPagina();
  await programaLimpo(p0);
  await p0.evaluate(() => navigator.serviceWorker.ready);
  await p0.waitForFunction(async () => (await (await caches.open((await caches.keys())[0])).keys()).length > 20);
  await p0.close();
  await a.c.setOffline(true);

  const p = await a.novaPagina();
  assert.equal(await texto(p, '.gigante'), 'A Push');
  await tocar(p, 'comecar'); // 1º toque; a série já está na tela
  assert.deepEqual(await valores(p), ['28', '8'], '70% de 40 kg');
  assert.match(await texto(p, '.reserva'), /2 a 3 reps/);
  await tocar(p, 'feita');
  assert.equal(await texto(p, 'time'), '3:00');
  await tocar(p, 'proxima');
  assert.deepEqual(await valores(p), ['22', '12'], 'back-off: 80% de 28, em passos de 2');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');
  // Na semana 1 o rest-pause é série normal: um registro só.
  assert.equal(await texto(p, '.tipo'), 'Série normal');
  assert.deepEqual(await valores(p), ['10', '12']);
  await tocar(p, 'feita');
  assert.equal(await texto(p, 'time'), '1:30', 'isolado descansa 90 s');
  await tocar(p, 'proxima');
  // Sem carga antiga: pede a carga e aceita vírgula.
  assert.match(await texto(p, '.vez'), /carga leve/);
  assert.equal(await p.isDisabled('[data-acao=feita]'), true);
  await p.fill('[name=carga]', '17,5');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');
  await p.fill('[name=carga]', '17.5');
  await tocar(p, 'feita');
  assert.match(await texto(p, '.meio'), /Treino feito[\s\S]*5 de 5[\s\S]*\+100 XP/);
  await tocar(p, 'concluir');
  assert.equal(await texto(p, '.gigante'), 'B Pull');
  assert.equal(await texto(p, '.barra b'), '1 de 5');
  await a.fim();
});

test('fechar o app no meio do treino: volta na mesma série, com o tempo certo', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await programaLimpo(p);
  await tocar(p, 'comecar');
  await tocar(p, 'feita');
  await p.close();
  // Reaberto 100 segundos depois.
  const p2 = await a.novaPagina('2027-01-11T12:01:40-03:00');
  const [min, seg] = (await texto(p2, 'time')).split(':').map(Number);
  assert.ok(min === 1 && seg >= 15 && seg <= 22, `restam ${min}:${seg}`);
  await passar(p2, 90);
  assert.equal(await texto(p2, 'time'), '0:00');
  assert.equal(await texto(p2, '[data-t=titulo]'), 'Hora da série');
  assert.ok(await p2.locator('#app.acabou').count());
  await tocar(p2, 'proxima');
  assert.equal(await texto(p2, '.tipo'), 'Back-off');
  // Desfazer volta para a série anterior com os mesmos valores.
  await tocar(p2, 'desfazer');
  assert.equal(await texto(p2, '.tipo'), 'Top set');
  assert.deepEqual(await valores(p2), ['28', '8']);
  await a.fim();
});

test('semana 3: recorde, back-off sobre o top set de hoje, rest-pause e drop', async () => {
  const a = await abrir({ inicio: '2027-01-25T12:00:00-03:00' });
  const p = await a.novaPagina();
  await programaLimpo(p);
  await semear(p, diasFeitos(15, { 'Supino com halteres/top:1': [40, 7], 'Crucifixo na polia/restpause:1': [15, 10, 4, 3], 'Tríceps & corda/normal:2': [20, 12] }));
  await tocar(p, 'comecar');
  assert.match(await texto(p, '.vez'), /40 kg x 7[\s\S]*40 kg x 8[\s\S]*ou 42 kg x 6/);
  await tocar(p, 'usarAlternativa');
  assert.deepEqual(await valores(p), ['42', '6']);
  await tocar(p, 'feita');
  assert.match(await texto(p, '.aviso.recorde'), /42 kg x 6/);
  await tocar(p, 'mais30');
  assert.match(await texto(p, 'time'), /3:2\d|3:30/);
  await tocar(p, 'proxima');
  assert.deepEqual(await valores(p), ['34', '10'], '80% de 42 = 33,6');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');

  // Rest-pause: três partes com 15 s entre elas.
  assert.deepEqual(await valores(p), ['15', '11']);
  await tocar(p, 'feita');
  assert.equal(await texto(p, 'time'), '0:15');
  await p.reload(); // fechar no meio não perde a primeira parte
  await p.waitForSelector('time');
  await tocar(p, 'proxima');
  assert.match(await texto(p, '.partes'), /11/);
  assert.deepEqual(await valores(p), ['4']);
  await tocar(p, 'feita');
  await tocar(p, 'proxima');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');

  await tocar(p, 'feita'); // série 1 do tríceps
  await tocar(p, 'proxima');
  assert.equal(await texto(p, '.tipo'), 'Série 2 + drop');
  assert.deepEqual(await valores(p), ['22,5', '10']);
  await tocar(p, 'feita');
  assert.equal(await texto(p, '.tipo'), 'Drop');
  assert.deepEqual(await valores(p), ['15', '5'], '30% a menos que 22,5 em passos de 2,5');
  await tocar(p, 'dropFeito');
  assert.match(await texto(p, '.meio'), /recorde/);
  const r = await p.evaluate(async () => {
    const L = await import('/js/dados/loja.js');
    return L.registrosDe(L.sessaoAtual().id).map((x) => [x.carga, x.reps, x.drop]);
  });
  assert.deepEqual(r[2], [15, [11, 4, 3], null]);
  assert.deepEqual(r[4], [22.5, [10], { carga: 15, reps: 5 }]);
  await tocar(p, 'concluir');
  await a.fim();
});

test('lista do treino: fazer agora, pular e corrigir', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await programaLimpo(p);
  await tocar(p, 'comecar');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');
  await tocar(p, 'lista');
  await naFolha(p, '[data-acao=agora][data-id="2"]');
  assert.match(await texto(p, '#app h1'), /Tríceps/);
  await tocar(p, 'lista');
  await naFolha(p, '[data-acao=pular][data-id=exercicio]');
  await passar(p, 0.4);
  assert.equal(await texto(p, '.tipo'), 'Back-off');
  // Corrigir o top set muda a carga do back-off.
  await tocar(p, 'lista');
  await p.tap('dialog [data-acao=editar]');
  await p.waitForSelector('dialog [name=carga]');
  await p.fill('dialog [name=carga]', '40');
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForFunction(() => document.querySelector('#app [name=carga]')?.value === '32');
  // Encerrar com menos da metade não conta como treino feito.
  await tocar(p, 'lista');
  await p.tap('dialog [data-acao=sair]');
  await p.waitForSelector('dialog [data-acao=encerrar]');
  await naFolha(p, '[data-acao=encerrar]');
  await p.waitForSelector('text=Encerrar assim?');
  await passar(p, 0.4);
  await tocar(p, 'concluir');
  assert.equal(await texto(p, '.gigante'), 'A Push');
  assert.equal(await texto(p, '.barra b'), '0 de 5');
  await a.fim();
});

test('reimportar pela tela não apaga o histórico; corrigir recalcula o XP', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await importar(p);
  await p.waitForSelector('.gigante');
  assert.equal(await texto(p, '.gigante'), 'A Push', 'a planilha já traz A, B e C feitos');
  await p.tap('[data-ir=historico]');
  assert.equal(await p.locator('[data-acao=abrir]').count(), 3);
  await p.tap('[data-ir=ajustes]');
  await importar(p);
  await p.tap('dialog [data-acao=atualizar]');
  await p.waitForSelector('.gigante');
  await p.tap('[data-ir=historico]');
  assert.equal(await p.locator('[data-acao=abrir]').count(), 3);

  await p.locator('[data-acao=abrir]').last().tap();
  await p.locator('[data-acao=corrigir]').first().tap();
  await p.fill('dialog [name=reps0]', '9');
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForSelector('text=28 kg x 9');
  const xp = () => p.evaluate(async () => (await import('/js/dados/loja.js')).progresso().xp);
  assert.equal(await xp(), 300);
  await tocar(p, 'mais');
  await p.tap('dialog [data-acao=apagar]');
  await naFolha(p, '[data-acao=sim]');
  await p.waitForSelector('.trio');
  assert.equal(await xp(), 200);
  await a.fim();
});

test('backup exportado e restaurado traz tudo de volta; CSV abre em português', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await importar(p);
  await p.waitForSelector('.gigante');
  await p.evaluate(() => { navigator.canShare = undefined; });
  const estado = () => p.evaluate(async () => {
    const t = (await import('/js/dados/loja.js')).tudo();
    delete t.ajustes;
    return JSON.stringify(t);
  });
  const antes = await estado();
  await p.tap('[data-ir=ajustes]');
  const baixar = async (acao) => {
    const [d] = await Promise.all([p.waitForEvent('download'), p.tap(`[data-acao=${acao}]`)]);
    return d.path();
  };
  const csv = await readFile(await baixar('csv'), 'utf8');
  assert.match(csv, /2025-12-22;A Push;1;Crucifixo na polia;Rest-pause;10,5;12;4 \+ 3/);
  const copia = await baixar('backup');

  await p.evaluate(async () => {
    const L = await import('/js/dados/loja.js');
    await L.substituirTudo(Object.fromEntries(L.TABELAS.map((t) => [t, []])));
  });
  const restaurar = async (arquivo) => {
    const [e] = await Promise.all([p.waitForEvent('filechooser'), p.tap('[data-acao=restaurar]')]);
    await e.setFiles(arquivo);
  };
  await restaurar(PLANILHA); // arquivo errado: avisa e não muda nada
  await p.waitForSelector('.aviso');
  assert.match(await texto(p, '.aviso'), /não é um backup/);
  await restaurar({ name: 'copia.json', mimeType: 'application/json', buffer: await readFile(copia) });
  assert.match(await texto(p, 'dialog p'), /3 treinos feitos e 7 séries/);
  await naFolha(p, '[data-acao=sim]');
  await p.waitForSelector('text=Backup restaurado');
  assert.equal(await estado(), antes);
  await a.fim();
});

test('montar à mão, do zero até treinar', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await tocar(p, 'montar');
  await tocar(p, 'novo');
  await p.fill('dialog input', 'Peito <b>');
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForSelector('h1:has-text("Peito <b>")');
  await passar(p, 0.4);
  await tocar(p, 'novo');
  await p.fill('dialog input', 'Supino com halteres');
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForSelector('h1:has-text("Supino")');
  assert.equal(await p.locator('[data-acao=serie]').count(), 3);
  await p.locator('[data-acao=serie]').first().tap();
  await p.selectOption('dialog [name=tipo]', 'top');
  await p.fill('dialog [name=min]', '6');
  await p.fill('dialog [name=max]', '8');
  await p.fill('dialog [name=antiga]', '32,5');
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForSelector('text=6 a 8 reps, antes 32,5 kg');
  await p.locator('[data-acao=menu]').last().tap();
  await p.tap('dialog [data-acao=excluir]');
  await naFolha(p, '[data-acao=sim]');
  await p.waitForFunction(() => document.querySelectorAll('[data-acao=serie]').length === 2);
  await tocar(p, 'voltar');
  await tocar(p, 'voltar');
  await tocar(p, 'menu');
  await naFolha(p, '[data-acao=duplicar]');
  await p.waitForSelector('text=(cópia)');
  await p.locator('[data-acao=menu]').last().tap();
  await naFolha(p, '[data-acao=subir]');
  await p.waitForFunction(() => document.querySelector('#app .lista b').textContent.includes('cópia'));
  await tocar(p, 'voltar');
  await p.tap('[data-ir=inicio]');
  await tocar(p, 'comecar');
  assert.deepEqual(await valores(p), ['32,5', '6'], 'sem readaptação, usa a carga antiga');
  await a.fim();
});

test('outra pessoa baixa o modelo, sem internet, e treina com o que preencheu', async () => {
  const a = await abrir({ serviceWorkers: 'allow' });
  const p = await a.novaPagina();
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await a.c.setOffline(true);
  await p.evaluate(() => { navigator.canShare = undefined; });
  const [d] = await Promise.all([p.waitForEvent('download'), p.tap('[data-acao=modelo]')]);
  assert.equal(d.suggestedFilename(), 'modelo-treino.xlsx');
  const modelo = await readFile(await d.path());
  assert.ok(modelo.equals(await readFile(new URL('../modelo/modelo-treino.xlsx', import.meta.url))));

  await importar(p, fileURLToPath(new URL('modelo-preenchido.xlsx', import.meta.url)));
  await p.waitForSelector('.gigante');
  assert.equal(await texto(p, '.gigante'), 'A Peito');
  assert.doesNotMatch(await texto(p, '.inicio'), /leve/);
  await tocar(p, 'comecar');
  assert.deepEqual(await valores(p), ['60', '6'], 'começa na carga normal, sem semanas leves');
  await tocar(p, 'feita');
  await tocar(p, 'proxima');
  assert.deepEqual(await valores(p), ['47,5', '10']);
  await a.fim();
});

test('mudar a meta vale só da semana seguinte', async () => {
  const a = await abrir();
  const p = await a.novaPagina();
  await programaLimpo(p);
  await semear(p, [{ letra: 'A', dia: '2027-01-11' }]);
  await p.tap('[data-ir=ajustes]');
  await tocar(p, 'meta');
  await p.locator('dialog [name=meta][value="3"]').tap();
  await naFolha(p, '[data-acao=salvar]');
  await p.waitForSelector('text=3 a partir de segunda');
  await p.tap('[data-ir=inicio]');
  assert.equal(await texto(p, '.barra b'), '1 de 5');
  await a.fim();
});

test('versão nova espera o treino acabar e não apaga dados', async () => {
  const servidor = await abrirNavegador();
  const a = await abrir({ servidor, serviceWorkers: 'allow' });
  const p = await a.novaPagina();
  await programaLimpo(p);
  await p.evaluate(() => navigator.serviceWorker.ready);
  await p.reload();
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await tocar(p, 'comecar');
  await tocar(p, 'feita');
  servidor.trocas['/sw.js'] = (s) => s.replace(/VERSAO = '\w+'/, "VERSAO = 'nova'");
  {
    const versoes = () => p.evaluate(() => caches.keys());
    await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await p.waitForFunction(async () => (await navigator.serviceWorker.getRegistration()).waiting);
    assert.equal((await versoes()).length, 2, 'a nova está pronta, mas esperando');
    assert.equal(await p.locator('time').count(), 1, 'o descanso continua na tela');
    await tocar(p, 'desfazer');
    await tocar(p, 'sair');
    await naFolha(p, '[data-acao=descartar]');
    await p.waitForSelector('.gigante');
    await p.reload();
    await p.waitForFunction(async () => (await caches.keys()).join() === 'treino-nova');
    await p.waitForSelector('.gigante');
    assert.equal(await texto(p, '.gigante'), 'A Push');
  }
  await servidor.fechar(); // sem conferir erros: a troca recarrega a página no meio de pedidos
});

test('o sw.js está em dia com os arquivos do app', async () => {
  assert.equal(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), gerar(), 'rode: node ferramentas/preparar.mjs');
});
});
