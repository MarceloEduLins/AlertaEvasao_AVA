// Telas da v7: Perfis e IA (com gráficos), Envios, Impacto, Portal do aluno e Proatividade.
import { esc, icon, empty, tag, tierTag, followTag, statusTag, weekStrip, pctText, plural, dayMonth, shortSubject, KIND, TIER, CHANNEL, HORARIO } from './ui.js';
import { pageHead, panelTitle } from './views.js';
import * as charts from './charts.js';

const FEATS = ['avgAttendance', 'avgGrade', 'avgInactiveDays', 'pendingActivities', 'avgExamGrade', 'avgProjectGrade'];
const SHORT_LABEL = { avgAttendance: 'Presença', avgGrade: 'Média', avgInactiveDays: 'Sem AVA', pendingActivities: 'Pendências', avgExamGrade: 'Provas', avgProjectGrade: 'Projetos' };
const DIRECTION = { avgAttendance: -1, avgGrade: -1, avgInactiveDays: 1, pendingActivities: 1, avgExamGrade: -1, avgProjectGrade: -1 };
const fmtFeat = (f, v) => (v == null ? '—' : f === 'avgAttendance' ? `${Number(v).toFixed(0)}%` : f === 'pendingActivities' ? Number(v).toFixed(1).replace('.0', '').replace('.', ',') : Number(v).toFixed(1).replace('.', ','));
const baseName = (name) => String(name || '').replace(/\s\d+$/, '');

/* ——— Perfis e IA ——— */
export function aiPage({ tab, clusters, clustersError, status, risk, acceptance, policy, studentName, subjects, settings }) {
  const seg = (value, label) => `<button data-action="ai-tab" data-tab="${value}" aria-pressed="${tab === value}">${label}</button>`;
  let body = '';
  if (tab === 'kmeans') body = clustersError ? empty('K-Means indisponível', `${clustersError} Rode "python -m pip install -r requirements.txt" e "npm run check:ai". As abas de previsão e aprendizado funcionam sem Python.`) : kmeansTab({ result: clusters, status, policy });
  else if (tab === 'risk') body = riskTab({ risk, studentName, subjects, settings });
  else body = acceptanceTab({ acceptance, settings });
  return `
    ${pageHead('Perfis e modelos de IA', 'Três modelos, três papéis: o K-Means agrupa alunos parecidos para escolher a abordagem; a previsão estima quem pode reduzir a atividade antes de acontecer; o modelo de aceite aprende com as decisões da tutoria.')}
    <div class="toolbar"><div class="segmented" role="tablist" aria-label="Modelo">${seg('kmeans', 'Agrupamento (K-Means)')}${seg('risk', 'Previsão de queda')}${seg('acceptance', 'Aprendizado com a tutoria')}</div></div>
    ${body}`;
}

