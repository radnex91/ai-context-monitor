import * as assert from 'assert';
import { percent } from '../../utils/math';

suite('MonitorEngine — agrégation', () => {
  test('percent borné', () => {
    assert.strictEqual(percent(75, 100), 75);
    assert.strictEqual(percent(120, 100), 100);
  });
});
