// 배포용 사이트 만들기 (2026-12-09 리뉴얼: 병원 상위 노출 · 애플식, 페이지마다 진짜 주소)
// web/ (새 사이트 원본) → site/ (Firebase Hosting 에 올리는 폴더)
// 실행: node build-web.mjs   (firebase deploy 때 predeploy 로 자동 실행)
//
// - 페이지 본문은 web/pages/*.html, 머리 · 메뉴 · 바닥 · 자주 묻는 질문 · 구조화 데이터는 여기서 붙인다
// - Firebase 웹 앱 설정과 관리자 계정 주소는 원본에 다시 적지 않고, 예전 사이트 파일(brandlab/index.html)에서 읽어 넣는다
// - 계약 · 수신거부 · 스레드 페이지는 brandlab/ 의 것을 그대로 복사한다 (주소 그대로 유지)
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'web');
const legacy = join(root, 'brandlab');
const out = join(root, 'site');
const SITE = 'https://tovpartners.web.app';
const TEL = '010-3440-0416';
// 카카오톡 채널 '토브파트너' (2026-12-09 연동). 채널 이름 · 검색용 아이디가 바뀌어도 이 주소는 그대로다
const KAKAO = 'https://pf.kakao.com/_TFXxmX';
const KAKAO_CHAT = KAKAO + '/chat';   // 누르면 1:1 채팅 (휴대폰은 카카오톡 앱으로 넘어간다)
const TODAY = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/* ---------------- 서비스 다섯 가지 ----------------
   2026-12-09: 서비스마다 따로 있던 페이지를 /services/ 한 페이지로 합쳤다 (대표님 요청).
   path 는 그 페이지 안의 구간. 예전 주소(/website/ 등)는 firebase.json redirects 가 같은 구간으로 보낸다 */
const SERVICES = [
  { key: 'website', path: '/services/#website', name: '웹사이트 상위 노출' },
  { key: 'place', path: '/services/#place', name: '플레이스 상위 노출' },
  { key: 'blog', path: '/services/#blog', name: '블로그 상위 노출' },
  { key: 'homepage', path: '/services/#homepage', name: '원장님 브랜딩 홈페이지' },
  { key: 'claim', path: '/services/#claim', name: '보험 청구 컨설팅' }
];

