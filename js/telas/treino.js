// O treino em andamento: série da vez, drop, descanso e resumo final.
import * as L from '../dados/loja.js';
import { lerNumero } from '../numeros.js';
import { calcularMeta, cargaDoDrop, INCREMENTO_PADRAO, sugerirFolga } from '../regras/meta.js';
import {
  contaComoFeito, DESCANSO_ENTRE_PARTES, descansoDoExercicio, fazerAgora, listarSeries,
  PARTES_REST_PAUSE, pularSeries, segundosRestantes, serieDaVez,
} from '../regras/sessao.js';
import { liberarSom, tocarAviso } from '../som.js';
import { manterTelaAcesa } from '../tela-acesa.js';
import { ajustarExercicio } from './exercicio.js';
import { animarBarra } from './inicio.js';
import { desenhar, ignorarToques, ir, telaAtual } from './navegacao.js';
import { editarSerie } from './registro.js';
import { abrirFolha, avisar, campo, cor, explicar, faixa, html, icone, kg, perguntar, plural, resultado, rotuloDaSerie, tempo, TIPOS } from './ui.js';

let rascunho = null; // o que está digitado e ainda não foi confirmado
let relogio = null;
const RAIO = 150;
const VOLTA = 2 * Math.PI * RAIO;

function situacao() {
  const s = L.sessaoAtual();
  const registros = L.registrosDe(s.id);
  const vez = s.parcial ? listarSeries(s).find(({ serie }) => serie.id === s.parcial.serieId) : serieDaVez(s, registros);
  const etapa = s.descanso ? 'descanso' : !vez ? 'fim' : s.parcial?.drop ? 'drop' : 'serie';
  return { s, registros, vez, etapa };
}
const ajustesDo = (exercicio) => L.exercicio(exercicio.exercicioId) ?? { incremento: INCREMENTO_PADRAO, composto: false };
const configDe = (s) => L.programas().find((p) => p.id === s.programaId).config;

function metaDa(s, registros, { exercicio, serie }) {
  const historico = L.historicoDaSerie(exercicio.exercicioId, serie.chave, s.id);
  const top = registros.findLast((r) => r.exercicioId === exercicio.exercicioId && r.tipo === 'top');
  return {
    ultima: historico.at(-1) ?? null,
    ...calcularMeta({ serie, historico, incremento: ajustesDo(exercicio).incremento, semana: s.semana, config: configDe(s), cargaTopHoje: top?.carga }),
  };
}
const textoDaMeta = ({ carga, reps }, serie) =>
  serie.pesoCorporal ? (reps ? `${reps} reps` : 'Máximo de reps') : `${carga ? kg(carga) : 'Escolha a carga'}${reps ? ` x ${reps}` : ''}`;
const rotulo = (serie, tecnica) => (serie.tipo === 'restpause' && !tecnica ? 'Série normal' : serie.drop && !tecnica ? rotuloDaSerie({ ...serie, drop: false }) : rotuloDaSerie(serie));

// ---- telas
export const treino = {
  classe: () => cor(L.sessaoAtual()?.letra),
  desenhar() {
    const x = situacao();
    return { serie: telaSerie, drop: telaDrop, descanso: telaDescanso, fim: telaFim }[x.etapa](x);
  },
  depois(raiz) {
    clearInterval(relogio);
    const { etapa } = situacao();
    manterTelaAcesa(true);
    raiz.oninput = null;
    if (etapa === 'descanso') { baterRelogio(true); relogio = setInterval(baterRelogio, 250); }
    if (etapa === 'serie' || etapa === 'drop') {
      const conferir = () => {
        const v = lerCampos(raiz);
        rascunho = { ...rascunho, ...v };
        raiz.querySelector('[data-acao=feita],[data-acao=dropFeito]').disabled = !(v.reps > 0 && Number.isInteger(v.reps) && (v.carga === undefined || v.carga > 0));
      };
      raiz.oninput = conferir;
      conferir();
    }
  },
  acoes: {
    feita, dropFeito, semDrop: () => encerrarSerie(situacao(), {}),
    encerrarPartes: () => { const x = situacao(); return concluirSerie(x, x.s.parcial.carga, x.s.parcial.reps); },
    usarAlternativa({ carga, reps }) { rascunho = { ...rascunho, carga: Number(carga), reps: Number(reps) }; desenhar(); },
    explicar: ({ id }) => explicar(...TIPOS[id]),
    lista: abrirLista, desfazer, sair,
    async mais30() {
      const { s } = situacao();
      const fim = Math.max(s.descanso.fim, Date.now()) + 30000;
      await L.salvar('sessoes', { ...s, descanso: { ...s.descanso, fim, total: Math.max(s.descanso.total, Math.ceil((fim - Date.now()) / 1000)) } });
      desenhar();
    },
    async proxima() {
      liberarSom(L.ajuste('somNoSilencioso', false));
      await L.salvar('sessoes', { ...situacao().s, descanso: null });
      ignorarToques();
      desenhar();
    },
    mudarDescanso: () => ajustarExercicio(situacao().s.descanso.exercicioId, desenhar),
    concluir,
  },
};

