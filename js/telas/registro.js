// Corrigir, acrescentar ou apagar uma série já feita.
import * as L from '../dados/loja.js';
import { lerNumero } from '../numeros.js';
import { abrirFolha, avisar, campo, html, perguntar, rotuloDaSerie } from './ui.js';

export function editarSerie(sessao, exercicio, serie, registro, aoSalvar) {
  const passo = L.exercicio(exercicio.exercicioId)?.incremento ?? 2.5;
  const partes = serie.tipo === 'restpause' ? 3 : 1;
  const numero = (nome, valor, rotulo) => campo({ nome, valor, rotulo, passo: 1, inicial: 1, minimo: 0 });
  abrirFolha(html`<div><h2>${exercicio.nome}</h2><p class="suave">${rotuloDaSerie(serie)}</p></div>
    <div>${!serie.pesoCorporal && campo({ nome: 'carga', valor: registro?.carga ?? serie.cargaAntiga, rotulo: 'kg', passo, decimal: true })}
    ${Array.from({ length: partes }, (_, i) => numero(`reps${i}`, registro?.reps[i], partes > 1 ? `reps, parte ${i + 1}` : 'reps'))}
    ${serie.drop && numero('drop', registro?.drop?.reps, 'reps no drop')}</div>
    <button class="cta" data-acao="salvar">Salvar</button>
    ${registro && html`<button class="txt perigo-txt" data-acao="apagar">Apagar esta série</button>`}
    <button class="sec" data-acao="fechar">Cancelar</button>`, {
    async salvar(_, f) {
      const ler = (n) => lerNumero(f.querySelector(`[name=${n}]`)?.value);
      const carga = serie.pesoCorporal ? null : ler('carga');
      const reps = Array.from({ length: partes }, (__, i) => ler(`reps${i}`)).filter((n) => n);
      if ((!serie.pesoCorporal && !carga) || !reps.length || ![...reps, ler('drop') ?? 0].every(Number.isInteger)) {
        avisar('Preencha a carga e as reps.');
        return false;
      }
      const drop = ler('drop') ? { carga: registro?.drop?.carga ?? null, reps: ler('drop') } : null;
      await L.salvar('registros', {
        id: registro?.id ?? crypto.randomUUID(), sessaoId: sessao.id, serieId: serie.id, exercicioId: exercicio.exercicioId,
        chave: serie.chave, tipo: serie.tipo, repsMin: serie.repsMin, repsMax: serie.repsMax, pesoCorporal: serie.pesoCorporal,
        readaptacao: sessao.readaptacao, quando: registro ? registro.quando : ultimoInstante(sessao), carga, reps, drop,
      });
      aoSalvar();
    },
    async apagar() {
      if (!(await perguntar({ titulo: 'Apagar esta série?', sim: 'Apagar', perigo: true }))) return false;
      await L.excluir('registros', registro.id);
      aoSalvar();
    },
  });
}

const ultimoInstante = (s) => Math.max(0, ...L.registrosDe(s.id).map((r) => r.quando ?? 0)) || null;
