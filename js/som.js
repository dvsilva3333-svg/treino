// Aviso sonoro. O iPhone só libera áudio depois de um toque, por isso
// liberarSom() é chamado em "Começar" e em "Série feita".
let contexto;

export function liberarSom(mesmoNoSilencioso) {
  try {
    // 'ambient' toca junto com a música, mas respeita o modo silencioso.
    // 'playback' toca no silencioso, mas pode pausar a música.
    if (navigator.audioSession) navigator.audioSession.type = mesmoNoSilencioso ? 'playback' : 'ambient';
    contexto ??= new AudioContext();
    if (contexto.state !== 'running') contexto.resume().catch(() => {});
  } catch { /* sem som, a tela ainda muda de cor */ }
}

export function tocarAviso() {
  if (!contexto) return;
  try {
    if (contexto.state !== 'running') contexto.resume().catch(() => {});
    [0, 0.22, 0.44].forEach((atraso, i) => {
      const t = contexto.currentTime + atraso;
      const nota = contexto.createOscillator();
      const volume = contexto.createGain();
      nota.frequency.value = i === 2 ? 1175 : 880;
      volume.gain.setValueAtTime(0.0001, t);
      volume.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, t + (i === 2 ? 0.5 : 0.18));
      nota.connect(volume).connect(contexto.destination);
      nota.start(t);
      nota.stop(t + 0.55);
    });
  } catch { /* idem */ }
}