/* ---------------- 자주 묻는 질문 (화면과 구조화 데이터가 같은 글을 쓴다) ---------------- */
const FAQ = {
  common: [
    ['비용은 어떻게 되나요?', '병원 · 진료과 · 검색어에 따라 다릅니다. 상담 때 안내합니다.'],
    ['순위를 보장하나요?', '보장하지 않습니다. 순위는 네이버가 정합니다. 맡은 검색어의 순위를 매일 확인해 그대로 보여 드립니다.'],
    ['어떤 병원이 맡길 수 있나요?', '치과 · 한의원 · 피부과 등 진료과는 가리지 않습니다. 웹사이트 상위 노출은 같은 검색어를 3곳까지만 맡습니다.'],
    ['의료광고 기준은 어떻게 지키나요?', '가짜 후기와 대가를 주고 쓰게 하는 체험단 글을 쓰지 않습니다. 치료 경험담, 치료 효과를 보장하는 표현, 다른 병원과 비교하는 표현도 쓰지 않습니다.'],
    ['상담은 어떻게 하나요?', `상담 신청을 남기시거나 카카오톡으로 메시지를 보내 주세요. ${TEL}으로 전화하셔도 됩니다. 병원 지역과 진료과만 알려 주시면 됩니다.`]
  ],
  website: [
    ['광고(파워링크)와 무엇이 다른가요?', '광고는 누를 때마다 광고비가 나가고 ‘광고’ 표시가 붙습니다. 웹사이트 상위 노출은 광고 표시가 없는 검색 결과에 원장님 병원 홈페이지가 보이게 하는 일입니다.'],
    ['왜 같은 검색어는 3곳까지만 맡나요?', '웹사이트 영역의 윗자리는 많지 않습니다. 맡은 병원끼리 같은 자리를 두고 다투지 않게 하려는 것입니다.'],
    ['홈페이지가 없어도 되나요?', '됩니다. 원장님 브랜딩 홈페이지를 함께 만들 수 있습니다. 지금 홈페이지가 있으면 그 홈페이지를 정비합니다.'],
    ['얼마나 걸리나요?', '검색어와 지금 홈페이지 상태에 따라 다릅니다. 상담 때 함께 보고 말씀드립니다.'],
    ['결과는 어떻게 알 수 있나요?', '맡은 검색어의 순위를 매일 확인해 그대로 보고드립니다.']
  ],
  place: [
    ['리뷰를 늘려 주나요?', '가짜 리뷰를 쓰거나, 리뷰를 쓰는 대가로 할인 · 선물을 주는 일은 하지 않습니다.'],
    ['플레이스 순위를 보장하나요?', '보장하지 않습니다. 플레이스 순위도 네이버가 정합니다.'],
    ['웹사이트 상위 노출과 함께 해야 하나요?', '따로 맡기셔도 됩니다. 다만 같은 검색 결과에 함께 나오는 자리라서, 함께 보면 좋습니다.']
  ],
  blog: [
    ['체험단 글도 쓰나요?', '쓰지 않습니다. 대가를 주고 쓰게 하는 체험단 · 후기 글은 의료법 문제가 생길 수 있습니다.'],
    ['한 달에 몇 편 쓰나요?', '진료과와 검색어에 따라 상담 때 정합니다.'],
    ['블로그 순위를 보장하나요?', '보장하지 않습니다. 글마다 검색 순위를 확인해 그대로 보고드립니다.']
  ],
  homepage: [
    ['지금 홈페이지가 있어도 되나요?', '됩니다. 고쳐 쓸지 새로 만들지 상담 때 함께 봅니다.'],
    ['만드는 데 얼마나 걸리나요?', '페이지 수에 따라 다릅니다. 상담 때 일정과 함께 안내합니다.'],
    ['홈페이지만 맡길 수 있나요?', '됩니다. 검색에 나올 준비는 처음부터 넣어 만듭니다.']
  ],
  claim: [
    ['어떤 병원이 맡길 수 있나요?', '건강보험 청구를 하는 병원 · 의원이면 상담할 수 있습니다.'],
    ['진료하지 않은 항목도 청구하나요?', '하지 않습니다. 진료한 항목 가운데 빠진 청구만 찾습니다.'],
    ['비용은 어떻게 되나요?', '병원 규모와 범위에 따라 다릅니다. 상담 때 안내합니다.']
  ]
};
FAQ.home = [FAQ.common[0], FAQ.common[1], FAQ.common[2], FAQ.common[3]];
// 서비스 페이지: 서비스마다 하나씩 (전체는 /faq/)
FAQ.services = [FAQ.website[0], FAQ.website[1], FAQ.place[0], FAQ.blog[0], FAQ.homepage[2], FAQ.claim[1]];
const FAQ_GROUPS = [['common', '공통'], ...SERVICES.map(s => [s.key, s.name])];

const faqHtml = list => `<div class="faq">${list.map(([q, a]) => `
      <details><summary>${q}</summary><p>${a}</p></details>`).join('')}
    </div>`;

/* ---------------- 같은 내용을 여러 페이지에서 쓰는 조각 ---------------- */
const RULES = `<ul class="rules">
      <li><h3>가짜 후기를 쓰지 않습니다.</h3><p>대가를 주고 쓰게 하는 후기 · 체험단 글도 쓰지 않습니다.</p></li>
      <li><h3>치료 효과를 약속하지 않습니다.</h3><p>치료 경험담, 효과를 보장하는 표현, 다른 병원과 비교하는 표현을 쓰지 않습니다.</p></li>
      <li><h3>순위를 보장하지 않습니다.</h3><p>순위는 네이버가 정합니다. 보장한다고 말하지 않습니다.</p></li>
      <li><h3>매일 확인해 그대로 보고합니다.</h3><p>맡은 검색어의 순위를 매일 확인하고, 좋든 나쁘든 그대로 보여 드립니다.</p></li>
    </ul>`;

