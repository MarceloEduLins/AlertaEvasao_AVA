/**
 * Perfis de aluno → estratégia de apoio.
 *
 * O K-Means (scripts/cluster_students.py) agrupa alunos parecidos e nomeia cada grupo pelo
 * centróide. Aqui cada nome de perfil vira uma ESTRATÉGIA: como abordar, quando lembrar,
 * que apoio oferecer. Quando o resultado do K-Means da data atual está em cache, usamos o
 * grupo do aluno; sem Python, a mesma regra de interpretação é aplicada ao aluno diretamente.
 */

const STRATEGIES = {
  'Perfil estável': {
    key: 'estavel',
    abordagem: 'Só informar: lembretes objetivos, sem tom de alerta.',
    lembrete: 'Lembrete de prazo 2 dias antes.',
    oferta: null,
    acao: 'Nenhuma intervenção humana; acompanhar.',
    frase: 'Seu ritmo no semestre está bom; este aviso é só para facilitar sua organização.'
  },
  'Risco por frequência': {
    key: 'frequencia',
    abordagem: 'Conversar sobre rotina e presença (trabalho, transporte, horários).',
    lembrete: 'Avisos de margem de faltas mais cedo (a partir de 5 faltas restantes).',
    oferta: 'tutoria',
    acao: 'Tutoria pergunta o que tem dificultado a presença e orienta sobre justificativas.',
    frase: 'Se a rotina estiver apertada, podemos pensar juntos em como encaixar as aulas.'
  },
  'Desengajamento no AVA': {
    key: 'engajamento',
    abordagem: 'Check-in acolhedor: perguntar se está tudo bem antes de falar de pendências.',
    lembrete: 'Lembrete curto + uma tarefa pequena para retomar.',
    oferta: 'plano',
    acao: 'Contato humano rápido se não houver reação ao primeiro lembrete.',
    frase: 'Às vezes o semestre embola; recomeçar por uma tarefa pequena já ajuda bastante.'
  },
  'Dificuldade em provas': {
    key: 'provas',
    abordagem: 'Foco em preparação: exercícios e monitoria antes das avaliações.',
    lembrete: 'Aviso uma semana antes de cada RA com prova.',
    oferta: 'monitoria',
    acao: 'Indicar monitoria da disciplina e listas de exercícios.',
    frase: 'Treinar com exercícios parecidos com os das avaliações costuma fazer diferença.'
  },
  'Dificuldade em projetos': {
    key: 'projetos',
    abordagem: 'Dividir entregas grandes em etapas menores, com datas intermediárias.',
    lembrete: 'Lembrete de prazo 3 a 4 dias antes.',
    oferta: 'grupo',
    acao: 'Sugerir grupo de estudo com colegas e revisão parcial com o professor.',
    frase: 'Quebrar o projeto em partes menores deixa a entrega bem mais leve.'
  },
  'Dificuldade acadêmica geral': {
    key: 'geral',
    abordagem: 'Plano de recuperação com a tutoria, priorizando as disciplinas mais críticas.',
    lembrete: 'Resumo semanal de prazos.',
    oferta: 'tutoria',
    acao: 'Agendar conversa com a tutoria e indicar monitorias.',
    frase: 'Dá para montar um plano por partes, começando pelo que vence primeiro.'
  }
};

function baseName(name) { return String(name || '').replace(/\s\d+$/, ''); }

/** Mesma interpretação de centróide usada em cluster_students.py, aplicada a um aluno. */
function profileForRow(row) {
  const { avgAttendance: attendance, avgGrade: grade, avgInactiveDays: inactive, pendingActivities: pending, avgExamGrade: exam, avgProjectGrade: project } = row;
  const issues = [];
  if (attendance < 80) issues.push([100 - attendance, 'Risco por frequência']);
  if (inactive >= 8 || pending >= 5) issues.push([inactive + pending * 1.5, 'Desengajamento no AVA']);
  if (exam < 7 && exam + 0.6 < project) issues.push([(7 - exam) * 5, 'Dificuldade em provas']);
  if (project < 7 && project + 0.6 < exam) issues.push([(7 - project) * 5, 'Dificuldade em projetos']);
  if (grade < 7 && Math.abs(exam - project) <= 0.6) issues.push([(7 - grade) * 5, 'Dificuldade acadêmica geral']);
  if (!issues.length) return 'Perfil estável';
  return issues.sort((a, b) => b[0] - a[0])[0][1];
}

function strategyFor(profileName) {
  return { profile: baseName(profileName), ...(STRATEGIES[baseName(profileName)] || STRATEGIES['Perfil estável']) };
}

/** Perfil do aluno: grupo do K-Means (se o cache for da data atual) ou regra direta. */
function profileForStudent(data, studentId, featureRow) {
  const cache = data.ai?.clusterCache;
  if (cache && cache.date === data.simulation.currentDate && cache.assignments?.[studentId]) {
    const assigned = cache.assignments[studentId];
    return { name: assigned.name, source: 'kmeans', clusterId: assigned.clusterId };
  }
  if (featureRow) return { name: profileForRow(featureRow), source: 'regra' };
  return { name: 'Perfil estável', source: 'padrao' };
}

module.exports = { STRATEGIES, profileForRow, strategyFor, profileForStudent, baseName };