function kmeansTab({ result, status, policy }) {
  const names = Object.fromEntries(result.clusters.map((c) => [c.id, c.name]));
  const stats = result.featureStats || {};
  const labels = result.model.featureLabels || SHORT_LABEL;
  const clusterOf = Object.fromEntries((result.projection || []).map((p) => [p.studentId, p.clusterId]));
  const nameOf = Object.fromEntries((result.rows || []).map((r) => [r.studentId, r.name]));
  const ev = result.pca?.explainedVariance || [];
  const norm = (f, v) => { const st = stats[f]; return st ? (v - st.min) / ((st.max - st.min) || 1) : 0.5; };
  const reference = FEATS.map((f) => norm(f, stats[f]?.mean));
  const axes = FEATS.map((f) => ({ key: f, label: labels[f], short: SHORT_LABEL[f] }));
  const kSearch = result.kSearch || [];
  const bestSil = kSearch.reduce((best, k) => (k.silhouette != null && (!best || k.silhouette > best.silhouette) ? k : best), null);
  const strategies = policy?.strategies || {};
  const tooEarly = result.model.k < 2 ? `<div class="notice unknown">${icon('info')}<div><b>Ainda não há diferenças entre os alunos.</b> No começo do semestre todos têm os mesmos indicadores (sem faltas, sem notas, sem pendências), então o K-Means forma um único grupo. Avance o calendário algumas semanas para os perfis aparecerem.</div></div>` : '';
  return `
    ${tooEarly}
    <div class="facts">
      <div class="fact"><b>${result.model.k}</b><span>grupos</span><small>K-Means, ${result.model.nInit} inicializações</small></div>
      <div class="fact"><b>${result.model.silhouetteScore == null ? '—' : charts.fmt(result.model.silhouetteScore, 2)}</b><span>silhouette média</span><small>−1 a 1; acima de 0,25 já separa</small></div>
      <div class="fact"><b>${ev.length ? pctText(ev.reduce((a, b) => a + b, 0)) : '—'}</b><span>variância no mapa 2D</span><small>PC1 ${pctText(ev[0])} · PC2 ${pctText(ev[1])}</small></div>
      <div class="fact"><b>${result.model.sampleSize}</b><span>alunos</span><small>6 variáveis padronizadas</small></div>
    </div>
    <section class="panel">
      ${panelTitle('Mapa dos alunos (PCA 2D)', 'Cada ponto é um aluno; o losango é o centro do grupo. Pontos próximos têm indicadores parecidos. Clique para abrir o aluno.')}
      ${charts.scatter({ points: result.projection, centroids: result.centroids || [], names, xLabel: `Componente 1 (${pctText(ev[0])} da variação)`, yLabel: `Componente 2 (${pctText(ev[1])})` })}
      <div class="chips legend-chips">${result.clusters.map((c) => `<span class="chip"><i class="dot" style="background:${charts.clusterColor(c.id)}"></i>${esc(c.name)}: ${c.size}</span>`).join('')}</div>
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('O que cada eixo do mapa representa', 'Peso de cada variável nos dois componentes do PCA. Barras para a direita puxam o aluno para a direita (PC1) ou para cima (PC2).')}
        <div class="loadings">
          <div><h4>Componente 1</h4>${charts.hbars((result.pca?.loadings || []).map((l) => ({ label: l.label, value: l.pc1, color: l.pc1 < 0 ? '#c4862d' : '#3a7ca5' })), { diverging: true, max: 1, format: (v) => charts.fmt(v, 2), labelWidth: 120 })}</div>
          <div><h4>Componente 2</h4>${charts.hbars((result.pca?.loadings || []).map((l) => ({ label: l.label, value: l.pc2, color: l.pc2 < 0 ? '#c4862d' : '#3a7ca5' })), { diverging: true, max: 1, format: (v) => charts.fmt(v, 2), labelWidth: 120 })}</div>
        </div>
      </section>
      <section class="panel">
        ${panelTitle('Tamanho e coesão dos grupos', 'Quantos alunos há em cada grupo e o quanto eles se parecem entre si (silhouette média do grupo).')}
        ${charts.hbars(result.clusters.map((c) => ({ label: c.name, value: c.size, color: charts.clusterColor(c.id), note: c.silhouette == null ? '' : `coesão ${charts.fmt(c.silhouette, 2)}` })), { format: (v) => `${v}`, labelWidth: 170 })}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Retrato de cada grupo', 'Centro do grupo em cada variável, de 0 (menor valor da turma) a 1 (maior). Tracejado: média da turma. Em "Sem AVA" e "Pendências", mais é pior.')}
      <div class="radar-grid">${result.clusters.map((c) => `<figure class="radar-card"><figcaption><i class="dot" style="background:${charts.clusterColor(c.id)}"></i>${esc(c.name)} <span class="muted small">${c.size}</span></figcaption>${charts.radar({ axes, values: FEATS.map((f) => norm(f, c.center[f])), reference, color: charts.clusterColor(c.id), label: c.name })}</figure>`).join('')}</div>
    </section>
    <section class="panel">
      ${panelTitle('Centros dos grupos comparados com a turma', 'Valor do centro e distância da média em desvios-padrão (σ). Verde: melhor que a média; vermelho: pior.')}
      ${charts.centroidHeatmap({ clusters: result.clusters, features: FEATS, labels, direction: DIRECTION, raw: fmtFeat })}
    </section>
    <section class="panel">
      ${panelTitle('Distribuição de cada variável', 'Um ponto por aluno, na cor do seu grupo. Mostra onde os grupos se separam e onde se misturam.')}
      ${charts.stripPlot({ rows: result.rows || [], features: FEATS, labels, clusterOf: (id) => clusterOf[id], nameOf: (id) => nameOf[id], format: fmtFeat })}
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Método do cotovelo', 'Inércia (soma das distâncias ao centro) para cada número de grupos. O círculo vazado é o k usado.')}
        ${charts.lineChart({ xs: kSearch.map((k) => k.k), ys: kSearch.map((k) => k.inertia), mark: result.model.k, xLabel: 'número de grupos (k)', yFormat: (v) => charts.fmt(v, 0), title: 'Inércia por k' })}
      </section>
      <section class="panel">
        ${panelTitle('Silhouette por número de grupos', bestSil ? `Maior separação em k = ${bestSil.k}. Usamos k = ${result.model.k} para os grupos continuarem interpretáveis numa turma de 30.` : '')}
        ${charts.lineChart({ xs: kSearch.map((k) => k.k), ys: kSearch.map((k) => k.silhouette), mark: result.model.k, color: '#6a5ea6', xLabel: 'número de grupos (k)', yFormat: (v) => charts.fmt(v, 2), title: 'Silhouette por k' })}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Silhouette de cada aluno', 'Perto de 1: bem encaixado no grupo. Perto de 0 ou negativo: está entre dois grupos e merece um olhar caso a caso.')}
      ${charts.silhouetteChart({ samples: result.silhouetteSamples || [], names })}
    </section>
    <section class="panel">
      ${panelTitle('Do perfil à ação', 'Cada grupo recebe uma estratégia: como abordar, quando lembrar e que apoio oferecer. As mensagens usam a estratégia do grupo do aluno.')}
      <div class="cluster-cards">${result.clusters.map((c) => { const st = strategies[baseName(c.name)] || {}; return `<article class="cluster" style="--c:${charts.clusterColor(c.id)}">
        <h3>${esc(c.name)}<span class="muted small">${plural(c.size, 'aluno', 'alunos')}</span></h3>
        <p>${esc((c.signals || []).join('; ').replace(/(\d)\.(\d)/g, '$1,$2'))}</p>
        <ul class="state-list compact"><li><b>Abordagem</b><span>${esc(st.abordagem || '—')}</span></li><li><b>Lembretes</b><span>${esc(st.lembrete || '—')}</span></li><li><b>Ação</b><span>${esc(st.acao || '—')}</span></li></ul>
        <div class="chips" style="margin-top:10px">${c.members.map((m) => `<button data-action="open-student" data-id="${esc(m.studentId)}">${esc(m.name)}</button>`).join('')}</div>
      </article>`; }).join('')}</div>
    </section>
    <p class="small muted">${esc(result.model.note || '')} Python: ${esc(result.pythonCommand || status?.ai?.command || '')}.</p>`;
}

