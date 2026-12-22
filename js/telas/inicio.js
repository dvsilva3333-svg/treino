import * as L from '../dados/loja.js';
import { diaEmSaoPaulo, escreverDia } from '../datas.js';
import { NOME_DO_APP } from '../../config.js';
import { faseDeReadaptacao, semanaDoPrograma } from '../regras/programa.js';
import { criarSessao, listarSeries } from '../regras/sessao.js';
import { liberarSom } from '../som.js';
import { ir } from './navegacao.js';
import { baixarModelo, escolherPlanilha } from './importar.js';
import { abrirFolha, cor, html, icone, perguntar, plural } from './ui.js';

const DISCO = html`<svg class="disco" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="198" fill="currentColor"/><circle cx="200" cy="200" r="176" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="5"/><circle cx="200" cy="200" r="104" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="12"/><circle cx="200" cy="200" r="76" fill="var(--linha)"/><circle cx="200" cy="200" r="60" fill="var(--metal)"/><circle cx="200" cy="200" r="30" fill="var(--fundo)"/>${[45, 135, 225, 315].map((g) => html`<rect x="188" y="46" width="24" height="42" rx="12" fill="#000" fill-opacity=".2" transform="rotate(${g} 200 200)"/>`)}</svg>`;

let acabouDeTreinar = false;
export const animarBarra = () => { acabouDeTreinar = true; };

const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const noIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
let seguirNoNavegador = false;

export const inicio = {
  aba: 'inicio',
  desenhar() {
    const emAndamento = L.sessaoAtual();
    const treinos = L.treinosDoPrograma();
    if (!emAndamento && !treinos.some((t) => t.exercicios.length)) return primeiraVez();

    const treino = emAndamento ? { ...emAndamento, nome: emAndamento.treinoNome } : L.proximo();
    const p = L.progresso();
    const barra = html`<div class="barra" role="img" aria-label="${p.semana.feitos} de ${p.semana.meta} treinos nesta semana">
      ${Array.from({ length: Math.max(p.semana.meta, p.semana.feitos) }, (_, i) => p.semana.letras[i]
        ? html`<i class="${cor(p.semana.letras[i])} ${acabouDeTreinar && i === p.semana.feitos - 1 ? 'nova' : ''}"></i>` : html`<i class="v"></i>`)}
      <b>${p.semana.feitos} de ${p.semana.meta}</b></div>`;
    acabouDeTreinar = false;

    const programa = L.programaAtivo();
    const semana = emAndamento?.semana ?? semanaDoPrograma(L.feitasNoPrograma().length);
    const fase = programa && faseDeReadaptacao(semana, programa.config);
    const series = listarSeries(treino).length;
    return html`<div class="${cor(treino.letra)}" style="display:contents">${DISCO}<div class="inicio">
      <div class="data">${escreverDia(diaEmSaoPaulo(), { weekday: 'long' })}, ${escreverDia(diaEmSaoPaulo(), { day: 'numeric', month: 'short' }).replace(' de ', ' ').replace('.', '')}</div>
      <h1 class="gigante ${treino.nome.length > 9 ? 'longo' : ''}">${treino.nome}</h1>
      <p style="font-size:23px;margin-top:10px">${plural(treino.exercicios.length, 'exercício', 'exercícios')}, ${plural(series, 'série', 'séries')}${fase && ` · semana ${semana}, leve`}</p>
      ${barra}
      <div class="lin" style="margin-top:18px"><b>Nível ${p.nivel}, ${p.titulo}</b><span class="suave">faltam ${p.falta} XP</span></div>
      <div class="xp"><i style="width:${Math.round(p.fracao * 100)}%"></i></div>
    </div></div>
    <div class="pe com-abas"><button class="cta" data-acao="${emAndamento ? 'continuar' : 'comecar'}">${emAndamento ? 'Continuar treino' : 'Começar treino'}</button>
      ${!emAndamento && html`<button class="txt" data-acao="outro">Escolher outro treino</button>`}</div>`;
  },
  acoes: {
    comecar: () => comecar(L.proximo()),
    continuar() { liberarSom(L.ajuste('somNoSilencioso', false)); ir('treino'); },
    outro() {
      const ultimo = (t) => L.sessoesConcluidas().find((s) => s.treinoId === t.id);
      const treinos = L.treinosDoPrograma().filter((t) => t.exercicios.length);
      abrirFolha(html`<h2>Qual treino?</h2><div class="lista">${treinos.map((t) => html`
        <button class="linha ${cor(t.letra)}" data-acao="escolher" data-id="${t.id}"><i class="bola" style="font-style:normal">${t.letra}</i><span><b>${t.nome}</b><small>${ultimo(t) ? `Último: ${escreverDia(ultimo(t).dia, { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Ainda não feito'}</small></span>${icone('seguir')}</button>`)}</div>
        <button class="sec" data-acao="fechar">Cancelar</button>`,
      { escolher: ({ id }) => { comecar(L.treino(id)); } });
    },
    importar: () => escolherPlanilha(),
    modelo: () => baixarModelo(),
    montar: () => ir('treinos'),
    navegador() { seguirNoNavegador = true; ir('inicio'); },
  },
};

async function comecar(treino) {
  liberarSom(L.ajuste('somNoSilencioso', false));
  const dia = diaEmSaoPaulo();
  if (L.sessoesConcluidas().some((s) => s.dia === dia && s.origem === 'app') && !(await perguntar({
    titulo: 'Treinar de novo hoje?', texto: 'Você já fez um treino hoje. Só o primeiro do dia dá XP e conta para a semana.', sim: 'Começar mesmo assim',
  }))) return;
  await L.salvar('sessoes', criarSessao({
    id: crypto.randomUUID(), treino, programa: L.programaAtivo(), numero: L.feitasNoPrograma().length + 1,
    dia, inicio: new Date().toISOString(),
  }));
  ir('treino');
}

function primeiraVez() {
  if (noIphone() && !instalado() && !seguirNoNavegador) {
    return html`<div class="cor-A" style="display:contents">${DISCO}</div><div class="vazio"><h1>Primeiro, instale o ${NOME_DO_APP}</h1>
      <p style="font-size:21px">O app instalado guarda os dados separado do Safari. Comece já por ele:</p>
      <ol class="passos" style="padding:0"><li>No Safari, toque em Compartilhar (pode estar dentro de •••)</li><li>Escolha “Adicionar à Tela de Início”</li><li>Abra o ${NOME_DO_APP} pelo ícone novo</li></ol>
      <button class="txt sub" data-acao="navegador">Usar no Safari mesmo assim</button></div>`;
  }
  return html`<div class="cor-A" style="display:contents">${DISCO}</div><div class="vazio"><h1>Vamos montar seu treino</h1>
    <p style="font-size:21px" class="suave">Traga sua planilha ou crie os treinos aqui.</p>
    <button class="txt sub" style="align-self:flex-start;width:auto;padding-inline:0" data-acao="modelo">Baixar modelo de planilha</button></div>
    <div class="pe com-abas"><button class="cta" data-acao="importar">Importar planilha</button><button class="txt" data-acao="montar">Montar à mão</button></div>`;
}