function topo(s, registros, esquerda, titulo) {
  const series = listarSeries(s);
  const feitas = new Set(registros.map((r) => r.serieId));
  return html`<div class="topo">${esquerda}<span>${titulo}</span><button class="ic" data-acao="lista" aria-label="Ver o treino">${icone('lista')}</button></div>
    <div class="seg" aria-hidden="true">${series.map(({ serie }) => html`<i class="${feitas.has(serie.id) ? 'on' : serie.pulada ? 'pulada' : ''}"></i>`)}</div>`;
}
const botaoSair = html`<button class="ic" data-acao="sair" aria-label="Sair do treino">${icone('fechar')}</button>`;
const botaoDesfazer = html`<button class="ic" data-acao="desfazer" aria-label="Desfazer a última série">${icone('desfazer')}</button>`;

function telaSerie({ s, registros, vez }) {
  const { exercicio, serie } = vez;
  const m = metaDa(s, registros, vez);
  const partes = m.tecnica === 'restpause' ? s.parcial?.reps ?? [] : null;
  const parte = partes?.length ?? 0;
  if (rascunho?.serieId !== serie.id || rascunho.parte !== parte) {
    const reps = parte ? m.ultima?.reps[parte] ?? Math.max(1, Math.round(partes[0] * (parte === 1 ? 0.4 : 0.3))) : m.reps;
    rascunho = { serieId: serie.id, parte, carga: m.carga, reps };
  }
  const { incremento } = ajustesDo(exercicio);
  const posicao = listarSeries(s).findIndex((x) => x.serie.id === serie.id) + 1;
  const tipo = m.tecnica === null && serie.tipo === 'restpause' ? 'normal' : serie.tipo;
  return html`${topo(s, registros, registros.length || parte ? botaoDesfazer : botaoSair, `Série ${posicao} de ${listarSeries(s).length}`)}
    <div class="meio serie"><h1>${exercicio.nome}</h1>
      <div class="tipos"><button class="tipo" data-acao="explicar" data-id="${m.tecnica === 'drop' ? 'drop' : tipo}">${rotulo(serie, m.tecnica)}</button><span>${faixa(serie)}</span></div>
      ${m.reserva && html`<p class="reserva">Hoje é leve: pare com ${m.reserva} reps na reserva, sem ir à falha</p>`}
      ${serie.comoFazer && html`<p class="suave">${serie.comoFazer}</p>`}</div>
    <div class="pe" style="gap:4px">
      ${parte > 0 ? html`<div class="partes">${Array.from({ length: PARTES_REST_PAUSE }, (_, i) => html`<span class="${i === parte ? 'agora' : ''}"><small>Parte ${i + 1}</small>${partes[i] ?? '–'}</span>`)}</div>` : html`
      <div class="vez">${m.ultima && html`<span class="suave">Última vez</span><b>${resultado(m.ultima)}</b>`}
        <span class="suave">Meta de hoje</span><span><b>${m.pedirCarga ? (m.reserva ? 'Escolha uma carga leve' : 'Escolha a carga') : textoDaMeta(m, serie)}</b>${m.alternativa && html` <button class="sub" style="min-height:44px;margin:-6px 0" data-acao="usarAlternativa" data-carga="${m.alternativa.carga}" data-reps="${m.alternativa.reps}">ou ${kg(m.alternativa.carga)} x ${m.alternativa.reps}</button>`}</span></div>`}
      ${!serie.pesoCorporal && !parte && campo({ nome: 'carga', valor: rascunho.carga, rotulo: 'kg', passo: incremento, inicial: incremento * 4, decimal: true })}
      ${campo({ nome: 'reps', valor: rascunho.reps, rotulo: parte ? `reps com ${kg(s.parcial.carga)}` : 'reps', passo: 1, inicial: serie.repsMin ?? 10 })}
      <button class="cta" data-acao="feita">${partes && parte < PARTES_REST_PAUSE - 1 ? `Parte ${parte + 1} feita` : 'Série feita'}</button>
      ${parte > 0 && html`<button class="txt" data-acao="encerrarPartes">Parar por aqui</button>`}</div>`;
}

