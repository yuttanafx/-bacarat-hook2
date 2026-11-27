// ถ้าตั้ง HOOK_SECRET ไว้ ต้องส่ง header x-hook-secret หรือ ?key=
module.exports = (req) => {
  const s = process.env.HOOK_SECRET;
  if (!s) return true;
  const k = req.headers['x-hook-secret'] || (req.query && req.query.key);
  return k === s;
};
