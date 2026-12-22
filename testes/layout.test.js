// Nenhuma tela cortada, apertada ou com botão pequeno, em vários iPhones.
// FOTOS=/pasta npm test guarda uma imagem de cada tela.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { abrirNavegador } from './navegador.js';

const PLANILHA = process.env.PLANILHA ?? fileURLToPath(new URL('planilha-ficticia.xlsx', import.meta.url));
let n;
before(async () => { n = await abrirNavegador(); });
after(() => n.fechar());

function problemas() {
  const erros = [];
  const raiz = document.querySelector('dialog .folha-dentro') ?? document.getElementById('app');
  const limite = (raiz.closest('dialog') ?? raiz).getBoundingClientRect();
  const nome = (e) => `${e.tagName.toLowerCase()}.${e.className?.baseVal ?? e.className} "${(e.textContent || e.value || '').trim().slice(0, 40)}"`;
  if (document.documentElement.scrollWidth > innerWidth) erros.push('a página rola para o lado');
  for (const e of raiz.querySelectorAll('button,input,select,textarea,h1,h2,h3,p,b,small,span,em,time,label,li')) {
    const r = e.getBoundingClientRect();
    if (!r.width || e.closest('[style*=clip-path]')) continue;
    if (r.left < limite.left - 1 || r.right > limite.right + 1) erros.push(`sai pelo lado: ${nome(e)}`);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') erros.push(`texto cortado: ${nome(e)}`);
    if (e.matches('button,select,input:not([type=radio]):not([role=switch])') && (r.height < 43.5 || r.width < 43.5)) erros.push(`botão pequeno (${Math.round(r.width)}x${Math.round(r.height)}): ${nome(e)}`);
  }
  const principal = raiz.querySelector('.pe .cta')?.getBoundingClientRect();
  if (principal && principal.bottom > limite.bottom) erros.push('botão principal fora da tela');
  const inicio = raiz.querySelector('.inicio');
  if (inicio && inicio.scrollHeight > inicio.clientHeight + 1) erros.push('a tela inicial não cabe sem rolar');
  const serie = raiz.querySelector('.serie');
  if (serie && serie.clientHeight < 110) erros.push(`sobrou pouco espaço para o exercício: ${serie.clientHeight}`);
  // O número precisa caber inteiro entre os botões.
  for (const c of raiz.querySelectorAll('.num input')) {
    const t = document.createElement('canvas').getContext('2d');
    const f = getComputedStyle(c);
    t.font = `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`;
    if (t.measureText(c.value).width > c.clientWidth) erros.push(`número não cabe: ${c.value}`);
  }
  return erros;
}