function telaDrop({ s, registros, vez }) {
  const { exercicio, serie } = vez;
  const { incremento } = ajustesDo(exercicio);
  if (rascunho?.serieId !== serie.id || rascunho.parte !== 'drop') {
    const { ultima } = metaDa(s, registros, vez);
    rascunho = {
      serieId: serie.id, parte: 'drop', carga: cargaDoDrop(s.parcial.carga, configDe(s).reducaoDrop, incremento),
      reps: ultima?.drop?.reps ?? Math.max(1, Math.round(s.parcial.reps / 2)),
    };
  }
  return html`${topo(s, registros, botaoDesfazer, 'Sem descansar')}
    <div class="meio serie"><h1>${exercicio.nome}</h1><div class="tipos"><button class="tipo" data-acao="explicar" data-id="drop">Drop</button><span>até a falha</span></div>
      <p class="suave">Tire 30% da carga e continue.</p></div>
    <div class="pe" style="gap:4px">${campo({ nome: 'carga', valor: rascunho.carga, rotulo: 'kg', passo: incremento, decimal: true })}
      ${campo({ nome: 'reps', valor: rascunho.reps, rotulo: 'reps extras', passo: 1 })}
      <button class="cta" data-acao="dropFeito">Drop feito</button><button class="txt" data-acao="semDrop">Não fiz o drop</button></div>`;
}

function telaDescanso({ s, registros }) {
  const vez = s.parcial ? { ...listarSeries(s).find(({ serie }) => serie.id === s.parcial.serieId) } : serieDaVez(s, registros);
  const mesmo = vez.exercicio.exercicioId === s.descanso.exercicioId;
  const titulo = s.descanso.entrePartes ? `Parte ${s.parcial.reps.length + 1} de ${PARTES_REST_PAUSE}` : null;
  const m = metaDa(s, registros, vez);
  return html`${topo(s, registros, botaoDesfazer, html`<span data-t="titulo">Descanso</span>`)}
    <div class="centro"><div class="roda"><svg viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="${RAIO}" fill="none" stroke="var(--linha)" stroke-width="62"/><circle class="arco" cx="200" cy="200" r="${RAIO}" fill="none" stroke="var(--k)" stroke-width="62" stroke-dasharray="${VOLTA}" transform="rotate(-90 200 200)"/><circle cx="200" cy="200" r="174" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="4"/></svg><time role="timer"></time></div>
      ${!s.descanso.entrePartes && html`<button class="txt suave" style="width:auto" data-acao="mudarDescanso">Mudar o descanso</button>`}</div>
    <div class="pe"><div><p class="suave">A seguir</p><h2>${titulo ?? (mesmo ? rotulo(vez.serie, m.tecnica) : vez.exercicio.nome)}</h2>
      <p style="font-size:24px;font-weight:600;margin-top:4px">${titulo ? kg(s.parcial.carga) : `${mesmo ? '' : `${rotulo(vez.serie, m.tecnica)}, `}${textoDaMeta(m, vez.serie)}`}</p></div>
      <div class="dupla"><button class="sec" data-acao="mais30">+30 s</button><button class="cta" data-acao="proxima" data-t="botao">Pular</button></div></div>
    <span role="status" style="position:absolute;clip-path:inset(50%)" data-t="fala"></span>`;
}