function riskTab({ risk, studentName, subjects, settings }) {
  if (!risk?.ready) {
    return `<section class="panel">${panelTitle('Previsão de queda nas próximas 2 semanas', 'Regressão logística treinada com as trajetórias semanais da própria turma.')}
      ${empty('Modelo ainda sem dados suficientes', risk?.reason || 'Avance o semestre.')}
      <p class="small muted">Exemplos disponíveis: ${risk?.examples ?? 0} (quedas: ${risk?.positives ?? 0}). Semanas com coleta incompleta não entram: dado ausente não vira zero.</p></section>`;
  }
  const preds = Object.entries(risk.predictions).sort((a, b) => b[1].prob - a[1].prob);
  const subjectName = (id) => shortSubject(subjects.find((s) => s.id === id)?.name || id);
  const threshold = settings?.riskSuggestionThreshold ?? 0.5;
  return `
    <div class="facts">
      <div class="fact"><b>${risk.crossValidation?.auc == null ? '—' : charts.fmt(risk.crossValidation.auc, 2)}</b><span>AUC (validação por aluno)</span><small>5 grupos: o aluno avaliado nunca está no treino</small></div>
      <div class="fact"><b>${!risk.holdout ? '—' : risk.holdout.conclusive ? charts.fmt(risk.holdout.auc, 2) : 'inconclusiva'}</b><span>validação temporal</span><small>${risk.holdout ? `semanas a partir de ${dayMonth(risk.holdout.fromWeek)}: ${risk.holdout.positives} quedas${risk.holdout.conclusive ? '' : ' (mínimo 10)'}` : 'sem quedas suficientes no período'}</small></div>
      <div class="fact"><b>${risk.examples}</b><span>exemplos</span><small>${risk.positives} quedas (${pctText(risk.positives / risk.examples)})</small></div>
      <div class="fact is-risk"><b>${preds.filter(([, p]) => p.level === 'alto').length}</b><span>alunos com risco alto</span><small>acima de 50%</small></div>
    </div>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Distribuição do risco na turma', `Linha: a partir de ${pctText(threshold)} a IA coloca uma sugestão de prevenção na fila de revisão.`)}
        ${charts.histogram({ values: preds.map(([, p]) => p.prob), threshold })}
      </section>
      <section class="panel">
        ${panelTitle('O que o modelo aprendeu', 'Peso de cada variável (padronizada). Positivo aumenta a chance de queda; negativo diminui.')}
        ${charts.hbars(risk.importance.map((i) => ({ label: i.name, title: i.name, value: i.weight, color: i.weight > 0 ? '#b0392f' : '#2c7a4d' })), { diverging: true, format: (v) => charts.fmt(v, 2), labelWidth: 240 })}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Alunos por risco previsto', `Semana-base ${dayMonth(risk.asOfWeek)}. Rótulo do treino: média de eventos das 2 semanas seguintes ≤ metade da média atual.`)}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Aluno</th><th>Risco</th><th>Disciplina mais sensível</th><th class="num">Eventos na semana</th><th class="num">Média anterior</th><th class="num">Pendências</th></tr></thead>
        <tbody>${preds.slice(0, 15).map(([id, p]) => `<tr><td><button class="link-btn" data-action="open-student" data-id="${esc(id)}">${esc(studentName(id))}</button></td><td><span class="risk-pill ${p.level}">${pctText(p.prob)}</span></td><td>${esc(subjectName(p.subjectId))}</td><td class="num">${p.features.eventos}</td><td class="num">${charts.fmt(p.features.base, 1)}</td><td class="num">${p.features.pendencias}</td></tr>`).join('')}</tbody>
      </table></div>
      <p class="small muted" style="margin-top:10px">${esc(risk.algorithm)}, unidade: ${esc(risk.unit)}. AUC: 0,5 = acaso, 1 = ordena perfeitamente; no treino, ${charts.fmt(risk.training.auc, 2)}. Alunos sem nenhum evento na semana, ou com atividade muito baixa (média &lt; 3 eventos), não recebem previsão: já são tratados pelas regras de inatividade.</p>
    </section>`;
}

