"""Cria testes/planilha-ficticia.xlsx, no mesmo formato da planilha real, com dados inventados.

Uso: python3 testes/criar_planilha_ficticia.py
O openpyxl grava as fórmulas sem o valor calculado: isso testa as contas refeitas no app.
"""
from datetime import date
from pathlib import Path
from openpyxl import Workbook

NOMES = ['A Push', 'B Pull', 'C Perna']
wb = Workbook()
p = wb.active
p.title = 'Plano'
p['A1'] = 'Plano fictício'
p['A3'], p['B3'] = 'Primeiro treino', date(2025, 12, 22)
p['A4'], p['B4'] = 'Carga na semana 1', 0.7
p['A5'], p['B5'] = 'Carga na semana 2', 0.85
p['A6'], p['B6'] = 'Back-off (do top set)', 0.8
for i, t in enumerate(['Data', 'Treino', 'Feito', 'Semana', 'Como treinar', 'Aviso'], 1):
    p.cell(9, i, t)
for n in range(25):
    linha = 10 + n
    p.cell(linha, 1, f'=$B$3+{n // 5 * 7 + n % 5}')
    p.cell(linha, 2, NOMES[n % 3])
    p.cell(linha, 3, n == 2)
    p.cell(linha, 4, n // 5 + 1)
    p.cell(linha, 5, 'Leve' if n < 5 else 'Completo')

SERIES = {
    'A Push': [
        ('Supino com halteres', 'Top set', '6-8', 40), ('Supino com halteres', 'Back-off', '10-12', '=IF(D2="","",D2*Plano!$B$6)'),
        ('Crucifixo na polia', 'Rest-pause', '10-12', 15), ('Tríceps & corda', 'Série 1', '10-12', None),
        ('Tríceps & corda', 'Série 2 + drop', '10-12', '=IF(D5="","",D5)'),
    ],
    'B Pull': [
        ('Remada', 'Top set', '6-8', 50), ('Remada', 'Back-off', '10-12', '=IF(D2="","",D2*Plano!$B$6)'),
        ('Prancha', 'Série 1', 'Falha', 'Peso corporal'),
    ],
    'C Perna': [('Agachamento', 'Top set', '5-7', None), ('Panturrilha', 'Série 1', '12-15', None), ('Panturrilha', 'Série 2', '12-15', '=IF(D3="","",D3)')],
}
# (aba, nº do treino entre os daquele tipo, linha): (kg, reps)
REGISTROS = {
    ('A Push', 0, 2): (28, 8), ('A Push', 0, 3): (22, 12), ('A Push', 0, 4): ('10,5', '12+4+3'),
    ('A Push', 0, 5): ('20', 12), ('A Push', 0, 6): (20, '12+6'),
    ('B Pull', 0, 2): (35, 8), ('B Pull', 0, 4): (None, 20),
}
for a, nome in enumerate(NOMES):
    ws = wb.create_sheet(nome)
    for i, t in enumerate(['Exercício', 'Série', 'Reps', 'Carga antiga (kg)', 'Semana 1 (kg)', 'Semana 2 (kg)', 'Como fazer'], 1):
        ws.cell(1, i, t)
    for k, linha_plano in enumerate(range(10 + a, 35, 3)):
        ws.cell(1, 8 + 2 * k, f'=TEXT(\'Plano\'!A{linha_plano},"dd/mm")&" kg"')
        ws.cell(1, 9 + 2 * k, f'=TEXT(\'Plano\'!A{linha_plano},"dd/mm")&" reps"')
    for i, (ex, serie, reps, carga) in enumerate(SERIES[nome], 2):
        for c, v in enumerate([ex, serie, reps, carga], 1):
            ws.cell(i, c, v)
        ws.cell(i, 5, f'=IF(D{i}="","",ROUND(D{i}*Plano!$B$4*2,0)/2)')
        ws.cell(i, 7, 'Instrução de exemplo')
    for (aba, k, linha), (kg, reps) in REGISTROS.items():
        if aba == nome:
            ws.cell(linha, 8 + 2 * k, kg)
            ws.cell(linha, 9 + 2 * k, reps)
r = wb.create_sheet('Regras')
r.append(['Tema', 'Regra'])
r.append(['Descanso', '3 minutos'])
wb.save(Path(__file__).with_name('planilha-ficticia.xlsx'))
