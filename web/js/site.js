// 토브 파트너스 사이트 공통 스크립트 (2026-12-09 리뉴얼)
// 메뉴 · 카카오톡 떠 있는 버튼 · 첫 화면 등장 (한 번만) · 홈 광고 영상 · 진행 방식 고정 장면 · '3곳' 장면 · 사진 크게 보기 · 상담 신청 저장 · 방문 집계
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

  /* ---------------- 카카오톡 떠 있는 버튼: 끝 상담 구간 · 바닥(둘 다 카카오톡 링크가 있다)이 보이면 숨긴다 ---------------- */
  const fab = $('.kakao-fab');
  const fabZones = [$('#cta'), $('.foot')].filter(Boolean);
  if (fab && fabZones.length && 'IntersectionObserver' in window) {
    const seen = new Set();
    const io = new IntersectionObserver(es => {
      es.forEach(e => { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); });
      fab.classList.toggle('is-off', seen.size > 0);
    });
    fabZones.forEach(z => io.observe(z));
  }

  /* ---------------- 첫 화면 등장 (한 번만) ---------------- */
  const fontsReady = document.fonts && document.fonts.ready
    ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))])
    : Promise.resolve();

  // #자리로 들어온 페이지 (옛 주소 /blog/ → /services/#blog 등): 브라우저가 바로 그 자리로 옮긴 뒤에도
  // 글꼴 조각이 차례로 뜨며 위쪽 글 높이가 바뀌므로, 페이지 높이가 바뀔 때마다 그 자리를 다시 맞춘다.
  // 다 불러오고 1.5초 뒤 그만 맞추고 부드럽게 굴리기를 되살린다.
  // 사용자가 직접 움직였거나, 새로고침 · 뒤로 가기로 브라우저가 전 위치를 되살린 경우는 건드리지 않는다.
  if (document.documentElement.classList.contains('at-hash')) {
    const navType = (performance.getEntriesByType && (performance.getEntriesByType('navigation')[0] || {}).type) || 'navigate';
    let target = null;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { /* 잘못된 # */ }
    let moved = !target || navType === 'reload' || navType === 'back_forward';
    const stop = () => { moved = true; };
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => addEventListener(t, stop, { once: true, passive: true }));
    const align = () => { if (!moved) target.scrollIntoView(); };
    const ro = 'ResizeObserver' in window ? new ResizeObserver(align) : null;
    if (ro) ro.observe(document.body);
    fontsReady.then(align);
    const done = () => setTimeout(() => {
      if (ro) ro.disconnect();
      document.documentElement.classList.remove('at-hash');
    }, 1500);
    if (document.readyState === 'complete') done(); else addEventListener('load', done, { once: true });
  }

  // 홈: 글이 올라오고 광고 영상 휴대폰이 아래에서 올라온다 (다른 페이지 첫 화면은 CSS만으로 올라온다)
  const hero = $('.hero');
  fontsReady.then(() => {
    if (!hero) return;
    if (reduce) { hero.classList.add('is-in'); return; }
    requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add('is-in')));
  });

  /* ---------------- 홈 광고 영상: 소리 없이 자동 재생, 화면 밖이면 멈춤, 일시정지 · 소리 버튼 ---------------- */
  // '움직임 줄이기'나 데이터 절약을 켠 기기에서는 저절로 틀지 않는다 (재생 버튼으로 튼다)
  const film = $('.film');
  if (film) {
    const ctrl = $('.film-ctrl');
    const playBtn = $('[data-film="play"]', ctrl), soundBtn = $('[data-film="sound"]', ctrl);
    film.removeAttribute('controls');                     // 스크립트가 없으면 기본 재생 막대를 쓴다
    ctrl.hidden = false;
    let held = reduce || !!(navigator.connection && navigator.connection.saveData);   // 사용자가 멈춤 (또는 저절로 틀지 않음)
    let seen = false;
    const sync = () => {
      const paused = film.paused;
      playBtn.dataset.state = paused ? 'paused' : 'playing';
      $('span', playBtn).textContent = paused ? '재생' : '일시정지';
      playBtn.setAttribute('aria-label', paused ? '광고 영상 재생' : '광고 영상 일시정지');
      soundBtn.setAttribute('aria-pressed', String(!film.muted));
      $('span', soundBtn).textContent = film.muted ? '소리 켜기' : '소리 끄기';
    };
    const play = () => { const p = film.play(); if (p && p.catch) p.catch(sync); };
    playBtn.addEventListener('click', () => {
      if (film.paused) { held = false; play(); } else { held = true; film.pause(); }
    });
    soundBtn.addEventListener('click', () => {
      film.muted = !film.muted;
      if (!film.muted && film.paused) { held = false; play(); }
    });
    ['play', 'pause', 'volumechange'].forEach(t => film.addEventListener(t, sync));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => {
        seen = es[0].isIntersecting;
        if (seen && !held) play(); else if (!seen && !film.paused) film.pause();
      }, { threshold: .3 }).observe(film);
    } else if (!held) play();
    sync();
  }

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

  /* ---------------- 사진 모음: 누르면 크게 본다 (←/→ · 옆으로 밀기로 넘기고, Esc · 바깥을 누르면 닫힘) ---------------- */
  const galBtns = $$('[data-gallery] .gal-btn');
  if (galBtns.length && typeof HTMLDialogElement !== 'function') {
    galBtns.forEach(b => b.addEventListener('click', () => { location.href = b.dataset.full; }));
  } else if (galBtns.length) {
    const ico = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
    const lb = document.createElement('dialog');
    lb.className = 'lb';
    lb.setAttribute('aria-label', '사진 크게 보기');
    lb.innerHTML = '<div class="lb-in"><img class="lb-img" alt=""><p class="lb-cap"><span></span><small></small></p></div>'
      + '<button class="lb-x" type="button" aria-label="닫기">' + ico('M6 6l12 12M18 6L6 18') + '</button>'
      + '<button class="lb-prev" type="button" aria-label="이전 사진">' + ico('M15 5l-7 7 7 7') + '</button>'
      + '<button class="lb-next" type="button" aria-label="다음 사진">' + ico('M9 5l7 7-7 7') + '</button>';
    document.body.appendChild(lb);
    const img = $('.lb-img', lb), cap = $('.lb-cap span', lb), num = $('.lb-cap small', lb);
    const loaded = () => img.classList.remove('is-loading');
    img.addEventListener('load', loaded);
    img.addEventListener('error', loaded);
    // 사진 모음마다 따로 넘긴다 (협약서는 문서마다 따로, 함께 찍은 사진 따로)
    let list = galBtns, cur = 0, opener = null;
    const show = i => {
      cur = (i + list.length) % list.length;
      const b = list[cur];
      const url = new URL(b.dataset.full, location.href).href;
      if (img.src !== url) {
        img.classList.add('is-loading');
        img.src = url;
        if (img.complete) loaded();
      }
      img.alt = b.dataset.cap + ' 사진';
      cap.textContent = b.dataset.cap;
      num.textContent = (cur + 1) + ' / ' + list.length;
      new Image().src = list[(cur + 1) % list.length].dataset.full;   // 다음 사진을 미리 받아 둔다
    };
    galBtns.forEach(b => b.addEventListener('click', () => {
      opener = b;
      list = $$('.gal-btn', b.closest('[data-gallery]'));
      show(list.indexOf(b));
      document.documentElement.classList.add('lb-open');
      lb.showModal();
    }));
    $('.lb-x', lb).addEventListener('click', () => lb.close());
    $('.lb-prev', lb).addEventListener('click', () => show(cur - 1));
    $('.lb-next', lb).addEventListener('click', () => show(cur + 1));
    lb.addEventListener('click', e => { if (e.target === lb || e.target.classList.contains('lb-in')) lb.close(); });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
    });
    lb.addEventListener('close', () => {
      document.documentElement.classList.remove('lb-open');
      if (opener) opener.focus();
    });
    let x0 = null, y0 = 0;
    lb.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(cur + (dx < 0 ? 1 : -1));
    }, { passive: true });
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
