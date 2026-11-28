// เก็บข้อมูล: Upstash Redis (Vercel Marketplace) ถ้าตั้ง env ไว้ ไม่งั้นใช้ memory (หายเมื่อ function รีสตาร์ท)
// หา env ของ Redis ให้ครบทุกชื่อที่ Vercel/Upstash ตั้งให้ (UPSTASH_REDIS_REST_*, KV_REST_API_*, หรือมี prefix เอง เช่น STORAGE_REST_API_*)
function findRedisEnv() {
  const e = process.env;
  for (const [u, t] of [['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'], ['KV_REST_API_URL', 'KV_REST_API_TOKEN']]) if (e[u] && e[t]) return { url: e[u], token: e[t], via: u };
  for (const k of Object.keys(e)) {
    const m = /^(.*)_(REST_API_URL|REST_URL)$/.exec(k);
    if (!m || !e[k]) continue;
    const t = m[1] + '_' + (m[2] === 'REST_API_URL' ? 'REST_API_TOKEN' : 'REST_TOKEN');
    if (e[t]) return { url: e[k], token: e[t], via: k };
  }
  return null;
}
const rEnv = findRedisEnv();
let redis = null;
if (rEnv) { const { Redis } = require('@upstash/redis'); redis = new Redis({ url: rEnv.url, token: rEnv.token }); }
const mem = { rounds: [], raw: [] };
const MAX_ROUNDS = 5000, MAX_RAW = 200;

module.exports = {
  persistent: !!redis,
  via: rEnv ? rEnv.via : null, // ชื่อตัวแปรที่ใช้ (ไม่เปิดเผยค่า)
  async addRounds(rounds) {
    if (!rounds.length) return;
    if (redis) {
      await redis.rpush('hook2:rounds', ...rounds.map((r) => JSON.stringify(r)));
      await redis.ltrim('hook2:rounds', -MAX_ROUNDS, -1);
    } else { mem.rounds.push(...rounds); mem.rounds = mem.rounds.slice(-MAX_ROUNDS); }
  },
  async addRaw(entry) {
    if (redis) { await redis.rpush('hook2:raw', JSON.stringify(entry)); await redis.ltrim('hook2:raw', -MAX_RAW, -1); }
    else { mem.raw.push(entry); mem.raw = mem.raw.slice(-MAX_RAW); }
  },
  async getRounds() {
    if (redis) return (await redis.lrange('hook2:rounds', 0, -1)).map((x) => (typeof x === 'string' ? JSON.parse(x) : x));
    return mem.rounds;
  },
  async getRaw() {
    if (redis) return (await redis.lrange('hook2:raw', 0, -1)).map((x) => (typeof x === 'string' ? JSON.parse(x) : x));
    return mem.raw;
  },
  async reset() {
    if (redis) await redis.del('hook2:rounds', 'hook2:raw'); else { mem.rounds = []; mem.raw = []; }
  },
};
