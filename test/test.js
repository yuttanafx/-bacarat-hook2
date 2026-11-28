const assert = require('assert');
const b = require('../lib/baccarat');
// แต้ม
assert.strictEqual(b.scoreHand(['10H','K','5S'].map(b.parseCard)), 5);
assert.strictEqual(b.scoreHand(['9H','9S','9D'].map(b.parseCard)), 7);
assert.strictEqual(b.scoreHand(['A','A','A'].map(b.parseCard)), 3);
// รอบจากไพ่
const r = b.roundFromHands(['9H','9S','9D'], ['10H','K','5S']);
assert.deepStrictEqual([r.winner, r.scoreA, r.scoreB], ['A', 7, 5]);
assert.deepStrictEqual(r.categories, { pip: 4, zero: 2, ace: 0 });
// มังกร / ปิงปอง / TIE ตัดสาย
const h = ['A','A','A','B','A','B','A','TIE','A','A','A','A'];
const a = b.analyze(b.normalizePayload({ history: h }));
assert.strictEqual(a.maxStreak, 4);
assert.strictEqual(a.pingPongCount, 3); // B-A-B, A-B-A, B-A... นับ triple A-B-A/B-A-B
assert.deepStrictEqual(a.currentStreak, { winner: 'A', length: 4 });
assert.strictEqual(a.count.TIE, 1);
// payload เดี่ยว + alias
assert.strictEqual(b.normalizePayload({ result: 'player' })[0].winner, 'A');
assert.throws(() => b.normalizePayload({ foo: 1 }));
// runs test
const long = Array.from({ length: 40 }, (_, i) => (i % 2 ? 'A' : 'B'));
assert.ok(Math.abs(b.analyze(b.normalizePayload({ history: long })).runsTest.z) > 1.96);
// รูปแบบกระดานจากหน้าเว็บ
const br = b.normalizePayload({ event: 'board_finished', board: { id: 'x1', results: 'BBPTPB' } });
assert.strictEqual(br.length, 6);
assert.deepStrictEqual(br.map((r) => r.winner), ['A','A','B','TIE','B','A']);
assert.strictEqual(b.normalizePayload({ event: 'test' }).length, 0);
assert.strictEqual(b.normalizePayload({ event: 'export_boards', boards: [{ results: 'BP' }, { results: 'TT' }] }).length, 4);
const { predict, parseSeq } = require('../lib/predict');
const seq = parseSeq({ results: 'BPBBPTPBBBPPBPBPBBPPBPBBPBPPBBPBPBPPBBPBPBBP' });
const pr = predict(seq);
assert.ok(pr.ok && pr.pB > 0 && pr.pB < 1 && Math.abs(pr.pB + pr.pP - 1) < 1e-3 && pr.methods.length === 5 && pr.backtest);
assert.strictEqual(predict(['B', 'P']).ok, false);
console.log('ผ่านทุกการทดสอบ');
