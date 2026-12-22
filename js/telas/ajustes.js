import * as L from '../dados/loja.js';
import { criarBackup, criarCsv, lerBackup } from '../dados/backup.js';
import { diaEmSaoPaulo, escreverDia, segundaDaSemana, somarDias } from '../datas.js';
import { metaDaSemana, mudarMeta } from '../regras/progresso.js';
import { opcoesDeTempo } from './exercicio.js';
import { escolherPlanilha } from './importar.js';
import { desenhar, ir } from './navegacao.js';
import { abrirFolha, avisar, escolherArquivo, html, icone, linha, perguntar, plural, tempo } from './ui.js';

const metas = () => L.ajuste('metas', []);

export const ajustes = {
  aba: 'ajustes',
  desenhar() {
    const hoje = segundaDaSemana(diaEmSaoPaulo());
    const [meta, seguinte] = [metaDaSemana(metas(), hoje), metaDaSemana(metas(), somarDias(hoje, 7))];
    const d = L.descansoPadrao();
    const backup = L.ajuste('ultimoBackup');
    return html`<div class="meio"><h1 style="padding-top:22px">Ajustes</h1>
      <div class="lista">${linha({ ic: 'alvo', titulo: 'Meta da semana', acao: 'meta', valor: plural(meta, 'treino', 'treinos'), detalhe: seguinte !== meta && `${seguinte} a partir de segunda` })}
        ${linha({ ic: 'relogio', titulo: 'Descanso', acao: 'descanso', valor: `${tempo(d.composto)} e ${tempo(d.isolado)}` })}
        <label class="linha">${icone('som')}<span><b>Som no modo silencioso</b><small>Pode pausar a sua música</small></span><input type="checkbox" role="switch" name="som" ${L.ajuste('somNoSilencioso', false) ? html`checked` : ''}></label></div>
      <div class="lista">${linha({ ic: 'halter', titulo: 'Meus treinos', acao: 'treinos' })}
        ${linha({ ic: 'importar', titulo: 'Importar planilha', acao: 'importar' })}
        ${L.programaAtivo()?.regras?.length > 0 && linha({ ic: 'livro', titulo: 'Regras do programa', acao: 'regras' })}</div>
      <div class="lista">${linha({ ic: 'exportar', titulo: 'Fazer backup', acao: 'backup', detalhe: backup && `Último em ${escreverDia(backup, { day: 'numeric', month: 'long' }).toLowerCase()}` })}
        ${linha({ ic: 'restaurar', titulo: 'Restaurar backup', acao: 'restaurar' })}
        ${linha({ ic: 'tabela', titulo: 'Exportar histórico em planilha', acao: 'csv' })}</div></div>`;
  },
  depois(raiz) {
    raiz.querySelector('[name=som]').onchange = (e) => L.salvarAjuste('somNoSilencioso', e.target.checked);
  },
  acoes: {
    meta() {
      const segunda = segundaDaSemana(diaEmSaoPaulo());
      const jaTreinou = L.progresso().feitas.length > 0;
      const atual = metaDaSemana(metas(), jaTreinou ? somarDias(segunda, 7) : segunda);
      abrirFolha(html`<h2>Quantos treinos por semana?</h2><div class="opcoes" role="radiogroup">${[1, 2, 3, 4, 5, 6, 7].map((n) => html`<label style="font-size:24px"><input type="radio" name="meta" value="${n}" ${n === atual ? html`checked` : ''}>${n}</label>`)}</div>
        ${jaTreinou && html`<p class="suave">Vale a partir de segunda, ${escreverDia(somarDias(segunda, 7), { day: 'numeric', month: 'long' })}. As semanas anteriores não mudam.</p>`}
        <button class="cta" data-acao="salvar">Salvar</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
        async salvar(_, f) {
          await L.salvarAjuste('metas', mudarMeta(metas(), Number(f.querySelector(':checked').value), diaEmSaoPaulo(), jaTreinou));
          desenhar();
        },
      });
    },
    descanso() {
      const d = L.descansoPadrao();
      const select = (nome, titulo, valor) => html`<label class="campo-t">${titulo}<select name="${nome}">${opcoesDeTempo().map((s) => html`<option value="${s}" ${s === valor ? html`selected` : ''}>${tempo(s)}</option>`)}</select></label>`;
      abrirFolha(html`<h2>Descanso entre séries</h2>${select('descansoComposto', 'Exercícios compostos', d.composto)}${select('descansoIsolado', 'Exercícios isolados', d.isolado)}
        <button class="cta" data-acao="salvar">Salvar</button><button class="sec" data-acao="fechar">Cancelar</button>`, {
        async salvar(_, f) {
          await L.salvar('ajustes', ...[...f.querySelectorAll('select')].map((s) => ({ chave: s.name, valor: Number(s.value) })));
          desenhar();
        },
      });
    },
    treinos: () => ir('treinos'),
    importar: () => escolherPlanilha(),
    regras: () => ir('regras'),
    async backup() {
      const dia = diaEmSaoPaulo();
      if (await entregar(`treino-backup-${dia}.json`, criarBackup(L.tudo()), 'application/json')) {
        await L.salvarAjuste('ultimoBackup', dia);
        desenhar();
      }
    },
    async csv() {
      const sessoes = L.sessoesConcluidas().reverse();
      if (!sessoes.length) return avisar('Ainda não há treinos para exportar.');
      await entregar(`treino-historico-${diaEmSaoPaulo()}.csv`, criarCsv(sessoes, L.registrosDe), 'text/csv');
    },
    async restaurar() {
      const arquivo = await escolherArquivo('.json,application/json');
      if (!arquivo) return;
      let b;
      try { b = lerBackup(await arquivo.text()); } catch (e) { return avisar(e.message); }
      const conta = (t) => [t.sessoes.filter((s) => s.estado === 'concluida').length, t.registros.length];
      const [novo, atual] = [conta(b.tabelas), conta(L.tudo())];
      const texto = ([s, r]) => `${plural(s, 'treino feito', 'treinos feitos')} e ${plural(r, 'série', 'séries')}`;
      const quando = b.exportadoEm ? escreverDia(diaEmSaoPaulo(new Date(b.exportadoEm)), { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase() : 'data desconhecida';
      if (!(await perguntar({
        titulo: 'Substituir tudo?', sim: 'Substituir', perigo: true,
        texto: html`O backup de <b>${quando}</b> tem ${texto(novo)}.<br><br>Ele entra no lugar do que está no app agora: ${texto(atual)}.`,
      }))) return;
      await L.substituirTudo(b.tabelas);
      desenhar();
      avisar('Backup restaurado.');
    },
  },
};

// No iPhone abre o menu de compartilhar (Salvar em Arquivos, WhatsApp...).
async function entregar(nome, texto, tipo) {
  const arquivo = new File([texto], nome, { type: tipo });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try { await navigator.share({ files: [arquivo] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(arquivo);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

export const regras = {
  desenhar: () => html`<div class="topo"><button class="ic" data-ir="ajustes" aria-label="Voltar">${icone('voltar')}</button><span>Regras do programa</span><i class="ic"></i></div>
    <div class="meio">${L.programaAtivo().regras.map((r) => html`<h3 style="margin-top:20px">${r.tema}</h3><p style="font-size:20px">${r.regra}</p>`)}<div style="height:28px"></div></div>`,
};
