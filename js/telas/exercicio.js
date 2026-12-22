// Ajustes de um exercício: composto, descanso, aumento de carga.
import * as L from '../dados/loja.js';
import { descansoDoExercicio, DESCANSO_MAXIMO } from '../regras/sessao.js';
import { formatarNumero } from '../numeros.js';
import { abrirFolha, html, tempo } from './ui.js';

const INCREMENTOS = [0.5, 1, 1.25, 2, 2.5, 4, 5, 10];
export const opcoesDeTempo = (ate = DESCANSO_MAXIMO) => Array.from({ length: (ate - 30) / 15 + 1 }, (_, i) => 30 + i * 15);

export const camposDoExercicio = ({ composto, incremento }) => html`
  <div class="opcoes" role="radiogroup" aria-label="Tipo de exercício">
    <label><input type="radio" name="composto" value="1" ${composto ? html`checked` : ''}>Composto</label>
    <label><input type="radio" name="composto" value="" ${composto ? '' : html`checked`}>Isolado</label></div>
  <label class="campo-t">Aumento de carga<select name="incremento">${[...new Set([...INCREMENTOS, incremento])].sort((a, b) => a - b)
    .map((n) => html`<option value="${n}" ${n === incremento ? html`selected` : ''}>${formatarNumero(n)} kg</option>`)}</select></label>`;

export const lerCamposDoExercicio = (f) => ({
  composto: Boolean(f.querySelector('[name=composto]:checked').value), incremento: Number(f.querySelector('[name=incremento]').value),
});

export function ajustarExercicio(id, aoSalvar) {
  const e = L.exercicio(id);
  const padrao = L.descansoPadrao();
  const f = abrirFolha(html`<h2>${e.nome}</h2>${camposDoExercicio(e)}
    <label class="campo-t">Descanso<select name="descanso"></select></label>
    <button class="cta" data-acao="salvar">Salvar</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
    async salvar(_, folha) {
      const v = folha.querySelector('[name=descanso]').value;
      await L.salvar('exercicios', { ...e, ...lerCamposDoExercicio(folha), descanso: v ? Number(v) : null });
      aoSalvar?.();
    },
  });
  const select = f.querySelector('[name=descanso]');
  const preencher = () => {
    const { composto } = lerCamposDoExercicio(f);
    const escolhido = select.options.length ? select.value : String(e.descanso ?? '');
    select.innerHTML = String(html`<option value="">Padrão (${tempo(descansoDoExercicio({ composto }, padrao))})</option>${opcoesDeTempo().map((s) => html`<option value="${s}">${tempo(s)}</option>`)}`);
    select.value = escolhido;
  };
  preencher();
  f.addEventListener('change', (ev) => { if (ev.target.name === 'composto') preencher(); });
}
