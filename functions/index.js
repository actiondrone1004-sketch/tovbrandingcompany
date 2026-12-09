/* 토브파트너 서버 함수 (2026-12-04, 2026-12-09 새 도메인 tovpartner.com 허용)
   contractSign: 온라인 계약 서명. 고객 브라우저 대신 서버가 서명을 저장하고, 서명 시각 · 접속 IP · 브라우저 정보를 직접 기록한다.
   - 고객은 Firestore 의 계약 문서를 직접 고칠 수 없다 (firestore.rules). 서명은 이 함수로만 들어온다
   - GET  : 지금 접속한 IP 를 돌려준다 (서명 화면에 '이 IP 가 기록됩니다' 안내용)
   - POST : { id, seenHash, method: 'draw' | 'name', signature?, signName?, agree: true, signer? } */
const { onRequest } = require('firebase-functions/https');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

const EMU = process.env.FUNCTIONS_EMULATOR === 'true';
const ORIGINS = ['https://tovpartner.com', 'https://www.tovpartner.com', 'https://tovpartners.web.app', 'https://tovpartners.firebaseapp.com', ...(EMU ? [/^http:\/\/(localhost|127\.0\.0\.1):\d+$/] : [])];

/* Cloud Run 앞단(Google Front End)은 접속한 IP 를 X-Forwarded-For 의 맨 뒤에 붙인다.
   고객이 이 헤더를 직접 보내도 앞쪽에 남을 뿐이라 맨 뒤 값을 쓴다. 원래 헤더 전체도 함께 남긴다 */
function clientIp(req) {
  const raw = String(req.headers['x-forwarded-for'] || '');
  const list = raw.split(',').map(s => s.trim()).filter(Boolean);
  return { ip: (list.length ? list[list.length - 1] : String(req.ip || req.socket?.remoteAddress || '')).slice(0, 64), raw: raw.slice(0, 300) };
}

const str = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
const isMail = v => str(v, 5, 120) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim());
function bizNoOk(d) {
  if (!/^\d{10}$/.test(d)) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * w[i];
  sum += Math.floor(Number(d[8]) * 5 / 10);
  return (10 - (sum % 10)) % 10 === Number(d[9]);
}
/* 고객이 선택으로 적는 세금계산서 정보. 빈 칸은 버리고, 적은 칸은 형식을 확인한다 */
function cleanSigner(s) {
  if (!s || typeof s !== 'object') return {};
  const out = {};
  const bizNo = String(s.bizNo || '').replace(/\D/g, '');
  if (bizNo) { if (!bizNoOk(bizNo)) throw new Fail(400, 'bad-bizno'); out.bizNo = bizNo; }
  if (s.addr) { if (!str(s.addr, 2, 200)) throw new Fail(400, 'bad-addr'); out.addr = s.addr.trim(); }
  if (s.taxEmail) { if (!isMail(s.taxEmail)) throw new Fail(400, 'bad-email'); out.taxEmail = s.taxEmail.trim(); }
  const phone = String(s.phone || '').replace(/\D/g, '');
  if (phone) { if (!/^0\d{8,10}$/.test(phone)) throw new Fail(400, 'bad-phone'); out.phone = phone; }
  return out;
}
class Fail extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } }

/* 비용을 무료 사용량 안에 두는 설정: 서버 1대까지만(maxInstances 1), 가장 작은 CPU · 메모리, 요청이 없으면 0대(과금 없음).
   한 번에 요청 하나씩 처리한다. 계약 서명은 드물어서 충분하다 */
exports.contractSign = onRequest({ region: 'asia-northeast3', cors: ORIGINS, maxInstances: 1, minInstances: 0, concurrency: 1, cpu: 'gcf_gen1', memory: '256MiB', timeoutSeconds: 30 }, async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { ip, raw } = clientIp(req);
  if (req.method === 'GET') return res.json({ ip });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, code: 'method' });
  try {
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    if (!/^[a-f0-9]{64}$/.test(String(b.id || ''))) throw new Fail(400, 'bad-id');
    if (!/^[a-f0-9]{64}$/.test(String(b.seenHash || ''))) throw new Fail(400, 'bad-hash');
    if (b.agree !== true) throw new Fail(400, 'no-agree');
    const rec = { signMethod: b.method };
    if (b.method === 'draw') {
      if (typeof b.signature !== 'string' || b.signature.length > 200000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(b.signature)) throw new Fail(400, 'bad-signature');
      rec.signature = b.signature;
      if (b.signName) { if (!str(b.signName, 1, 40)) throw new Fail(400, 'bad-name'); rec.signName = b.signName.trim(); }
    } else if (b.method === 'name') {
      if (!str(b.signName, 1, 40)) throw new Fail(400, 'bad-name');
      rec.signName = b.signName.trim();
    } else throw new Fail(400, 'bad-method');
    rec.signer = cleanSigner(b.signer);

    const ref = db.collection('contracts').doc(b.id);
    await db.runTransaction(async t => {
      const snap = await t.get(ref);
      if (!snap.exists) throw new Fail(404, 'not-found');
      const d = snap.data();
      if (d.status === 'signed') throw new Fail(409, 'already-signed');
      if (d.status !== 'sent') throw new Fail(409, 'not-open');
      if (!d.expiresAt || d.expiresAt.toMillis() <= Date.now()) throw new Fail(410, 'expired');
      if (b.seenHash !== d.docHash) throw new Fail(409, 'changed');
      t.update(ref, {
        ...rec,
        status: 'signed',
        signedAt: FieldValue.serverTimestamp(),
        signIp: ip,
        signXff: raw,
        signUa: String(req.headers['user-agent'] || '').slice(0, 400),
        agreements: { contract: true, esign: true },
        seenHash: b.seenHash
      });
    });
    res.json({ ok: true, ip });
  } catch (e) {
    if (e instanceof Fail) return res.status(e.status).json({ ok: false, code: e.code });
    console.error(e);
    res.status(500).json({ ok: false, code: 'server' });
  }
});
