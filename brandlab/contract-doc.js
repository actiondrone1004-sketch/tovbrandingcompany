/* 온라인 계약서 그리기 · 고치기 — contract.html(고객 서명) · contract-admin.html(관리자)이 함께 쓴다 (2026-12-04)
   - 계약서 문구 · 금액은 이 파일에 없다. 관리자만 읽는 Firestore 기본 계약서(contractTemplates/current)에 있고,
     관리자가 화면에서 글을 바로 고친다 (편집 모드). 사용자 값은 모두 esc() 를 거친다.
   - 계약 문서 v3: title · intro(갑 상호 뒤에 이어지는 첫 문단, v2 는 상호까지 포함한 전체) · summary[[항목, 내용]] · keyTerms[문장]
     · articles[{t, body?, p[문장 | {sub[]}]}] · closing · gap{name, ceo, bizNo, addr} · eul{name, ceo, bizNo, addr}
     · eulSign · annex1 · annex2 · privacy · agree · issued(링크를 만든 날) */

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

/* ---------- 편집 모드: data-path 로 문서 안의 위치를 가리킨다 ---------- */
export function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj); }
export function setPath(obj, path, value) {
  const keys = path.split('.'), last = keys.pop();
  const parent = keys.reduce((o, k) => o[k], obj);
  parent[last] = value;
}
/* 고친 글을 문서에 넣는다. kind: text(한 줄 글) · multi(여러 줄 글) · lines(줄마다 항목) · cell(별표 칸, 비우거나 – 면 해당 없음) */
export function readEditable(el) {
  const t = el.innerText.replace(/ /g, ' ').replace(/\r/g, '');
  const kind = el.dataset.kind || 'text';
  if (kind === 'text') return t.replace(/\s*\n\s*/g, ' ').trim();
  if (kind === 'multi') return t.replace(/\n{3,}/g, '\n\n').trim();
  const lines = t.split('\n').map(s => s.trim()).filter(Boolean);
  if (kind === 'cell') return !lines.length || (lines.length === 1 && lines[0] === '–') ? null : lines;
  return lines;
}

/* opts.edit: 관리자 편집 모드 (글을 눌러 고치고, 조 · 항을 더하고 뺀다)
   sig: 서명이 끝난 경우 { signMethod, signature, signName, signer, signedAt(Date), signIp, docHash } */
