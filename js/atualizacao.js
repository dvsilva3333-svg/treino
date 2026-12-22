// Modo offline e atualização. Uma versão nova baixa em silêncio e só entra
// quando não há treino em andamento. Os dados ficam no banco e não são tocados.
import * as L from './dados/loja.js';
import { telaAtual } from './telas/navegacao.js';

export async function cuidarDasAtualizacoes() {
  if (!('serviceWorker' in navigator)) return;
  let trocando = false;
  const registro = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch((e) => { console.warn('Sem modo offline:', e); });
  if (!registro) return;

  const trocarSePuder = () => {
    if (!registro.waiting || L.sessaoAtual() || telaAtual() !== 'inicio' || document.querySelector('dialog')) return;
    trocando = true;
    registro.waiting.postMessage('trocar');
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (trocando) location.reload(); });
  registro.addEventListener('updatefound', () => {
    const novo = registro.installing;
    novo?.addEventListener('statechange', () => { if (novo.state === 'installed' && navigator.serviceWorker.controller) trocarSePuder(); });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    registro.update().catch(() => {});
    trocarSePuder();
  });
  trocarSePuder();
}