const TELAS = [
  { width: 320, height: 568, tema: 'light' }, { width: 375, height: 647, tema: 'light' },
  { width: 393, height: 793, tema: 'dark' }, { width: 430, height: 870, tema: 'light' },
];
describe('layout', { concurrency: 4 }, () => {
  for (const { width, height, tema } of TELAS) {
    test(`${width} x ${height}, ${tema}`, async () => {
      const c = await n.navegador.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, colorScheme: tema, serviceWorkers: 'block' });
      c.setDefaultTimeout(5000);
      const p = await c.newPage();
      await p.clock.install({ time: new Date('2027-01-21T12:00:00-03:00') });
      await p.goto(`${n.endereco}/`);
      await p.waitForSelector('#app > *');
      const achados = [];
      let k = 0;
      const ver = async (tela) => {
        await p.waitForSelector('#app:not([aria-busy])');
        await p.clock.runFor(4000);
        await p.evaluate(async () => { document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* infinita */ } }); await document.fonts.ready; });
        achados.push(...(await p.evaluate(problemas)).map((e) => `${tela}: ${e}`));
        if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${width}-${String(k++).padStart(2, '0')}-${tela}.png` });
      };
      const tocar = async (seletor) => { await p.clock.runFor(400); await p.locator(seletor).first().tap(); await p.waitForSelector('#app:not([aria-busy])'); };
      const fecharFolha = async () => { await p.locator('dialog').last().locator('[data-acao=fechar]').last().tap(); await p.waitForSelector('dialog', { state: 'detached' }); };
      const folha = async (seletor, tela) => { await tocar(seletor); await p.waitForSelector('dialog'); await ver(tela); await fecharFolha(); };

      await ver('primeira-vez');
      const [e] = await Promise.all([p.waitForEvent('filechooser'), p.tap('[data-acao=importar]')]);
      await e.setFiles(PLANILHA);
      await p.waitForSelector('.trio');
      await ver('previa');
      await tocar('.linha');
      await ver('previa-exercicio');
      await p.tap('dialog .cta');
      await tocar('[data-acao=salvar]');
      await p.waitForSelector('.gigante');

      // 18 treinos feitos, com cargas de cinco caracteres.
      await p.evaluate(async () => {
        const L = await import('/js/dados/loja.js');
        const { criarSessao } = await import('/js/regras/sessao.js');
        for (const s of L.sessoesConcluidas()) await L.excluirSessao(s.id);
        const dias = [...Array(15).keys()].map((i) => `2027-01-${String(i + 1).padStart(2, '0')}`).concat('2027-01-18', '2027-01-19', '2027-01-20');
        for (const [i, dia] of dias.entries()) {
          const s = criarSessao({ id: `s${i}`, treino: L.treinosDoPrograma()[i % 3], programa: L.programaAtivo(), numero: i + 1, dia, inicio: `${dia}T12:00:00Z`, estado: 'concluida' });
          await L.salvar('sessoes', s);
          await L.salvar('registros', ...s.exercicios.flatMap((x) => x.series.map((y) => ({ id: s.id + y.id, sessaoId: s.id, serieId: y.id, exercicioId: x.exercicioId, chave: y.chave, tipo: y.tipo, repsMin: y.repsMin, repsMax: y.repsMax, pesoCorporal: y.pesoCorporal, readaptacao: s.readaptacao, quando: i, carga: y.pesoCorporal ? null : 137.5 - i % 2, reps: y.tipo === 'restpause' ? [10, 4, 3] : [(y.repsMax ?? 9) - 1], drop: y.drop ? { carga: 95, reps: 12 } : null }))));
        }
      });
      await p.reload();
      await p.waitForSelector('.gigante');
      await ver('inicio');
      await folha('[data-acao=outro]', 'outro-treino');
      await tocar('[data-acao=comecar]');
      await ver('serie-top');
      await folha('[data-acao=explicar]', 'explicacao');
      await folha('[data-acao=lista]', 'lista');
      await folha('[data-acao=sair]', 'sair');
      // Vai até o fim do treino, olhando cada etapa diferente uma vez.
      const vistas = new Set();
      for (let i = 0; i < 80 && !(await p.locator('[data-acao=concluir]').count()); i++) {
        const etapa = await p.evaluate(() => (document.querySelector('time') ? 'descanso' : document.querySelector('.partes') ? 'rest-pause-parte' : `serie-${document.querySelector('.tipo').textContent}`));
        if (!vistas.has(etapa)) { vistas.add(etapa); await ver(etapa); }
        if (etapa === 'descanso' && !vistas.has('acabou')) { vistas.add('acabou'); await p.clock.runFor(200000); await ver('descanso-acabou'); }
        await tocar('[data-acao=proxima],[data-acao=dropFeito],[data-acao=feita]');
      }
      await ver('fim');
      await tocar('[data-acao=concluir]');
      await ver('inicio-depois');
      await tocar('[data-ir=historico]');
      await ver('historico');
      await tocar('[data-acao=abrir]');
      await ver('detalhe');
      await folha('[data-acao=corrigir]', 'corrigir');
      await folha('[data-acao=mais]', 'detalhe-opcoes');
      await tocar('[data-ir=historico]');
      await tocar('[data-ir=ajustes]');
      await ver('ajustes');
      await folha('[data-acao=meta]', 'meta');
      await folha('[data-acao=descanso]', 'descanso-padrao');
      await tocar('[data-acao=regras]');
      await ver('regras');
      await tocar('[data-ir=ajustes]');
      await tocar('[data-acao=treinos]');
      await ver('treinos');
      await folha('[data-acao=menu]', 'menu');
      await tocar('[data-acao=abrir]');
      await ver('editar-treino');
      await folha('[data-acao=novo]', 'novo-exercicio');
      await tocar('[data-acao=abrir]');
      await ver('editar-exercicio');
      await folha('[data-acao=ajustar]', 'ajustar-exercicio');
      await folha('[data-acao=serie]', 'editar-serie');
      await c.close();
      assert.deepEqual(achados, []);
    });
  }
});
