"""Cria modelo/modelo-treino.xlsx, a planilha em branco que qualquer pessoa pode preencher.

Uso: python3 ferramentas/criar_modelo.py  (precisa do openpyxl)
"""
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

TINTA, FUNDO, LINHA, VERMELHO, SUAVE = '131313', 'F2F2EE', 'D6D6CE', 'D42A1C', '5E5E58'
CORES = {'A': ('1B57C8', 'FFFFFF'), 'B': ('F2B705', TINTA), 'C': ('1D8548', 'FFFFFF'), 'D': ('5E5E58', 'FFFFFF'), 'E': ('5E5E58', 'FFFFFF')}
LINHAS = 40
COLUNAS = [('Exercício', 34), ('Série', 18), ('Reps', 12), ('Carga (kg)', 15), ('Como fazer', 46)]
TIPOS = '1 série,2 séries,3 séries,4 séries,5 séries,Top set,Back-off,Rest-pause,Série com drop'

fonte = lambda **k: Font(name='Arial', **{'size': 12, 'color': TINTA, **k})
cheio = lambda c: PatternFill('solid', fgColor=c)
borda = Border(bottom=Side('thin', color=LINHA))
ao_centro = Alignment(horizontal='left', vertical='center', wrap_text=True)

wb = Workbook()
wb.properties.creator = 'Treino'
wb.properties.created = wb.properties.modified = datetime(2026, 1, 1)


def aba_de_treino(nome, cor, letra, linhas=()):
    ws = wb.create_sheet(nome)
    ws.sheet_properties.tabColor = cor
    ws.sheet_view.showGridLines = False
    ws.freeze_panes = 'A2'
    ws.row_dimensions[1].height = 30
    for c, (titulo, largura) in enumerate(COLUNAS, 1):
        ws.column_dimensions['ABCDE'[c - 1]].width = largura
        t = ws.cell(1, c, titulo)
        t.font, t.fill, t.alignment = fonte(bold=True, color=letra), cheio(cor), ao_centro
        for i in range(2, LINHAS + 2):
            x = ws.cell(i, c)
            x.font, x.border, x.alignment = fonte(), borda, ao_centro
            # Como texto, "8-12" não vira data.
            if c == 3:
                x.number_format = '@'
    for i in range(2, LINHAS + 2):
        ws.row_dimensions[i].height = 24
    for i, valores in enumerate(linhas, 2):
        for c, v in enumerate(valores, 1):
            ws.cell(i, c, v)
    lista = DataValidation(type='list', formula1=f'"{TIPOS}"', allow_blank=True, showErrorMessage=False)
    ws.add_data_validation(lista)
    lista.add(f'B2:B{LINHAS + 1}')
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    return ws


