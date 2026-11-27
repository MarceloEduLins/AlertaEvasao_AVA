/**
 * Redator das mensagens.
 *
 * - Redator local (sempre disponível): personaliza o texto das regras com a estratégia do
 *   perfil do aluno e uma OFERTA CONCRETA de apoio (monitoria da disciplina, horário da tutoria,
 *   grupo de estudo ou plano da semana).
 * - LLM (opcional): se ANTHROPIC_API_KEY estiver definida, o botão "Reescrever com IA" pede ao
 *   modelo um texto novo seguindo o guia de tom. Por privacidade o modelo NÃO recebe nome,
 *   e-mail nem matrícula: só sinais agregados; o nome entra depois, no lugar de {{nome}}.
 *   Sem chave, ou se a chamada falhar, o redator local responde.
 */

const TONE_GUIDE = [
  'Escreva em português do Brasil, em tom acolhedor e direto, como a tutoria do curso.',
  'Sem culpa e sem alarme: nunca use as palavras "evasão", "risco" ou "reprovação".',
  'Cite os fatos concretos (disciplina, prazo, semana) e faça UMA oferta concreta de apoio.',
  'No máximo 90 palavras. Comece com "Olá, {{nome}}" e termine convidando a responder.',
  'Não invente horários, links ou pessoas que não estejam nos dados.'
].join('\n');

const SHORT = [['Experiência Criativa: Navegando na Computação', 'Experiência Criativa'], ['Descoberta e Evolução da Computação', 'Descoberta da Computação'], ['Modelagem de Fenômenos Físicos', 'Modelagem Física'], ['Leitura e Escrita Acadêmica', 'Leitura e Escrita']];
const short = (name) => SHORT.reduce((acc, [from, to]) => acc.replace(from, to), String(name || ''));
const firstName = (student) => String(student?.name || '').split(' ')[0];

function stripGreeting(body) {
  return String(body || '').replace(/^Olá,\s*[^.!\n]+[.!]\s*/, '').trim();
}

/** Frase de oferta concreta, a partir da estratégia do perfil e dos recursos de apoio cadastrados. */
function concreteOffer(strategy, support, subject) {
  const monitoria = subject && (support?.monitoria || []).find((m) => m.subjectId === subject.id);
  const tutor = support?.tutor;
  switch (strategy?.oferta) {
    case 'monitoria':
      if (monitoria) return `Apoio disponível: ${monitoria.monitor} (${monitoria.dia.toLowerCase()}, ${monitoria.horario}, ${monitoria.local}).`;
      break;
    case 'grupo':
      return `Se quiser, indicamos colegas para um grupo de estudo${subject ? ` em ${short(subject.name)}` : ''}.`;
    case 'plano':
      return 'Se ajudar, a tutoria monta com você um plano curto só para esta semana.';
    case 'tutoria':
      if (tutor) return `A tutoria atende ${tutor.horario} (${tutor.email}).`;
      break;
    default:
      break;
  }
  if (monitoria) return `Se precisar: ${monitoria.monitor} (${monitoria.dia.toLowerCase()}, ${monitoria.horario}, ${monitoria.local}).`;
  return tutor ? `A tutoria atende ${tutor.horario} (${tutor.email}).` : '';
}

/**
 * Compõe o texto final de uma mensagem com o redator local.
 * Informativo/incentivo: curto, sem oferta extra. Atenção/crítico: frase do perfil + oferta + convite.
 */
function composeLocal({ student, notification, strategy, support, subject }) {
  const name = firstName(student);
  const core = stripGreeting(notification.body);
  const light = ['informativo', 'incentivo'].includes(notification.tier);
  if (light) {
    return `Olá, ${name}! ${core}`.trim();
  }
  const parts = [`Olá, ${name}.`, core];
  if (strategy?.frase && strategy.key !== 'estavel') parts.push(strategy.frase);
  const offer = concreteOffer(strategy, support, subject);
  if (offer && !core.includes(offer)) parts.push(offer);
  if (!/responda/i.test(core)) parts.push('Se quiser conversar, é só responder esta mensagem.');
  return parts.filter(Boolean).join(' ').replace(/\s+\n/g, '\n');
}

function llmConfig() {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  return {
    enabled: Boolean(key),
    key,
    model: process.env.ANTHROPIC_MODEL?.trim() || 'claude-haiku-5-5',
    baseUrl: process.env.ANTHROPIC_BASE_URL?.trim() || 'https://api.anthropic.com'
  };
}

async function callLlm(system, user, { maxTokens = 400, timeoutMs = 15000 } = {}) {
  const config = llmConfig();
  if (!config.enabled) throw new Error('LLM não configurado (defina ANTHROPIC_API_KEY no .env).');
  if (typeof fetch !== 'function') throw new Error('Node.js sem fetch nativo; use Node 20 ou superior.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${config.baseUrl}/v1/messages`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': config.key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: config.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.error?.message || `LLM respondeu ${response.status}.`);
    const text = (body.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
    if (!text) throw new Error('LLM não devolveu texto.');
    return { text, model: config.model };
  } finally {
    clearTimeout(timer);
  }
}

/** Contexto enviado ao LLM: sem dados de identificação. */
function llmContext({ notification, strategy, support, subject }) {
  const monitoria = subject && (support?.monitoria || []).find((m) => m.subjectId === subject.id);
  return {
    nivel: notification.tier,
    assunto: notification.subject,
    sinais: (notification.evidence?.motivos || []).map((m) => m.summary).slice(0, 5),
    resumo: notification.summary || null,
    disciplina: subject ? short(subject.name) : null,
    estrategiaDoPerfil: strategy ? { perfil: strategy.profile, abordagem: strategy.abordagem } : null,
    apoioDisponivel: {
      tutoria: support?.tutor ? `${support.tutor.horario} (${support.tutor.email})` : null,
      monitoria: monitoria ? `${monitoria.monitor}, ${monitoria.dia} ${monitoria.horario}, ${monitoria.local}` : null
    },
    textoAtual: stripGreeting(notification.body)
  };
}

/** Rascunho de uma sugestão: LLM se configurado, senão redator local. */
async function draft({ student, notification, strategy, support, subject }) {
  const local = composeLocal({ student, notification, strategy, support, subject });
  const config = llmConfig();
  if (!config.enabled) return { body: local, engine: 'local', note: 'Redator local (defina ANTHROPIC_API_KEY para usar um LLM).' };
  try {
    const { text, model } = await callLlm(
      `Você redige mensagens de apoio acadêmico para alunos de graduação.\n${TONE_GUIDE}`,
      `Dados do caso (JSON):\n${JSON.stringify(llmContext({ notification, strategy, support, subject }), null, 2)}\n\nEscreva somente a mensagem.`
    );
    return { body: text.replace(/\{\{\s*nome\s*\}\}/gi, firstName(student)), engine: 'llm', model };
  } catch (error) {
    return { body: local, engine: 'local', note: `LLM indisponível (${error.message}). Usado o redator local.` };
  }
}

module.exports = { TONE_GUIDE, composeLocal, concreteOffer, draft, callLlm, llmConfig, stripGreeting, short, firstName };
