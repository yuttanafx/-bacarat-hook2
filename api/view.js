const { analyze } = require('../lib/baccarat');
const store = require('../lib/store');
const authed = require('../lib/auth');

module.exports = async (req, res) => {
  if (!authed(req)) return res.status(401).json({ ok: false, error: 'unauthorized' });
  if (req.method === 'DELETE' || (req.method === 'POST' && req.query.reset)) { await store.reset(); return res.status(200).json({ ok: true, reset: true }); }
  const rounds = await store.getRounds();
  const raw = await store.getRaw();
  res.status(200).json({ ok: true, persistent: store.persistent, analysis: analyze(rounds), recentRounds: rounds.slice(-50), recentRawPayloads: raw.slice(-20) });
};