function acceptanceTab({ acceptance, settings }) {
  const a = acceptance || {};
  const autoKinds = new Set(settings?.autonomy?.autoKinds || []);
  return `
    <div class="notice">${icon('sparkle')}<div>Cada <b>aceitar</b> ou <b>descartar</b> da tutoria ensina o sistema. Com ${a.minDecisions || 12} decisões ou mais, uma regressão logística estima a chance de aceite das sugestões pendentes (ordem da fila) e aponta regras para liberar ou rever. Nada muda sozinho: uma pessoa aplica a recomendação.</div></div>
    <div class="facts">
      <div class="fact"><b>${a.decisions ?? 0}</b><span>decisões registradas</span><small>${a.accepted ?? 0} aceitas · ${a.discarded ?? 0} descartadas</small></div>
      <div class="fact"><b>${a.ready ? charts.fmt(a.training?.auc, 2) : '—'}</b><span>AUC do modelo</span><small>${a.ready ? `acurácia ${pctText(a.training?.accuracy)}` : esc(a.reason || '')}</small></div>
      <div class="fact"><b>${(a.recommendations || []).length}</b><span>recomendações</span><small>liberar envio ou rever regra</small></div>
      <div class="fact"><b>${autoKinds.size}</b><span>categorias automáticas</span><small>configuradas em Proatividade</small></div>
    </div>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Aceite por categoria', 'Proporção de sugestões aceitas ou ajustadas pela tutoria.')}
        ${(a.kinds || []).length ? charts.hbars(a.kinds.map((k) => ({ label: k.label, value: k.acceptanceRate, color: k.acceptanceRate >= 0.8 ? '#1f6b5a' : k.acceptanceRate >= 0.5 ? '#c4862d' : '#b0392f', note: `${k.decisions} decisão(ões)` })), { max: 1, format: (v) => pctText(v), labelWidth: 200 }) : empty('Sem decisões ainda', 'Revise sugestões na fila ou use a simulação abaixo.')}
        <div class="chips" style="margin-top:14px"><button class="btn btn-sm" data-action="simulate-reviews">Simular decisões da tutoria (demonstração)</button></div>
        <p class="small muted">A simulação decide as pendentes com uma política fictícia (marcada como "Tutoria (simulação)") só para o modelo ter dados na apresentação.</p>
      </section>
      <section class="panel">
        ${panelTitle('O que mais pesa no aceite', a.ready ? 'Variáveis com maior peso no modelo.' : 'Aparece quando o modelo estiver treinado.')}
        ${a.ready ? charts.hbars(a.importance.map((i) => ({ label: i.name, value: i.weight })), { diverging: true, format: (v) => charts.fmt(v, 2), labelWidth: 230 }) : `<p class="muted small">${esc(a.reason || '')}</p>`}
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Recomendações para a equipe', 'Geradas a partir das decisões. Crítico e coordenação nunca podem virar automáticos.')}
      ${(a.recommendations || []).length ? `<ul class="state-list">${a.recommendations.map((r) => `<li><b>${r.type === 'liberar_auto' ? 'Liberar' : 'Rever regra'}</b><span>${esc(r.text)} ${r.type === 'liberar_auto' ? `<button class="btn btn-sm" data-action="apply-auto" data-kind="${esc(r.kind)}">Liberar envio automático</button>` : ''}</span></li>`).join('')}</ul>` : empty('Nenhuma recomendação por enquanto', 'Elas aparecem quando uma categoria tem 8+ decisões com aceite ≥ 90% ou 5+ com muito descarte.')}
    </section>`;
}

/* ——— Envios ——— */
export function outbox({ items, audience, kindFilter, today, preview }) {
  const seg = (value, label) => `<button data-action="outbox-audience" data-audience="${value}" aria-pressed="${audience === value}">${label}</button>`;
  const kinds = [...new Set(items.filter((i) => i.audience === 'aluno').map((i) => i.kind))];
  const list = items.filter((i) => (audience === 'all' || i.audience === audience) && (!kindFilter || i.kind === kindFilter));
  const auto = items.filter((i) => i.mode === 'automatico');
  const reacted = auto.filter((i) => i.followUp?.result === 'reagiu').length;
  const closed = auto.filter((i) => i.followUp?.result).length;
  return `
    ${pageHead('Envios', 'Tudo o que saiu do sistema: lembretes automáticos, mensagens aprovadas pela tutoria e o resumo semanal da equipe. Os envios são simulados: ficam agendados e registrados, sem e-mail real.')}
    <div class="facts">
      <div class="fact is-ok"><b>${auto.length}</b><span>automáticos</span><small>informativos e incentivos</small></div>
      <div class="fact"><b>${items.filter((i) => i.mode === 'aprovado').length}</b><span>aprovados pela tutoria</span><small>enviados após revisão</small></div>
      <div class="fact"><b>${closed ? pctText(reacted / closed) : '—'}</b><span>reação aos automáticos</span><small>${reacted} de ${closed} acompanhamentos encerrados</small></div>
      <div class="fact"><b>${items.filter((i) => i.audience === 'tutoria').length}</b><span>resumos da tutoria</span><small>toda segunda-feira</small></div>
    </div>
    <div class="toolbar">
      <div class="segmented" role="group" aria-label="Destinatário">${seg('aluno', 'Para alunos')}${seg('tutoria', 'Para a tutoria')}${seg('all', 'Todos')}</div>
      ${audience !== 'tutoria' ? `<label class="visually-hidden" for="outbox-kind">Categoria</label><select class="select input" id="outbox-kind" data-action="outbox-kind"><option value="">Todas as categorias</option>${kinds.map((k) => `<option value="${esc(k)}" ${kindFilter === k ? 'selected' : ''}>${esc(KIND[k] || k)}</option>`).join('')}</select>` : ''}
      <button class="btn btn-sm btn-quiet" data-action="digest-preview">${icon('sparkle')}Prévia do resumo de hoje</button>
    </div>
    ${preview ? `<section class="panel">${panelTitle(`Prévia: ${preview.subject}`, `Gerada agora para ${preview.to}; não fica registrada.`, '<button class="btn btn-sm btn-quiet" data-action="close-preview">Fechar</button>')}<pre class="message digest">${esc(preview.body)}</pre></section>` : ''}
    ${list.length ? `<div class="outbox-list">${list.slice(0, 120).map((i) => i.audience === 'tutoria' ? `
      <article class="outbox-item tutor">
        <header><div><b>${esc(i.subject)}</b><span class="muted small">Para ${esc(i.to)} · ${esc(dayMonth(i.date))}</span></div>${tag('adjusted', 'Resumo da tutoria')}</header>
        <details><summary>Ver resumo</summary><pre class="message digest">${esc(i.body)}</pre></details>
      </article>` : `
      <article class="outbox-item">
        <header>
          <div><button class="link-btn" data-action="open-student" data-id="${esc(i.studentId)}">${esc(i.studentName)}</button> <span class="muted small">· ${esc(i.subject)}</span></div>
          <div class="chips">${tierTag(i.tier)}${tag(i.mode === 'automatico' ? 'approved' : 'adjusted', i.mode === 'automatico' ? 'Automático' : 'Aprovado')}${followTag(i.followUp, today)}</div>
        </header>
        <p class="small muted">${esc(CHANNEL[i.channel] || i.channel)} · ${esc(dayMonth(i.date))} às ${esc(i.time || '—')}${i.shiftedFromWeekend ? ' · adiado do fim de semana (preferência do aluno)' : ''}</p>
        <details><summary>Ver mensagem</summary><p class="message">${esc(i.body)}</p></details>
      </article>`).join('')}</div>${list.length > 120 ? `<p class="small muted">Mostrando 120 de ${list.length}.</p>` : ''}` : empty('Nenhum envio ainda', 'Avance o calendário: os primeiros lembretes de prazo saem na segunda semana.')}`;
}