let avisado = 0; // horário de término que já tocou
function baterRelogio(primeira = false) {
  const s = L.sessaoAtual();
  const raiz = document.getElementById('app');
  if (telaAtual() !== 'treino' || !s?.descanso) return clearInterval(relogio);
  const agora = Date.now();
  const resta = segundosRestantes(s.descanso, agora);
  raiz.querySelector('time').textContent = tempo(resta);
  raiz.querySelector('.arco').style.strokeDashoffset = VOLTA * (1 - Math.min(1, Math.max(0, (s.descanso.fim - agora) / 1000 / s.descanso.total)));
  if (resta > 0 || raiz.classList.contains('acabou')) return;
  raiz.classList.add('acabou');
  raiz.querySelector('[data-t=titulo]').textContent = 'Hora da série';
  raiz.querySelector('[data-t=fala]').textContent = 'Hora da série';
  raiz.querySelector('[data-t=botao]').textContent = s.descanso.entrePartes ? 'Próxima parte' : 'Próxima série';
  // Se o tempo acabou enquanto o app estava fechado, só muda a cor.
  if (avisado !== s.descanso.fim && agora - s.descanso.fim < 3000 && primeira !== true) tocarAviso();
  avisado = s.descanso.fim;
}

function telaFim({ s, registros }) {
  const total = listarSeries(s).length;
  const conta = contaComoFeito({ ...s, estado: 'concluida' }, registros.length);
  const antes = L.progresso();
  const p = L.progressoComTreinoAtual();
  const g = p.xpPorSessao.get(s.id) ?? { treino: 0, recordes: 0, meta: 0 };
  const recordes = p.recordes.get(s.id) ?? [];
  const nomes = listarSeries(s).filter(({ serie }) => recordes.includes(registros.find((r) => r.serieId === serie.id)?.id)).map(({ exercicio }) => exercicio.nome);
  const puladas = total - registros.length;
  return html`${topo(s, registros, registros.length ? botaoDesfazer : botaoSair, '')}
    <div class="meio"><h1 style="margin-top:20px;font-size:54px">${conta ? 'Treino feito' : 'Encerrar assim?'}</h1>
      <p style="font-size:22px;margin-top:6px">${s.treinoNome}, ${registros.length} de ${plural(total, 'série', 'séries')}</p>
      ${!conta && html`<p class="caixa">Com menos da metade das séries, este treino fica no histórico, mas não dá XP e o próximo continua sendo ${s.treinoNome}.</p>`}
      ${conta && html`<ul class="caixa ganho"><li><span>Treino concluído</span><b>${g.treino ? `+${g.treino} XP` : 'já teve XP hoje'}</b></li>
        ${recordes.length > 0 && html`<li><span>${plural(recordes.length, 'recorde', 'recordes')}</span><b>+${g.recordes} XP</b></li>`}
        ${g.meta > 0 && html`<li><span>Meta da semana batida</span><b>+${g.meta} XP</b></li>`}</ul>
      <div class="lin"><b>Nível ${p.nivel}, ${p.titulo}</b><span class="suave">faltam ${p.falta} XP</span></div><div class="xp"><i style="width:${Math.round(p.fracao * 100)}%"></i></div>`}
      ${conta && p.nivel > antes.nivel && html`<div class="caixa nivel-novo ${cor(s.letra)}" style="background:var(--k);color:var(--kt,#fff)"><h2>Você subiu para o nível ${p.nivel}</h2>${p.titulo !== antes.titulo && html`<p>Novo título: ${p.titulo}</p>`}</div>`}
      ${nomes.length > 0 && html`<p class="secao">Recordes de hoje</p><ul>${nomes.map((n) => html`<li>${n}</li>`)}</ul>`}
      ${conta && precisaDeFolga(s) && html`<div class="caixa"><h3>Que tal um dia de folga?</h3><p>Seu top set caiu em dois treinos seguidos de ${s.treinoNome}. Descansar amanhã pode ajudar.</p></div>`}</div>
    <div class="pe"><button class="cta" data-acao="concluir">Concluir treino</button>${puladas > 0 && html`<button class="txt" data-acao="lista">Ver ${plural(puladas, 'série que faltou', 'séries que faltaram')}</button>`}</div>`;
}

function precisaDeFolga(s) {
  const tops = listarSeries(s).filter(({ serie }) => serie.tipo === 'top');
  return sugerirFolga(tops.map(({ exercicio, serie }) => {
    const hoje = L.registrosDe(s.id).find((r) => r.serieId === serie.id);
    return hoje ? [...L.historicoDaSerie(exercicio.exercicioId, serie.chave, s.id), hoje] : [];
  }));
}

// ---- ações
function lerCampos(raiz) {
  const carga = raiz.querySelector('[name=carga]');
  return { reps: lerNumero(raiz.querySelector('[name=reps]').value), ...(carga && { carga: lerNumero(carga.value) }) };
}

