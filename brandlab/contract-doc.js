/* 온라인 계약서 그리기 — contract.html(고객 서명) · contract-admin.html(관리자)이 함께 쓴다 (2026-12-04)
   - 계약서 문구 · 금액은 이 파일에 없다. 관리자가 올린 양식(Firestore, 관리자만 읽기)과 계약별 값으로 만든
     계약 문서(docJson)를 받아 화면에 그리기만 한다. 사용자 값은 모두 esc() 를 거친다.
   - docJson 구조: 양식 필드(title · intro · articles · annex1 · annex2 · keyTerms · privacy · agree …)
     + issued(발송일) + gap{name, ceo} + eul{name, ceo, bizNo, addr, contact{name, phone, email}}
     + s{products[], addon, baseFee, seo[{kw, fee}], months, start, end, payDay, bank, account, holder, special} */

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const won = n => Number(n || 0).toLocaleString('ko-KR');
export const ymdKo = ymd => { const [y, m, d] = String(ymd || '').split('-').map(Number); return y ? `${y}년 ${m}월 ${d}일` : ''; };
export const kstDate = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
export const kstTime = d => d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
export const fmtPhone = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d; };
export const fmtBiz = b => { const d = String(b || '').replace(/\D/g, ''); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d; };

/* 사업자등록번호 검증 (국세청 검증식: 가중치 1 3 7 1 3 7 1 3 5) */
export function bizNoOk(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (!/^\d{10}$/.test(d)) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * w[i];
  sum += Math.floor(Number(d[8]) * 5 / 10);
  return (10 - (sum % 10)) % 10 === Number(d[9]);
}

