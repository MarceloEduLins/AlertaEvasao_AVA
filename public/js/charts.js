// Gráficos em SVG/HTML puros (sem bibliotecas). Cada função devolve uma string de marcação.
import { esc } from './ui.js';

export const CLUSTER_COLORS = ['#1f6b5a', '#c4862d', '#6a5ea6', '#b0392f', '#3a7ca5', '#7a8b2e', '#a3577f', '#4d6b78'];
export const clusterColor = (id) => CLUSTER_COLORS[Number(id) % CLUSTER_COLORS.length];

const fmt = (v, d = 1) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(d).replace('.', ','));
const pct = (v, d = 0) => (v == null ? '—' : `${(v * 100).toFixed(d).replace('.', ',')}%`);
export { fmt, pct };

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw) || raw;
  const start = Math.ceil(min / step - 1e-9) * step;
  const ticks = [];
  for (let v = start; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

/** Dispersão PCA com centróides (losango) e eixos com variância explicada. */
export function scatter({ points, centroids = [], names = {}, xLabel = 'Componente 1', yLabel = 'Componente 2', width = 1080, height = 440 }) {
  if (!points?.length) return '';
  const pad = { l: 46, r: 24, t: 20, b: 40 };
  const xs = [...points.map((p) => p.x), ...centroids.map((c) => c.x)];
  const ys = [...points.map((p) => p.y), ...centroids.map((c) => c.y)];
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (x) => pad.l + ((x - minX) / (maxX - minX || 1)) * (width - pad.l - pad.r);
  const sy = (y) => height - pad.b - ((y - minY) / (maxY - minY || 1)) * (height - pad.t - pad.b);
  const zeroX = minX < 0 && maxX > 0 ? sx(0) : null;
  const zeroY = minY < 0 && maxY > 0 ? sy(0) : null;
  return `<svg class="chart scatter" viewBox="0 0 ${width} ${height}" role="img" aria-label="Projeção PCA dos alunos, colorida por grupo">
    <rect x="${pad.l}" y="${pad.t}" width="${width - pad.l - pad.r}" height="${height - pad.t - pad.b}" class="plot-bg"/>
    ${zeroX ? `<line class="axis-zero" x1="${zeroX}" y1="${pad.t}" x2="${zeroX}" y2="${height - pad.b}"/>` : ''}
    ${zeroY ? `<line class="axis-zero" x1="${pad.l}" y1="${zeroY}" x2="${width - pad.r}" y2="${zeroY}"/>` : ''}
    <text class="axis-title" x="${(width + pad.l) / 2}" y="${height - 8}" text-anchor="middle">${esc(xLabel)}</text>
    <text class="axis-title" transform="translate(14 ${(height - pad.b + pad.t) / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text>
    ${centroids.map((c) => { const x = sx(c.x), y = sy(c.y); return `<g class="centroid"><path d="M${x} ${y - 13}L${x + 13} ${y}L${x} ${y + 13}L${x - 13} ${y}Z" fill="#fff" stroke="${clusterColor(c.clusterId)}" stroke-width="3"/><title>Centro do grupo: ${esc(names[c.clusterId] || '')}</title></g>`; }).join('')}
    ${points.map((p) => `<circle class="pt" data-action="open-student" data-id="${esc(p.studentId)}" cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="7.5" fill="${clusterColor(p.clusterId)}"><title>${esc(p.name)} · ${esc(names[p.clusterId] || '')}</title></circle>`).join('')}
  </svg>`;
}

/** Radar pequeno de um grupo (valores 0..1) com a média da turma tracejada como referência. */
export function radar({ axes, values, reference, color, size = 230, label }) {
  const cx = size / 2, cy = size / 2 + 4, r = size / 2 - 44;
  const n = axes.length;
  const pt = (i, v) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v];
  };
  const poly = (vals) => vals.map((v, i) => pt(i, Math.max(0.03, Math.min(1, v))).map((c) => c.toFixed(1)).join(',')).join(' ');
  return `<svg class="chart radar" viewBox="-28 0 ${size + 56} ${size}" role="img" aria-label="${esc(label || 'Radar do grupo')}">
    ${[0.25, 0.5, 0.75, 1].map((lv) => `<polygon class="ring" points="${poly(axes.map(() => lv))}"/>`).join('')}
    ${axes.map((a, i) => { const [x, y] = pt(i, 1); const [tx, ty] = pt(i, 1.2); return `<line class="spoke" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="radar-label" x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" text-anchor="${Math.abs(tx - cx) < 8 ? 'middle' : tx > cx ? 'start' : 'end'}">${esc(a.short || a.label)}</text>`; }).join('')}
    ${reference ? `<polygon class="ref" points="${poly(reference)}"/>` : ''}
    <polygon points="${poly(values)}" fill="${color}" fill-opacity=".18" stroke="${color}" stroke-width="2.2"/>
    ${values.map((v, i) => { const [x, y] = pt(i, Math.max(0.03, Math.min(1, v))); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${color}"/>`; }).join('')}
  </svg>`;
}

/** Linha simples (com marcador opcional em um x). */
export function lineChart({ xs, ys, color = '#1f6b5a', mark = null, yFormat = (v) => fmt(v, 1), xLabel = '', title = '', width = 520, height = 240 }) {
  const valid = ys.map((y, i) => [xs[i], y]).filter(([, y]) => y != null);
  if (!valid.length) return '';
  const pad = { l: 44, r: 14, t: 14, b: 34 };
  const minY = Math.min(...valid.map(([, y]) => y)), maxY = Math.max(...valid.map(([, y]) => y));
  const lo = minY >= 0 ? Math.max(0, minY - (maxY - minY) * 0.1) : minY - (maxY - minY) * 0.1;
  const hi = maxY + (maxY - minY) * 0.1 || maxY + 1;
  const sx = (i) => pad.l + (i / Math.max(1, xs.length - 1)) * (width - pad.l - pad.r);
  const sy = (y) => height - pad.b - ((y - lo) / (hi - lo || 1)) * (height - pad.t - pad.b);
  const path = ys.map((y, i) => (y == null ? null : `${sx(i).toFixed(1)},${sy(y).toFixed(1)}`)).filter(Boolean).join(' L');
  const markIdx = mark == null ? -1 : xs.indexOf(mark);
  return `<svg class="chart line" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
    ${niceTicks(lo, hi, 3).map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${sy(t).toFixed(1)}" y2="${sy(t).toFixed(1)}"/><text class="tick" x="${pad.l - 6}" y="${(sy(t) + 4).toFixed(1)}" text-anchor="end">${esc(yFormat(t))}</text>`).join('')}
    ${xs.map((x, i) => `<text class="tick" x="${sx(i).toFixed(1)}" y="${height - pad.b + 16}" text-anchor="middle">${esc(x)}</text>`).join('')}
    ${xLabel ? `<text class="axis-title" x="${(width + pad.l) / 2}" y="${height - 3}" text-anchor="middle">${esc(xLabel)}</text>` : ''}
    ${markIdx >= 0 ? `<line class="mark" x1="${sx(markIdx)}" x2="${sx(markIdx)}" y1="${pad.t}" y2="${height - pad.b}"/>` : ''}
    <path d="M${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
    ${ys.map((y, i) => (y == null ? '' : `<circle cx="${sx(i).toFixed(1)}" cy="${sy(y).toFixed(1)}" r="${i === markIdx ? 5.5 : 3.5}" fill="${i === markIdx ? '#fff' : color}" stroke="${color}" stroke-width="2"><title>${esc(xs[i])}: ${esc(yFormat(y))}</title></circle>`)).join('')}
  </svg>`;
}

/** Barras horizontais (HTML). items: {label, value, color?, note?, title?}. Aceita negativos (divergente). */
export function hbars(items, { max = null, format = (v) => fmt(v, 2), diverging = false, labelWidth = 180 } = {}) {
  if (!items.length) return '';
  const m = max ?? Math.max(...items.map((i) => Math.abs(i.value || 0)), 0.0001);
  return `<div class="hbars ${diverging ? 'diverging' : ''}" style="--lw:${labelWidth}px">${items.map((it) => {
    const w = Math.min(100, (Math.abs(it.value || 0) / m) * (diverging ? 50 : 100));
    const style = diverging
      ? `left:${it.value < 0 ? 50 - w : 50}%;width:${w}%;background:${it.color || (it.value < 0 ? '#b0392f' : '#1f6b5a')}`
      : `width:${w}%;background:${it.color || '#1f6b5a'}`;
    return `<div class="hbar" title="${esc(it.title || '')}"><span>${esc(it.label)}</span><div class="hbar-track">${diverging ? '<em></em>' : ''}<i style="${style}"></i></div><b>${esc(format(it.value))}</b>${it.note ? `<small>${esc(it.note)}</small>` : ''}</div>`;
  }).join('')}</div>`;
}

/** Mapa de calor dos centróides: cor = quão melhor/pior que a média da turma (z-score com direção). */
export function centroidHeatmap({ clusters, features, labels, direction, raw }) {
  const color = (z, dir) => {
    const bad = Math.max(-2, Math.min(2, z * dir)) / 2; // −1 bom … +1 ruim
    if (bad >= 0) return `rgba(176,57,47,${(0.08 + bad * 0.6).toFixed(2)})`;
    return `rgba(44,122,77,${(0.08 + -bad * 0.5).toFixed(2)})`;
  };
  return `<div class="table-wrap"><table class="table heatmap">
    <thead><tr><th>Grupo</th>${features.map((f) => `<th class="num">${esc(labels[f])}</th>`).join('')}</tr></thead>
    <tbody>${clusters.map((c) => `<tr><td><span class="dot" style="background:${clusterColor(c.id)}"></span>${esc(c.name)} <span class="muted small">(${c.size})</span></td>${features.map((f) => {
      const z = c.centerZ?.[f] ?? 0;
      return `<td class="num hm" style="background:${color(z, direction[f])}" title="${esc(`${labels[f]}: ${raw(f, c.center[f])} · ${z >= 0 ? '+' : ''}${fmt(z, 2)} desvios da média`)}">${esc(raw(f, c.center[f]))}<small>${z >= 0 ? '+' : ''}${fmt(z, 1)}σ</small></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** Distribuição de cada variável: um ponto por aluno, colorido pelo grupo (com leve dispersão vertical). */
export function stripPlot({ rows, features, labels, clusterOf, nameOf, format, width = 1080, rowHeight = 54 }) {
  const pad = { l: 130, r: 20, t: 8 };
  const height = pad.t + rowHeight * features.length + 18;
  const jitter = (id) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997; return (h / 997 - 0.5) * (rowHeight * 0.36); };
  return `<svg class="chart strip" viewBox="0 0 ${width} ${height}" role="img" aria-label="Distribuição das variáveis por grupo">
    ${features.map((f, i) => {
      const vals = rows.map((r) => Number(r[f]) || 0);
      const min = Math.min(...vals), max = Math.max(...vals);
      const sx = (v) => pad.l + ((v - min) / (max - min || 1)) * (width - pad.l - pad.r);
      const y = pad.t + rowHeight * i + rowHeight / 2;
      return `<g><text class="strip-label" x="${pad.l - 12}" y="${y + 4}" text-anchor="end">${esc(labels[f])}</text>
        <line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y}" y2="${y}"/>
        <text class="tick" x="${pad.l}" y="${y + rowHeight / 2 + 1}">mín. ${esc(format(f, min))}</text>
        <text class="tick" x="${width - pad.r}" y="${y + rowHeight / 2 + 1}" text-anchor="end">máx. ${esc(format(f, max))}</text>
        ${rows.map((r) => `<circle class="pt" data-action="open-student" data-id="${esc(r.studentId)}" cx="${sx(Number(r[f]) || 0).toFixed(1)}" cy="${(y + jitter(r.studentId + f)).toFixed(1)}" r="5" fill="${clusterColor(clusterOf(r.studentId))}" fill-opacity=".85"><title>${esc(nameOf(r.studentId))}: ${esc(format(f, r[f]))}</title></circle>`).join('')}
      </g>`;
    }).join('')}
  </svg>`;
}

/** Silhouette por aluno, agrupado por cluster (barras horizontais; negativo = possivelmente no grupo errado). */
export function silhouetteChart({ samples, names, width = 1080 }) {
  const valid = samples.filter((s) => s.value != null);
  if (!valid.length) return '';
  const ordered = [...valid].sort((a, b) => (a.clusterId - b.clusterId) || (b.value - a.value));
  const bar = 13, gap = 4, pad = { l: 150, r: 40, t: 8 };
  const height = pad.t + ordered.length * (bar + gap) + 26;
  const min = Math.min(0, ...ordered.map((s) => s.value)), max = Math.max(1, ...ordered.map((s) => s.value));
  const sx = (v) => pad.l + ((v - min) / (max - min)) * (width - pad.l - pad.r);
  return `<svg class="chart silhouette" viewBox="0 0 ${width} ${height}" role="img" aria-label="Silhouette por aluno">
    <line class="axis-zero" x1="${sx(0)}" x2="${sx(0)}" y1="${pad.t}" y2="${height - 22}"/>
    ${[0, 0.25, 0.5, 0.75, 1].filter((t) => t >= min && t <= max).map((t) => `<text class="tick" x="${sx(t)}" y="${height - 6}" text-anchor="middle">${fmt(t, 2)}</text>`).join('')}
    ${ordered.map((s, i) => {
      const y = pad.t + i * (bar + gap);
      const x0 = sx(Math.min(0, s.value)), x1 = sx(Math.max(0, s.value));
      return `<g data-action="open-student" data-id="${esc(s.studentId)}" class="sil-row"><text class="tick" x="${pad.l - 8}" y="${y + bar - 2}" text-anchor="end">${esc(s.name)}</text>
        <rect x="${x0.toFixed(1)}" y="${y}" width="${Math.max(1, x1 - x0).toFixed(1)}" height="${bar}" rx="2" fill="${clusterColor(s.clusterId)}" fill-opacity="${s.value < 0 ? 0.45 : 0.85}"><title>${esc(s.name)} (${esc(names[s.clusterId] || '')}): ${fmt(s.value, 2)}</title></rect></g>`;
    }).join('')}
  </svg>`;
}

/** Colunas empilhadas por semana + linha (ex.: envios automáticos, sugestões, escalonamentos e reações). */
export function weeklyColumns({ weeks, stacks, line, width = 1080, height = 280 }) {
  if (!weeks.length) return '';
  const pad = { l: 36, r: 12, t: 12, b: 34 };
  const totals = weeks.map((_, i) => stacks.reduce((s, st) => s + (st.values[i] || 0), 0));
  const maxY = Math.max(4, ...totals, ...(line ? line.values : []));
  const bw = (width - pad.l - pad.r) / weeks.length;
  const sy = (v) => height - pad.b - (v / maxY) * (height - pad.t - pad.b);
  const ticks = niceTicks(0, maxY, 4);
  return `<svg class="chart columns" viewBox="0 0 ${width} ${height}" role="img" aria-label="Contatos por semana">
    ${ticks.map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${sy(t)}" y2="${sy(t)}"/><text class="tick" x="${pad.l - 6}" y="${sy(t) + 4}" text-anchor="end">${t}</text>`).join('')}
    ${weeks.map((w, i) => {
      let acc = 0;
      const x = pad.l + i * bw + bw * 0.18;
      const rects = stacks.map((st) => { const v = st.values[i] || 0; const y0 = sy(acc), y1 = sy(acc + v); acc += v; return v ? `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(y0 - y1).toFixed(1)}" fill="${st.color}"><title>${esc(st.label)} na semana de ${esc(w)}: ${v}</title></rect>` : ''; }).join('');
      return `${rects}${i % Math.ceil(weeks.length / 9) === 0 ? `<text class="tick" x="${(x + bw * 0.32).toFixed(1)}" y="${height - pad.b + 16}" text-anchor="middle">${esc(w)}</text>` : ''}`;
    }).join('')}
    ${line ? `<path d="M${line.values.map((v, i) => `${(pad.l + i * bw + bw / 2).toFixed(1)},${sy(v).toFixed(1)}`).join(' L')}" fill="none" stroke="${line.color}" stroke-width="2.5"/>${line.values.map((v, i) => `<circle cx="${(pad.l + i * bw + bw / 2).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="3" fill="${line.color}"><title>${esc(line.label)}: ${v}</title></circle>`).join('')}` : ''}
  </svg>`;
}

/** Histograma de probabilidades (ex.: risco previsto). */
export function histogram({ values, bins = 10, color = '#c4862d', width = 480, height = 210, threshold = null }) {
  const counts = new Array(bins).fill(0);
  values.forEach((v) => { counts[Math.min(bins - 1, Math.floor(v * bins))] += 1; });
  const pad = { l: 26, r: 26, t: 16, b: 30 };
  const max = Math.max(1, ...counts);
  const bw = (width - pad.l - pad.r) / bins;
  const sy = (v) => height - pad.b - (v / max) * (height - pad.t - pad.b);
  return `<svg class="chart hist" viewBox="0 0 ${width} ${height}" role="img" aria-label="Distribuição do risco previsto">
    ${counts.map((c, i) => `<rect x="${(pad.l + i * bw + 2).toFixed(1)}" y="${sy(c).toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${(height - pad.b - sy(c)).toFixed(1)}" fill="${threshold != null && (i + 1) / bins > threshold ? '#b0392f' : color}" rx="2"><title>${(i * 100 / bins).toFixed(0)}–${((i + 1) * 100 / bins).toFixed(0)}%: ${c} ${c === 1 ? 'aluno' : 'alunos'}</title></rect>${c ? `<text class="tick" x="${(pad.l + i * bw + bw / 2).toFixed(1)}" y="${(sy(c) - 3).toFixed(1)}" text-anchor="middle">${c}</text>` : ''}`).join('')}
    ${[0, 0.25, 0.5, 0.75, 1].map((t) => `<text class="tick" x="${(pad.l + t * (width - pad.l - pad.r)).toFixed(1)}" y="${height - pad.b + 15}" text-anchor="middle">${t * 100}%</text>`).join('')}
    ${threshold != null ? `<line class="mark" x1="${pad.l + threshold * (width - pad.l - pad.r)}" x2="${pad.l + threshold * (width - pad.l - pad.r)}" y1="${pad.t}" y2="${height - pad.b}"/>` : ''}
  </svg>`;
}
