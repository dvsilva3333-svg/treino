// Montar à mão: treinos, exercícios e séries. Cada mudança é salva na hora, e o
// histórico não muda, porque cada treino feito guarda a própria cópia.
import * as L from '../dados/loja.js';
import { simplificar, sugerirAjustes } from '../dados/importador.js';
import { lerNumero, formatarNumero } from '../numeros.js';
import { CONFIG_PADRAO } from '../regras/programa.js';
import { numerarSeries } from '../regras/sessao.js';
import { ajustarExercicio } from './exercicio.js';
import { desenhar, ir } from './navegacao.js';
import { abrirFolha, avisar, cor, faixa, html, icone, kg, perguntar, plural, rotuloDaSerie, TIPOS } from './ui.js';

const topo = (titulo) => html`<div class="topo"><button class="ic" data-acao="voltar" aria-label="Voltar">${icone('voltar')}</button><span>${titulo}</span><i class="ic"></i></div>`;
let p = {}; // parâmetros da tela aberta
const guardar = (_, params) => { p = params; };

function mover(lista, i, passo) {
  const nova = [...lista];
  const [x] = nova.splice(i, 1);
  nova.splice(i + passo, 0, x);
  return nova;
}
// Menu de um item: subir, descer, duplicar, excluir.
function menu({ titulo, i, total, extra, acoes }) {
  const b = (acao, ic, texto, classe = '') => html`<button class="linha ${classe}" data-acao="${acao}">${icone(ic)}<span><b>${texto}</b></span></button>`;
  abrirFolha(html`<h2>${titulo}</h2><div class="lista">${extra}${i > 0 && b('subir', 'subir', 'Mover para cima')}${i < total - 1 && b('descer', 'descer', 'Mover para baixo')}
    ${b('duplicar', 'copiar', 'Duplicar')}${b('excluir', 'lixo', 'Excluir', 'perigo-txt')}</div><button class="sec" data-acao="fechar">Cancelar</button>`, acoes);
}
const itemComMenu = (abrir, conteudo, id, nome) => html`<div class="linha" style="padding:0"><button class="linha" style="background:none" data-acao="${abrir}" data-id="${id}">${conteudo}</button><button class="ic" style="width:52px;height:52px" data-acao="menu" data-id="${id}" aria-label="Opções de ${nome}">${icone('pontos')}</button></div>`;