export async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* 링크 토큰: 24바이트 난수 → base64url 32자 */
export function newToken() {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/* 문서 ID = sha256(토큰 + ':' + 휴대폰 숫자). 링크만으로도, 번호만으로도 열 수 없다 */
export const contractId = (token, phone) => sha256hex(token + ':' + String(phone || '').replace(/\D/g, ''));

export const flags = doc => {
  const s = doc.s || {}, p = s.products || [];
  return { base: p.some(k => k !== 'search'), search: p.includes('search'), web: p.includes('allinone') || !!s.addon };
};
export const searchTotal = doc => (doc.s.seo || []).reduce((a, r) => a + Number(r.fee || 0), 0);

export function keyTerms(doc) {
  const f = flags(doc);
  return (doc.keyTerms || []).filter(k => !k.if || f[k.if])
    .map(k => k.t.replace(/\{months\}/g, doc.s.months).replace(/\{payDay\}/g, doc.s.payDay));
}

const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫';
function paras(list) {
  let n = 0;
  return list.map(x => {
    if (x && typeof x === 'object' && x.sub) return `<ol class="cd-subs">${x.sub.map((t, j) => `<li><span class="cd-n">${j + 1}.</span><span>${esc(t)}</span></li>`).join('')}</ol>`;
    return `<p class="cd-hang"><span class="cd-n">${CIRC[n++]}</span><span>${esc(x)}</span></p>`;
  }).join('');
}

/* sig: 서명이 끝난 경우 { signer{bizNo, addr, name, phone, email, taxEmail}, signature(data:image/png), signedAt(Date), docHash } */
export function renderContract(doc, sig) {
  const s = doc.s, f = flags(doc), signer = sig && sig.signer;
  const later = '<span class="cd-later">서명할 때 적습니다</span>';
  const names = (doc.products || []).filter(p => s.products.includes(p.k)).map(p => esc(p.ko)).join(' · ');
  const row = (k, v) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  const sum = [
    row('계약 상품', names + (s.addon && doc.addon ? `<br><span class="cd-add">추가 상품 · ${esc(doc.addon.ko)} <small>${esc(doc.addon.note)}</small></span>` : '')),
    f.base ? row('월 이용료', `금 <b>${won(s.baseFee)}</b>원 <small>(${esc(doc.baseFeeNote)})</small>`) : '',
    f.search ? row('상위 노출 검색어', `<ul class="cd-kw">${(s.seo || []).map(r => `<li><span>${esc(r.kw)}</span><span>월 ${won(r.fee)}원</span></li>`).join('')}</ul>
      <p class="cd-kwsum">합계 월 <b>${won(searchTotal(doc))}</b>원 <small>(${esc(doc.searchFeeNote)})</small></p>`) : '',
    row('계약 기간', `${ymdKo(s.start)}부터 ${ymdKo(s.end)}까지 <small>(${esc(s.months)}개월)</small>`),
    row('착수일', ymdKo(s.start)),
    row('결제', `매월 ${esc(s.payDay)}일 · 계좌이체<br><span class="cd-acct">${esc(s.bank)} ${esc(s.account)} · 예금주 ${esc(s.holder)}</span>`),
    row('세금계산서', '수신 이메일 ' + (signer ? esc(signer.taxEmail) : later)),
    row('담당자', `<p><b>갑</b> ${signer ? `${esc(signer.name)} · ${esc(fmtPhone(signer.phone))} · ${esc(signer.email)}` : later}</p>
      <p><b>을</b> ${esc(doc.eul.contact.name)} · ${esc(fmtPhone(doc.eul.contact.phone))} · ${esc(doc.eul.contact.email)}</p>`),
    row('특약 사항', s.special ? `<span class="cd-pre">${esc(s.special)}</span>` : '없음')
  ].join('');

  const arts = doc.articles.map((a, i) => `<section class="cd-art"><h3>제${i + 1}조 <span>(${esc(a.t)})</span></h3>${a.body ? a.p.map(t => `<p class="cd-body">${esc(t)}</p>`).join('') : paras(a.p)}</section>`).join('');

  const sigImg = sig ? `<img class="cd-sigimg" src="${esc(sig.signature)}" alt="갑 대표자 서명">` : '<span class="cd-later">(서명)</span>';
  const side = (head, rows) => `<table><thead><tr><th colspan="2">${head}</th></tr></thead><tbody>${rows.map(([k, v], i) => `<tr${i === rows.length - 1 ? ' class="cd-ceo"' : ''}><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
  const signTable = `<div class="cd-sign">${side('갑 · 고객사', [
    ['상호', esc(doc.gap.name)],
    ['사업자등록번호', signer ? esc(fmtBiz(signer.bizNo)) : later],
    ['주소', signer ? esc(signer.addr) : later],
    ['대표자', `<span>${esc(doc.gap.ceo)}</span>${sigImg}`]
  ])}${side('을 · 토브 파트너스', [
    ['상호', esc(doc.eul.name)],
    ['사업자등록번호', esc(fmtBiz(doc.eul.bizNo))],
    ['주소', esc(doc.eul.addr)],
    ['대표자', `<span>${esc(doc.eul.ceo)}</span><span class="cd-later">(${esc(doc.eulSign)})</span>`]
  ])}</div>`;

  const a1 = doc.annex1;
  const cell = c => c ? `<td>${c.map((t, i) => i ? `<small>${esc(t)}</small>` : `<span>${esc(t)}</span>`).join('')}</td>` : '<td class="cd-dash">–</td>';
  const annex1 = `<section class="cd-annex">
    <p class="cd-tag">[별표 1]</p><h2>${esc(a1.title)}</h2>
    <div class="cd-scroll"><table class="cd-plans">
      <thead><tr><td></td>${a1.cols.map(([ko]) => `<th scope="col">${esc(ko)}</th>`).join('')}</tr></thead>
      <tbody>${a1.rows.map(([k, ...cs]) => `<tr><th scope="row">${esc(k)}</th>${cs.map(cell).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p class="cd-foot">${esc(a1.foot)}</p>
    <h4>${esc(a1.notesTitle)}</h4>
    <dl class="cd-notes">${a1.notes.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    <h4>${esc(a1.extrasTitle)}</h4>
    <ul class="cd-extras">${a1.extras.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  </section>`;
  const annex2 = doc.annex2 ? `<section class="cd-annex">
    <p class="cd-tag">[별표 2]</p><h2>${esc(doc.annex2.title)}</h2>${paras(doc.annex2.p)}
  </section>` : '';

  const record = sig ? `<section class="cd-record">
    <h2>전자서명 기록</h2>
    <dl>
      <dt>서명 시각</dt><dd>${esc(kstTime(sig.signedAt))} (한국 시간)</dd>
      <dt>서명한 분</dt><dd>${esc(doc.gap.name)} 대표자 ${esc(doc.gap.ceo)}</dd>
      <dt>본인 확인</dt><dd>계약 링크 + 대표자 휴대폰 번호</dd>
      <dt>문서 해시</dt><dd class="cd-hash">SHA-256 ${esc(sig.docHash)}</dd>
    </dl>
    <p>문서 해시는 서명한 계약 내용의 지문입니다. 계약 내용이 한 글자라도 바뀌면 값이 달라집니다.</p>
  </section>` : '';

  return `<article class="cdoc">
    <header class="cd-head"><p class="cd-brand">토브 파트너스</p><h1>${esc(doc.title)}</h1></header>
    <p class="cd-intro">${esc(doc.intro).replace('{gap}', `<b>${esc(doc.gap.name)}</b>`)}</p>
    <h2 class="cd-h">계약 요약</h2>
    <table class="cd-sum"><tbody>${sum}</tbody></table>
    ${arts}
    <p class="cd-closing">${esc(doc.closing)}</p>
    <p class="cd-date">${sig ? ymdKo(kstDate(sig.signedAt)) : '서명한 날짜가 계약일이 됩니다'}</p>
    ${signTable}
    ${annex1}
    ${annex2}
    ${record}
  </article>`;
}

export const DOC_CSS = `
.cdoc { --navy: #071A2D; --gold: #8A6D3F; --ink: #1F2328; --muted: #5B5F66; --rule: #D6D0C4; --sand: #F4F0E8;
  color: var(--ink); font-size: 15px; line-height: 1.75; word-break: keep-all; overflow-wrap: break-word; }
.cdoc h1, .cdoc h2, .cdoc h3 { font-family: "Noto Serif KR", "Nanum Myeongjo", AppleMyungjo, Batang, serif; color: var(--navy); letter-spacing: -.01em; }
.cd-head { padding-bottom: 14px; margin-bottom: 20px; border-bottom: 2px solid var(--navy); }
.cd-brand { margin: 0 0 6px; font-size: .75rem; font-weight: 700; letter-spacing: .2em; color: var(--gold); }
.cd-head h1 { margin: 0; font-size: 1.75rem; line-height: 1.3; }
.cd-intro { margin: 0 0 24px; text-align: justify; }
.cdoc .cd-h { margin: 28px 0 10px; font-size: .8125rem; font-weight: 700; letter-spacing: .08em; color: var(--gold); font-family: inherit; }
.cdoc table { width: 100%; border-collapse: collapse; }
.cd-sum { border-top: 2px solid var(--navy); border-bottom: 2px solid var(--navy); }
.cd-sum th, .cd-sum td { padding: 10px 12px; border-bottom: 1px solid var(--rule); text-align: left; vertical-align: top; font-size: .9375rem; }
.cd-sum th { width: 8.5em; background: var(--sand); color: var(--navy); font-weight: 700; font-size: .875rem; }
.cd-sum td p { margin: 0; }
.cd-sum td p + p { margin-top: 4px; }
.cdoc small { color: var(--muted); font-size: .8125rem; }
.cd-later { color: var(--muted); font-size: .8125rem; }
.cd-add { color: var(--ink); }
.cd-acct { color: var(--ink); font-variant-numeric: tabular-nums; }
.cd-pre { white-space: pre-wrap; }
.cd-kw { list-style: none; margin: 0; padding: 0; }
.cd-kw li { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; border-bottom: 1px dotted var(--rule); font-variant-numeric: tabular-nums; }
.cd-kwsum { margin-top: 6px !important; }
.cd-art { margin-top: 22px; }
.cd-art h3 { margin: 0 0 6px; font-size: 1.0625rem; }
.cd-art h3 span { font-weight: 700; }
.cd-body { margin: 0 0 4px; text-align: justify; }
.cd-hang { display: grid; grid-template-columns: 1.6em minmax(0, 1fr); margin: 0 0 4px; text-align: justify; }
.cd-subs { list-style: none; margin: 0 0 4px; padding-left: 1.6em; }
.cd-subs li { display: grid; grid-template-columns: 1.6em minmax(0, 1fr); }
.cd-n { color: var(--navy); }
.cd-closing { margin: 32px 0 10px; text-align: justify; }
.cd-date { margin: 0 0 18px; text-align: center; font-weight: 700; }
.cd-sign { display: grid; grid-template-columns: 1fr 1fr; border-top: 2px solid var(--navy); border-bottom: 2px solid var(--navy); }
.cd-sign table + table { border-left: 1px solid var(--rule); }
.cd-sign thead th { padding: 8px 10px; background: var(--navy); color: #fff; font-size: .875rem; text-align: left; }
.cd-sign tbody th { width: 7.2em; padding: 10px; background: var(--sand); color: var(--navy); font-size: .8125rem; text-align: left; vertical-align: middle; border-bottom: 1px solid var(--rule); }
.cd-sign td { padding: 10px; border-bottom: 1px solid var(--rule); vertical-align: middle; font-size: .875rem; }
.cd-sign tr:last-child th, .cd-sign tr:last-child td { border-bottom: 0; }
.cd-ceo td { height: 76px; }
.cd-ceo td > span:first-child { margin-right: 10px; font-weight: 700; }
.cd-sigimg { height: 60px; max-width: 70%; vertical-align: middle; }
.cd-annex { margin-top: 48px; padding-top: 18px; border-top: 1px solid var(--rule); }
.cd-tag { margin: 0 0 4px; font-size: .8125rem; font-weight: 700; color: var(--gold); letter-spacing: .06em; }
.cd-annex h2 { margin: 0 0 14px; padding-bottom: 8px; border-bottom: 2px solid var(--navy); font-size: 1.375rem; }
.cd-annex h4 { margin: 22px 0 8px; font-size: .8125rem; color: var(--gold); letter-spacing: .04em; }
.cd-scroll { overflow-x: auto; }
.cd-plans { min-width: 520px; border-top: 2px solid var(--navy); border-bottom: 2px solid var(--navy); }
.cd-plans thead th, .cd-plans thead td { padding: 10px 8px; background: var(--navy); color: #fff; font-size: .875rem; text-align: center; }
.cd-plans tbody th { padding: 8px 10px; background: var(--sand); color: var(--navy); font-size: .8125rem; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--rule); }
.cd-plans td { padding: 8px; text-align: center; border-bottom: 1px solid var(--rule); border-left: 1px solid var(--rule); font-size: .875rem; line-height: 1.5; }
.cd-plans td span { display: block; }
.cd-plans td small { display: block; }
.cd-plans tbody tr:first-child td span { font-weight: 700; color: var(--navy); }
.cd-dash { color: #B5AFA3; }
.cd-foot { margin: 8px 0 0; color: var(--muted); font-size: .8125rem; }
.cd-notes { display: grid; grid-template-columns: 7em minmax(0, 1fr); gap: 6px 12px; margin: 0; font-size: .875rem; }
.cd-notes dt { font-weight: 700; color: var(--navy); }
.cd-notes dd { margin: 0; }
.cd-extras { margin: 0; padding-left: 1.2em; font-size: .875rem; columns: 2; column-gap: 24px; }
.cd-record { margin-top: 40px; padding: 18px 20px; border: 1px solid var(--navy); }
.cd-record h2 { margin: 0 0 10px; font-size: 1.0625rem; }
.cd-record dl { display: grid; grid-template-columns: 6.5em minmax(0, 1fr); gap: 4px 12px; margin: 0 0 10px; font-size: .875rem; }
.cd-record dt { font-weight: 700; color: var(--navy); }
.cd-record dd { margin: 0; }
.cd-record p { margin: 0; color: var(--muted); font-size: .8125rem; }
.cd-hash { font-family: ui-monospace, Consolas, monospace; font-size: .75rem; word-break: break-all; }
@media (max-width: 560px) {
  .cdoc { font-size: 14.5px; }
  .cd-intro, .cd-body, .cd-hang, .cd-closing { text-align: left; }
  .cd-sum th { width: 6.2em; padding: 10px 8px; }
  .cd-sum td { padding: 10px 8px; }
  .cd-sign { grid-template-columns: 1fr; }
  .cd-sign table + table { border-left: 0; border-top: 1px solid var(--navy); }
  .cd-extras { columns: 1; }
}
@media print {
  .cdoc { font-size: 10.5pt; line-height: 1.6; }
  .cd-annex { break-before: page; border-top: 0; padding-top: 0; margin-top: 0; }
  .cd-art h3, .cd-annex h2 { break-after: avoid; }
  .cd-sign, .cd-record, .cd-sum tr, .cd-plans tr { break-inside: avoid; }
  .cd-scroll { overflow: visible; }
}
`;

let styled = false;
export function ensureDocStyle() {
  if (styled) return;
  const st = document.createElement('style');
  st.textContent = DOC_CSS;
  document.head.appendChild(st);
  styled = true;
}