async function feita() {
  liberarSom(L.ajuste('somNoSilencioso', false));
  document.activeElement?.blur();
  const x = situacao();
  const { s, vez, registros } = x;
  const v = lerCampos(document.getElementById('app'));
  const { tecnica } = metaDa(s, registros, vez);
  const carga = vez.serie.pesoCorporal ? null : s.parcial?.carga ?? v.carga;
  const reps = [...(s.parcial?.reps ?? []), v.reps];
  if (tecnica === 'restpause' && reps.length < PARTES_REST_PAUSE) {
    await L.salvar('sessoes', {
      ...s, parcial: { serieId: vez.serie.id, carga, reps },
      descanso: { fim: Date.now() + DESCANSO_ENTRE_PARTES * 1000, total: DESCANSO_ENTRE_PARTES, entrePartes: true, exercicioId: vez.exercicio.exercicioId },
    });
    ignorarToques();
    return desenhar();
  }
  await concluirSerie(x, carga, reps, tecnica);
}

async function concluirSerie({ s, vez: { exercicio, serie } }, carga, reps, tecnica = null) {
  const registro = {
    id: crypto.randomUUID(), sessaoId: s.id, serieId: serie.id, exercicioId: exercicio.exercicioId, chave: serie.chave, tipo: serie.tipo,
    repsMin: serie.repsMin, repsMax: serie.repsMax, pesoCorporal: serie.pesoCorporal, readaptacao: s.readaptacao,
    quando: Date.now(), carga, reps, drop: null,
  };
  const comDrop = tecnica === 'drop';
  const nova = comDrop
    ? { ...s, descanso: null, parcial: { serieId: serie.id, registroId: registro.id, drop: true, carga, reps: reps[0] } }
    : { ...s, parcial: null, descanso: descansoDepois(s, exercicio, serie) };
  await L.salvarSerie(nova, registro);
  rascunho = null;
  ignorarToques();
  desenhar();
  if (L.recordesDe(nova).includes(registro.id)) avisar(`Recorde! ${resultado(registro)}`, 'recorde');
}

function descansoDepois(s, exercicio, serie) {
  const feitas = [...L.registrosDe(s.id), { serieId: serie.id }];
  if (!serieDaVez(s, feitas)) return null; // era a última
  const total = descansoDoExercicio(ajustesDo(exercicio), L.descansoPadrao());
  return { fim: Date.now() + total * 1000, total, entrePartes: false, exercicioId: exercicio.exercicioId };
}

function dropFeito() {
  liberarSom(L.ajuste('somNoSilencioso', false));
  const { carga, reps } = lerCampos(document.getElementById('app'));
  return encerrarSerie(situacao(), { drop: { carga, reps } });
}
async function encerrarSerie({ s, registros, vez: { exercicio, serie } }, mudanca) {
  const registro = registros.find((r) => r.id === s.parcial.registroId);
  await L.salvarSerie({ ...s, parcial: null, descanso: descansoDepois(s, exercicio, serie) }, { ...registro, ...mudanca });
  rascunho = null;
  ignorarToques();
  desenhar();
}

async function desfazer() {
  const { s, registros } = situacao();
  const limpa = { ...s, parcial: null, descanso: null };
  if (s.parcial?.reps && !s.parcial.drop) {
    const reps = s.parcial.reps.slice(0, -1);
    const desfeita = s.parcial.reps.at(-1);
    await L.salvar('sessoes', { ...limpa, parcial: reps.length ? { ...s.parcial, reps } : null });
    rascunho = { serieId: s.parcial.serieId, parte: reps.length, carga: s.parcial.carga, reps: desfeita };
  } else {
    const ultimo = registros.at(-1);
    if (!ultimo) return;
    await L.desfazerSerie(limpa, ultimo.id);
    rascunho = { serieId: ultimo.serieId, parte: 0, carga: ultimo.carga, reps: ultimo.reps[0] };
  }
  ignorarToques();
  desenhar();
  avisar('Desfeito. Corrija e confirme de novo.');
}

