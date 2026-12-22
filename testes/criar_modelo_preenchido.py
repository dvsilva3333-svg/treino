"""Cria testes/modelo-preenchido.xlsx: o modelo público, preenchido como uma pessoa faria.

Uso: python3 testes/criar_modelo_preenchido.py
"""
from pathlib import Path
from openpyxl import load_workbook

raiz = Path(__file__).parent.parent
wb = load_workbook(raiz / 'modelo' / 'modelo-treino.xlsx')
a, b = wb['Treino A'], wb['Treino B']
a.title = 'A Peito'
for ws, linhas in ((a, [('Supino reto', 'Top set', '6-8', 60), (None, 'Back-off', '10-12', None), ('Crucifixo', '3 séries', '10 a 12', '12,5')]),
                   (b, [('Remada baixa', '4 séries', '8 a 12', None)])):
    for i, linha in enumerate(linhas, 2):
        for c, v in enumerate(linha, 1):
            ws.cell(i, c, v)
wb.save(raiz / 'testes' / 'modelo-preenchido.xlsx')
