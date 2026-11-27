// ตรรกะตามเอกสาร: แต้ม = ผลรวม mod 10, 10/J/Q/K = 0, A = 1
const WIN = { A: 'A', B: 'B', TIE: 'TIE' };

function parseCard(c) {
  if (c && typeof c === 'object') c = `${c.rank ?? c.r ?? ''}${c.suit ?? c.s ?? ''}`;
  c = String(c).trim().toUpperCase().replace('♠', 'S').replace('♥', 'H').replace('♦', 'D').replace('♣', 'C');
  const m = /^(10|[2-9]|[AJQK]|1)([SHDC])?$/.exec(c);
  if (!m) throw new Error(`ไพ่ไม่ถูกต้อง: ${c}`);
  let rank = m[1] === '1' ? 'A' : m[1];
  const value = rank === 'A' ? 1 : ['10', 'J', 'Q', 'K'].includes(rank) ? 0 : Number(rank);
  const category = rank === 'A' ? 'ACE' : value === 0 ? 'ZERO' : 'PIP';
  return { rank, suit: m[2] || null, value, category };
}

function scoreHand(cards) {
  return cards.reduce((s, c) => s + c.value, 0) % 10;
}

function normalizeWinner(w) {
  const s = String(w).trim().toUpperCase();
  if (['A', 'P', 'PLAYER'].includes(s)) return WIN.A;
  if (['B', 'BANKER'].includes(s)) return WIN.B;
  if (['T', 'TIE', 'DRAW', 'เสมอ'].includes(s)) return WIN.TIE;
  throw new Error(`ผลไม่ถูกต้อง: ${w}`);
}

function roundFromHands(handA, handB) {
  const a = handA.map(parseCard), b = handB.map(parseCard);
  const scoreA = scoreHand(a), scoreB = scoreHand(b);
  const winner = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'TIE';
  const all = a.concat(b);
  const cat = (k) => all.filter((c) => c.category === k).length;
  return { winner, scoreA, scoreB, categories: { pip: cat('PIP'), zero: cat('ZERO'), ace: cat('ACE') } };
}

// รับ payload รูปแบบต่าง ๆ -> รายการรอบ [{winner,...}]
function normalizePayload(p) {
  if (p == null || typeof p !== 'object') throw new Error('payload ต้องเป็น JSON object');
  if (p.event === 'test') return []; // ปุ่ม "ส่งทดสอบ" ไม่มีข้อมูลกระดาน
  // รูปแบบที่หน้าเว็บ bacarat ส่งมา: {event, board:{results:"BBPT..."}} หรือ {boards:[...]}
  const boards = p.board && typeof p.board === 'object' ? [p.board] : Array.isArray(p.boards) ? p.boards : null;
  if (boards) return boards.flatMap(boardRounds);
  if (Array.isArray(p.history)) return p.history.map((h) => (typeof h === 'object' && h ? toRound(h) : { winner: normalizeWinner(h) }));
  if (Array.isArray(p.rounds)) return p.rounds.map(toRound);
  return [toRound(p)];
}
// กระดานของหน้าเว็บ: B = Banker/Dragon -> A, P = Player/Tiger -> B (ตามเอกสาร ฝั่ง A/B) T = เสมอ
function boardRounds(b) {
  const str = Array.isArray(b.results) ? b.results.join('') : String(b.results || '');
  const map = { B: 'A', P: 'B', T: 'TIE' };
  return [...str.toUpperCase()].filter((c) => map[c]).map((c) => ({ winner: map[c], side: c, board: b.id || null }));
}
function toRound(p) {
  if (p.handA && p.handB) return roundFromHands(p.handA, p.handB);
  const w = p.winner ?? p.result;
  if (w != null) {
    const r = { winner: normalizeWinner(w) };
    if (Number.isInteger(p.scoreA)) r.scoreA = p.scoreA;
    if (Number.isInteger(p.scoreB)) r.scoreB = p.scoreB;
    return r;
  }
  throw new Error('ไม่พบ result / winner / handA+handB / history');
}

