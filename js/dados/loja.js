// Cópia dos dados em memória, para as telas lerem na hora. Toda mudança é
// gravada no banco ANTES de aparecer aqui.
import * as bd from './banco.js';
import { importar } from './importacao.js';
import { calcularProgresso, ordenarSessoes } from '../regras/progresso.js';
import { acharRecordes } from '../regras/recordes.js';
import { proximoTreino } from '../regras/programa.js';
import { DESCANSO_PADRAO } from '../regras/sessao.js';
import { diaEmSaoPaulo } from '../datas.js';

export const TABELAS = ['programas', 'treinos', 'exercicios', 'sessoes', 'registros', 'ajustes'];
let banco;
let d = {};
let calculado = null; // resultado de calcularProgresso, refeito quando algo muda

export async function carregar() {
  banco ??= await bd.abrirBanco();
  const listas = await Promise.all(TABELAS.map((t) => bd.listar(banco, t)));
  d = Object.fromEntries(TABELAS.map((t, i) => [t, new Map(listas[i].map((x) => [x.id ?? x.chave, x]))]));
  calculado = null;
}

const lista = (t) => [...d[t].values()];
const guardar = (t, item) => { d[t].set(item.id ?? item.chave, item); calculado = null; };

export async function salvar(tabela, ...itens) {
  await bd.gravarJunto(banco, { [tabela]: itens });
  itens.forEach((i) => guardar(tabela, i));
}
export async function excluir(tabela, id) {
  await bd.excluir(banco, tabela, id);
  d[tabela].delete(id);
  calculado = null;
}

// ---- leitura
export const ajuste = (chave, padrao = null) => d.ajustes.get(chave)?.valor ?? padrao;
export const salvarAjuste = (chave, valor) => salvar('ajustes', { chave, valor });
export const programaAtivo = () => lista('programas').find((p) => p.ativo) ?? null;
export const programas = () => lista('programas');
export const exercicios = () => lista('exercicios');
export const exercicio = (id) => d.exercicios.get(id);
export const todosOsTreinos = () => lista('treinos');
export const treino = (id) => d.treinos.get(id);
export const sessao = (id) => d.sessoes.get(id);
export const sessaoAtual = () => lista('sessoes').find((s) => s.estado === 'andamento') ?? null;
export const descansoPadrao = () => ({
  composto: ajuste('descansoComposto', DESCANSO_PADRAO.composto), isolado: ajuste('descansoIsolado', DESCANSO_PADRAO.isolado),
});
export function treinosDoPrograma() {
  const p = programaAtivo();
  return p ? lista('treinos').filter((t) => t.programaId === p.id && !t.arquivado).sort((a, b) => a.ordem - b.ordem) : [];
}

export function registrosDe(sessaoId) {
  const s = d.sessoes.get(sessaoId);
  const posicao = new Map(s?.exercicios.flatMap((e) => e.series.map((x) => x.id)).map((id, i) => [id, i]));
  return lista('registros').filter((r) => r.sessaoId === sessaoId)
    .sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0) || (posicao.get(a.serieId) ?? 0) - (posicao.get(b.serieId) ?? 0));
}

export function progresso() {
  const hoje = diaEmSaoPaulo();
  if (calculado?.hoje !== hoje) calculado = { hoje, p: calcular([], hoje) };
  return calculado.p;
}
// Como ficaria com o treino em andamento já concluído.
export const progressoComTreinoAtual = () => {
  const s = sessaoAtual();
  return calcular(s ? [{ ...s, estado: 'concluida' }] : [], diaEmSaoPaulo());
};
export const recordesDe = (s) => acharRecordes([...sessoesConcluidas().reverse(), s], registrosDe).get(s.id) ?? [];
function calcular(extras, hoje) {
  const porSessao = new Map();
  for (const r of lista('registros')) porSessao.set(r.sessaoId, [...(porSessao.get(r.sessaoId) ?? []), r]);
  porSessao.forEach((l) => l.sort((a, b) => (a.quando ?? 0) - (b.quando ?? 0)));
  return calcularProgresso({
    sessoes: [...lista('sessoes').filter((s) => s.estado === 'concluida'), ...extras],
    registrosDe: (id) => porSessao.get(id) ?? [], metas: ajuste('metas', []), hoje,
  });
}

export const sessoesConcluidas = () => ordenarSessoes(lista('sessoes').filter((s) => s.estado === 'concluida')).reverse();
export const feitasNoPrograma = () => progresso().feitas.filter((s) => s.programaId === programaAtivo()?.id);
export const proximo = () => proximoTreino(treinosDoPrograma().filter((t) => t.exercicios.length), feitasNoPrograma().at(-1)?.treinoId);

// Registros anteriores da mesma série do mesmo exercício, do mais antigo ao mais novo.
export function historicoDaSerie(exercicioId, chave, menosSessao) {
  const ordem = new Map(ordenarSessoes(lista('sessoes').filter((s) => s.estado === 'concluida')).map((s, i) => [s.id, i]));
  return lista('registros')
    .filter((r) => r.exercicioId === exercicioId && r.chave === chave && r.sessaoId !== menosSessao && ordem.has(r.sessaoId))
    .sort((a, b) => ordem.get(a.sessaoId) - ordem.get(b.sessaoId));
}

// ---- treino em andamento
export async function salvarSerie(s, registro) {
  await bd.salvarSerie(banco, s, registro);
  guardar('sessoes', s); guardar('registros', registro);
}
export async function desfazerSerie(s, registroId) {
  await bd.desfazerSerie(banco, s, registroId);
  guardar('sessoes', s); d.registros.delete(registroId);
}
export async function excluirSessao(id) {
  const registros = registrosDe(id).map((r) => r.id);
  await bd.excluirSessao(banco, id, registros);
  d.sessoes.delete(id); registros.forEach((r) => d.registros.delete(r)); calculado = null;
}

// ---- importação e backup
export async function importarLeitura(leitura, modo) {
  const g = await importar(banco, leitura, modo);
  await carregar();
  return g;
}
export const tudo = () => Object.fromEntries(TABELAS.map((t) => [t, lista(t)]));
export async function substituirTudo(tabelas) {
  await bd.substituirTudo(banco, tabelas);
  await carregar();
}
