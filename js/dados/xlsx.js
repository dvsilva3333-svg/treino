// Leitor de .xlsx sem biblioteca. Um .xlsx é um zip com arquivos XML dentro, e o
// navegador já sabe descompactar.
//
// lerXlsx(bytes) devolve [{ nome, celulas }], em que celulas é um Map:
//   'B3' -> { valor, formula }   valor é texto, número, booleano ou null

export async function lerXlsx(dados) {
  const bytes = dados instanceof Uint8Array ? dados : new Uint8Array(dados);
  const arquivo = abrirZip(bytes);
  const xml = async (nome) => {
    const texto = await arquivo(nome);
    // Alguns programas escrevem <x:row> em vez de <row>.
    return texto?.replace(/<(\/?)[\w.-]+:(?=\w)/g, '<$1') ?? null;
  };

  const pasta = await xml('xl/workbook.xml');
  if (!pasta) throw new Error('Este arquivo não é uma planilha .xlsx.');
  const ligacoes = new Map(elementos(await xml('xl/_rels/workbook.xml.rels') ?? '', 'Relationship')
    .map(({ atributos: a }) => [a.Id, a.Target.replace(/^\/?(xl\/)?/, 'xl/')]));
  const textos = elementos(await xml('xl/sharedStrings.xml') ?? '', 'si').map((e) => textoDe(e.dentro));
  // Planilhas antigas de Mac contam os dias a partir de 1904.
  const desvio = /<workbookPr[^>]*date1904="(1|true)"/.test(pasta) ? 1462 : 0;

  const abas = [];
  for (const { atributos } of elementos(pasta, 'sheet')) {
    const conteudo = await xml(ligacoes.get(atributos['r:id']));
    if (conteudo) abas.push({ nome: atributos.name.trim(), desvio, celulas: lerCelulas(conteudo, textos) });
  }
  return abas;
}

function lerCelulas(xml, textos) {
  const celulas = new Map();
  for (const { atributos: a, dentro } of elementos(xml, 'c')) {
    const formula = elementos(dentro, 'f')[0]?.dentro;
    const bruto = elementos(dentro, 'v')[0]?.dentro;
    let valor = null;
    if (a.t === 'inlineStr') valor = textoDe(dentro);
    else if (bruto === undefined || a.t === 'e') valor = null;
    else if (a.t === 's') valor = textos[Number(bruto)] ?? null;
    else if (a.t === 'str') valor = decodificar(bruto);
    else if (a.t === 'b') valor = bruto === '1';
    else if (a.t === 'd') valor = bruto;
    else valor = bruto === '' ? null : Number(bruto);
    if (typeof valor === 'string') valor = valor.trim() || null;
    if (valor !== null || formula) celulas.set(a.r, { valor, formula: formula ? decodificar(formula) : null });
  }
  return celulas;
}

// Serve para os elementos que lemos, que nunca contêm outro de mesmo nome.
function elementos(xml, nome) {
  const achar = new RegExp(`<${nome}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${nome}>)`, 'g');
  return [...xml.matchAll(achar)].map(([, atributos = '', dentro = '']) => ({
    dentro,
    atributos: Object.fromEntries([...atributos.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
      .map(([, chave, a, b]) => [chave, decodificar(a ?? b)])),
  }));
}

// Um texto com partes em negrito vem dividido em vários <t>.
const textoDe = (xml) => elementos(xml.replace(/<rPh[\s\S]*?<\/rPh>/g, ''), 't').map((t) => decodificar(t.dentro)).join('');

const NOMES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = (texto) => texto.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (tudo, hex, dec, nome) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : NOMES[nome] ?? tudo);

function abrirZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fim = bytes.length - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('Este arquivo não é uma planilha .xlsx.');

  const lista = new Map();
  let p = v.getUint32(fim + 16, true);
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    const nome = v.getUint16(p + 28, true);
    lista.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nome)), {
      metodo: v.getUint16(p + 10, true), tamanho: v.getUint32(p + 20, true), inicio: v.getUint32(p + 42, true),
    });
    p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }

  return async (nome) => {
    const item = lista.get(nome);
    if (!item) return null;
    const inicio = item.inicio + 30 + v.getUint16(item.inicio + 26, true) + v.getUint16(item.inicio + 28, true);
    const dados = bytes.subarray(inicio, inicio + item.tamanho);
    if (item.metodo === 0) return new TextDecoder().decode(dados);
    return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
