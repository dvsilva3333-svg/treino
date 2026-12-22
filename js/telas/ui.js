// Peças comuns das telas.
import { formatarNumero } from '../numeros.js';

// html`...` escapa tudo que entra, menos o que já veio de outro html`...`.
class Html { constructor(texto) { this.texto = texto; } toString() { return this.texto; } }
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const inserir = (v) => (v instanceof Html ? v.texto
  : Array.isArray(v) ? v.map(inserir).join('')
  : v === null || v === undefined || v === false ? '' : String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]));
export const html = (partes, ...valores) => new Html(partes.reduce((s, p, i) => s + inserir(valores[i - 1]) + p));

const TRACOS = {
  halter: 'M3 9v6M6.5 6v12M17.5 6v12M21 9v6M6.5 12h11',
  relogio: 'M12 7v5l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  ajuste: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  lista: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  fechar: 'M6 6l12 12M18 6L6 18', mais: 'M12 5v14M5 12h14', menos: 'M5 12h14',
  desfazer: 'M9 7L4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2', voltar: 'M15 5l-7 7 7 7', seguir: 'M9 5l7 7-7 7',
  certo: 'M5 12.5l4.5 4.5L19 7.5', pular: 'M6 6l7 6-7 6zM17 6v12', pontos: 'M5 12h.01M12 12h.01M19 12h.01',
  alvo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 12h.01',
  importar: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14', exportar: 'M12 15.5V4M7.5 8.5L12 4l4.5 4.5M5 20h14',
  restaurar: 'M4 5v5h5M4.5 10A8 8 0 1 1 4 13', tabela: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9',
  livro: 'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5zM5 20.5A2.5 2.5 0 0 0 7.5 21H19v-3',
  som: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  subir: 'M12 19V5M6 11l6-6 6 6', descer: 'M12 5v14M6 13l6 6 6-6', copiar: 'M9 9h11v11H9zM15 9V4H4v11h5',
  lixo: 'M4 7h16M9.5 7V4h5v3M6.5 7l1 13h9l1-13', celular: 'M8 3h8v18H8zM11 18h2',
};
export const icone = (nome) => html`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRACOS[nome]}"/></svg>`;

export const cor = (letra) => `cor-${'ABCDEF'.includes(letra) && letra ? letra : 'F'}`;
export const kg = (n) => `${formatarNumero(n)} kg`;
export const tempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function resultado(r) {
  const reps = r.reps.join(' + ');
  const base = r.carga === null || r.carga === undefined ? `${reps} reps` : `${kg(r.carga)} x ${reps}`;
  return r.drop ? `${base}, drop ${r.drop.carga ? `${kg(r.drop.carga)} x ` : ''}${r.drop.reps}` : base;
}

export const TIPOS = {
  top: ['Top set', 'A série mais pesada do exercício, dentro da faixa de reps.'],
  backoff: ['Back-off', 'A segunda série, mais leve. A carga é calculada sobre o top set que você fez hoje.'],
  restpause: ['Rest-pause', 'Uma série em três partes com a mesma carga. Entre elas, só 15 segundos de pausa.'],
  normal: ['Série', 'Série comum, com a mesma carga do começo ao fim.'],
  drop: ['Drop', 'Ao terminar a série, tire 30% da carga e continue sem descansar.'],
};
export function rotuloDaSerie(serie) {
  if (serie.tipo !== 'normal') return TIPOS[serie.tipo][0];
  return `Série ${serie.chave?.split(':')[1] ?? ''}${serie.drop ? ' + drop' : ''}`;
}
export const faixa = (s) => (s.repsMax === null ? 'até a falha' : s.repsMin === s.repsMax ? `${s.repsMin} reps` : `${s.repsMin} a ${s.repsMax} reps`);

// Campo de número com botões grandes. Lê e escreve "32,5".
export const campo = ({ nome, valor, rotulo, passo, inicial = passo, decimal = false, minimo = passo }) => html`
  <div class="num"><button data-passo="${-passo}" aria-label="Menos ${rotulo}">${icone('menos')}</button>
    <label><input name="${nome}" value="${valor === null || valor === undefined ? '' : formatarNumero(valor)}" inputmode="${decimal ? 'decimal' : 'numeric'}"
      autocomplete="off" enterkeyhint="done" placeholder="–" data-minimo="${minimo}" data-inicial="${inicial}" data-n="${valor === null || valor === undefined ? 1 : formatarNumero(valor).length}"><small>${rotulo}</small></label>
    <button data-passo="${passo}" aria-label="Mais ${rotulo}">${icone('mais')}</button></div>`;

export const linha = ({ ic, titulo, detalhe, acao, id, valor }) => html`
  <button class="linha" data-acao="${acao}" data-id="${id}">${ic && icone(ic)}<span><b>${titulo}</b>${detalhe && html`<small>${detalhe}</small>`}</span>${valor && html`<em>${valor}</em>`}${icone('seguir')}</button>`;

// ---- folhas (painéis que sobem de baixo)
// acoes: { nome(dados, folha) }. Uma ação fecha a folha, a não ser que devolva false.
export function abrirFolha(conteudo, acoes = {}, aoFechar) {
  const f = document.createElement('dialog');
  f.className = 'folha';
  f.innerHTML = String(html`<div class="folha-dentro">${conteudo}</div>`);
  f.fechar = () => f.close();
  f.addEventListener('close', () => { f.remove(); aoFechar?.(); });
  f.addEventListener('click', async (e) => {
    if (e.target === f) return f.close();
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    if (b.dataset.acao === 'fechar') return f.close();
    if ((await acoes[b.dataset.acao]?.(b.dataset, f)) !== false) f.close();
  });
  document.body.append(f);
  f.showModal();
  // Não abre o teclado sozinho.
  f.querySelector('.folha-dentro').tabIndex = -1;
  f.querySelector('.folha-dentro').focus();
  return f;
}

export function perguntar({ titulo, texto, sim, nao = 'Cancelar', perigo = false }) {
  return new Promise((responder) => {
    let resposta = false;
    abrirFolha(html`<h2>${titulo}</h2>${texto && html`<p>${texto}</p>`}
      <button class="cta ${perigo ? 'perigo' : ''}" data-acao="sim">${sim}</button><button class="sec" data-acao="fechar">${nao}</button>`,
    { sim() { resposta = true; } }, () => responder(resposta));
  });
}

export const explicar = (titulo, texto) => abrirFolha(html`<h2>${titulo}</h2><p>${texto}</p><button class="sec" data-acao="fechar">Entendi</button>`);

export function avisar(texto, tipo = '') {
  document.querySelector('.aviso')?.remove();
  const a = document.createElement('div');
  a.className = `aviso ${tipo}`;
  a.setAttribute('role', 'status');
  a.innerHTML = String(tipo === 'recorde' ? html`<i class="disquinho"></i><span>${texto}</span>` : html`<span>${texto}</span>`);
  document.body.append(a);
  setTimeout(() => a.remove(), tipo === 'recorde' ? 3200 : 2600);
}

export function escolherArquivo(aceita) {
  return new Promise((responder) => {
    const c = document.createElement('input');
    c.type = 'file';
    c.accept = aceita;
    c.hidden = true;
    c.onchange = () => { responder(c.files[0] ?? null); c.remove(); };
    c.oncancel = () => { responder(null); c.remove(); };
    document.body.append(c);
    c.click();
  });
}

// No iPhone abre o menu de compartilhar (Salvar em Arquivos, WhatsApp...).
export async function entregar(nome, conteudo, tipo) {
  const arquivo = new File([conteudo], nome, { type: tipo });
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