/* ——— Impacto ——— */
export function impactView({ impact }) {
  const e = impact.effectiveness;
  const q = impact.queue;
  const s = impact.series;
  return `
    ${pageHead('Impacto', 'O sistema está ajudando? Reação aos contatos, tamanho da fila, regras muito descartadas e se algum grupo de alunos é sinalizado mais do que outro.')}
    <div class="facts">
      <div class="fact is-ok"><b>${e.rate == null ? '—' : pctText(e.rate)}</b><span>contatos com reação</span><small>${e.reacted} de ${e.closed} acompanhamentos encerrados</small></div>
      <div class="fact"><b>${e.medianDays == null ? '—' : `${charts.fmt(e.medianDays, 1)} d`}</b><span>tempo até reagir</span><small>mediana, em dias</small></div>
      <div class="fact is-review"><b>${q.pending}</b><span>na fila agora</span><small>${q.superseded} sugestões antigas consolidadas</small></div>
      <div class="fact"><b>${e.escalated}</b><span>escalonamentos</span><small>contato sem reação subiu um degrau</small></div>
    </div>
    <section class="panel">
      ${panelTitle('Contatos por semana', 'Barras: o que o sistema produziu. Linha: contatos com reação no AVA naquela semana.')}
      ${charts.weeklyColumns({ weeks: s.weeks.map((w) => dayMonth(w)), stacks: [{ label: 'Automáticos', color: '#7fb8a4', values: s.auto }, { label: 'Para revisão', color: '#d7a14a', values: s.review }, { label: 'Escalonamentos', color: '#b0392f', values: s.escalations }], line: { label: 'Reações', color: '#1c2b2d', values: s.reactions } })}
      <div class="legend"><span><i style="background:#7fb8a4"></i>Automáticos</span><span><i style="background:#d7a14a"></i>Para revisão</span><span><i style="background:#b0392f"></i>Escalonamentos</span><span><i style="background:#1c2b2d;height:3px"></i>Reações</span></div>
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Reação por categoria', 'Proporção de contatos com atividade no AVA dentro do prazo de acompanhamento.')}
        ${e.byKind.length ? charts.hbars(e.byKind.map((k) => ({ label: k.label, value: k.rate, note: `${plural(k.closed, 'contato', 'contatos')}${k.medianDays != null ? ` · ${charts.fmt(k.medianDays, 1)} d` : ''}` })), { max: 1, format: (v) => pctText(v), labelWidth: 200 }) : empty('Sem acompanhamentos encerrados', 'Eles encerram 7 dias após cada contato.')}
        ${e.byMode.length ? `<h4 style="margin-top:16px">Automático × aprovado pela tutoria</h4>${charts.hbars(e.byMode.map((k) => ({ label: k.label, value: k.rate, note: plural(k.closed, 'contato', 'contatos') })), { max: 1, format: (v) => pctText(v), labelWidth: 200 })}` : ''}
      </section>
      <section class="panel">
        ${panelTitle('Descarte por categoria', 'Regra com muito descarte é provável falso positivo e deve ser recalibrada.')}
        ${impact.discard.length ? charts.hbars(impact.discard.map((d) => ({ label: d.label, value: d.discardRate, color: d.discardRate >= 0.6 ? '#b0392f' : '#c4862d', note: `${d.decisions} decisão(ões)` })), { max: 1, format: (v) => pctText(v), labelWidth: 200 }) : empty('Sem decisões ainda', 'Decida sugestões na Revisão.')}
        <h4 style="margin-top:16px">Fila por nível</h4>
        <div class="table-wrap"><table class="table"><thead><tr><th>Nível</th><th class="num">Pendentes</th><th class="num">Total no semestre</th></tr></thead><tbody>${q.byTier.map((t) => `<tr><td>${tierTag(t.tier)}</td><td class="num">${t.pending}</td><td class="num">${t.total}</td></tr>`).join('')}</tbody></table></div>
      </section>
    </div>
    <section class="panel">
      ${panelTitle('Equidade', 'O sistema sinaliza mais um grupo do que outro? Razão = menor taxa ÷ maior taxa de sugestões por aluno; abaixo de 0,8 ("regra dos 4/5") merece investigação. Atributos sintéticos, só para demonstrar o método.')}
      <div class="grid-2 inner">${impact.fairness.map((dim) => `<div>
        <h4>${esc(dim.label)} ${dim.disparityRatio == null ? '' : tag(dim.alert ? 'critical' : 'completa', `razão ${charts.fmt(dim.disparityRatio, 2)}`)}</h4>
        <div class="table-wrap"><table class="table"><thead><tr><th>Grupo</th><th class="num">Alunos</th><th class="num">Com sugestão</th><th class="num">Sugestões/aluno</th><th class="num">Reação</th></tr></thead>
        <tbody>${dim.groups.map((g) => `<tr><td>${esc(g.group)}</td><td class="num">${g.students}</td><td class="num">${pctText(g.flagRate)}</td><td class="num">${charts.fmt(g.suggestionsPerStudent, 1)}</td><td class="num">${pctText(g.reactionRate)}</td></tr>`).join('')}</tbody></table></div>
        ${charts.hbars(dim.groups.map((g) => ({ label: g.group, value: g.suggestionsPerStudent || 0, color: '#6a5ea6' })), { format: (v) => charts.fmt(v, 1), labelWidth: 130 })}
        ${dim.note ? `<p class="small muted">${esc(dim.note)}</p>` : ''}
      </div>`).join('')}</div>
    </section>`;
}

