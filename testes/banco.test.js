import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { abrirNavegador } from './navegador.js';

let n, contexto;
before(async () => { n = await abrirNavegador(); contexto = await n.navegador.newContext(); });
after(() => n.fechar());

async function novaPagina() {
  const p = await contexto.newPage();
  await p.goto(`${n.endereco}/vazia`);
  return p;
}

test('fechar o app no meio do treino não perde a série', async () => {
  const p = await novaPagina();
  await p.evaluate(async () => {
    const b = await import('/js/dados/banco.js');
    const banco = await b.abrirBanco('t1');
    await b.salvar(banco, 'sessoes', { id: 's', estado: 'andamento', dia: '2026-12-28', posicao: 0 });
    await b.salvarSerie(banco, { id: 's', estado: 'andamento', dia: '2026-12-28', posicao: 1 },
      { id: 'r', sessaoId: 's', exercicioId: 'e', carga: 32, reps: [7] });
  });
  await p.close();
  const p2 = await novaPagina();
  const r = await p2.evaluate(async () => {
    const b = await import('/js/dados/banco.js');
    const banco = await b.abrirBanco('t1');
    const sessao = await b.sessaoEmAndamento(banco);
    const antes = await b.listarPor(banco, 'registros', 'sessaoId', 's');
    await b.desfazerSerie(banco, { ...sessao, posicao: 0 }, 'r');
    return { sessao, antes, depois: await b.listar(banco, 'registros'), volta: (await b.sessaoEmAndamento(banco)).posicao };
  });
  assert.equal(r.sessao.posicao, 1);
  assert.deepEqual(r.antes[0].reps, [7]);
  assert.deepEqual(r.depois, []);
  assert.equal(r.volta, 0);
});

test('se uma parte falha, nada é gravado pela metade', async () => {
  const p = await novaPagina();
  const r = await p.evaluate(async () => {
    const b = await import('/js/dados/banco.js');
    const banco = await b.abrirBanco('t2');
    let falhou = false;
    // Sessão sem id é inválida.
    try { await b.salvarSerie(banco, {}, { id: 'r', sessaoId: 's' }); } catch { falhou = true; }
    return { falhou, registros: await b.listar(banco, 'registros') };
  });
  assert.deepEqual(r, { falhou: true, registros: [] });
});

test('migração para uma versão nova mantém os dados', async () => {
  const p = await novaPagina();
  const r = await p.evaluate(async () => {
    const b = await import('/js/dados/banco.js');
    const v1 = await b.abrirBanco('t3');
    await b.salvar(v1, 'ajustes', { chave: 'meta', valor: 5 });
    // v1 continua aberto de propósito: ele deve soltar o banco sozinho.
    const v2 = await b.abrirBanco('t3', [...b.MIGRACOES, (banco) => banco.createObjectStore('medidas', { keyPath: 'id' })]);
    return { versao: v2.version, novo: v2.objectStoreNames.contains('medidas'), valor: (await b.ler(v2, 'ajustes', 'meta')).valor };
  });
  assert.deepEqual(r, { versao: 2, novo: true, valor: 5 });
});

test('importa e reimporta no navegador sem mexer no histórico', async () => {
  const p = await novaPagina();
  const r = await p.evaluate(async () => {
    const [b, x, i, m] = await Promise.all(['banco', 'xlsx', 'importador', 'importacao'].map((n) => import(`/js/dados/${n}.js`)));
    const banco = await b.abrirBanco('t4');
    const ler = async () => i.interpretarPlanilha(await x.lerXlsx(await (await fetch('/testes/planilha-ficticia.xlsx')).arrayBuffer()));
    const historico = async () => JSON.stringify([await b.listar(banco, 'sessoes'), await b.listar(banco, 'registros')]);
    await m.importar(banco, await ler(), 'novo');
    const antes = await historico();
    await m.importar(banco, await ler(), 'atualizar');
    return { igual: antes === await historico(), registros: (await b.listar(banco, 'registros')).length, treinos: (await b.listar(banco, 'treinos')).length };
  });
  assert.deepEqual(r, { igual: true, registros: 7, treinos: 3 });
});
