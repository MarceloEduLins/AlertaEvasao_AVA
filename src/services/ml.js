/**
 * Aprendizado de máquina sem dependências: regressão logística com regularização L2,
 * padronização (z-score) e métricas (acurácia e AUC). Funções puras, testadas em
 * tests/ml.test.js. Usado pelo modelo de risco (próximas 2 semanas) e pelo modelo de
 * chance de aceite das sugestões.
 */

function sigmoid(z) {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const e = Math.exp(z);
  return e / (1 + e);
}

/** Média e desvio de cada coluna; desvio zero vira 1 para não dividir por zero. */
function fitScaler(X) {
  const cols = X[0]?.length || 0;
  const mean = new Array(cols).fill(0);
  const std = new Array(cols).fill(0);
  X.forEach((row) => row.forEach((v, j) => { mean[j] += v; }));
  for (let j = 0; j < cols; j += 1) mean[j] /= X.length || 1;
  X.forEach((row) => row.forEach((v, j) => { std[j] += (v - mean[j]) ** 2; }));
  for (let j = 0; j < cols; j += 1) std[j] = Math.sqrt(std[j] / (X.length || 1)) || 1;
  return { mean, std };
}

function transform(scaler, row) {
  return row.map((v, j) => (v - scaler.mean[j]) / scaler.std[j]);
}

/**
 * Treina por gradiente descendente em lote. `classWeight: 'balanced'` compensa
 * classes desbalanceadas (poucos casos positivos), comum em sinais de risco.
 */
function trainLogistic(X, y, { epochs = 600, learningRate = 0.3, l2 = 0.01, classWeight = 'balanced' } = {}) {
  if (!X.length) throw new Error('Sem exemplos para treinar.');
  const scaler = fitScaler(X);
  const Z = X.map((row) => transform(scaler, row));
  const n = Z.length;
  const d = Z[0].length;
  const positives = y.filter((v) => v === 1).length;
  const negatives = n - positives;
  const wPos = classWeight === 'balanced' && positives ? n / (2 * positives) : 1;
  const wNeg = classWeight === 'balanced' && negatives ? n / (2 * negatives) : 1;
  const weights = new Array(d).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const grad = new Array(d).fill(0);
    let gradBias = 0;
    for (let i = 0; i < n; i += 1) {
      let z = bias;
      for (let j = 0; j < d; j += 1) z += weights[j] * Z[i][j];
      const error = (sigmoid(z) - y[i]) * (y[i] === 1 ? wPos : wNeg);
      for (let j = 0; j < d; j += 1) grad[j] += error * Z[i][j];
      gradBias += error;
    }
    for (let j = 0; j < d; j += 1) weights[j] -= learningRate * (grad[j] / n + l2 * weights[j]);
    bias -= learningRate * (gradBias / n);
  }
  return { weights, bias, scaler, positives, negatives, samples: n };
}

function predictProba(model, row) {
  const z = transform(model.scaler, row).reduce((sum, v, j) => sum + v * model.weights[j], model.bias);
  return sigmoid(z);
}

function accuracy(yTrue, probs, threshold = 0.5) {
  if (!yTrue.length) return null;
  const hits = yTrue.filter((v, i) => (probs[i] >= threshold ? 1 : 0) === v).length;
  return hits / yTrue.length;
}

/** AUC pela estatística de Mann-Whitney (empates contam meio ponto). */
function auc(yTrue, probs) {
  const pos = [];
  const neg = [];
  yTrue.forEach((v, i) => (v === 1 ? pos : neg).push(probs[i]));
  if (!pos.length || !neg.length) return null;
  let score = 0;
  for (const p of pos) for (const q of neg) score += p > q ? 1 : p === q ? 0.5 : 0;
  return score / (pos.length * neg.length);
}

/** Peso de cada variável no modelo padronizado, do maior para o menor efeito. */
function featureImportance(model, names) {
  return names
    .map((name, j) => ({ name, weight: Number(model.weights[j].toFixed(3)) }))
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
}

module.exports = { sigmoid, fitScaler, transform, trainLogistic, predictProba, accuracy, auc, featureImportance };
