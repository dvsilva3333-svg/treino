// Mantém a tela acesa durante o treino. O iPhone solta o bloqueio quando o app
// sai da frente, então pedimos de novo na volta.
let querer = false;
let trava = null;

async function pedir() {
  if (!querer || trava || document.visibilityState !== 'visible') return;
  try {
    trava = await navigator.wakeLock.request('screen');
    trava.addEventListener('release', () => { trava = null; });
    if (!querer) trava?.release();
  } catch { trava = null; /* iOS antigo ou pouca bateria */ }
}

export function manterTelaAcesa(sim) {
  querer = sim;
  if (sim) pedir();
  else trava?.release().catch(() => {});
}
document.addEventListener('visibilitychange', pedir);
