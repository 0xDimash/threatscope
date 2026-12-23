/** The same rule as backend/app/services/risk.py: min(100, sum(points * weight * decay)) over 24 h. */
const form = document.querySelector('#calc');
const f = form.elements;

function state(score) {
  if (score < 20) return 'ok';
  if (score < 50) return 'elevated';
  if (score < 80) return 'critical';
  return 'compromised';
}

function update() {
  const [points, n, c, h] = [f.sev, f.n, f.c, f.h].map((input) => Number(input.value));
  const weight = 0.5 + c / 5;
  const decay = h > 24 ? 0 : 0.5 ** (h / 6);
  const raw = n * points * weight * decay;
  const score = Math.min(100, raw);
  f.nOut.value = n;
  f.cOut.value = `${c} of 5`;
  f.hOut.value = h > 24 ? 'over 24' : h;
  f.score.value = score.toFixed(1);
  document.querySelector('#calc-state').textContent = state(score);
  document.querySelector('#meter-fill').style.width = `${score}%`;
  document.querySelector('#calc-sum').textContent =
    h > 24
      ? 'Events older than 24 hours are not counted.'
      : `${n} × ${points} × ${weight.toFixed(1)} × ${decay.toFixed(2)} = ${raw.toFixed(1)}${raw > 100 ? ', capped at 100' : ''}`;
}

form.addEventListener('input', update);
form.addEventListener('submit', (event) => event.preventDefault());
update();