function pedirNome({ titulo, valor = '', sugestoes = [], sim = 'Salvar' }, aoSalvar) {
  const f = abrirFolha(html`<h2>${titulo}</h2><label class="campo-t">Nome<input name="nome" value="${valor}" maxlength="60" autocomplete="off" autocapitalize="sentences" list="sugestoes" enterkeyhint="done"></label>
    <datalist id="sugestoes">${sugestoes.map((s) => html`<option value="${s}">`)}</datalist>
    <button class="cta" data-acao="salvar">${sim}</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
    async salvar(_, folha) {
      const nome = folha.querySelector('input').value.trim();
      if (!nome) { avisar('Escreva um nome.'); return false; }
      return aoSalvar(nome);
    },
  });
  f.querySelector('input').focus();
}

async function programa() {
  const atual = L.programaAtivo();
  if (atual) return atual;
  const novo = { id: crypto.randomUUID(), nome: 'Meu treino', criadoEm: new Date().toISOString(), ativo: true, config: { ...CONFIG_PADRAO, readaptacao: [] }, datas: [], regras: [] };
  await L.salvar('programas', novo);
  return novo;
}
function letraLivre(nome) {
  const usadas = L.treinosDoPrograma().map((t) => t.letra);
  const doNome = nome.match(/^([A-Z])(?:\s|$)/)?.[1];
  return doNome ?? [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !usadas.includes(l)) ?? 'Z';
}

// ---- lista de treinos
export const treinos = {
  desenhar() {
    const lista = L.treinosDoPrograma();
    const outros = L.programas().length > 1;
    return html`${topo('Meus treinos')}<div class="meio">${lista.length ? html`<div class="lista">${lista.map((t) => html`<div class="${cor(t.letra)}">${itemComMenu('abrir', html`<i class="bola" style="font-style:normal">${t.letra}</i><span><b>${t.nome}</b><small>${plural(t.exercicios.length, 'exercício', 'exercícios')}</small></span>`, t.id, t.nome)}</div>`)}</div>`
      : html`<h1 style="margin-top:20px">Crie o primeiro treino</h1><p class="suave" style="font-size:21px;margin-top:8px">Por exemplo, “A Peito e tríceps”.</p>`}
      ${outros && html`<button class="txt sub" data-acao="programas">Trocar de programa</button>`}</div>
      <div class="pe"><button class="cta" data-acao="novo">Novo treino</button></div>`;
  },
  acoes: {
    voltar: () => ir(L.treinosDoPrograma().length ? 'ajustes' : 'inicio'),
    abrir: ({ id }) => ir('editarTreino', { id }),
    novo: () => pedirNome({ titulo: 'Novo treino', sim: 'Criar' }, async (nome) => {
      const { id: programaId } = await programa();
      const t = { id: crypto.randomUUID(), programaId, nome, letra: letraLivre(nome), ordem: Math.max(-1, ...L.treinosDoPrograma().map((x) => x.ordem)) + 1, arquivado: false, exercicios: [] };
      await L.salvar('treinos', t);
      ir('editarTreino', { id: t.id });
    }),
    menu({ id }) {
      const lista = L.treinosDoPrograma();
      const i = lista.findIndex((t) => t.id === id);
      const t = lista[i];
      const reordenar = async (nova) => { await L.salvar('treinos', ...nova.map((x, ordem) => ({ ...x, ordem }))); desenhar(); };
      menu({
        titulo: t.nome, i, total: lista.length,
        acoes: {
          subir: () => reordenar(mover(lista, i, -1)), descer: () => reordenar(mover(lista, i, 1)),
          duplicar: () => reordenar([...lista.slice(0, i + 1), { ...structuredClone(t), id: crypto.randomUUID(), nome: `${t.nome} (cópia)`, letra: letraLivre('') }, ...lista.slice(i + 1)]),
          async excluir() {
            if (!(await perguntar({ titulo: `Excluir ${t.nome}?`, texto: 'O treino sai do rodízio. O histórico dele continua guardado.', sim: 'Excluir', perigo: true }))) return false;
            await L.excluir('treinos', id);
            desenhar();
          },
        },
      });
    },
    programas() {
      abrirFolha(html`<h2>Qual programa usar?</h2><div class="lista">${L.programas().map((x) => html`<button class="linha" data-acao="usar" data-id="${x.id}"><span><b>${x.nome}</b><small>Criado em ${new Date(x.criadoEm).toLocaleDateString('pt-BR')}</small></span>${x.ativo && html`<em>em uso</em>`}</button>`)}</div><button class="sec" data-acao="fechar">Cancelar</button>`, {
        async usar({ id }) { await L.salvar('programas', ...L.programas().map((x) => ({ ...x, ativo: x.id === id }))); desenhar(); },
      });
    },
  },
};

// ---- um treino
const treinoAberto = () => structuredClone(L.treino(p.id));
async function salvarTreino(t) { await L.salvar('treinos', t); desenhar(); }

export const editarTreino = {
  depois: guardar,
  classe: ({ id }) => cor(L.treino(id)?.letra),
  desenhar({ id }) {
    const t = L.treino(id);
    return html`${topo('')}<div class="meio"><h1>${t.nome}</h1><button class="sub" data-acao="renomear">Mudar o nome</button>
      <div class="lista">${t.exercicios.map((e, i) => itemComMenu('abrir', html`<span><b>${e.nome}</b><small>${e.series.length ? e.series.map((s) => rotuloDaSerie(s)).join(', ') : 'Sem séries'}</small></span>`, i, e.nome))}</div></div>
      <div class="pe"><button class="cta" data-acao="novo">Novo exercício</button></div>`;
  },
  acoes: {
    voltar: () => ir('treinos'),
    abrir: ({ id }) => ir('editarExercicio', { id: p.id, i: Number(id) }),
    renomear() {
      const t = treinoAberto();
      pedirNome({ titulo: 'Nome do treino', valor: t.nome }, (nome) => { salvarTreino({ ...t, nome, letra: nome.match(/^([A-Z])(?:\s|$)/)?.[1] ?? t.letra }); });
    },
    novo: () => pedirNome({ titulo: 'Novo exercício', sim: 'Adicionar', sugestoes: L.exercicios().map((e) => e.nome) }, async (nome) => {
      const t = treinoAberto();
      let e = L.exercicios().find((x) => simplificar(x.nome) === simplificar(nome));
      if (!e) {
        e = { id: crypto.randomUUID(), nome, ...sugerirAjustes(nome), descanso: null };
        await L.salvar('exercicios', e);
      }
      t.exercicios.push({ exercicioId: e.id, nome: e.nome, series: numerarSeries(Array.from({ length: 3 }, () => ({ ...SERIE_NOVA }))) });
      await L.salvar('treinos', t);
      ir('editarExercicio', { id: t.id, i: t.exercicios.length - 1 });
    }),
    menu({ id }) {
      const t = treinoAberto();
      const i = Number(id);
      const com = (exercicios) => salvarTreino({ ...t, exercicios });
      menu({
        titulo: t.exercicios[i].nome, i, total: t.exercicios.length,
        acoes: {
          subir: () => com(mover(t.exercicios, i, -1)), descer: () => com(mover(t.exercicios, i, 1)),
          duplicar: () => com([...t.exercicios.slice(0, i + 1), structuredClone(t.exercicios[i]), ...t.exercicios.slice(i + 1)]),
          async excluir() {
            if (!(await perguntar({ titulo: `Tirar ${t.exercicios[i].nome}?`, texto: 'O histórico do exercício continua guardado.', sim: 'Tirar', perigo: true }))) return false;
            await com(t.exercicios.filter((_, k) => k !== i));
          },
        },
      });
    },
  },
};

// ---- um exercício dentro do treino
const SERIE_NOVA = { tipo: 'normal', drop: false, repsMin: 8, repsMax: 12, cargaAntiga: null, pesoCorporal: false, comoFazer: null };

export const editarExercicio = {
  depois: guardar,
  classe: ({ id }) => cor(L.treino(id)?.letra),
  desenhar({ id, i }) {
    const e = L.treino(id).exercicios[i];
    const c = L.exercicio(e.exercicioId);
    return html`${topo(L.treino(id).nome)}<div class="meio"><h1>${e.nome}</h1><button class="sub" data-acao="renomear">Mudar o nome</button>
      <div class="lista"><button class="linha" data-acao="ajustar">${icone('ajuste')}<span><b>${c.composto ? 'Composto' : 'Isolado'}, sobe ${formatarNumero(c.incremento)} kg</b><small>Tipo, aumento de carga e descanso</small></span>${icone('seguir')}</button></div>
      <div class="lista">${e.series.map((s, k) => itemComMenu('serie', html`<span><b>${rotuloDaSerie(s)}</b><small>${faixa(s)}${s.pesoCorporal ? ', peso corporal' : s.cargaAntiga ? `, antes ${kg(s.cargaAntiga)}` : ''}</small></span>`, k, rotuloDaSerie(s)))}</div></div>
      <div class="pe"><button class="cta" data-acao="nova">Nova série</button></div>`;
  },
  acoes: {
    voltar: () => ir('editarTreino', { id: p.id }),
    ajustar: () => ajustarExercicio(L.treino(p.id).exercicios[p.i].exercicioId, desenhar),
    renomear() {
      const e = L.treino(p.id).exercicios[p.i];
      pedirNome({ titulo: 'Nome do exercício', valor: e.nome }, async (nome) => {
        if (L.exercicios().some((x) => x.id !== e.exercicioId && simplificar(x.nome) === simplificar(nome))) { avisar('Já existe um exercício com esse nome.'); return false; }
        await L.salvar('exercicios', { ...L.exercicio(e.exercicioId), nome });
        await L.salvar('treinos', ...L.todosOsTreinos().filter((t) => t.exercicios.some((x) => x.exercicioId === e.exercicioId))
          .map((t) => ({ ...t, exercicios: t.exercicios.map((x) => (x.exercicioId === e.exercicioId ? { ...x, nome } : x)) })));
        desenhar();
      });
    },
    nova() {
      const s = L.treino(p.id).exercicios[p.i].series;
      return comSeries([...s, { ...(s.at(-1) ?? SERIE_NOVA) }]);
    },
    serie: ({ id }) => editarSerieDoPlano(Number(id)),
    menu({ id }) {
      const k = Number(id);
      const s = L.treino(p.id).exercicios[p.i].series;
      menu({
        titulo: rotuloDaSerie(s[k]), i: k, total: s.length,
        acoes: {
          subir: () => comSeries(mover(s, k, -1)), descer: () => comSeries(mover(s, k, 1)),
          duplicar: () => comSeries([...s.slice(0, k + 1), { ...s[k] }, ...s.slice(k + 1)]),
          async excluir() {
            if (!(await perguntar({ titulo: `Excluir ${rotuloDaSerie(s[k])}?`, sim: 'Excluir', perigo: true }))) return false;
            await comSeries(s.filter((_, x) => x !== k));
          },
        },
      });
    },
  },
};

async function comSeries(series) {
  const t = treinoAberto();
  t.exercicios[p.i].series = numerarSeries(series);
  await salvarTreino(t);
}

function editarSerieDoPlano(k) {
  const series = structuredClone(L.treino(p.id).exercicios[p.i].series);
  const s = series[k];
  const tipoAtual = s.drop ? 'drop' : s.tipo;
  abrirFolha(html`<h2>${rotuloDaSerie(s)}</h2>
    <label class="campo-t">Tipo<select name="tipo">${[['normal', 'Série normal'], ['top', TIPOS.top[0]], ['backoff', TIPOS.backoff[0]], ['restpause', TIPOS.restpause[0]], ['drop', 'Série com drop']].map(([v, n]) => html`<option value="${v}" ${v === tipoAtual ? html`selected` : ''}>${n}</option>`)}</select></label>
    <div class="pares"><label class="campo-t">Reps, mínimo<input name="min" inputmode="numeric" value="${s.repsMin}" placeholder="falha"></label><label class="campo-t">Reps, máximo<input name="max" inputmode="numeric" value="${s.repsMax}" placeholder="falha"></label></div>
    <label class="linha" style="border-radius:14px"><span><b>Só com o peso do corpo</b></span><input type="checkbox" role="switch" name="corpo" ${s.pesoCorporal ? html`checked` : ''}></label>
    <label class="campo-t">Carga que você usava antes, em kg<input name="antiga" inputmode="decimal" value="${s.cargaAntiga ? formatarNumero(s.cargaAntiga) : ''}" placeholder="opcional"></label>
    <label class="campo-t">Como fazer<textarea name="como" maxlength="200" placeholder="opcional">${s.comoFazer}</textarea></label>
    <button class="cta" data-acao="salvar">Salvar</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
    async salvar(_, f) {
      const v = (n) => f.querySelector(`[name=${n}]`).value.trim();
      const [min, max] = [lerNumero(v('min')), lerNumero(v('max'))];
      const semFaixa = !v('min') && !v('max');
      if (!semFaixa && !(Number.isInteger(min) && Number.isInteger(max) && min >= 1 && min <= max)) { avisar('Confira as reps: o mínimo não pode passar do máximo.'); return false; }
      if (v('antiga') && lerNumero(v('antiga')) === null) { avisar('Confira a carga.'); return false; }
      const pesoCorporal = f.querySelector('[name=corpo]').checked;
      series[k] = {
        ...s, tipo: v('tipo') === 'drop' ? 'normal' : v('tipo'), drop: v('tipo') === 'drop', repsMin: semFaixa ? null : min, repsMax: semFaixa ? null : max,
        pesoCorporal, cargaAntiga: pesoCorporal ? null : lerNumero(v('antiga')) || null, comoFazer: v('como') || null,
      };
      await comSeries(series);
    },
  });
}
