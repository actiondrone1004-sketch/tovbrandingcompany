// 토브 파트너스 사이트 공통 스크립트 (2026-12-09 리뉴얼)
// 메뉴 · 첫 화면 등장 (한 번만) · 진행 방식 고정 장면 · '3곳' 장면 · 상담 신청 저장 · 방문 집계
// 기기에서 '움직임 줄이기'를 켜면 모든 움직임 없이 마지막 모습만 보인다
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 미리보기(내 컴퓨터 · Firebase 미리보기 채널)에서는 신청 저장 · 방문 집계를 하지 않는다
  const host = location.hostname;
  const PREVIEW = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1)$/.test(host) || host.includes('--')
    || /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(host);

  /* ---------------- Firebase (설정값은 build-web.mjs 가 넣는다: 공개되는 웹 앱 식별 정보, 데이터 보호는 firestore.rules) ---------------- */
  const FB_CONFIG = /*FB_CONFIG*/null;
  const FB_SDK = 'https://www.gstatic.com/firebasejs/13.0.0/';
  let fbReady = null;
  function fb() {
    if (!FB_CONFIG) return Promise.reject(new Error('firebase-not-configured'));
    if (!fbReady) {
      fbReady = Promise.all(['firebase-app.js', 'firebase-firestore.js', 'firebase-auth.js'].map(f => import(FB_SDK + f)))
        .then(([appMod, fs, au]) => {
          const app = appMod.initializeApp(FB_CONFIG);
          return { fs, au, db: fs.getFirestore(app), auth: au.getAuth(app) };
        });
      fbReady.catch(() => { fbReady = null; });
    }
    return fbReady;
  }
  const kstDate = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  window.TOV = { fb, kstDate, PREVIEW };

  /* ---------------- 메뉴 ---------------- */
  const nav = $('#gnav');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const burger = $('.burger');
  const mnav = $('#mnav');
  const setMenu = open => {
    mnav.hidden = !open;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    document.documentElement.classList.toggle('menu-open', open);
  };
  burger.addEventListener('click', () => setMenu(mnav.hidden));
  mnav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !mnav.hidden) { setMenu(false); burger.focus(); } });
  matchMedia('(min-width: 735px)').addEventListener('change', e => { if (e.matches) setMenu(false); });

  /* ---------------- 첫 화면 등장 (한 번만) ---------------- */
  const fontsReady = document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))])
    : Promise.resolve();

  // 홈: 휴대폰이 올라오고 검색창에 '서초치과'가 입력된다 (다른 페이지 첫 화면은 CSS만으로 올라온다)
  const hero = $('.hero');
  // 한글 입력 순서 그대로 (자판에서 칠 때 보이는 글자)
  const seq = ['ㅅ', '서', '섳', '서초', '서촟', '서초치', '서초칙', '서초치고', '서초치과'];
  fontsReady.then(() => {
    if (!hero) return;
    if (reduce) { hero.classList.add('is-in'); return; }
    hero.classList.add('anim');
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('is-in')));
    const out = $('.type-text', hero);
    let i = 0;
    const step = () => {
      out.textContent = seq[i++];
      if (i < seq.length) { setTimeout(step, 120); return; }
      setTimeout(() => {
        hero.classList.add('typed');                      // 덮개를 걷어 실제 캡처가 보이게
        setTimeout(() => hero.classList.remove('anim'), 700);
      }, 420);
    };
    setTimeout(step, 1150);                               // 휴대폰이 거의 다 올라온 뒤
  });

  /* ---------------- 진행 방식: 화면 가운데를 지나는 단계에 맞춰 오른쪽 그림이 바뀐다 ---------------- */
  const pin = $('.stage');
  if (pin) {
    const steps = $$('.stage-step', pin);
    const views = $$('.pv', pin);
    // 휴대폰 화면에서는 단계마다 그림을 바로 아래에 둔다 (같은 그림을 복사)
    steps.forEach((li, k) => {
      const slot = $('.stage-slot', li);
      if (slot && views[k]) { const c = views[k].cloneNode(true); c.classList.add('on'); slot.appendChild(c); }
    });
    const set = k => {
      steps.forEach((s, j) => s.classList.toggle('on', j === k));
      views.forEach((v, j) => v.classList.toggle('on', j === k));
    };
    set(0);
    pin.classList.add('live');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) set(steps.indexOf(e.target)); }),
        { rootMargin: '-50% 0px -50% 0px' });
      steps.forEach(s => io.observe(s));
    }
  }

  /* ---------------- '3곳' 큰 글자: 화면에 들어오면 한 번 ---------------- */
  const big3 = $('.big3');
  if (big3 && !reduce && 'IntersectionObserver' in window) {
    big3.classList.add('anim');
    const io = new IntersectionObserver(es => {
      if (es[0].isIntersecting) { big3.classList.add('is-in'); io.disconnect(); }
    }, { threshold: .35 });
    io.observe(big3);
  }

  /* ---------------- 상담 신청 ---------------- */
  const form = $('#cform');
  if (form) {
    const val = id => $('#' + id).value.trim();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const msg = $('#cmsg');
      const show = (text, err) => { msg.hidden = false; msg.textContent = text; msg.classList.toggle('err', !!err); };
      const missing = [['c-region', '지역'], ['c-dept', '진료과'], ['c-name', '성함'], ['c-phone', '연락처']].filter(([id]) => !val(id)).map(([, l]) => l);
      if (missing.length) { show('필수 항목을 입력해 주세요: ' + missing.join(', '), true); return; }
      const phone = val('c-phone');
      if (!/^[0-9+() .-]{9,30}$/.test(phone) || phone.replace(/\D/g, '').length < 9) { show('연락처는 숫자와 - 로 적어 주세요.', true); return; }
      if (!$('#c-agree').checked) { show('개인정보 수집 · 이용에 동의해 주세요.', true); return; }
      if (PREVIEW) { show('미리보기 화면에서는 신청 내용이 전송되지 않습니다.'); return; }

      const done = '상담 신청이 접수되었습니다. 확인 후 전화드리겠습니다.';
      if (val('c-bot')) { form.reset(); show(done); return; }   // 스팸 방지 칸이 채워지면 저장하지 않는다
      const btn = $('button[type="submit"]', form);
      btn.disabled = true;
      show('보내는 중입니다.');
      // 규칙이 받는 칸은 company · name · phone · agree · createdAt 뿐: 병원 · 지역 · 진료과 · 서비스는 company 한 칸에
      const company = [val('c-hospital'), val('c-region'), val('c-dept'), val('c-service')].filter(Boolean).join(' · ').slice(0, 100);
      try {
        const { fs, db } = await fb();
        await fs.addDoc(fs.collection(db, 'inquiries'), {
          company,
          name: val('c-name').slice(0, 50),
          phone: phone.slice(0, 30),
          agree: true,
          createdAt: fs.serverTimestamp()
        });
        form.reset();
        show(done);
      } catch (err) {
        show('보내지 못했습니다. 잠시 후 다시 시도하시거나 010-3440-0416으로 전화 주세요.', true);
      } finally {
        btn.disabled = false;
      }
    });
  }

  /* ---------------- 방문 집계 (배포된 사이트에서만, 관리자 화면 제외, 화면이 다 뜬 뒤) ---------------- */
  const key = document.body.dataset.page;
  if (key && key !== 'admin' && !PREVIEW && FB_CONFIG && /^[a-z0-9-]{1,60}$/.test(key)) {
    const run = () => {
      let isNew = false;
      try {
        const today = kstDate();
        if (localStorage.getItem('tov-visit') !== today) { localStorage.setItem('tov-visit', today); isNew = true; }
      } catch (err) { /* 저장할 수 없는 브라우저는 방문자 수에서 빠진다 */ }
      const date = kstDate();
      fb().then(({ fs, db }) => Promise.all([
        fs.setDoc(fs.doc(db, 'daily', date), { date, views: fs.increment(1), visitors: fs.increment(isNew ? 1 : 0) }, { merge: true }),
        fs.setDoc(fs.doc(db, 'pageviews', date + '_' + key), { date, page: key, n: fs.increment(1) }, { merge: true })
      ])).catch(() => { /* 집계 실패는 무시 */ });
    };
    const later = () => ('requestIdleCallback' in window) ? requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 1500);
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
  }
})();
