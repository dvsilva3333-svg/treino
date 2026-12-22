// Troca de telas. Cada tela é { aba, classe?, desenhar(params), acoes, depois?(raiz, params) }.
import { lerNumero, formatarNumero } from '../numeros.js';
import { html, icone } from './ui.js';

const raiz = document.getElementById('app');
const ABAS = [['inicio', 'halter', 'Treino'], ['historico', 'relogio', 'Histórico'], ['ajustes', 'ajuste', 'Ajustes']];
let telas = {};
let atual = { nome: 'inicio', params: {} };
let ocupado = false;
let ignorarAte = 0;

export const registrar = (novas) => { telas = novas; };
export const telaAtual = () => atual.nome;

export function ir(nome, params = {}) {
  atual = { nome, params };
  desenhar();
  raiz.querySelector('.meio')?.scrollTo(0, 0);
}

export function desenhar() {
  const tela = telas[atual.nome];
  const rolagem = raiz.querySelector('.meio')?.scrollTop ?? 0;
  raiz.className = tela.classe?.(atual.params) ?? '';
  const abas = tela.aba && html`<nav class="abas">${ABAS.map(([nome, ic, texto]) =>
    html`<button data-ir="${nome}" ${nome === tela.aba ? html`aria-current="page"` : ''}>${icone(ic)}${texto}</button>`)}</nav>`;
  raiz.innerHTML = String(html`${tela.desenhar(atual.params)}${abas}`);
  raiz.querySelector('.meio')?.scrollTo(0, rolagem);
  tela.depois?.(raiz, atual.params);
}

// Quando os botões mudam de lugar sob o dedo, um toque duplo sem querer
// acertaria o botão da tela seguinte.
export const ignorarToques = (ms = 350) => { ignorarAte = performance.now() + ms; };

raiz.addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-acao],[data-ir]');
  if (!botao || ocupado || performance.now() < ignorarAte) return;
  document.querySelector('.aviso:not(.recorde)')?.remove();
  if (botao.dataset.ir) return ir(botao.dataset.ir);
  ocupado = true;
  raiz.setAttribute('aria-busy', 'true');
  try { await telas[atual.nome].acoes?.[botao.dataset.acao]?.(botao.dataset, botao); }
  finally {
    ocupado = false;
    raiz.removeAttribute('aria-busy');
  }
});

// Botões de mais e menos, em qualquer tela ou folha.
document.addEventListener('click', (e) => {
  const botao = e.target.closest('[data-passo]');
  if (!botao) return;
  const campo = botao.closest('.num').querySelector('input');
  const n = lerNumero(campo.value);
  const novo = n === null ? Number(campo.dataset.inicial) : Math.max(Number(campo.dataset.minimo), n + Number(botao.dataset.passo));
  campo.value = formatarNumero(Math.round(novo * 1000) / 1000);
  campo.dispatchEvent(new Event('input', { bubbles: true }));
});
document.addEventListener('input', (e) => {
  if (e.target.matches('.num input')) e.target.dataset.n = Math.min(6, Math.max(1, e.target.value.length));
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('.num input')) e.target.select();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input')) e.target.blur();
});