export function renderContract(doc, sig, opts = {}) {
  const E = !!opts.edit;
  const ed = (path, text, kind = 'text', tag = 'span', cls = '', ph = '') => E
    ? `<${tag} class="ed${cls ? ' ' + cls : ''}" contenteditable="plaintext-only" spellcheck="false" data-path="${path}" data-kind="${kind}"${ph ? ` data-ph="${esc(ph)}"` : ''}>${esc(text)}</${tag}>`
    : (cls ? `<${tag} class="${cls}">${esc(text)}</${tag}>` : esc(text));
  const btn = (op, path, label, title) => E ? `<button type="button" class="ed-btn" data-op="${op}" data-path="${path}" title="${title || label}">${label}</button>` : '';
  const signer = (sig && sig.signer) || {};
  const blank = '<span class="cd-later">–</span>';

  const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮';
  const paras = (list, base, body) => {
    let n = 0;
    return list.map((x, j) => {
      const path = `${base}.${j}`;
      if (x && typeof x === 'object' && x.sub) {
        const inner = E ? `<div class="cd-subs-ed">${ed(path + '.sub', x.sub.join('\n'), 'lines', 'div', 'cd-subs-box')}<small class="ed-hint">한 줄에 한 호 (1. 2. 3. 번호는 자동)</small></div>`
          : `<ol class="cd-subs">${x.sub.map((t, k) => `<li><span class="cd-n">${k + 1}.</span><span>${esc(t)}</span></li>`).join('')}</ol>`;
        return `<div class="cd-p">${inner}${btn('del', path, '×', '이 호 목록 삭제')}</div>`;
      }
      if (body) return `<div class="cd-p"><p class="cd-body">${ed(path, x, 'multi')}</p>${btn('del', path, '×', '이 단락 삭제')}</div>`;
      return `<div class="cd-p"><p class="cd-hang"><span class="cd-n">${CIRC[n++] || '·'}</span>${ed(path, x, 'multi')}</p>${btn('del', path, '×', '이 항 삭제')}</div>`;
    }).join('');
  };

  const sum = doc.summary.map(([k, v], i) => `<tr><th scope="row">${ed(`summary.${i}.0`, k)}</th><td class="cd-pre">${ed(`summary.${i}.1`, v, 'multi')}${btn('del', `summary.${i}`, '×', '이 줄 삭제')}</td></tr>`).join('');

  const arts = doc.articles.map((a, i) => `<section class="cd-art">
    <h3>제${i + 1}조 <span>(${ed(`articles.${i}.t`, a.t)})</span>${btn('delart', `articles.${i}`, '조 삭제')}</h3>
    ${paras(a.p, `articles.${i}.p`, a.body)}
    ${btn('add', `articles.${i}.p`, '+ 항 추가')}
  </section>`).join('') + (E ? `<p class="ed-row">${btn('addart', 'articles', '+ 조 추가')}<small class="ed-hint">조를 넣거나 빼면 번호는 자동으로 바뀝니다. 본문 속 '제○조' 참조는 직접 고쳐 주세요.</small></p>` : '');

  const sigMark = !sig ? '<span class="cd-later">(서명)</span>'
    : sig.signMethod === 'name' ? `<span class="cd-signname">${esc(sig.signName)}</span>`
    : `<img class="cd-sigimg" src="${esc(sig.signature)}" alt="갑 대표자 서명">`;
  const gapBiz = doc.gap.bizNo || signer.bizNo, gapAddr = doc.gap.addr || signer.addr;
  const side = (head, rows) => `<table><thead><tr><th colspan="2">${head}</th></tr></thead><tbody>${rows.map(([k, v], i) => `<tr${i === rows.length - 1 ? ' class="cd-ceo"' : ''}><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
  const opt = '비워 두면 고객이 서명할 때 적습니다';
  const signTable = E ? `<div class="cd-sign">${side('갑 · 고객사', [
    ['상호', ed('gap.name', doc.gap.name)],
    ['사업자등록번호', ed('gap.bizNo', doc.gap.bizNo, 'text', 'span', '', opt)],
    ['주소', ed('gap.addr', doc.gap.addr, 'text', 'span', '', opt)],
    ['대표자', `${ed('gap.ceo', doc.gap.ceo)}${sigMark}`]
  ])}${side(`을 · ${esc(doc.eul.name)}`, [
    ['상호', ed('eul.name', doc.eul.name)],
    ['사업자등록번호', ed('eul.bizNo', doc.eul.bizNo)],
    ['주소', ed('eul.addr', doc.eul.addr)],
    ['대표자', `${ed('eul.ceo', doc.eul.ceo)}<span class="cd-later">(${ed('eulSign', doc.eulSign)})</span>`]
  ])}</div>` : `<div class="cd-sign">${side('갑 · 고객사', [
    ['상호', esc(doc.gap.name)],
    ['사업자등록번호', gapBiz ? esc(fmtBiz(gapBiz)) : blank],
    ['주소', gapAddr ? esc(gapAddr) : blank],
    ['대표자', `<span>${esc(doc.gap.ceo)}</span>${sigMark}`]
  ])}${side(`을 · ${esc(doc.eul.name)}`, [
    ['상호', esc(doc.eul.name)],
    ['사업자등록번호', esc(fmtBiz(doc.eul.bizNo))],
    ['주소', esc(doc.eul.addr)],
    ['대표자', `<span>${esc(doc.eul.ceo)}</span><span class="cd-later">(${esc(doc.eulSign)})</span>`]
  ])}</div>`;

  const a1 = doc.annex1;
  const cell = (c, path) => E ? `<td>${ed(path, c ? c.join('\n') : '–', 'cell', 'div', 'cd-cell')}</td>`
    : c ? `<td>${c.map((t, i) => i ? `<small>${esc(t)}</small>` : `<span>${esc(t)}</span>`).join('')}</td>` : '<td class="cd-dash">–</td>';
  const annex1 = `<section class="cd-annex">
    <p class="cd-tag">[별표 1]</p><h2>${ed('annex1.title', a1.title)}</h2>
    <div class="cd-scroll"><table class="cd-plans">
      <thead><tr><td></td>${a1.cols.map(([ko], c) => `<th scope="col">${ed(`annex1.cols.${c}.0`, ko)}</th>`).join('')}</tr></thead>
      <tbody>${a1.rows.map(([k, ...cs], r) => `<tr><th scope="row">${ed(`annex1.rows.${r}.0`, k)}</th>${cs.map((c, j) => cell(c, `annex1.rows.${r}.${j + 1}`)).join('')}</tr>`).join('')}</tbody>
    </table></div>
    ${E ? '<small class="ed-hint">칸 안에서 줄을 바꾸면 둘째 줄부터 작은 글씨가 됩니다. 비우거나 – 만 두면 해당 없음.</small>' : ''}
    <p class="cd-foot">${ed('annex1.foot', a1.foot, 'multi')}</p>
    <h4>${ed('annex1.notesTitle', a1.notesTitle)}</h4>
    <dl class="cd-notes">${a1.notes.map(([k, v], i) => `<dt>${ed(`annex1.notes.${i}.0`, k)}</dt><dd>${ed(`annex1.notes.${i}.1`, v, 'multi')}${btn('del', `annex1.notes.${i}`, '×', '이 줄 삭제')}</dd>`).join('')}</dl>
    ${btn('add', 'annex1.notes', '+ 줄 추가')}
    <h4>${ed('annex1.extrasTitle', a1.extrasTitle)}</h4>
    ${E ? `${ed('annex1.extras', a1.extras.join('\n'), 'lines', 'div', 'cd-extras-box')}<small class="ed-hint">한 줄에 한 항목</small>` : `<ul class="cd-extras">${a1.extras.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`}
  </section>`;
  const annex2 = doc.annex2 ? `<section class="cd-annex">
    <p class="cd-tag">[별표 2]</p><h2>${ed('annex2.title', doc.annex2.title)}</h2>${paras(doc.annex2.p, 'annex2.p')}
    ${btn('add', 'annex2.p', '+ 항 추가')}
  </section>` : '';

  const record = sig ? `<section class="cd-record">
    <h2>전자서명 기록</h2>
    <dl>
      <dt>서명 시각</dt><dd>${esc(kstTime(sig.signedAt))} (한국 시간, 서버 기록)</dd>
      <dt>서명 방법</dt><dd>${sig.signMethod === 'name' ? `이름 기재 · ${esc(sig.signName)}` : '서명 그림'}</dd>
      <dt>서명한 분</dt><dd>${esc(doc.gap.name)} 대표자 ${esc(doc.gap.ceo)}</dd>
      <dt>본인 확인</dt><dd>계약 링크 + 대표자 휴대폰 번호</dd>
      <dt>접속 IP</dt><dd>${esc(sig.signIp || '')} (서버 기록)</dd>
      ${signer.taxEmail ? `<dt>세금계산서</dt><dd>${esc(signer.taxEmail)}</dd>` : ''}
      ${signer.phone ? `<dt>연락처</dt><dd>${esc(fmtPhone(signer.phone))}</dd>` : ''}
      <dt>문서 해시</dt><dd class="cd-hash">SHA-256 ${esc(sig.docHash)}</dd>
    </dl>
    <p>문서 해시는 서명한 계약 내용의 지문입니다. 계약 내용이 한 글자라도 바뀌면 값이 달라집니다.</p>
  </section>` : '';

  return `<article class="cdoc${E ? ' editing' : ''}">
    <header class="cd-head"><p class="cd-brand">${esc(doc.eul.name)}</p><h1>${ed('title', doc.title)}</h1></header>
    <p class="cd-intro">${E ? `${ed('gap.name', doc.gap.name)}${ed('intro', doc.intro)}` : esc(doc.v >= 3 ? doc.gap.name + doc.intro : doc.intro)}</p>
    <h2 class="cd-h">계약 요약</h2>
    <table class="cd-sum"><tbody>${sum}</tbody></table>
    ${btn('add', 'summary', '+ 줄 추가')}
    ${arts}
    <p class="cd-closing">${ed('closing', doc.closing, 'multi')}</p>
    <p class="cd-date">${sig ? ymdKo(kstDate(sig.signedAt)) : '서명한 날짜가 계약일이 됩니다'}</p>
    ${signTable}
    ${annex1}
    ${annex2}
    ${record}
  </article>`;
}

/* 편집 버튼이 넣는 새 항목 */
export function blankFor(path) {
  if (path === 'summary') return ['항목', '내용'];
  if (path === 'annex1.notes') return ['항목', '내용'];
  return '새 항을 입력하세요.';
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
.cdoc small { color: var(--muted); font-size: .8125rem; }
.cd-later { color: var(--muted); font-size: .8125rem; }
.cd-pre { white-space: pre-line; }
.cd-art { margin-top: 22px; }
.cd-art h3 { margin: 0 0 6px; font-size: 1.0625rem; }
.cd-art h3 span { font-weight: 700; }
.cd-body { margin: 0 0 4px; text-align: justify; white-space: pre-line; }
.cd-hang { display: grid; grid-template-columns: 1.6em minmax(0, 1fr); margin: 0 0 4px; text-align: justify; white-space: pre-line; }
.cd-subs { list-style: none; margin: 0 0 4px; padding-left: 1.6em; }
.cd-subs li { display: grid; grid-template-columns: 1.6em minmax(0, 1fr); }
.cd-n { color: var(--navy); }
.cd-closing { margin: 32px 0 10px; text-align: justify; white-space: pre-line; }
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
.cd-signname { font-family: "Nanum Pen Script", "Nanum Brush Script", "Gungsuh", "Batang", serif; font-size: 1.6rem; font-style: italic; color: #1a2a6c; vertical-align: middle; }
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
/* 편집 모드 */
.cdoc.editing .ed { display: inline-block; max-width: 100%; padding: 0 1px; border-radius: 2px; outline: 1px dashed #D9CBB0; outline-offset: 1px; cursor: text; }
.cdoc.editing div.ed, .cdoc.editing .ed[data-kind=multi] { display: block; min-height: 1.6em; }
.cdoc.editing .ed:hover { outline-color: var(--gold); }
.cdoc.editing .cd-intro .ed { display: inline; }
.cdoc.editing .ed:empty { min-width: 4em; }
.cdoc.editing .ed:empty::before { content: attr(data-ph); color: #9A9A9A; font-size: .8125rem; }
.cdoc.editing .ed:focus { outline: 2px solid var(--gold); background: #FFF9EA; }
.cdoc.editing .cd-p { position: relative; padding-right: 30px; }
.cdoc.editing .cd-sum td { position: relative; padding-right: 36px; }
.cdoc.editing .cd-notes dd { position: relative; padding-right: 30px; }
.cdoc.editing .cd-cell { white-space: pre-line; text-align: center; }
.cdoc.editing .cd-subs-box, .cdoc.editing .cd-extras-box { white-space: pre-line; margin: 2px 0 2px 1.6em; padding: 4px 6px; font-size: .9375rem; }
.ed-btn { min-height: 26px; margin: 4px 6px 4px 0; padding: 0 10px; border: 1px solid #C9BFAE; background: #fff; color: var(--navy); font: inherit; font-size: .75rem; font-weight: 700; cursor: pointer; }
.ed-btn:hover { border-color: var(--navy); }
.ed-btn[data-op=del] { position: absolute; top: 2px; right: 0; min-height: 22px; margin: 0; padding: 0 7px; color: #A3261B; border-color: #E2C9C5; }
.cd-art h3 .ed-btn { margin-left: 10px; vertical-align: middle; color: #A3261B; border-color: #E2C9C5; font-family: system-ui, sans-serif; }
.ed-hint { display: block; margin: 2px 0 6px; color: var(--muted); font-size: .75rem !important; }
.ed-row { margin: 18px 0 0; }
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
  .ed-btn, .ed-hint { display: none !important; }
  .cdoc.editing .ed { outline: 0; background: none; }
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
