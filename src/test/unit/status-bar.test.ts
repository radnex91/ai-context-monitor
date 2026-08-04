import * as assert from 'assert';
import { resolveStatusColor } from '../../utils/status';

describe('resolveStatusColor', () => {
  it('retourne vert sous 60%, orange entre 60-85%, rouge au-dessus', () => {
    assert.strictEqual(resolveStatusColor(0), 'green');
    assert.strictEqual(resolveStatusColor(59), 'green');
    assert.strictEqual(resolveStatusColor(60), 'orange');
    assert.strictEqual(resolveStatusColor(84), 'orange');
    assert.strictEqual(resolveStatusColor(85), 'red');
    assert.strictEqual(resolveStatusColor(99), 'red');
    assert.strictEqual(resolveStatusColor(100), 'red');
  });
});
