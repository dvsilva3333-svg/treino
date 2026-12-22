// Escolher a planilha e conferir a prévia antes de salvar.
import * as L from '../dados/loja.js';
import { interpretarPlanilha } from '../dados/importador.js';
import { aplicarCatalogo } from '../dados/importacao.js';
import { lerXlsx } from '../dados/xlsx.js';
import { escreverDia } from '../datas.js';
import { formatarNumero, lerNumero } from '../numeros.js';
import { camposDoExercicio, lerCamposDoExercicio } from './exercicio.js';
import { desenhar, ir } from './navegacao.js';
import { abrirFolha, avisar, campo, cor, entregar, escolherArquivo, html, icone, kg, perguntar, plural } from './ui.js';

let leitura = null;

export async function escolherPlanilha() {
  const arquivo = await escolherArquivo('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  if (!arquivo) return;
  try {
    const lida = interpretarPlanilha(await lerXlsx(await arquivo.arrayBuffer()));
    if (!lida.treinos.length) throw new Error('Não encontrei nenhum treino nesta planilha.');
    leitura = aplicarCatalogo(lida, L.exercicios());
    ir('importar');
  } catch (e) {
    console.error(e);
    avisar(/planilha/.test(e.message) ? e.message : 'Não consegui ler este arquivo. Confira se é um .xlsx.');
  }
}

export async function baixarModelo() {
  const resposta = await fetch('modelo/modelo-treino.xlsx');
  if (!resposta.ok) return avisar('Não consegui abrir o modelo. Tente de novo.');
  await entregar('modelo-treino.xlsx', await resposta.blob(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

const base = (e) => e.series.find((s) => !s.pesoCorporal && s.tipo !== 'backoff');

export const importar = {
  desenhar() {
    const { treinos, datas, avisos } = leitura;
    const series = treinos.reduce((n, t) => n + t.exercicios.reduce((m, e) => m + e.series.length, 0), 0);
    const registros = treinos.reduce((n, t) => n + t.registros.length, 0);
    return html`<div class="topo"><button class="ic" data-ir="inicio" aria-label="Cancelar">${icone('fechar')}</button><span>Conferir planilha</span><i class="ic"></i></div>
      <div class="meio"><div class="trio"><div><b>${treinos.length}</b>${treinos.length === 1 ? 'treino' : 'treinos'}</div><div><b>${series}</b>${series === 1 ? 'série' : 'séries'}</div>${datas.length > 0 && html`<div><b>${datas.length}</b>${datas.length === 1 ? 'data' : 'datas'}</div>`}</div>
      ${registros > 0 && html`<p>${plural(registros, 'série já feita também será trazida', 'séries já feitas também serão trazidas')}.</p>`}
      ${avisos.length > 0 && html`<div class="caixa"><h3>${plural(avisos.length, 'ponto para conferir', 'pontos para conferir')}</h3><ul style="margin-top:6px">${avisos.map((a) => html`<li><b>${a.onde}</b><br>${a.texto}</li>`)}</ul></div>`}
      ${treinos.map((t, i) => html`<div class="${cor(t.letra)}"><h2 class="titulo" style="margin-top:14px">${t.nome}</h2><div class="lista" style="margin-top:4px">${t.exercicios.map((e, j) => {
        const b = base(e);
        return html`<button class="linha" data-acao="ajustar" data-t="${i}" data-e="${j}"><span><b>${e.nome}</b><small>${plural(e.series.length, 'série', 'séries')}, ${e.composto ? 'composto' : 'isolado'}, sobe ${formatarNumero(e.incremento)} kg</small></span>
          <em>${b ? (b.cargaAntiga ? kg(b.cargaAntiga) : 'sem carga') : ''}</em>${icone('seguir')}</button>`;
      })}</div></div>`)}</div>
      <div class="pe"><button class="cta" data-acao="salvar">Importar</button></div>`;
  },
  acoes: {
    ajustar({ t, e }) {
      const exercicio = leitura.treinos[t].exercicios[e];
      const b = base(exercicio);
      abrirFolha(html`<h2>${exercicio.nome}</h2>${camposDoExercicio(exercicio)}
        ${b && html`<div><p class="suave" style="text-align:center;margin-bottom:4px">Carga que você usava antes, se lembrar</p>${campo({ nome: 'antiga', valor: b.cargaAntiga, rotulo: 'kg', passo: exercicio.incremento, inicial: exercicio.incremento * 4, decimal: true })}</div>`}
        <button class="cta" data-acao="ok">Pronto</button>`, {
        ok(_, f) {
          Object.assign(exercicio, lerCamposDoExercicio(f));
          if (b) {
            const nova = lerNumero(f.querySelector('[name=antiga]').value) || null;
            if (nova !== b.cargaAntiga) mudarCargaAntiga(exercicio, nova, leitura.config.percentualBackoff);
          }
          desenhar();
        },
      });
    },
    async salvar() {
      const programa = L.programaAtivo();
      if (!programa || !L.treinosDoPrograma().length) return gravar('novo');
      abrirFolha(html`<h2>Esta planilha é…</h2><p>Seu histórico fica guardado nos dois casos.</p>
        <button class="cta" data-acao="atualizar">Atualização do treino atual</button><button class="sec" data-acao="novo">Um programa novo</button><button class="txt" data-acao="fechar">Cancelar</button>`, {
        atualizar: () => { gravar('atualizar'); },
        async novo() {
          const temReadaptacao = leitura.config.readaptacao.length > 0;
          if (await perguntar({ titulo: 'Começar programa novo?', texto: `A contagem de semanas recomeça${temReadaptacao ? ', com duas semanas de carga leve' : ''}. O programa atual fica guardado.`, sim: 'Começar' })) gravar('novo');
        },
      });
    },
  },
};

// A carga da primeira série vale para as seguintes, como na planilha.
export function mudarCargaAntiga(exercicio, carga, percentualBackoff) {
  for (const s of exercicio.series) {
    if (s.pesoCorporal) continue;
    s.cargaAntiga = carga && s.tipo === 'backoff' ? Math.round(carga * percentualBackoff * 100) / 100 : carga;
  }
}

async function gravar(modo) {
  const { sessoes } = await L.importarLeitura(leitura, modo);
  leitura = null;
  ir('inicio');
  avisar(sessoes.length ? `Pronto. ${plural(sessoes.length, 'treino feito veio junto', 'treinos feitos vieram junto')}.` : 'Treino importado.');
}