# ---- instruções
g = wb.active
g.title = 'Como preencher'
g.sheet_properties.tabColor = VERMELHO
g.sheet_view.showGridLines = False
g.column_dimensions['A'].width = 24
g.column_dimensions['B'].width = 74
TEXTOS = [
    ('titulo', 'Monte seu treino', None),
    ('texto', 'Preencha as abas Treino A, B, C… e importe este arquivo no app.', None),
    ('secao', 'Passo a passo', None),
    ('par', '1. Veja o exemplo', 'A aba Exemplo mostra um treino pronto. O app não importa essa aba.'),
    ('par', '2. Preencha', 'Cada aba é um dia de treino. As que ficarem em branco são ignoradas.'),
    ('par', '3. Dê um nome', 'O nome da aba vira o nome do treino. Você pode trocar “Treino A” por “A Peito e tríceps”.'),
    ('par', '4. Importe', 'Salve como Excel (.xlsx) e, no app, toque em Importar planilha. Você confere tudo antes de salvar.'),
    ('secao', 'O que vai em cada coluna', None),
    ('par', 'Exercício', 'Nome do exercício. Se ele usa mais de uma linha, basta escrever na primeira.'),
    ('par', 'Série', 'O mais comum é “3 séries”. Os outros tipos estão explicados abaixo.'),
    ('par', 'Reps', 'Escreva “8 a 12”. Se for até a falha, escreva “Falha”.'),
    ('par', 'Carga (kg)', 'Opcional. O peso que você usa hoje. Se for só o peso do corpo, escreva “Peso corporal”.'),
    ('par', 'Como fazer', 'Opcional. Uma dica curta que aparece durante a série.'),
    ('secao', 'Tipos de série', None),
    ('par', '3 séries', 'Três séries iguais. Vale qualquer número.'),
    ('par', 'Top set', 'Uma série só, a mais pesada do exercício.'),
    ('par', 'Back-off', 'Vem depois do top set, com 20% a menos. Deixe a carga em branco: o app calcula.'),
    ('par', 'Rest-pause', 'Uma série em três partes, com 15 segundos de pausa entre elas.'),
    ('par', 'Série com drop', 'No fim da série, você tira 30% da carga e continua sem descansar.'),
    ('secao', 'Está voltando de uma pausa?', None),
    ('par', 'Semanas leves', 'Na aba Plano, troque “Não” por “Sim” para começar com duas semanas de carga reduzida.'),
]
for i, (tipo, a, b) in enumerate(TEXTOS, 1):
    x, y = g.cell(i, 1, a), g.cell(i, 2, b)
    x.alignment = y.alignment = Alignment(vertical='center', wrap_text=tipo == 'par')
    if tipo == 'titulo':
        x.font, g.row_dimensions[i].height = fonte(size=24, bold=True), 42
    elif tipo == 'texto':
        x.font, g.row_dimensions[i].height = fonte(color=SUAVE), 24
    elif tipo == 'secao':
        x.font, g.row_dimensions[i].height = fonte(size=14, bold=True, color=VERMELHO), 38
        x.alignment = Alignment(vertical='bottom')
    else:
        x.font, y.font = fonte(bold=True), fonte()
        x.border = y.border = borda
        g.row_dimensions[i].height = 36 if len(b) > 68 else 24
g.page_setup.fitToHeight = 0
g.sheet_properties.pageSetUpPr.fitToPage = True

aba_de_treino('Exemplo', LINHA, TINTA, [
    ('Supino reto com barra', 'Top set', '6 a 8', 60, 'Desça a barra até o peito'),
    (None, 'Back-off', '10 a 12', None, None),
    ('Desenvolvimento com halteres', '3 séries', '8 a 12', 14, 'Anote o peso de cada halter'),
    ('Elevação lateral', '3 séries', '12 a 15', 8, None),
    ('Tríceps na polia', '2 séries', '10 a 12', 22.5, 'Cotovelos parados ao lado do corpo'),
    (None, 'Série com drop', '10 a 12', 22.5, None),
    ('Prancha', '3 séries', 'Falha', 'Peso corporal', None),
])
for letra, (cor, texto) in CORES.items():
    aba_de_treino(f'Treino {letra}', cor, texto)

# ---- plano
p = wb.create_sheet('Plano')
p.sheet_view.showGridLines = False
p.column_dimensions['A'].width, p.column_dimensions['B'].width, p.column_dimensions['C'].width = 32, 12, 62
p['A1'] = 'Plano'
p['A1'].font, p.row_dimensions[1].height = fonte(size=24, bold=True), 42
for i, (a, b, c) in enumerate([
    ('Semanas leves no começo', 'Não', 'Sim ou Não. As duas linhas abaixo só valem se for Sim.'),
    ('Carga na semana 1', 0.7, 'Parte da carga normal.'),
    ('Carga na semana 2', 0.85, 'Parte da carga normal.'),
    ('Back-off (do top set)', 0.8, 'Parte da carga do top set.'),
], 3):
    for c_, v in enumerate((a, b, c), 1):
        x = p.cell(i, c_, v)
        x.font, x.border, x.alignment = fonte(bold=c_ == 2, color=SUAVE if c_ == 3 else TINTA), borda, ao_centro
    p.cell(i, 2).fill = cheio(FUNDO)
    p.cell(i, 2).alignment = Alignment(horizontal='center', vertical='center')
    if i > 3:
        p.cell(i, 2).number_format = '0%'
    p.row_dimensions[i].height = 28
sim_nao = DataValidation(type='list', formula1='"Sim,Não"', allow_blank=False)
p.add_data_validation(sim_nao)
sim_nao.add('B3')

p.page_setup.orientation = 'landscape'
p.sheet_properties.pageSetUpPr.fitToPage = True

wb.save(Path(__file__).parent.parent / 'modelo' / 'modelo-treino.xlsx')
