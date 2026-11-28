const { normalizePayload, analyze } = require('../lib/baccarat');
const store = require('../lib/store');
const authed = require('../lib/auth');
const { predict, parseSeq } = require('../lib/predict');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-hook-secret');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ ok: true, message: 'webhook 2 พร้อมรับข้อมูล (POST เป็น JSON)', persistent: store.persistent, redisVia: store.via });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'ใช้ POST เท่านั้น' });
  if (!authed(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  // คำขอคาดการณ์ตาถัดไป: คำนวณแล้วตอบกลับ ไม่เก็บลงฐานข้อมูล
  if (body && body.event === 'predict') {
    const r = predict(parseSeq(body));
    return res.status(r.ok ? 200 : 400).json(r);
  }
  // เก็บ payload ดิบไว้เสมอ เพื่อดูรูปแบบจริงที่ส่งมา
  await store.addRaw({ ts: new Date().toISOString(), body });

  let rounds;
  try { rounds = normalizePayload(body); }
  catch (e) { return res.status(400).json({ ok: false, error: e.message, hint: 'ส่ง {"result":"A|B|TIE"} หรือ {"history":[...]} หรือ {"handA":["10H","3S","K"],"handB":[...]}' }); }

  if (!rounds.length) return res.status(200).json({ ok: true, added: 0, message: 'รับแล้ว (ไม่มีข้อมูลกระดาน)' });
  await store.addRounds(rounds);
  const all = await store.getRounds();
  return res.status(200).json({ ok: true, added: rounds.length, thisPayload: rounds, analysis: analyze(all) });
};
