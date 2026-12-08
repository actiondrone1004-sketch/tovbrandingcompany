// 관리자 화면 (/admin/): 로그인 · 방문 · 문의 집계 · 문의 목록 · CSV
// 예전 사이트(brandlab/index.html)의 관리자 기능을 그대로 옮겼다. 관리자 계정 주소는 build-web.mjs 가 넣는다
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const { fb, kstDate, PREVIEW } = window.TOV;
  const ADMIN_EMAIL = '__ADMIN_EMAIL__';

  let admData = null;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => Number(n || 0).toLocaleString('ko-KR');
  const kstTime = iso => new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const mmdd = date => date.slice(5).replace('-', '.');

  // 페이지 이름: 새 사이트(2026-12-09) + 예전 #주소 집계
  const PAGE_LABEL = {
    home: '홈', website: '웹사이트 상위 노출', place: '플레이스 상위 노출', blog: '블로그 상위 노출',
    homepage: '원장님 브랜딩 홈페이지', claim: '보험 청구 컨설팅', cases: '사례', about: '대표 소개', faq: '자주 묻는 질문',
    contact: '상담 신청', notfound: '없는 페이지 (404)',
    program: '프로그램 (예전)', search: '웹사이트 상위 노출 (예전)', work: '사례 (예전)', press: '보도 (예전)',
    services: '서비스 · 가격 (예전)', industries: '업종 (예전)', diagnosis: '사업 진단 (예전)'
  };
  const pageLabel = k => PAGE_LABEL[k] || (k.indexOf('work-') === 0 ? '사례 · ' + k.slice(5) + ' (예전)' : k);

  function admShow(dash) { $('#adm-login').hidden = dash; $('#adm-dash').hidden = !dash; }
  async function admEnter() {
    if (PREVIEW) { admShow(false); return; }
    try {
      const { auth } = await fb();
      await auth.authStateReady();
      if (auth.currentUser) admLoad(); else admShow(false);
    } catch (err) { admShow(false); }
  }

  /* 기간: today | 7 | 30 | 90 | all | custom (from · to 는 한국 날짜 YYYY-MM-DD) */
  let admRange = { key: '30', from: '', to: '' };
  const addDays = (ymd, n) => kstDate(new Date(new Date(ymd + 'T12:00:00+09:00').getTime() + n * 864e5));
  const dayList = (from, to) => { const out = []; for (let d = from; d <= to && out.length < 4000; d = addDays(d, 1)) out.push(d); return out; };
  const dotDate = ymd => ymd.replace(/-/g, '.');

  async function admLoad() {
    const msg = $('#adm-msg');
    try {
      const { fs, db, au, auth } = await fb();
      const today = kstDate();
      let from = today, to = today;
      if (admRange.key === 'custom') { from = admRange.from; to = admRange.to; }
      else if (admRange.key === 'all') {
        const first = await fs.getDocs(fs.query(fs.collection(db, 'daily'), fs.orderBy('date'), fs.limit(1)));
        from = first.empty ? today : first.docs[0].data().date;
      } else if (admRange.key !== 'today') from = addDays(today, -(Number(admRange.key) - 1));
      if (from > to) [from, to] = [to, from];
      const start = fs.Timestamp.fromDate(new Date(from + 'T00:00:00+09:00'));
      const end = fs.Timestamp.fromDate(new Date(addDays(to, 1) + 'T00:00:00+09:00'));
      const [inqSnap, daySnap, pvSnap, totalSnap] = await Promise.all([
        fs.getDocs(fs.query(fs.collection(db, 'inquiries'), fs.where('createdAt', '>=', start), fs.where('createdAt', '<', end), fs.orderBy('createdAt', 'desc'), fs.limit(5000))),
        fs.getDocs(fs.query(fs.collection(db, 'daily'), fs.where('date', '>=', from), fs.where('date', '<=', to))),
        fs.getDocs(fs.query(fs.collection(db, 'pageviews'), fs.where('date', '>=', from), fs.where('date', '<=', to))),
        fs.getCountFromServer(fs.collection(db, 'inquiries'))
      ]).catch(async err => {
        if (err && err.code === 'permission-denied') {
          await au.signOut(auth); admShow(false);
          msg.hidden = false; msg.textContent = '이 계정에는 관리자 권한이 없습니다. (permission-denied)';
          return [null];
        }
        throw err;
      });
      if (!inqSnap) return;
      const inquiries = inqSnap.docs.map(d => {
        const v = d.data();
        return { id: d.id, company: v.company, name: v.name, phone: v.phone, createdAt: (v.createdAt && v.createdAt.toDate ? v.createdAt.toDate() : new Date()).toISOString() };
      });
      const byDay = {};
      daySnap.forEach(d => { byDay[d.id] = d.data(); });
      const inqByDay = {};
      inquiries.forEach(q => { const k = kstDate(new Date(q.createdAt)); inqByDay[k] = (inqByDay[k] || 0) + 1; });
      const daily = dayList(from, to).map(date => ({ date, views: (byDay[date] && byDay[date].views) || 0, visitors: (byDay[date] && byDay[date].visitors) || 0, inquiries: inqByDay[date] || 0 }));
      const pages = {};
      pvSnap.forEach(d => { const v = d.data(); pages[v.page] = (pages[v.page] || 0) + (v.n || 0); });
      admData = { generatedAt: new Date().toISOString(), from, to, today, daily, pages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 10), inquiries, total: totalSnap.data().count };
      admRender(admData);
      msg.hidden = true;
      admShow(true);
    } catch (err) {
      admShow(false);
      msg.hidden = false;
      msg.textContent = '데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' + (err && err.code ? ' (' + err.code + ')' : '');
    }
  }

  // 막대 그래프 (한 가지 값, 마우스를 올리면 날짜 · 값)
  function admBars(rows, key, label, cls) {
    let bars = rows.map(r => ({ label: mmdd(r.date), tip: mmdd(r.date), v: r[key] }));
    if (rows.length > 62) {
      bars = [];
      for (let i = 0; i < rows.length; i += 7) {
        const chunk = rows.slice(i, i + 7);
        bars.push({ label: mmdd(chunk[0].date), tip: mmdd(chunk[0].date) + '–' + mmdd(chunk[chunk.length - 1].date), v: chunk.reduce((s, r) => s + r[key], 0) });
      }
    }
    const n = bars.length;
    const max = Math.max(1, ...bars.map(b => b.v));
    const total = bars.reduce((s, b) => s + b.v, 0);
    const step = Math.max(1, Math.ceil(n / 6));
    const cols = `grid-template-columns:repeat(${n},minmax(0,1fr))`;
    return `<div class="adm-bars ${cls}" style="${cols}" role="img" aria-label="${label} 기간 합계 ${num(total)}">${bars.map(b => `<span style="height:${(b.v / max * 100).toFixed(1)}%" title="${b.tip} · ${num(b.v)}"></span>`).join('')}</div>
      <div class="adm-x" style="${cols}" aria-hidden="true">${bars.map((b, i) => `<span>${i % step === 0 || i === n - 1 ? b.label : ''}</span>`).join('')}</div>
      <p class="adm-sum">합계 <b>${num(total)}</b> · 최고 ${num(bars.some(b => b.v) ? max : 0)}${rows.length > 62 ? ' · 주 단위' : ''}</p>`;
  }

  function admRender(d) {
    const sum = (rows, k) => rows.reduce((s, r) => s + r[k], 0);
    const days = d.daily.length;
    const todayRow = d.daily.find(r => r.date === d.today);
    const kpi = [
      [sum(d.daily, 'visitors'), '방문자'],
      [sum(d.daily, 'views'), '페이지뷰'],
      [sum(d.daily, 'inquiries'), '문의'],
      [Math.round(sum(d.daily, 'visitors') / Math.max(1, days) * 10) / 10, '하루 평균 방문자'],
      [todayRow ? todayRow.visitors : 0, '오늘 방문자'],
      [d.total, '전체 문의 (누적)']
    ];
    $('#adm-kpi').innerHTML = kpi.map(([v, l]) => `<li><b>${num(v)}</b><span>${l}</span></li>`).join('');
    $('#adm-chart-v').innerHTML = admBars(d.daily, 'visitors', '방문자', '');
    $('#adm-chart-i').innerHTML = admBars(d.daily, 'inquiries', '문의', 'inq');
    $('#adm-period').textContent = (d.from === d.to ? dotDate(d.from) : dotDate(d.from) + ' – ' + dotDate(d.to)) + ' · ' + num(days) + '일';
    $('#adm-from').value = d.from;
    $('#adm-to').value = d.to;
    $('#adm-from').max = $('#adm-to').max = d.today;
    $$('.adm-chips [data-range]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.range === admRange.key)));
    const pmax = Math.max(1, ...d.pages.map(p => p[1]));
    $('#adm-pages').innerHTML = d.pages.length
      ? d.pages.map(([k, n]) => `<li><span>${esc(pageLabel(k))}</span><b>${num(n)}</b><i><em style="width:${(n / pmax * 100).toFixed(1)}%"></em></i></li>`).join('')
      : '<li class="adm-empty">이 기간에 집계된 방문이 없습니다.</li>';
    $('#adm-count').textContent = num(d.inquiries.length) + '건';
    $('#adm-rows').innerHTML = d.inquiries.length
      ? d.inquiries.map(q => `<tr><td class="t-date">${esc(kstTime(q.createdAt))}</td><td class="t-co">${esc(q.company)}</td><td>${esc(q.name)}</td><td><a href="tel:${esc(String(q.phone || '').replace(/[^0-9+]/g, ''))}">${esc(q.phone)}</a></td></tr>`).join('')
      : '<tr><td colspan="4" class="adm-empty">이 기간에 접수된 문의가 없습니다.</td></tr>';
    $('#adm-updated').textContent = '불러온 시각 ' + kstTime(d.generatedAt);
  }

  $('#adm-login').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.currentTarget;
    const msg = $('#adm-msg');
    const pw = $('#adm-pw');
    msg.hidden = false;
    if (PREVIEW) { msg.textContent = '미리보기 화면에서는 관리자 기능을 쓸 수 없습니다. 배포된 사이트에서 로그인해 주세요.'; return; }
    if (!pw.value) { msg.textContent = '비밀번호를 입력해 주세요.'; return; }
    const btn = form.querySelector('button');
    btn.disabled = true;
    msg.textContent = '확인 중입니다.';
    try {
      const { au, auth } = await fb();
      await au.setPersistence(auth, au.browserSessionPersistence);
      await au.signInWithEmailAndPassword(auth, ADMIN_EMAIL, pw.value);
      pw.value = '';
      msg.hidden = true;
      await admLoad();
    } catch (err) {
      const c = (err && err.code) || '';
      msg.textContent = c === 'auth/too-many-requests' ? '시도가 많아 잠시 막혔습니다. 잠시 후 다시 시도해 주세요.'
        : (c === 'auth/operation-not-allowed' || c === 'auth/configuration-not-found' || (err && err.message === 'firebase-not-configured')) ? '관리자 로그인이 아직 설정되지 않았습니다.'
        : /^auth\/(invalid-credential|wrong-password|user-not-found|invalid-login-credentials|invalid-email)$/.test(c) ? '비밀번호가 맞지 않습니다.'
        : '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.' + (c ? ' (' + c + ')' : '');
    } finally {
      btn.disabled = false;
    }
  });
  $('#adm-refresh').addEventListener('click', admLoad);
  $$('.adm-chips [data-range]').forEach(b => b.addEventListener('click', () => { admRange = { key: b.dataset.range, from: '', to: '' }; admLoad(); }));
  $('#adm-custom').addEventListener('submit', e => {
    e.preventDefault();
    const from = $('#adm-from').value, to = $('#adm-to').value;
    if (!from || !to) return;
    admRange = { key: 'custom', from: from <= to ? from : to, to: from <= to ? to : from };
    admLoad();
  });
  $('#adm-logout').addEventListener('click', () => { fb().then(({ au, auth }) => au.signOut(auth)).catch(() => {}); admData = null; admShow(false); $('#adm-pw').focus(); });
  $('#adm-csv').addEventListener('click', () => {
    if (!admData) return;
    const cell = v => { const s = String(v ?? ''); return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
    const rows = [['접수일시', '병원 · 내용', '이름', '연락처'], ...admData.inquiries.map(q => [kstTime(q.createdAt), q.company, q.name, q.phone])];
    const csv = '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = '상담문의_' + admData.from + '_' + admData.to + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  admEnter();
})();
