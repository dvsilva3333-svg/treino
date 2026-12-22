import test from 'node:test';
import assert from 'node:assert/strict';
import { lerNumero, formatarNumero } from '../js/numeros.js';
import { diaEmSaoPaulo } from '../js/datas.js';

test('aceita vírgula e ponto', () => {
  assert.equal(lerNumero('32,5'), 32.5);
  assert.equal(lerNumero(' 32.5 '), 32.5);
  assert.equal(lerNumero(32), 32);
  for (const x of ['', 'abc', '1,2,3', '-5', null, undefined, NaN, '.']) assert.equal(lerNumero(x), null);
  assert.equal(formatarNumero(32.5), '32,5');
  assert.equal(formatarNumero(1000), '1000');
});
test('o dia vira à meia-noite de São Paulo', () => {
  assert.equal(diaEmSaoPaulo(new Date('2026-12-29T02:59:00Z')), '2026-12-28');
  assert.equal(diaEmSaoPaulo(new Date('2026-12-29T03:00:00Z')), '2026-12-29');
});
