// Explicit local opt-in. No telemetry, URLs, link titles or network transmission.
const enabled = new URLSearchParams(location.search).get('diagnostico') === '1';
const phases = new Map();
export function measurePhase(name, work) {
  if (!enabled) return work();
  const start = performance.now();
  try { return work(); }
  finally {
    const samples = phases.get(name) || [];
    samples.push(+(performance.now() - start).toFixed(2));
    if (samples.length > 40) samples.shift();
    phases.set(name, samples);
    let output = document.querySelector('#local-performance');
    if (!output) { output = document.createElement('output'); output.id = 'local-performance'; output.hidden = true; document.body.append(output); }
    output.textContent = JSON.stringify(Object.fromEntries(phases));
  }
}