// 카카오톡 상담 링크 (새 창). 말풍선 그림은 직접 그린 것 (카카오 버튼처럼 노란 바탕 · 검은 말풍선)
const KAKAO_ICON = '<svg class="i-kakao" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5c-5.25 0-9.5 3.36-9.5 7.5 0 2.67 1.77 5.02 4.43 6.35l-.9 3.3c-.08.3.26.54.52.36l3.93-2.6c.5.06 1 .09 1.52.09 5.25 0 9.5-3.36 9.5-7.5S17.25 3.5 12 3.5z"/></svg>';
const kakao = (cls, label, icon = true) =>
  `<a${cls ? ` class="${cls}"` : ''} href="${KAKAO_CHAT}" target="_blank" rel="noopener">${icon ? KAKAO_ICON : ''}<span>${label}</span><span class="sr"> (새 창)</span></a>`;

const CTA = `<section class="sec sec-dark cta" id="cta">
    <div class="wrap center">
      <h2>병원 지역과 진료과만<br>알려 주세요.</h2>
      <p class="lead">카카오톡이나 전화로 바로 상담합니다. <span class="nw">비용은 상담 때 안내합니다.</span></p>
      <div class="cta-row">
        ${kakao('btn btn-kakao', '카카오톡 상담')}
        <a class="btn btn-light" href="/contact/">상담 신청</a>
        <a class="more more-light" href="tel:${TEL.replace(/-/g, '')}">전화 ${TEL}</a>
      </div>
    </div>
  </section>`;

/* ---------------- 바닥 출처 ---------------- */
const NOTES = {
  share: '인터넷트렌드, 2026년 상반기 검색엔진 점유율 (웹로그 표본 기준). 디지털데일리 2026.07.12 보도.',
  ctr: 'Backlinko(Semrush), “We Analyzed 4 Million Google Search Results”. 구글 자연 검색 기준이며, 네이버는 순위별 클릭률을 공개하지 않습니다.'
};
const CAPTURE_NOTE = '검색 화면은 2026.12.04 네이버 모바일 검색 캡처입니다. 병원 이름은 가렸고, 토브파트너 고객이 아닌 예시입니다. 웹사이트 영역의 금색 테두리는 설명을 위해 더했습니다.';
const PHOTO_NOTE = '사진 일부: Unsplash.';

/* ---------------- 구조화 데이터 ---------------- */
const ORG_ID = SITE + '/#org';
const ORG = {
  '@type': 'ProfessionalService', '@id': ORG_ID, name: '토브파트너', alternateName: 'TOV PARTNER', url: SITE + '/',
  image: SITE + '/img/og.jpg', telephone: '+82-10-3440-0416', sameAs: [KAKAO],
  description: '병원 상위 노출 마케팅. 웹사이트 · 플레이스 · 블로그 상위 노출, 원장님 브랜딩 홈페이지, 보험 청구 컨설팅.',
  founder: { '@type': 'Person', name: '김상우' }, areaServed: { '@type': 'Country', name: 'KR' },
  knowsAbout: ['병원 마케팅', '네이버 웹사이트 상위 노출', '네이버 플레이스', '블로그 마케팅', '병원 홈페이지 제작', '보험 청구']
};
const crumbs = (name, path) => ({ '@type': 'BreadcrumbList', itemListElement: [
  { '@type': 'ListItem', position: 1, name: '홈', item: SITE + '/' },
  { '@type': 'ListItem', position: 2, name, item: SITE + path }
] });
const serviceLd = s => ({ '@type': 'Service', name: s.name, serviceType: s.name, url: SITE + s.path, provider: { '@id': ORG_ID },
  areaServed: { '@type': 'Country', name: 'KR' }, audience: { '@type': 'Audience', audienceType: '병원 · 의원' } });
