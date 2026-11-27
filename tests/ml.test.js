const test = require('node:test');
const assert = require('node:assert/strict');
const ml = require('../src/services/ml');

test('T22 regressão logística aprende um padrão separável e gera probabilidades coerentes', () => {
  const X = [];
  const y = [];
  for (let i = 0; i < 80; i += 1) {
    const active = (i * 7) % 23;
    const pending = i % 5;
    X.push([active, pending]);
    y.push(active < 8 && pending >= 2 ? 1 : 0);
  }
  const model = ml.trainLogistic(X, y, { epochs: 800 });
  const probs = X.map((row) => ml.predictProba(model, row));
  assert.ok(ml.auc(y, probs) > 0.9, 'AUC alta em dado separável');
  assert.ok(ml.predictProba(model, [1, 4]) > ml.predictProba(model, [20, 0]), 'pouca atividade + pendências = mais risco');
  probs.forEach((p) => assert.ok(p >= 0 && p <= 1));
});

test('T23 métricas: AUC de 0,5 para ordem aleatória e indefinida sem as duas classes', () => {
  assert.equal(ml.auc([1, 0, 1, 0], [0.5, 0.5, 0.5, 0.5]), 0.5);
  assert.equal(ml.auc([1, 1], [0.2, 0.9]), null);
  assert.equal(ml.accuracy([1, 0], [0.9, 0.1]), 1);
  assert.equal(ml.sigmoid(0), 0.5);
  assert.ok(Number.isFinite(ml.sigmoid(-1000)) && Number.isFinite(ml.sigmoid(1000)));
});

test('T24 padronização não divide por zero em coluna constante', () => {
  const scaler = ml.fitScaler([[1, 5], [3, 5]]);
  assert.deepEqual(scaler.std, [1, 1]);
  assert.deepEqual(ml.transform(scaler, [2, 5]), [0, 0]);
});
