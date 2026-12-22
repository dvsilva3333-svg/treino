// Junta a planilha lida com o que já existe no aparelho.
// Regra de ouro: importar só acrescenta sessões e registros. Nunca apaga nem
// altera os que já existem.
import { simplificar } from './importador.js';
import { gravarJunto, listar } from './banco.js';
import { faseDeReadaptacao, semanaDoPrograma } from '../regras/programa.js';

// Para a prévia: exercícios já conhecidos mantêm os ajustes feitos no app.
export function aplicarCatalogo(leitura, catalogo) {
  const conhecidos = new Map(catalogo.map((e) => [simplificar(e.nome), e]));
  for (const exercicio of leitura.treinos.flatMap((t) => t.exercicios)) {
    const c = conhecidos.get(simplificar(exercicio.nome));
    if (c) Object.assign(exercicio, { composto: c.composto, incremento: c.incremento });
  }
  return leitura;
}

// modo: 'atualizar' (programa atual) ou 'novo'. Devolve o que gravar, por tabela.
export function prepararImportacao(leitura, atual, modo, { nome = 'Meu treino', agora = new Date().toISOString(), novoId = () => crypto.randomUUID() } = {}) {
  const programaAtual = atual.programas.find((p) => p.ativo) ?? null;
  const atualizar = modo === 'atualizar' && programaAtual;
  const programa = {
    ...(atualizar ? programaAtual : { id: novoId(), nome, criadoEm: agora }),
    ativo: true, config: leitura.config, datas: leitura.datas, regras: leitura.regras,
  };
  const gravar = {
    programas: [programa, ...(atualizar ? [] : atual.programas.filter((p) => p.ativo).map((p) => ({ ...p, ativo: false })))],
    exercicios: [], treinos: [], sessoes: [], registros: [],
  };

  const catalogo = new Map(atual.exercicios.map((e) => [simplificar(e.nome), e]));
  const treinosAtuais = atualizar ? atual.treinos.filter((t) => t.programaId === programa.id) : [];

  for (const lido of leitura.treinos) {
    const antigo = treinosAtuais.find((t) => simplificar(t.nome) === simplificar(lido.nome));
    const exercicios = lido.exercicios.map((e) => {
      const chave = simplificar(e.nome);
      const item = { descanso: null, ...(catalogo.get(chave) ?? { id: novoId(), nome: e.nome }), composto: e.composto, incremento: e.incremento };
      catalogo.set(chave, item);
      if (!gravar.exercicios.some((x) => x.id === item.id)) gravar.exercicios.push(item);
      const seriesAntigas = antigo?.exercicios.find((x) => x.exercicioId === item.id)?.series ?? [];
      return {
        exercicioId: item.id, nome: e.nome,
        // Carga vazia na planilha não apaga a que foi digitada no app.
        series: e.series.map((s) => ({ ...s, cargaAntiga: s.cargaAntiga ?? seriesAntigas.find((a) => a.chave === s.chave)?.cargaAntiga ?? null })),
      };
    });
    gravar.treinos.push({
      id: antigo?.id ?? novoId(), programaId: programa.id, nome: lido.nome, letra: lido.letra,
      ordem: lido.ordem, arquivado: false, exercicios,
    });
  }
  // Treino que saiu da planilha sai do rodízio, mas não é apagado.
  for (const t of treinosAtuais) {
    if (!gravar.treinos.some((n) => n.id === t.id)) gravar.treinos.push({ ...t, arquivado: true });
  }

  acrescentarHistorico(leitura, gravar, programa, atual, novoId);
  return gravar;
}

function acrescentarHistorico(leitura, gravar, programa, atual, novoId) {
  const doPrograma = atual.sessoes.filter((s) => s.programaId === programa.id);
  const jaExiste = (dia, nome) => atual.sessoes.some((s) => s.dia === dia && simplificar(s.treinoNome) === simplificar(nome));

  const novas = [];
  leitura.treinos.forEach((lido, i) => {
    const dias = new Set([
      ...lido.registros.map((r) => r.dia),
      ...leitura.datas.filter((d) => d.feito && simplificar(d.treino) === simplificar(lido.nome)).map((d) => d.dia),
    ]);
    for (const dia of dias) if (!jaExiste(dia, lido.nome)) novas.push({ dia, lido, treino: gravar.treinos[i] });
  });

  // A semana sai da posição entre todos os treinos feitos, como no app.
  const dias = [...doPrograma.map((s) => s.dia), ...novas.map((n) => n.dia)].sort();
  for (const { dia, lido, treino } of novas) {
    const numero = dias.indexOf(dia) + 1;
    const semana = semanaDoPrograma(numero - 1);
    const readaptacao = faseDeReadaptacao(semana, programa.config) !== null;
    const sessao = {
      id: novoId(), programaId: programa.id, treinoId: treino.id, treinoNome: treino.nome, letra: treino.letra,
      dia, inicio: null, fim: null, estado: 'concluida', numero, semana, readaptacao,
      exercicios: structuredClone(treino.exercicios), origem: 'planilha',
    };
    gravar.sessoes.push(sessao);
    for (const r of lido.registros.filter((x) => x.dia === dia)) {
      const exercicio = treino.exercicios[r.exercicio];
      const { chave, tipo, repsMin, repsMax, pesoCorporal } = exercicio.series[r.serie];
      gravar.registros.push({
        id: novoId(), sessaoId: sessao.id, exercicioId: exercicio.exercicioId, dia, readaptacao,
        chave, tipo, repsMin, repsMax, pesoCorporal, carga: r.carga, reps: r.reps, repsDrop: r.repsDrop,
      });
    }
  }
}

export async function importar(banco, leitura, modo, opcoes) {
  const nomes = ['programas', 'treinos', 'exercicios', 'sessoes'];
  const listas = await Promise.all(nomes.map((n) => listar(banco, n)));
  const atual = Object.fromEntries(nomes.map((n, i) => [n, listas[i]]));
  const gravar = prepararImportacao(leitura, atual, modo, opcoes);
  await gravarJunto(banco, gravar);
  return gravar;
}
