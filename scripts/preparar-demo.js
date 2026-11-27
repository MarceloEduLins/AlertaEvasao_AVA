// Prepara o cenário da apresentação: restaura a base e avança semana a semana até a data
// (padrão 18/05/2026, a mesma do README, do relatório e do roteiro). Determinístico.
// Uso: npm run demo            → 18/05/2026
//      npm run demo -- 2026-06-08
const simulation = require('../src/services/simulation.service');
const repository = require('../src/repositories/academic.repository');

const date = process.argv[2] || simulation.DEMO_DATE;
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error('Use a data no formato AAAA-MM-DD, por exemplo: npm run demo -- 2026-05-18');
  process.exit(1);
}
const started = Date.now();
const status = simulation.prepareDemo(date);
const data = repository.readData();
const count = (fn) => data.notifications.filter(fn).length;
console.log(`Cenário pronto em ${status.simulation.currentDate} (${((Date.now() - started) / 1000).toFixed(1)} s).`);
console.log(`Lembretes automáticos: ${count((n) => n.status === 'auto_sent')} | Aguardando revisão: ${count((n) => n.status === 'pending_review')} | Consolidadas: ${count((n) => n.status === 'superseded')}`);
console.log('Agora rode "npm start" e abra http://localhost:3000. Se o servidor já estiver aberto, recarregue a página.');
