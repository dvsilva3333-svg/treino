// Abre o app em um navegador de verdade para os testes que precisam de um.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json' };

function carregarPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch {
    return require(join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}

// trocas: { '/sw.js': (texto) => texto novo } simula uma versão nova publicada.
export async function abrirNavegador() {
  const trocas = {};
  const servidor = createServer(async (req, res) => {
    const caminho = normalize(new URL(req.url, 'http://x').pathname);
    if (caminho === '/vazia') return res.setHeader('content-type', 'text/html').end('<!doctype html>');
    try {
      let dados = await readFile(join(raiz, caminho.endsWith('/') ? `${caminho}index.html` : caminho));
      if (trocas[caminho]) dados = trocas[caminho](dados.toString());
      res.setHeader('cache-control', 'no-store').setHeader('content-type', tipos[extname(caminho) || '.html'] ?? 'application/octet-stream').end(dados);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const navegador = await carregarPlaywright().chromium.launch();
  return {
    navegador,
    trocas,
    endereco: `http://127.0.0.1:${servidor.address().port}`,
    async fechar() { await navegador.close(); servidor.close(); },
  };
}
