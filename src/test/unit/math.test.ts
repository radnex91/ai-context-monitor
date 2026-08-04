import * as assert from 'assert';
import { percent, clamp, round, movingAverage } from '../../utils/math';

describe('utils/math', () => {
  it('clamp borne les valeurs', () => {
    assert.strictEqual(clamp(5, 0, 10), 5);
    assert.strictEqual(clamp(-5, 0, 10), 0);
    assert.strictEqual(clamp(15, 0, 10), 10);
  });

  it('percent calcule le pourcentage et borne à 100', () => {
    assert.strictEqual(percent(50, 100), 50);
    assert.strictEqual(percent(150, 100), 100);
    assert.strictEqual(percent(10, 0), 0);
  });

  it('round arrondit au nombre de décimales demandé', () => {
    assert.strictEqual(round(12.345, 2), 12.35);
    assert.strictEqual(round(12.5), 13);
  });

  it('movingAverage converge vers la moyenne', () => {
    let avg = 0;
    for (let i = 0; i < 50; i += 1) {
      avg = movingAverage(avg, 100, 10);
    }
    assert.ok(Math.abs(avg - 100) < 1);
  });
});