function analyze(rounds) {
  const winners = rounds.map((r) => r.winner);
  const n = winners.length;
  const count = { A: 0, B: 0, TIE: 0 };
  winners.forEach((w) => count[w]++);
  const pct = (x) => (n ? +((x / n) * 100).toFixed(2) : 0);

  // มังกร (ไม่นับ TIE ตัดสาย), ปิงปอง A-B-A / B-A-B
  let streak = 0, maxStreak = 0, last = null, pingPong = 0;
  const streaksFound = [];
  const flush = (end) => { if (streak >= 3) streaksFound.push({ winner: last, length: streak, endRound: end }); };
  winners.forEach((w, i) => {
    if (w === 'TIE') { flush(i); streak = 0; last = null; return; }
    if (w === last) streak++; else { flush(i); streak = 1; last = w; }
    maxStreak = Math.max(maxStreak, streak);
  });
  flush(n);
  for (let i = 2; i < n; i++) {
    const [x, y, z] = [winners[i - 2], winners[i - 1], winners[i]];
    if (x !== 'TIE' && y !== 'TIE' && z !== 'TIE' && x === z && x !== y) pingPong++;
  }
  // streak ปัจจุบัน
  let cur = { winner: null, length: 0 };
  for (let i = n - 1; i >= 0 && winners[i] !== 'TIE'; i--) {
    if (cur.winner === null) cur = { winner: winners[i], length: 1 };
    else if (winners[i] === cur.winner) cur.length++; else break;
  }

  // Transition matrix P(next | prev) ไม่รวม TIE
  const tm = { A: { A: 0, B: 0 }, B: { A: 0, B: 0 } };
  const ab = winners.filter((w) => w !== 'TIE');
  for (let i = 1; i < ab.length; i++) tm[ab[i - 1]][ab[i]]++;
  const transition = {};
  for (const k of ['A', 'B']) {
    const t = tm[k].A + tm[k].B;
    transition[k] = { A: t ? +(tm[k].A / t).toFixed(3) : null, B: t ? +(tm[k].B / t).toFixed(3) : null, n: t };
  }

  // Wald–Wolfowitz runs test (A/B) – ตรวจว่าลำดับ "สุ่มพอ" ไหม
  let runsTest = { note: 'ต้องมีอย่างน้อย 20 รอบ (ไม่รวมเสมอ)' };
  const n1 = ab.filter((w) => w === 'A').length, n2 = ab.length - n1;
  if (ab.length >= 20 && n1 > 0 && n2 > 0) {
    let runs = 1;
    for (let i = 1; i < ab.length; i++) if (ab[i] !== ab[i - 1]) runs++;
    const N = n1 + n2;
    const mu = (2 * n1 * n2) / N + 1;
    const v = (2 * n1 * n2 * (2 * n1 * n2 - N)) / (N * N * (N - 1));
    const z = v > 0 ? (runs - mu) / Math.sqrt(v) : 0;
    runsTest = { runs, expected: +mu.toFixed(2), z: +z.toFixed(2),
      verdict: Math.abs(z) < 1.96 ? 'ไม่พบความผิดปกติ (สอดคล้องกับการสุ่ม)' : 'ลำดับต่างจากสุ่มอย่างมีนัยสำคัญ (95%)' };
  }

  const cats = rounds.filter((r) => r.categories).reduce((a, r) => ({
    pip: a.pip + r.categories.pip, zero: a.zero + r.categories.zero, ace: a.ace + r.categories.ace }), { pip: 0, zero: 0, ace: 0 });

  return {
    totalRounds: n,
    count, percent: { A: pct(count.A), B: pct(count.B), TIE: pct(count.TIE) },
    maxStreak, currentStreak: cur, streaksFound: streaksFound.slice(-20), pingPongCount: pingPong,
    transition, runsTest,
    cardCategories: cats,
    last10: winners.slice(-10),
  };
}

module.exports = { parseCard, scoreHand, normalizeWinner, roundFromHands, normalizePayload, analyze };
