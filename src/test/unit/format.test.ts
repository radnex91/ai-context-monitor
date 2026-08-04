import * as assert from 'assert';
import {
  formatBytes,
  formatDuration,
  formatPercent,
  formatTokens,
  formatTokensFull,
} from '../../utils/format';

describe('utils/format', () => {
  it('formatTokens abrège les milliers et millions', () => {
    assert.strictEqual(formatTokens(500), '500');
    assert.strictEqual(formatTokens(131072), '131k');
    assert.strictEqual(formatTokens(2500000), '2.5M');
  });

  it('formatTokensFull affiche le nombre complet', () => {
    assert.strictEqual(formatTokensFull(108923), '108,923');
  });

  it('formatBytes bascule MiB / GiB', () => {
    assert.strictEqual(formatBytes(512), '512 MiB');
    assert.strictEqual(formatBytes(2048), '2.0 GiB');
  });

  it('formatPercent et formatDuration', () => {
    assert.strictEqual(formatPercent(62.4, 1), '62.4%');
    assert.strictEqual(formatDuration(850), '850 ms');
    assert.strictEqual(formatDuration(1500), '1.50 s');
  });
});
