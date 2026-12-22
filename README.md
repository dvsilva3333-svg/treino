# Treino

App de musculação para usar no iPhone, no meio do treino. Funciona sem internet e guarda os dados só no aparelho.

- `config.js`: nome do app (troque também em `index.html` e `manifest.webmanifest`)
- `js/regras/`: contas (meta, semana, rodízio), sem tela e sem banco
- `js/dados/`: banco no aparelho
- `js/telas/`: telas
- `sw.js`: funcionamento sem internet. Antes de publicar uma mudança, rode `node ferramentas/preparar.mjs`
- `testes/`: rode com `npm test` (precisa de Node 22 e Playwright)

Planilhas pessoais não entram neste repositório. Os testes usam uma fictícia; para conferir a sua: `PLANILHA=/caminho/arquivo.xlsx npm test`.
