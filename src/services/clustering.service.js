const path = require('path');
const { execFile } = require('child_process');
const { buildFeatureRows } = require('./academic.service');

function pythonCandidates() {
  const configured = process.env.PYTHON_BIN?.trim();
  const candidates = [];
  if (configured) candidates.push({ command: configured, prefix: [] });

  if (process.platform === 'win32') {
    candidates.push(
      { command: 'py', prefix: ['-3'] },
      { command: 'python', prefix: [] },
      { command: 'python3', prefix: [] }
    );
  } else {
    candidates.push(
      { command: 'python3', prefix: [] },
      { command: 'python', prefix: [] },
      { command: 'py', prefix: ['-3'] }
    );
  }

  return candidates.filter((item, index, array) =>
    array.findIndex((other) => other.command === item.command && other.prefix.join(' ') === item.prefix.join(' ')) === index
  );
}

function executePython({ input = null, args = [] } = {}) {
  return new Promise((resolve, reject) => {
    const script = path.join(__dirname, '..', '..', 'scripts', 'cluster_students.py');
    const candidates = pythonCandidates();
    const failures = [];

    function attempt(index) {
      if (index >= candidates.length) {
        const detail = failures.length ? ` Detalhes: ${failures.join(' | ')}` : '';
        reject(new Error(`Python com NumPy e scikit-learn não foi encontrado.${detail}`));
        return;
      }

      const candidate = candidates[index];
      const child = execFile(
        candidate.command,
        [...candidate.prefix, script, ...args],
        // UTF-8 explícito: no Windows o Python usaria cp1252 no pipe e corromperia nomes com acento.
        { maxBuffer: 2 * 1024 * 1024, timeout: 20000, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } },
        (error, stdout, stderr) => {
          if (error) {
            failures.push(`${candidate.command}: ${(stderr || error.message).trim().slice(0, 220)}`);
            attempt(index + 1);
            return;
          }
          try {
            resolve({
              command: [candidate.command, ...candidate.prefix].join(' '),
              data: JSON.parse(stdout)
            });
          } catch (parseError) {
            failures.push(`${candidate.command}: resposta inválida (${parseError.message})`);
            attempt(index + 1);
          }
        }
      );

      if (input !== null) child.stdin.end(JSON.stringify(input));
      else child.stdin.end();
    }

    attempt(0);
  });
}

// A verificação do Python leva cerca de 1 s; o resultado fica em cache (sucesso por 10 min,
// falha por 15 s, para refletir rápido uma instalação feita com o servidor ligado).
let pythonCheck = { at: 0, result: null };
async function checkPython() {
  const age = Date.now() - pythonCheck.at;
  if (pythonCheck.result && age < (pythonCheck.result.ok ? 600000 : 15000)) return pythonCheck.result;
  let result;
  try {
    const out = await executePython({ args: ['--health'] });
    result = { ok: true, command: out.command, ...out.data };
  } catch (error) {
    result = { ok: false, message: error.message };
  }
  pythonCheck = { at: Date.now(), result };
  return result;
}

async function clusterClass(classId) {
  const rows = buildFeatureRows(classId);
  const result = await executePython({ input: rows });
  return { ...result.data, pythonCommand: result.command, rows };
}

module.exports = { clusterClass, checkPython, pythonCandidates };