function sair() {
  const { s, registros } = situacao();
  abrirFolha(html`<h2>Sair do treino?</h2><button class="cta" data-acao="fechar">Continuar treinando</button>
    <button class="sec" data-acao="depois">Voltar depois</button>
    ${registros.length > 0 && html`<button class="sec" data-acao="encerrar">Encerrar agora</button>`}
    <button class="txt perigo-txt" data-acao="descartar">Descartar este treino</button>`, {
    depois() { parar(); ir('inicio'); },
    async encerrar() {
      const feitas = new Set(registros.map((r) => r.serieId));
      await L.salvar('sessoes', { ...pularSeries(s, listarSeries(s).map(({ serie }) => serie.id).filter((id) => !feitas.has(id))), descanso: null, parcial: null });
      desenhar();
    },
    async descartar() {
      if (registros.length && !(await perguntar({ titulo: 'Descartar este treino?', texto: `${plural(registros.length, 'série será apagada', 'séries serão apagadas')}.`, sim: 'Descartar', perigo: true }))) return false;
      await L.excluirSessao(s.id);
      parar();
      ir('inicio');
    },
  });
}

export function parar() {
  clearInterval(relogio);
  rascunho = null;
  manterTelaAcesa(false);
}

async function concluir() {
  const { s } = situacao();
  await L.salvar('sessoes', { ...s, estado: 'concluida', fim: new Date().toISOString(), descanso: null, parcial: null });
  parar();
  animarBarra();
  ir('inicio');
}

function abrirLista() {
  const { s, registros, vez } = situacao();
  const feito = new Map(registros.map((r) => [r.serieId, r]));
  const f = abrirFolha(html`<div class="lin"><h2>Treino de hoje</h2><button class="ic" data-acao="fechar" aria-label="Fechar">${icone('fechar')}</button></div>
    ${s.exercicios.map((e, i) => {
      const falta = e.series.some((x) => !feito.has(x.id));
      const agora = vez?.exercicio === e;
      return html`<div class="${cor(s.letra)}"><div class="lin" style="min-height:44px"><h3>${e.nome}</h3>${falta && !agora && !s.parcial && html`<button class="sub" style="flex:none" data-acao="agora" data-id="${i}">Fazer agora</button>`}</div>
        <div class="lista">${e.series.map((x) => {
          const r = feito.get(x.id);
          return html`<button class="linha" style="min-height:48px" ${r ? html`data-acao="editar" data-id="${x.id}"` : html`disabled`}>
            <i class="estado ${r ? 'ok' : ''}">${r && icone('certo')}</i><span>${rotuloDaSerie(x)}</span><em>${r ? resultado(r) : x.pulada ? 'pulada' : agora && vez.serie === x ? 'agora' : ''}</em></button>`;
        })}</div></div>`;
    })}
    ${vez && !s.parcial && html`<button class="sec" data-acao="pular" data-id="serie">Pular esta série</button><button class="sec" data-acao="pular" data-id="exercicio">Pular ${vez.exercicio.nome}</button>
      <button class="txt" data-acao="ajustar">Ajustar ${vez.exercicio.nome}</button>`}
    <button class="txt" data-acao="sair">Sair do treino</button>`, {
    async agora({ id }) { rascunho = null; await L.salvar('sessoes', { ...fazerAgora(s, registros, Number(id)), descanso: s.descanso }); desenhar(); },
    editar({ id }) {
      const { exercicio, serie } = listarSeries(s).find((x) => x.serie.id === id);
      editarSerie(s, exercicio, serie, feito.get(id), aoCorrigir);
    },
    async pular({ id }) {
      const ids = id === 'serie' ? [vez.serie.id] : vez.exercicio.series.map((x) => x.id).filter((x) => !feito.has(x));
      const nova = pularSeries(s, ids);
      await L.salvar('sessoes', { ...nova, descanso: serieDaVez(nova, registros) ? s.descanso : null });
      rascunho = null;
      desenhar();
    },
    ajustar: () => ajustarExercicio(vez.exercicio.exercicioId, () => { rascunho = null; desenhar(); }),
    sair,
  });
  f.querySelector('em:not(:empty)')?.closest('.linha').scrollIntoView({ block: 'nearest' });
}

// Uma série apagada pode deixar o descanso ou o drop sem sentido.
async function aoCorrigir() {
  const s = L.sessaoAtual();
  const registros = L.registrosDe(s.id);
  const dropPerdido = s.parcial?.drop && !registros.some((r) => r.id === s.parcial.registroId);
  if (dropPerdido) await L.salvar('sessoes', { ...s, parcial: null });
  rascunho = null; // o back-off pode ter mudado com o top set
  desenhar();
}
