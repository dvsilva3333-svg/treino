// Parte gerada por ferramentas/preparar.mjs. Não edite à mão.
const VERSAO = '2d864b30a20f';
const ARQUIVOS = [
  "config.js",
  "css/app.css",
  "fontes/barlow-condensed-latin-500-normal.woff2",
  "fontes/barlow-condensed-latin-600-normal.woff2",
  "fontes/barlow-condensed-latin-700-normal.woff2",
  "icones/icone-180.png",
  "icones/icone-192.png",
  "icones/icone-512.png",
  "index.html",
  "js/app.js",
  "js/atualizacao.js",
  "js/dados/backup.js",
  "js/dados/banco.js",
  "js/dados/importacao.js",
  "js/dados/importador.js",
  "js/dados/loja.js",
  "js/dados/xlsx.js",
  "js/datas.js",
  "js/numeros.js",
  "js/regras/meta.js",
  "js/regras/niveis.js",
  "js/regras/programa.js",
  "js/regras/progresso.js",
  "js/regras/recordes.js",
  "js/regras/sessao.js",
  "js/som.js",
  "js/tela-acesa.js",
  "js/telas/ajustes.js",
  "js/telas/editor.js",
  "js/telas/exercicio.js",
  "js/telas/historico.js",
  "js/telas/importar.js",
  "js/telas/inicio.js",
  "js/telas/navegacao.js",
  "js/telas/registro.js",
  "js/telas/treino.js",
  "js/telas/ui.js",
  "manifest.webmanifest",
  "modelo/modelo-treino.xlsx"
];
// ---- fim da parte gerada

const CACHE = `treino-${VERSAO}`;

self.addEventListener('install', (e) => {
  // 'reload' ignora cópias antigas guardadas pelo navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome.startsWith('treino-') && nome !== CACHE) await caches.delete(nome);
    await self.clients.claim();
  })());
});

// A página avisa quando pode trocar de versão (nunca no meio de um treino).
self.addEventListener('message', (e) => { if (e.data === 'trocar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const pedido = e.request.mode === 'navigate' && !/\.xlsx$/.test(new URL(e.request.url).pathname) ? 'index.html' : e.request;
    return (await cache.match(pedido, { ignoreSearch: true })) ?? fetch(e.request);
  })());
});