const faqLd = list => ({ '@type': 'FAQPage', mainEntity: list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

/* ---------------- 페이지 목록 ---------------- */
const PAGES = [
  { file: 'home.html', path: '/', key: 'home', title: '병원 상위 노출 마케팅 · 토브파트너',
    desc: '웹사이트 · 플레이스 · 블로그 상위 노출, 원장님 브랜딩 홈페이지, 보험 청구 컨설팅. 환자가 검색하는 자리에 원장님 병원이 보이게 합니다.',
    notes: ['share', 'ctr'], capture: true, photos: true, legacyHash: true, preload: '/img/ad-video-poster.webp',
    ld: [ORG, { '@type': 'WebSite', '@id': SITE + '/#site', name: '토브파트너', url: SITE + '/', inLanguage: 'ko-KR', publisher: { '@id': ORG_ID } }] },
  { file: 'services.html', path: '/services/', key: 'services', nav: 'services', title: '서비스 · 병원 상위 노출 · 홈페이지 · 보험 청구 · 토브파트너',
    desc: '웹사이트 · 플레이스 · 블로그 상위 노출, 원장님 브랜딩 홈페이지, 보험 청구 컨설팅. 다섯 가지 서비스의 하는 일과 지키는 기준입니다. 같은 검색어는 3곳까지만 맡습니다.',
    capture: true, photos: true,
    ld: [crumbs('서비스', '/services/'),
      { '@type': 'ItemList', name: '토브파트너 서비스', itemListElement: SERVICES.map((s, i) => ({ '@type': 'ListItem', position: i + 1, item: serviceLd(s) })) },
      faqLd(FAQ.services)] },
  { file: 'cases.html', path: '/cases/', key: 'cases', nav: 'cases', title: '사례 · 함께하는 병원 · 덴딜 · 액션드론 · KOK부동산학원 · 토브파트너',
    desc: '연결한의원 · 마곡베스트치과 · 미소웰치과 · 오비채한의원과 함께합니다. 치과 3,500곳과 함께한 덴탈 플랫폼 덴딜, 5만 명을 가르친 드론 교육 액션드론, KOK부동산학원 홈페이지는 대표가 직접 만들고 키운 사업입니다.',
    ld: [crumbs('사례', '/cases/')] },
  { file: 'about.html', path: '/about/', key: 'about', nav: 'about', title: '대표 김상우 · 토브파트너',
    desc: '前 덴탈서비스 주식회사(덴딜) 대표 · 前 한국드론항공과학(액션드론) 대표. 치과 3,500곳과 함께해 온 대표가 직접 봅니다.',
    ld: [crumbs('대표', '/about/'), { '@type': 'Person', name: '김상우', jobTitle: '대표', worksFor: { '@id': ORG_ID }, image: SITE + '/img/founder.webp' }] },
  { file: 'faq.html', path: '/faq/', key: 'faq', nav: 'faq', title: '자주 묻는 질문 · 병원 상위 노출 · 토브파트너',
    desc: '비용, 순위 보장, 의료광고 기준, 서비스별 진행 방식. 병원 상위 노출 마케팅에 대해 자주 묻는 질문입니다.',
    ld: [crumbs('자주 묻는 질문', '/faq/'), faqLd(FAQ_GROUPS.flatMap(([k]) => FAQ[k]))] },
  { file: 'contact.html', path: '/contact/', key: 'contact', nav: 'contact', noCta: true, title: '상담 신청 · 토브파트너',
    desc: `병원 지역과 진료과만 알려 주세요. 카카오톡이나 전화로 바로 상담합니다. 비용은 상담 때 안내합니다. 전화 ${TEL}`,
    ld: [crumbs('상담 신청', '/contact/')] },
  { file: 'admin.html', path: '/admin/', key: 'admin', noCta: true, noindex: true, script: 'admin.js', title: '관리자 · 토브파트너', desc: '관리자 화면' },
  { file: '404.html', path: '/404.html', key: 'notfound', noCta: true, noindex: true, title: '페이지를 찾을 수 없습니다 · 토브파트너', desc: '주소가 바뀌었을 수 있습니다.' }
];
/* ---------------- 예전 #주소 → 새 주소 (홈에서만, 계약 페이지의 '/#admin' 링크도 여기로 온다) ---------------- */
const LEGACY_HASH = `<script>(function(){var h=decodeURIComponent(location.hash.slice(1));if(!h)return;var m={search:'/services/#website',seo:'/services/#website','search-top':'/services/#website',work:'/cases/',press:'/cases/#dendeal',about:'/about/',contact:'/contact/',diagnosis:'/contact/',admin:'/admin/'};var t=m[h];if(!t&&h.indexOf('work-')===0)t='/cases/#'+h.slice(5);if(t){location.replace(t);return;}if(/^(home|home-what|home-plans|program|industries|dental-program|mfg-program|startup-program)$|^(expertise|services-)/.test(h))history.replaceState(null,'','/');})();</script>`;

/* ---------------- 머리 · 메뉴 · 바닥 ---------------- */
const NAV = [['services', '서비스', '/services/'], ['cases', '사례', '/cases/'], ['about', '대표', '/about/'], ['faq', '자주 묻는 질문', '/faq/']];
const cur = (on) => on ? ' aria-current="page"' : '';

function header(p) {
  const links = NAV.map(([k, label, href]) => `<a href="${href}"${cur(p.nav === k)}>${label}</a>`).join('\n      ');
  const mlinks = [...NAV, ['contact', '상담 신청', '/contact/']]
    .map(([k, label, href]) => `<li><a href="${href}"${cur(p.nav === k)}>${label}</a></li>`).join('');
  return `<header class="gnav" id="gnav">
  <div class="gnav-in">
    <a class="brand" href="/">토브파트너</a>
    <nav class="gnav-links" aria-label="주 메뉴">
      ${links}
    </nav>
    <a class="btn btn-sm gnav-cta" href="/contact/"${cur(p.nav === 'contact')}>상담 신청</a>
    <button class="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="메뉴 열기"><span></span><span></span></button>
  </div>
</header>
<div class="mnav" id="mnav" hidden>
  <nav aria-label="모바일 메뉴">
    <ul class="mnav-main">${mlinks}</ul>
    ${kakao('mnav-kakao', '카카오톡 상담')}
    <a class="mnav-tel" href="tel:${TEL.replace(/-/g, '')}">전화 상담 ${TEL}</a>
  </nav>
</div>`;
}

function footer(p) {
  const notes = (p.notes || []).map((k, i) => `<li id="fn${i + 1}">${NOTES[k]}</li>`).join('\n      ');
  const extra = [p.capture ? CAPTURE_NOTE : '', p.photos ? PHOTO_NOTE : ''].filter(Boolean).join(' ');
  return `<footer class="foot">
  <div class="wrap">
    ${notes ? `<ol class="notes">\n      ${notes}\n    </ol>` : ''}
    ${extra ? `<p class="note">${extra}</p>` : ''}
    <nav class="foot-nav" aria-label="사이트 지도">
      <div><h2>서비스</h2><ul>${SERVICES.map(s => `<li><a href="${s.path}">${s.name}</a></li>`).join('')}</ul></div>
      <div><h2>토브파트너</h2><ul><li><a href="/cases/">사례</a></li><li><a href="/about/">대표</a></li><li><a href="/faq/">자주 묻는 질문</a></li><li><a href="/contact/">상담 신청</a></li></ul></div>
      <div><h2>상담</h2><ul><li>${kakao('', '카카오톡 상담', false)}</li><li><a href="tel:${TEL.replace(/-/g, '')}">${TEL}</a></li><li>비용은 상담 때 안내합니다.</li></ul></div>
    </nav>
    <div class="foot-bot">
      <p>토브파트너 · 대표 김상우</p>
      <p>© 2026 토브파트너 · <a href="/admin/" rel="nofollow">관리자</a></p>
    </div>
  </div>
</footer>`;
}

function page(p, body) {
  const url = SITE + (p.path === '/404.html' ? '/' : p.path);
  const ld = p.ld ? `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': p.ld }).replace(/</g, '\\u003c')}</script>` : '';
  const ogTitle = p.title.replace(/ · 토브파트너$/, '');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
${p.noindex ? '<meta name="robots" content="noindex, nofollow">' : `<link rel="canonical" href="${url}">`}
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="토브파트너">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="병원 상위 노출 · 검색하면, 보이는 병원. 토브파트너">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/fonts/pretendard.css">
<link rel="stylesheet" href="/css/site.css">
${p.preload ? `<link rel="preload" as="image" href="${p.preload}" fetchpriority="high">\n` : ''}${p.legacyHash ? LEGACY_HASH + '\n' : ''}<script>document.documentElement.classList.add('js');if(location.hash)document.documentElement.classList.add('at-hash')</script>${ld}
</head>
<body data-page="${p.key}">
<a class="skip" href="#main">본문 바로가기</a>
${header(p)}
<main id="main">
${body.trim()}
${p.noCta ? '' : '  ' + CTA}
</main>
${footer(p)}
${p.key === 'admin' ? '' : kakao('kakao-fab', '카카오톡 상담') + '\n'}<script src="/js/site.js" defer></script>
${p.script ? `<script src="/js/${p.script}" defer></script>\n` : ''}</body>
</html>
`;
}

/* ---------------- 만들기 ---------------- */
// Firebase 웹 앱 설정 · 관리자 계정: 예전 사이트 파일에서 읽는다 (공개되는 웹 앱 식별 정보, 데이터 보호는 firestore.rules)
const legacyHtml = readFileSync(join(legacy, 'index.html'), 'utf8');
const fbConfig = (legacyHtml.match(/const FB_CONFIG = (\{[^;\n]*\});/) || [])[1];
const adminEmail = (legacyHtml.match(/const ADMIN_EMAIL = '([^']+)';/) || [])[1];
if (!fbConfig || !adminEmail) throw new Error('brandlab/index.html 에서 Firebase 설정을 찾지 못했습니다');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const sitemap = [];
for (const p of PAGES) {
  let body = readFileSync(join(src, 'pages', p.file), 'utf8');
  body = body.replace(/<!--faq:([a-z]+)-->/g, (_, k) => { if (!FAQ[k]) throw new Error('FAQ 없음: ' + k); return faqHtml(FAQ[k]); });
  body = body.replace(/<!--faq-groups-->/g, () => FAQ_GROUPS.map(([k, name]) => `<h2 class="faq-h" id="faq-${k}">${name}</h2>\n    ${faqHtml(FAQ[k])}`).join('\n    '));
  body = body.replace(/<!--rules-->/g, RULES);
  body = body.replace(/<!--kakao-->/g, () => kakao('btn btn-kakao contact-kakao', '카카오톡 상담'));
  const left = body.match(/<!--[a-z-]+(:[a-z]+)?-->/);
  if (left) throw new Error(`${p.file}: 바꾸지 못한 자리표시 ${left[0]}`);
  const html = page(p, body);
  const file = p.path === '/404.html' ? join(out, '404.html') : join(out, p.path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (!p.noindex) sitemap.push(SITE + p.path);
}

// 정적 파일: css · js · img · fonts
function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const a = join(from, name), b = join(to, name);
    if (statSync(a).isDirectory()) copyDir(a, b); else copyFileSync(a, b);
  }
}
for (const d of ['css', 'img', 'fonts']) copyDir(join(src, d), join(out, d));
mkdirSync(join(out, 'js'), { recursive: true });
const siteJs = readFileSync(join(src, 'js', 'site.js'), 'utf8');
if (!siteJs.includes('/*FB_CONFIG*/null')) throw new Error('site.js 에 설정 자리가 없습니다');
writeFileSync(join(out, 'js', 'site.js'), siteJs.replace('/*FB_CONFIG*/null', fbConfig));
const adminJs = readFileSync(join(src, 'js', 'admin.js'), 'utf8');
if (!adminJs.includes('__ADMIN_EMAIL__')) throw new Error('admin.js 에 관리자 계정 자리가 없습니다');
writeFileSync(join(out, 'js', 'admin.js'), adminJs.replace('__ADMIN_EMAIL__', adminEmail));

// 예전 그대로 두는 페이지: 온라인 계약 · 광고 메일 수신거부 · 스레드 홍보영상 (주소가 메일 · 계약 링크에 들어가 있다)
for (const f of ['contract.html', 'contract-admin.html', 'contract-doc.js', 'unsubscribe.html', 'threads.html']) {
  if (!existsSync(join(legacy, f))) throw new Error('예전 페이지가 없습니다: brandlab/' + f);
  copyFileSync(join(legacy, f), join(out, f));
}
// 스레드 페이지가 쓰는 파일 + 예전 공유 이미지 (이미 퍼진 링크가 깨지지 않게)
for (const f of ['tov-threads-og.jpg', 'biz-ad.mp4', 'biz-ad-poster.jpg', 'og-image.jpg']) copyFileSync(join(legacy, 'img', f), join(out, 'img', f));

// 파비콘 · 검색 로봇 · 사이트맵 (보안 · 캐시 헤더는 firebase.json)
writeFileSync(join(out, 'favicon.svg'),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1F3047"/><path d="M18 18h28v7H35.5v23h-7V25H18z" fill="#fff"/></svg>\n');
copyFileSync(join(src, 'img', 'apple-touch-icon.png'), join(out, 'apple-touch-icon.png'));
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /contract\n\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map(u => `  <url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);

console.log(`site/ 완료 · 페이지 ${PAGES.length}개 · 사이트맵 ${sitemap.length}개`);
