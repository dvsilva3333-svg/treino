import * as L from '../dados/loja.js';
import { diaEmSaoPaulo, escreverDia } from '../datas.js';
import { contaComoFeito } from '../regras/sessao.js';
import { desenhar, ir } from './navegacao.js';
import { editarSerie } from './registro.js';
import { abrirFolha, cor, html, icone, perguntar, plural, resultado, rotuloDaSerie } from './ui.js';

export const historico = {
  aba: 'historico',
  desenhar() {
    const sessoes = L.sessoesConcluidas();
    if (!sessoes.length) return html`<div class="vazio" style="justify-content:center"><h1>Nada por aqui ainda</h1><p style="font-size:21px" class="suave">Cada treino que você concluir aparece nesta tela.</p></div>
      <div class="pe com-abas"><button class="cta" data-ir="inicio">Ir para o treino</button></div>`;
    const p = L.progresso();
    const meses = Map.groupBy ? Map.groupBy(sessoes, (s) => s.dia.slice(0, 7)) : agrupar(sessoes);
    return html`<div class="meio"><h1 style="padding-top:22px">Histórico</h1>
      <div class="trio"><div><b>${p.feitas.length}</b>${p.feitas.length === 1 ? 'treino' : 'treinos'}</div><div><b>${p.sequencia}</b>${p.sequencia === 1 ? 'semana seguida' : 'semanas seguidas'}</div><div><b>${p.nivel}</b>nível</div></div>
      ${[...meses].map(([mes, lista]) => html`<h2 class="secao">${escreverDia(`${mes}-01`, { month: 'long', year: 'numeric' })}</h2><div class="lista" style="margin-top:8px">${lista.map((s) => {
        const n = L.registrosDe(s.id).length;
        const r = p.recordes.get(s.id)?.length ?? 0;
        return html`<button class="linha ${cor(s.letra)}" data-acao="abrir" data-id="${s.id}"><i class="bola" style="font-style:normal">${s.letra}</i><span><b>${s.treinoNome}</b><small>${escreverDia(s.dia, { weekday: 'short', day: 'numeric', month: 'short' })}${n ? `, ${plural(n, 'série', 'séries')}` : ''}</small></span>${r > 0 && html`<em>${plural(r, 'recorde', 'recordes')}</em>`}${icone('seguir')}</button>`;
      })}</div>`)}</div>`;
  },
  acoes: { abrir: ({ id }) => ir('detalhe', { id }) },
};
function agrupar(lista) {
  const m = new Map();
  for (const s of lista) m.set(s.dia.slice(0, 7), [...(m.get(s.dia.slice(0, 7)) ?? []), s]);
  return m;
}

export const detalhe = {
  classe: ({ id }) => cor(L.sessao(id)?.letra),
  desenhar({ id }) {
    const s = L.sessao(id);
    const registros = new Map(L.registrosDe(id).map((r) => [r.serieId, r]));
    const p = L.progresso();
    const recordes = p.recordes.get(id) ?? [];
    const g = p.xpPorSessao.get(id);
    const xp = g ? g.treino + g.recordes + g.meta : 0;
    return html`<div class="topo"><button class="ic" data-ir="historico" aria-label="Voltar">${icone('voltar')}</button><span></span><button class="ic" data-acao="mais" aria-label="Mais opções">${icone('pontos')}</button></div>
      <div class="meio"><h1>${s.treinoNome}</h1><p style="font-size:21px;margin-top:6px">${escreverDia(s.dia)}, semana ${s.semana}</p>
      <p class="suave" style="margin-bottom:10px">${xp ? `${xp} XP` : contaComoFeito(s, registros.size) ? 'Sem XP: já havia um treino neste dia' : 'Sem XP: menos da metade das séries'}</p>
      ${s.exercicios.map((e) => html`<h3 style="margin-top:14px">${e.nome}</h3><div class="lista" style="margin:8px 0 0">${e.series.map((x) => {
        const r = registros.get(x.id);
        return html`<button class="linha" style="min-height:52px" data-acao="corrigir" data-id="${x.id}"><span>${rotuloDaSerie(x)}${r && recordes.includes(r.id) && html`<small>Recorde</small>`}</span><em style="${r ? 'color:var(--tinta)' : ''}">${r ? resultado(r) : 'não feita'}</em>${icone('seguir')}</button>`;
      })}</div>`)}<div style="height:28px"></div></div>`;
  },
  acoes: {
    corrigir({ id }) {
      const s = L.sessao(parametros().id);
      const exercicio = s.exercicios.find((e) => e.series.some((x) => x.id === id));
      editarSerie(s, exercicio, exercicio.series.find((x) => x.id === id), L.registrosDe(s.id).find((r) => r.serieId === id), desenhar);
    },
    mais() {
      const s = L.sessao(parametros().id);
      abrirFolha(html`<h2>${s.treinoNome}</h2><label class="campo-t">Dia do treino<input type="date" name="dia" value="${s.dia}" max="${diaEmSaoPaulo()}"></label>
        <button class="cta" data-acao="salvar">Salvar o dia</button><button class="txt perigo-txt" data-acao="apagar">Apagar este treino</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
        async salvar(_, f) {
          const dia = f.querySelector('[name=dia]').value;
          if (!dia || dia > diaEmSaoPaulo()) return false;
          await L.salvar('sessoes', { ...s, dia });
          desenhar();
        },
        async apagar() {
          if (!(await perguntar({ titulo: 'Apagar este treino?', texto: 'As séries, os recordes e o XP dele somem do histórico. Não dá para desfazer.', sim: 'Apagar', perigo: true }))) return false;
          await L.excluirSessao(s.id);
          ir('historico');
        },
      });
    },
  },
  depois(_, p) { ultimos = p; },
};
let ultimos = {};
const parametros = () => ultimos;
