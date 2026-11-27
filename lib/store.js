// เก็บข้อมูล: Upstash Redis (Vercel Marketplace) ถ้าตั้ง env ไว้ ไม่งั้นใช้ memory (หายเมื่อ function รีสตาร์ท)
let redis = null;
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
if (url && token) {
  const { Redis } = require('@upstash/redis');
  redis = new Redis({ url, token });
}
const mem = { rounds: [], raw: [] };
const MAX_ROUNDS = 5000, MAX_RAW = 200;

module.exports = {
  persistent: !!redis,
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
