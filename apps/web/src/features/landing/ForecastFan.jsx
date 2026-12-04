// Illustration, not data: seeded random walks with zero drift from today's price, and the central 80% of them
// at T+2 and T+5. Zero drift is the point: the spread widens with time and leans neither up nor down.
const NOW = { x: 300, y: 290 };
const STEPS = 20; // four sub-steps a session
const END_X = 604;
const SPREAD = 92; // standard deviation at T+5, in drawing units
const Z80 = 1.2816;

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const next = random(7);
const normal = () => Math.sqrt(-2 * Math.log(next() || 1e-9)) * Math.cos(2 * Math.PI * next());
const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const xAt = (step) => NOW.x + (step / STEPS) * (END_X - NOW.x);
const bound = (step, side) => NOW.y + side * Z80 * SPREAD * Math.sqrt(step / STEPS);
const steps = Array.from({ length: STEPS + 1 }, (_, i) => i);

// History ends exactly at today's price.
const past = (() => {
  const walk = [0];
  for (let i = 1; i <= 46; i += 1) walk.push(walk[i - 1] + normal() * 13);
  return walk.map((v, i) => [18 + (i / 46) * (NOW.x - 18), NOW.y + v - walk[46]]);
})();
// Each path and its mirror image, so the picture cannot lean.
const paths = Array.from({ length: 36 }, () => {
  let y = 0;
  const walk = steps.map((i) => { if (i) y += normal() * (SPREAD / Math.sqrt(STEPS)); return y; });
  return [1, -1].map((side) => line(walk.map((v, i) => [xAt(i), NOW.y + side * v])));
}).flat();
const band = line([...steps.map((i) => [xAt(i), bound(i, -1)]), ...steps.slice().reverse().map((i) => [xAt(i), bound(i, 1)])]);
const T2 = 8;

export function ForecastFan() {
  return <svg className="lp-fan" viewBox="0 0 640 580" role="img"
    aria-label="Minh họa: từ giá hôm nay, nhiều đường giá có thể xảy ra xòe thành một dải. Dải 80% ở T+5 rộng hơn ở T+2 và không nghiêng lên hay xuống.">
    <g className="lp-grid">{[80, 150, 220, 290, 360, 430, 500].map((y) => <path key={y} d={`M18 ${y}H622`} />)}</g>
    <clipPath id="lp-plot"><rect x="0" y="52" width="640" height="476" /></clipPath>
    <g className="lp-paths" clipPath="url(#lp-plot)">{paths.map((d) => <path key={d} d={d} />)}</g>
    <path className="lp-band" d={`${band}Z`} />
    <path className="lp-past" d={line(past)} pathLength="1" />
    {[[0, 'Hôm nay'], [T2, 'T+2'], [STEPS, 'T+5']].map(([step, label]) => <g key={label} className="lp-mark">
      <path d={`M${xAt(step)} 52V528`} />
      <text x={xAt(step)} y="556" textAnchor={step === STEPS ? 'end' : 'middle'}>{label}</text>
    </g>)}
    {[T2, STEPS].map((step) => <g key={step} className="lp-ticks">{[-1, 1].map((side) => <rect key={side} x={xAt(step) - 5} y={bound(step, side) - 5} width="10" height="10" />)}</g>)}
    <rect className="lp-now" x={NOW.x - 7} y={NOW.y - 7} width="14" height="14" />
    <text className="lp-range" x={END_X} y={bound(STEPS, -1) - 16} textAnchor="end">dải 80%</text>
  </svg>;
}
