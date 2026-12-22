// Abre o app em um navegador de verdade para os testes que precisam de um.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const tipos = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

function carregarPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch {
    return require(join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}

export async function abrirNavegador() {
  const servidor = createServer(async (req, res) => {
    const caminho = normalize(new URL(req.url, 'http://x').pathname);
    if (caminho === '/vazia') return res.setHeader('content-type', 'text/html').end('<!doctype html>');
    try {
      const dados = await readFile(join(raiz, caminho));
      res.setHeader('content-type', tipos[extname(caminho)] ?? 'application/octet-stream').end(dados);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const navegador = await carregarPlaywright().chromium.launch();
  return {
    navegador,
    endereco: `http://127.0.0.1:${servidor.address().port}`,
    async fechar() { await navegador.close(); servidor.close(); },
  };
}
