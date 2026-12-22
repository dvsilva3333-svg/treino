// Rode antes de publicar: node ferramentas/preparar.mjs
// Atualiza a lista e a versão do modo offline dentro do sw.js. A versão muda
// sozinha quando algum arquivo do app muda.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const pasta = (p) => readdirSync(raiz + p, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replace(raiz, '').replace(/\/+/g, '/'));

export function gerar() {
  const arquivos = ['index.html', 'config.js', 'manifest.webmanifest', ...['css', 'js', 'fontes', 'icones', 'modelo'].flatMap(pasta).filter((f) => !f.endsWith('.txt'))].sort();
  const atual = readFileSync(`${raiz}sw.js`, 'utf8');
  const corpo = atual.slice(atual.indexOf('// ---- fim da parte gerada'));
  const soma = createHash('sha256').update(corpo);
  arquivos.forEach((a) => soma.update(a).update(readFileSync(raiz + a)));
  return `// Parte gerada por ferramentas/preparar.mjs. Não edite à mão.\nconst VERSAO = '${soma.digest('hex').slice(0, 12)}';\nconst ARQUIVOS = ${JSON.stringify(arquivos, null, 2)};\n${corpo}`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(`${raiz}sw.js`, gerar());
