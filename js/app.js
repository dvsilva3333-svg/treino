import { NOME_DO_APP } from '../config.js';
import { pedirArmazenamentoPermanente } from './dados/banco.js';
import * as L from './dados/loja.js';
import { cuidarDasAtualizacoes } from './atualizacao.js';
import { ajustes, regras } from './telas/ajustes.js';
import { editarExercicio, editarTreino, treinos } from './telas/editor.js';
import { detalhe, historico } from './telas/historico.js';
import { importar } from './telas/importar.js';
import { inicio } from './telas/inicio.js';
import { desenhar, ir, registrar, telaAtual } from './telas/navegacao.js';
import { treino } from './telas/treino.js';
import { avisar, html } from './telas/ui.js';

document.title = NOME_DO_APP;
registrar({ inicio, treino, historico, detalhe, ajustes, regras, importar, treinos, editarTreino, editarExercicio });

addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  avisar('Algo deu errado e a última ação não foi salva. Tente de novo.');
});

try {
  await L.carregar();
  // Um treino aberto há pouco volta direto na mesma série.
  const s = L.sessaoAtual();
  const ultimaVez = s && Math.max(Date.parse(s.inicio), ...L.registrosDe(s.id).map((r) => r.quando ?? 0));
  ir(s && Date.now() - ultimaVez < 12 * 3600 * 1000 ? 'treino' : 'inicio');
  pedirArmazenamentoPermanente();
  cuidarDasAtualizacoes();
} catch (erro) {
  console.error(erro);
  document.getElementById('app').innerHTML = String(html`<div class="vazio" style="padding-bottom:40px"><h1>Não consegui abrir seus dados</h1><p style="font-size:21px">Feche o app por completo e abra de novo. Seus treinos continuam guardados.</p></div>`);
}

// Na volta ao app, o dia pode ter mudado.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && telaAtual() === 'inicio') desenhar();
});
