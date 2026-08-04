import * as assert from 'assert';
import { TokenCounter } from '../../services/token-counter';
import { RequestTracker } from '../../services/request-tracker';

describe('TokenCounter', () => {
  it('estime les tokens d’un texte (4 chars/token)', () => {
    const counter = new TokenCounter(4);
    assert.strictEqual(counter.estimate(''), 0);
    assert.strictEqual(counter.estimate('abcd'), 1);
    assert.strictEqual(counter.estimate('a'.repeat(100)), 25);
  });

  it('estime le code avec un bonus de ponctuation', () => {
    const counter = new TokenCounter(4);
    const code = 'function f() { return [1,2]; }';
    assert.ok(counter.estimateFile('f.ts', code) >= counter.estimate(code));
  });

  it('estime un ensemble de fichiers', () => {
    const counter = new TokenCounter(4);
    const total = counter.estimateFiles([
      { path: 'a.ts', content: 'hello' },
      { path: 'b.ts', content: 'world' },
    ]);
    assert.strictEqual(total, 2);
  });
});

describe('RequestTracker', () => {
  it('accumule les totaux et calcule une moyenne glissante exponentielle', () => {
    const tracker = new RequestTracker();
    tracker.record(100, 10, 5);
    tracker.record(300, 20, 10);
    const metrics = tracker.getMetrics();
    assert.strictEqual(metrics.totalRequests, 2);
    assert.strictEqual(metrics.totalInputTokens, 30);
    assert.strictEqual(metrics.totalOutputTokens, 15);
    const first = (0 * 29 + 100) / 30;
    const expected = Math.round((first * 29 + 300) / 30);
    assert.strictEqual(metrics.averageResponseTimeMs, expected);
    assert.strictEqual(metrics.lastResponseTimeMs, 300);
  });

  it('reset remet les compteurs à zéro', () => {
    const tracker = new RequestTracker();
    tracker.record(100);
    tracker.reset();
    assert.strictEqual(tracker.getMetrics().totalRequests, 0);
  });
});
