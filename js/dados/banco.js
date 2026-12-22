// Banco no aparelho (IndexedDB).
//
// programas    config, datas e regras de consulta vindas da planilha
// treinos      A, B, C...: exercícios e séries planejadas, dentro do próprio treino
// exercicios   catálogo: nome, composto, incremento, descanso. Liga o histórico
//              ao exercício mesmo quando o programa muda
// sessoes      cada treino feito, com uma CÓPIA do plano daquele dia: por isso
//              editar o treino não altera o histórico
// registros    uma linha por série feita
// ajustes      chave e valor
//
// XP, nível, recordes e sequência não são guardados: saem do histórico.

export const NOME_DO_BANCO = 'treino';

// Uma função por versão. Nunca edite uma que já foi publicada: acrescente outra.
export const MIGRACOES = [
  function v1(banco) {
    banco.createObjectStore('programas', { keyPath: 'id' });
    banco.createObjectStore('treinos', { keyPath: 'id' }).createIndex('programaId', 'programaId');
    banco.createObjectStore('exercicios', { keyPath: 'id' });
    const sessoes = banco.createObjectStore('sessoes', { keyPath: 'id' });
    sessoes.createIndex('dia', 'dia');
    sessoes.createIndex('estado', 'estado');
    const registros = banco.createObjectStore('registros', { keyPath: 'id' });
    registros.createIndex('sessaoId', 'sessaoId');
    registros.createIndex('exercicioId', 'exercicioId');
    banco.createObjectStore('ajustes', { keyPath: 'chave' });
  },
];

export function abrirBanco(nome = NOME_DO_BANCO, migracoes = MIGRACOES) {
  return new Promise((resolve, reject) => {
    const pedido = indexedDB.open(nome, migracoes.length);
    pedido.onupgradeneeded = (e) => {
      for (let v = e.oldVersion; v < migracoes.length; v++) {
        migracoes[v](pedido.result, pedido.transaction);
      }
    };
    pedido.onsuccess = () => {
      const banco = pedido.result;
      // Outra janela com versão nova precisa migrar: esta solta o banco.
      banco.onversionchange = () => banco.close();
      resolve(banco);
    };
    pedido.onerror = () => reject(pedido.error);
  });
}

// Pede ao iPhone para não apagar os dados quando faltar espaço.
export async function pedirArmazenamentoPermanente() {
  try {
    return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false;
  } catch {
    return false;
  }
}

const resultado = (pedido) => new Promise((resolve, reject) => {
  pedido.onsuccess = () => resolve(pedido.result);
  pedido.onerror = () => reject(pedido.error);
});

// Tudo dentro de "fazer" é gravado junto, ou nada é.
function gravar(banco, tabelas, fazer) {
  return new Promise((resolve, reject) => {
    const t = banco.transaction(tabelas, 'readwrite');
    t.oncomplete = () => resolve();
    t.onerror = t.onabort = () => reject(t.error);
    try {
      fazer(...tabelas.map((nome) => t.objectStore(nome)));
    } catch (erro) {
      // Sem isto, o que já foi pedido antes do erro seria gravado sozinho.
      t.abort();
      reject(erro);
    }
  });
}

const tabela = (banco, nome) => banco.transaction(nome).objectStore(nome);

export const ler = (banco, nome, id) => resultado(tabela(banco, nome).get(id));
export const listar = (banco, nome) => resultado(tabela(banco, nome).getAll());
export const listarPor = (banco, nome, indice, valor) =>
  resultado(tabela(banco, nome).index(indice).getAll(valor));
export const salvar = (banco, nome, item) => gravar(banco, [nome], (t) => t.put(item));
export const excluir = (banco, nome, id) => gravar(banco, [nome], (t) => t.delete(id));

// { tabela: [itens] }, tudo ou nada.
export const gravarJunto = (banco, porTabela) => {
  const nomes = Object.keys(porTabela);
  return gravar(banco, nomes, (...tabelas) =>
    tabelas.forEach((t, i) => porTabela[nomes[i]].forEach((item) => t.put(item))));
};

// "Série feita": a série e a posição do treino vão juntas. Se o app fechar logo
// depois, ele reabre exatamente na série seguinte.
export const salvarSerie = (banco, sessao, registro) =>
  gravar(banco, ['sessoes', 'registros'], (sessoes, registros) => {
    registros.put(registro);
    sessoes.put(sessao);
  });

export const desfazerSerie = (banco, sessao, registroId) =>
  gravar(banco, ['sessoes', 'registros'], (sessoes, registros) => {
    registros.delete(registroId);
    sessoes.put(sessao);
  });

export const excluirSessao = (banco, id, registros) =>
  gravar(banco, ['sessoes', 'registros'], (s, r) => {
    s.delete(id);
    registros.forEach((x) => r.delete(x));
  });

// Restaurar backup: apaga e regrava em uma operação só. Se falhar, nada muda.
export const substituirTudo = (banco, porTabela) => {
  const nomes = Object.keys(porTabela);
  return gravar(banco, nomes, (...tabelas) => tabelas.forEach((t, i) => {
    t.clear();
    porTabela[nomes[i]].forEach((item) => t.put(item));
  }));
};

export async function sessaoEmAndamento(banco) {
  return (await listarPor(banco, 'sessoes', 'estado', 'andamento'))[0] ?? null;
}