/* ——— Portal do aluno ——— */
export function portal({ data, students, chat, saving }) {
  const p = data;
  const first = p.student.firstName;
  const pref = p.student.preferences || {};
  const week = p.deadlines.upcoming.filter((a) => a.dueDate <= addDaysIso(p.today, 7));
  const later = p.deadlines.upcoming.filter((a) => a.dueDate > addDaysIso(p.today, 7));
  const dl = (a) => `<li class="${a.deliveredOn ? 'done' : ''}"><span class="due">${esc(weekdayShort(a.dueDate))}<b>${esc(dayMonth(a.dueDate))}</b></span><span><b>${esc(a.title.replace(/ de .*/, ''))}</b> · ${esc(a.subjectName)}</span>${a.deliveredOn ? tag('completa', 'entregue') : tag('plain', 'a entregar')}</li>`;
  return `
    <div class="portal-bar">
      <div>${icon('portal')}<b>Visão do aluno</b><span class="muted small">O aluno vê só os próprios dados. Sem pontuação de risco, sem perfil, sem chance de aceite.</span></div>
      <label class="small" for="portal-student">Ver como</label>
      <select class="select input" id="portal-student" data-action="portal-student">${students.map((s) => `<option value="${esc(s.id)}" ${s.id === p.student.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
    </div>
    <div class="portal-hello"><h1>Olá, ${esc(first)}!</h1><p>${(() => { const due = week.filter((a) => !a.deliveredOn).length; const late = p.deadlines.overdue.length; if (due) return `Você tem ${plural(due, 'entrega', 'entregas')} nos próximos 7 dias${late ? ` e ${plural(late, 'atrasada', 'atrasadas')}` : ''}.`; if (late) return `Nada vence nesta semana, mas há ${plural(late, 'entrega atrasada', 'entregas atrasadas')}.`; return 'Nada vence nos próximos 7 dias. Bom momento para adiantar conteúdo.'; })()}</p></div>
    <div class="grid-main">
      <div>
        <section class="panel">
          ${panelTitle('Próximas entregas', `Hoje é ${dayMonth(p.today)}.`)}
          ${p.deadlines.overdue.length ? `<h4 class="overdue-title">Atrasadas</h4><ul class="deadlines overdue">${p.deadlines.overdue.map(dl).join('')}</ul>` : ''}
          ${week.length ? `<h4>Próximos 7 dias</h4><ul class="deadlines">${week.map(dl).join('')}</ul>` : ''}
          ${later.length ? `<details><summary>Depois disso (${later.length})</summary><ul class="deadlines">${later.map(dl).join('')}</ul></details>` : ''}
          ${!p.deadlines.known ? '<p class="small muted">Seu histórico do AVA ainda não está completo; entregas antigas podem não aparecer.</p>' : ''}
        </section>
        <section class="panel">
          ${panelTitle('Plano para os próximos 7 dias', 'Atrasadas primeiro, depois pela data de entrega. No máximo 2 blocos por dia.')}
          <div class="plan-week">${p.plan.days.map((d) => `<div class="plan-day ${d.weekend ? 'weekend' : ''}"><b>${esc(d.weekday.slice(0, 3))}</b><span>${esc(dayMonth(d.date))}</span>${d.items.length ? d.items.map((it) => `<div class="plan-task ${it.kind}"><b>${esc(it.title.replace(/ de .*/, ''))}</b><span>${esc(it.subjectName)} · ${it.minutes} min</span></div>`).join('') : '<em>livre</em>'}</div>`).join('')}</div>
          ${p.plan.unplaced.length ? `<p class="small muted">${p.plan.unplaced.length === 1 ? 'Uma tarefa não coube' : `${p.plan.unplaced.length} tarefas não couberam`}: vale conversar com a tutoria.</p>` : ''}
        </section>
        <section class="panel">
          ${panelTitle('Sua atividade no AVA', 'Eventos por semana em cada disciplina.')}
          ${weekStrip(p.history, { studentId: p.student.id })}
        </section>
        <section class="panel">
          ${panelTitle('Mensagens recebidas', 'Lembretes e recados da tutoria.')}
          ${p.messages.length ? `<div class="inbox">${p.messages.slice(0, 12).map((m) => `<details class="inbox-item"><summary><span>${esc(m.subject)}</span><span class="muted small">${esc(CHANNEL[m.channel] || m.channel)} · ${esc(dayMonth(m.date))}${m.time ? ` ${esc(m.time)}` : ''}</span></summary><p class="message">${esc(m.body)}</p></details>`).join('')}</div>` : empty('Nenhuma mensagem ainda', 'Lembretes aparecem aqui quando um prazo se aproxima.')}
        </section>
      </div>
      <div>
        <section class="panel chat-panel">
          ${panelTitle('Assistente', 'Pergunte sobre prazos, faltas, notas ou peça um plano.', `<span class="small muted">${chat.engine === 'llm' ? 'LLM' : 'local'}</span>`)}
          <div class="chat-log" id="chat-log" aria-live="polite">${chat.messages.length ? chat.messages.map((m) => `<div class="bubble ${m.from}">${esc(m.text)}</div>`).join('') : `<div class="bubble bot">Oi, ${esc(first)}! Posso te ajudar a organizar o semestre. O que você quer saber?</div>`}</div>
          <div class="chips quick">${['O que vence esta semana?', 'Estou atrasado em quê?', 'Quantas faltas posso ter?', 'Monta um plano de estudo', 'Onde consigo ajuda?'].map((q) => `<button data-action="chat-quick" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
          <form class="chat-form" data-form="chat"><label class="visually-hidden" for="chat-input">Pergunta</label><input class="input" id="chat-input" placeholder="Escreva sua pergunta" maxlength="500" autocomplete="off"><button class="btn btn-primary" type="submit">${icon('chat')}Enviar</button></form>
        </section>
        <section class="panel">
          ${panelTitle('Frequência', 'Faltas que ainda cabem em cada disciplina.')}
          ${charts.hbars(p.subjects.map((s) => ({ label: s.subjectName, value: s.attendance, color: s.remainingAbsences <= 2 ? '#b0392f' : s.remainingAbsences <= 5 ? '#c4862d' : '#1f6b5a', note: s.remainingAbsences > 0 ? (s.remainingAbsences === 1 ? 'resta 1 falta' : `restam ${s.remainingAbsences} faltas`) : 'sem margem' })), { max: 100, format: (v) => `${Math.round(v)}%`, labelWidth: 150 })}
        </section>
        <section class="panel">
          ${panelTitle('Apoio disponível', '')}
          <ul class="support-list">
            ${p.support?.tutor ? `<li><b>${esc(p.support.tutor.name)}</b><span>${esc(p.support.tutor.horario)} · ${esc(p.support.tutor.email)}</span></li>` : ''}
            ${p.subjects.filter((s) => s.monitoria).map((s) => `<li><b>${esc(s.monitoria.monitor)}</b><span>${esc(s.monitoria.dia)}, ${esc(s.monitoria.horario)} · ${esc(s.monitoria.local)}</span></li>`).join('')}
          </ul>
          ${p.groups.length ? `<h4 style="margin-top:12px">Grupos de estudo sugeridos</h4><ul class="support-list">${p.groups.map((g) => `<li><b>${esc(g.subjectName)}</b><span>${g.role === 'referencia' ? 'Você foi sugerido como colega de referência' : 'Grupo'}${g.colegas.length ? ` com ${esc(g.colegas.join(', '))}` : ''}. Convite opcional: cada colega escolhe participar.</span></li>`).join('')}</ul>` : ''}
        </section>
        <section class="panel">
          ${panelTitle('Preferências de contato', 'Você escolhe se, como e quando receber lembretes.')}
          <form class="pref-form" data-form="prefs">
            <label class="switch"><input type="checkbox" name="autoMessages" ${pref.autoMessages !== false ? 'checked' : ''}><span>Receber lembretes automáticos</span></label>
            <div class="field"><label for="pref-channel">Canal</label><select class="select input" id="pref-channel" name="channel">${['email', 'push', 'whatsapp'].map((c) => `<option value="${c}" ${pref.channel === c ? 'selected' : ''}>${esc(CHANNEL[c])}</option>`).join('')}</select></div>
            <div class="field"><label for="pref-time">Melhor horário</label><select class="select input" id="pref-time" name="horario">${['manha', 'tarde', 'noite'].map((h) => `<option value="${h}" ${pref.horario === h ? 'selected' : ''}>${esc(HORARIO[h])}</option>`).join('')}</select></div>
            <label class="switch"><input type="checkbox" name="fimDeSemana" ${pref.fimDeSemana ? 'checked' : ''}><span>Pode mandar no fim de semana</span></label>
            <button class="btn btn-primary btn-sm" type="submit" ${saving ? 'disabled' : ''}>Salvar preferências</button>
            <p class="small muted">Recados da tutoria sobre situações importantes continuam chegando, por contato humano.</p>
          </form>
        </section>
      </div>
    </div>`;
}

function addDaysIso(iso, days) { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
function weekdayShort(iso) { return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(`${iso}T12:00:00Z`).getUTCDay()]; }

/* ——— Proatividade (configurações) ——— */
export function settingsView({ settings, policy, status }) {
  const auto = new Set(settings.autonomy?.autoKinds || []);
  const locked = new Set(['escalonamento', 'manual', 'resumo']);
  const kinds = Object.entries(policy.kinds);
  const tiers = ['informativo', 'incentivo', 'atencao', 'critico', 'coordenacao'];
  return `
    ${pageHead('Proatividade', 'O que o sistema pode fazer sozinho e o que sempre passa por uma pessoa.')}
    <form data-form="settings">
    <section class="panel">
      ${panelTitle('Níveis de autonomia', 'Informativo e incentivo podem sair sozinhos. Atenção pode ser liberada por categoria se a tutoria sempre aceita. Crítico e coordenação nunca são automáticos.')}
      <div class="tier-ladder">${tiers.map((t) => `<div class="tier-step tier-${t}"><b>${esc(TIER[t])}</b><span>${esc({ informativo: 'Fato sem julgamento: prazo, margem de faltas', incentivo: 'Reforço positivo: voltou ao AVA', atencao: 'Interpretação de risco: queda, nota, previsão', critico: 'Situação grave: revisão + contato humano', coordenacao: 'Contato humano sem reação' }[t])}</span><em>${['critico', 'coordenacao'].includes(t) ? 'sempre humano' : t === 'atencao' ? 'revisão rápida' : 'automático'}</em></div>`).join('')}</div>
      <div class="table-wrap" style="margin-top:16px"><table class="table">
        <thead><tr><th>Categoria</th><th>Nível padrão</th><th>Envio</th></tr></thead>
        <tbody>${kinds.map(([k, def]) => `<tr><td>${esc(def.label)}</td><td>${tierTag(def.tier)}</td><td>${locked.has(k) ? '<span class="muted small">sempre revisão</span>' : `<label class="switch"><input type="checkbox" name="auto-${esc(k)}" ${auto.has(k) ? 'checked' : ''}><span>${auto.has(k) ? 'Automático' : 'Revisão humana'}</span></label>`}${def.tier === 'atencao' && !locked.has(k) ? '<div class="small muted">casos críticos desta categoria continuam na revisão</div>' : ''}</td></tr>`).join('')}</tbody>
      </table></div>
    </section>
    <div class="grid-2">
      <section class="panel">
        ${panelTitle('Lembretes e acompanhamento', '')}
        <div class="form-grid">
          <div class="field"><label for="s-lead">Lembrete de prazo (dias antes)</label><input class="input" id="s-lead" name="reminderLeadDays" type="number" min="1" max="7" value="${esc(settings.reminderLeadDays)}"></div>
          <div class="field"><label for="s-follow">Prazo para reação (dias)</label><input class="input" id="s-follow" name="followUpDays" type="number" min="3" max="21" value="${esc(settings.followUpDays)}"></div>
          <div class="field"><label for="s-risk">Sugestão de prevenção a partir de (risco IA)</label><input class="input" id="s-risk" name="riskSuggestionThreshold" type="number" min="0.2" max="0.95" step="0.05" value="${esc(settings.riskSuggestionThreshold)}"></div>
          <label class="switch"><input type="checkbox" name="escalation" ${settings.escalation ? 'checked' : ''}><span>Escalonar quando não houver reação</span></label>
        </div>
        <div class="ladder">${Object.entries(policy.stages).map(([n, label]) => `<div><b>${n}</b><span>${esc(label)}</span></div>`).join('<i>→</i>')}</div>
      </section>
      <section class="panel">
        ${panelTitle('Horários de envio', 'O aluno escolhe manhã, tarde ou noite; nada sai no horário de silêncio.')}
        <div class="form-grid">
          ${['manha', 'tarde', 'noite'].map((h) => `<div class="field"><label for="t-${h}">${esc(HORARIO[h])}</label><input class="input" id="t-${h}" name="time-${h}" type="time" value="${esc(settings.sendTimes?.[h])}"></div>`).join('')}
          <div class="field"><label for="q-start">Silêncio a partir de</label><input class="input" id="q-start" name="quiet-start" type="time" value="${esc(settings.quietHours?.start)}"></div>
          <div class="field"><label for="q-end">Silêncio até</label><input class="input" id="q-end" name="quiet-end" type="time" value="${esc(settings.quietHours?.end)}"></div>
        </div>
        <h4 style="margin-top:14px">Redação das mensagens</h4>
        <p class="small">${status?.llm?.enabled ? `${tag('completa', 'LLM ativo')} ${esc(status.llm.model)}. O modelo não recebe nome, e-mail nem matrícula.` : `${tag('plain', 'Redator local')} Para usar um LLM, defina <code>ANTHROPIC_API_KEY</code> no arquivo <code>.env</code> e reinicie.`}</p>
        <details><summary class="small">Guia de tom usado pelo LLM</summary><pre class="message small">${esc(policy.toneGuide)}</pre></details>
      </section>
    </div>
    <div class="save-bar"><button class="btn btn-primary" type="submit">Salvar configurações</button><span class="small muted">As mudanças valem para os próximos avanços do calendário.</span></div>
    </form>`;
}
