// คาดการณ์ตาถัดไป (เฉพาะ B/P ไม่นับ Tie) จากลำดับที่ส่งมา + ย้อนทดสอบแบบ walk-forward
// หมายเหตุ: ถ้าไพ่สับสุ่มจริง ผลจะใกล้ 50% และย้อนทดสอบจะไม่ต่างจากการแทงฝั่งเดียวทุกตา
const cB = (h) => h.reduce((a, x) => a + (x === 'B' ? 1 : 0), 0);
const ngram = (k) => (h) => {
  if (h.length <= k) return 0.5;
  const ctx = h.slice(-k).join('');
  let b = 0, t = 0;
  for (let i = k; i < h.length; i++) if (h.slice(i - k, i).join('') === ctx) { t++; if (h[i] === 'B') b++; }
  return (b + 1) / (t + 2); // Laplace smoothing
};
const METHODS = [
  { name: 'สัดส่วนทั้งหมด', f: (h) => (cB(h) + 1) / (h.length + 2) },
  { name: 'สัดส่วน 20 ตาล่าสุด', f: (h) => { const w = h.slice(-20); return (cB(w) + 1) / (w.length + 2); } },
  { name: 'ตามตาก่อนหน้า 1 ตา', f: ngram(1) },
  { name: 'ตามตาก่อนหน้า 2 ตา', f: ngram(2) },
  { name: 'ตามตาก่อนหน้า 3 ตา', f: ngram(3) },
];
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

function parseSeq(body) {
  const raw = Array.isArray(body.results) ? body.results.join('') : String(body.results ?? (Array.isArray(body.history) ? body.history.join('') : ''));
  return [...raw.toUpperCase()].filter((c) => c === 'B' || c === 'P').slice(-5000);
}

function predict(seq) {
  const n = seq.length;
  if (n < 5) return { ok: false, error: 'ต้องมีข้อมูล B/P (ไม่นับ Tie) อย่างน้อย 5 ตา' };
  const each = METHODS.map((m) => ({ name: m.name, pB: +m.f(seq).toFixed(4) }));
  const pB = avg(each.map((x) => x.pB));
  const out = { ok: true, event: 'predict', n, pB: +pB.toFixed(4), pP: +(1 - pB).toFixed(4), pick: pB >= 0.5 ? 'B' : 'P', methods: each };

  const start = Math.max(10, n - 300); // ย้อนทดสอบ 300 ตาล่าสุด
  if (n >= start + 20) {
    let hit = 0, base = 0, m = 0;
    for (let i = start; i < n; i++) {
      const h = seq.slice(0, i), p = avg(METHODS.map((x) => x.f(h)));
      if ((p >= 0.5 ? 'B' : 'P') === seq[i]) hit++;
      if (seq[i] === 'B') base++;
      m++;
    }
    const ci = 1.96 * Math.sqrt(0.25 / m), diff = hit / m - base / m;
    out.backtest = { n: m, hit, base, accuracy: +(hit / m).toFixed(4), baseline: +(base / m).toFixed(4), ci: +ci.toFixed(4),
      verdict: Math.abs(diff) <= ci * Math.SQRT2 ? 'ไม่ต่างจากการแทง Banker ทุกตาอย่างมีนัยสำคัญ (ยังไม่มีหลักฐานว่าทายได้)' : diff > 0 ? 'สูงกว่าอ้างอิง แต่อาจเป็นความบังเอิญ ควรตรวจกับข้อมูลชุดอื่น' : 'ต่ำกว่าการแทง Banker ทุกตา' };
  }
  return out;
}
module.exports = { predict, parseSeq };
