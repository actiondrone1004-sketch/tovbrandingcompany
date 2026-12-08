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
const TODAY = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/* ---------------- 서비스 다섯 가지 ---------------- */
const SERVICES = [
  { key: 'website', path: '/website/', name: '웹사이트 상위 노출', short: '웹사이트' },
  { key: 'place', path: '/place/', name: '플레이스 상위 노출', short: '플레이스' },
  { key: 'blog', path: '/blog/', name: '블로그 상위 노출', short: '블로그' },
  { key: 'homepage', path: '/homepage/', name: '원장님 브랜딩 홈페이지', short: '홈페이지' },
  { key: 'claim', path: '/claim/', name: '보험 청구 컨설팅', short: '보험 청구' }
];

/* ---------------- 자주 묻는 질문 (화면과 구조화 데이터가 같은 글을 쓴다) ---------------- */
const FAQ = {
  common: [
    ['비용은 어떻게 되나요?', '병원 · 진료과 · 검색어에 따라 다릅니다. 상담 때 안내합니다.'],
    ['순위를 보장하나요?', '보장하지 않습니다. 순위는 네이버가 정합니다. 맡은 검색어의 순위를 매일 확인해 그대로 보여 드립니다.'],
    ['어떤 병원이 맡길 수 있나요?', '치과 · 한의원 · 피부과 등 진료과는 가리지 않습니다. 웹사이트 상위 노출은 같은 검색어를 3곳까지만 맡습니다.'],
    ['의료광고 기준은 어떻게 지키나요?', '가짜 후기와 대가를 주고 쓰게 하는 체험단 글을 쓰지 않습니다. 치료 경험담, 치료 효과를 보장하는 표현, 다른 병원과 비교하는 표현도 쓰지 않습니다.'],
    ['상담은 어떻게 하나요?', `상담 신청을 남기시거나 ${TEL}로 전화 주세요. 병원 지역과 진료과만 알려 주시면 됩니다.`]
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

const CTA = `<section class="sec sec-dark cta" id="cta">
    <div class="wrap center">
      <h2>병원 지역과 진료과만<br>알려 주세요.</h2>
      <p class="lead">전화로 바로 상담합니다. 비용은 상담 때 안내합니다.</p>
      <div class="cta-row">
        <a class="btn btn-light" href="/contact/">상담 신청</a>
        <a class="more more-light" href="tel:${TEL.replace(/-/g, '')}">전화 ${TEL}</a>
      </div>
    </div>
  </section>`;

const svcMore = key => `<section class="sec svc-more" aria-labelledby="svc-more-h">
    <div class="wrap">
      <h2 class="h3 center" id="svc-more-h">함께 보면 좋은 서비스</h2>
      <ul class="svc-links">${SERVICES.filter(s => s.key !== key).map(s => `
        <li><a href="${s.path}"><b>${s.name}</b><span class="more" aria-hidden="true">자세히 보기</span></a></li>`).join('')}
      </ul>
    </div>
  </section>`;

/* ---------------- 바닥 출처 ---------------- */
const NOTES = {
  share: '인터넷트렌드, 2026년 상반기 검색엔진 점유율 (웹로그 표본 기준). 디지털데일리 2026.07.12 보도.',
  ctr: 'Backlinko(Semrush), “We Analyzed 4 Million Google Search Results”. 구글 자연 검색 기준이며, 네이버는 순위별 클릭률을 공개하지 않습니다.'
};
const CAPTURE_NOTE = '검색 화면은 2026.12.04 네이버 모바일 검색 캡처입니다. 병원 이름은 가렸고, 토브 파트너스 고객이 아닌 예시입니다. 웹사이트 영역의 금색 테두리는 설명을 위해 더했습니다.';
const PHOTO_NOTE = '사진 일부: Unsplash.';

/* ---------------- 구조화 데이터 ---------------- */
const ORG_ID = SITE + '/#org';
const ORG = {
  '@type': 'ProfessionalService', '@id': ORG_ID, name: '토브 파트너스', alternateName: 'TOV PARTNERS', url: SITE + '/',
  image: SITE + '/img/og.jpg', telephone: '+82-10-3440-0416',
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
const svc = k => SERVICES.find(s => s.key === k);
const PAGES = [
  { file: 'home.html', path: '/', key: 'home', title: '병원 상위 노출 마케팅 · 토브 파트너스',
    desc: '웹사이트 · 플레이스 · 블로그 상위 노출, 원장님 브랜딩 홈페이지, 보험 청구 컨설팅. 환자가 검색하는 자리에 원장님 병원이 보이게 합니다.',
    notes: ['share', 'ctr'], capture: true, photos: true, legacyHash: true,
    ld: [ORG, { '@type': 'WebSite', '@id': SITE + '/#site', name: '토브 파트너스', url: SITE + '/', inLanguage: 'ko-KR', publisher: { '@id': ORG_ID } }] },
  { file: 'website.html', path: '/website/', key: 'website', service: 'website', title: '병원 웹사이트 상위 노출 · 토브 파트너스',
    desc: '‘지역 + 진료과’ 검색의 웹사이트 영역에 원장님 병원 홈페이지가 보이게 합니다. 같은 검색어는 3곳까지만 맡고, 순위는 매일 확인해 그대로 보고합니다.',
    capture: true },
  { file: 'place.html', path: '/place/', key: 'place', service: 'place', title: '병원 플레이스 상위 노출 · 네이버 지도 · 토브 파트너스',
    desc: '네이버 지도에서 병원을 고르는 환자에게 원장님 병원 정보가 빠짐없이 보이게 정비합니다. 가짜 리뷰 · 대가성 리뷰 이벤트는 하지 않습니다.',
    photos: true },
  { file: 'blog.html', path: '/blog/', key: 'blog', service: 'blog', title: '병원 블로그 상위 노출 · 토브 파트너스',
    desc: '환자가 검색하는 증상 · 치료마다 원장님 블로그 글이 답이 되게 씁니다. 대가성 체험단 글은 쓰지 않습니다.',
    photos: true },
  { file: 'homepage.html', path: '/homepage/', key: 'homepage', service: 'homepage', title: '원장님 브랜딩 병원 홈페이지 제작 · 토브 파트너스',
    desc: '병원보다 원장님이 먼저 보이는 홈페이지. 원장님 소개와 진료 페이지를 검색에 나오는 구조로 만듭니다.',
    photos: true },
  { file: 'claim.html', path: '/claim/', key: 'claim', service: 'claim', title: '병원 보험 청구 컨설팅 · 토브 파트너스',
    desc: '청구 누락 · 바뀐 청구 기준 · 삭감 · 반송 건을 함께 봅니다. 진료하지 않은 항목은 청구하지 않습니다.',
    photos: true },
  { file: 'cases.html', path: '/cases/', key: 'cases', nav: 'cases', title: '사례 · 덴딜 · 액션드론 · KOK부동산학원 · 토브 파트너스',
    desc: '치과 3,500곳과 함께한 덴탈 플랫폼 덴딜, 5만 명을 가르친 드론 교육 액션드론, KOK부동산학원 홈페이지. 대표가 직접 만들고 키운 사업입니다.',
    ld: [crumbs('사례', '/cases/')] },
  { file: 'about.html', path: '/about/', key: 'about', nav: 'about', title: '대표 김상우 · 토브 파트너스',
    desc: '前 덴탈서비스 주식회사(덴딜) 대표 · 前 한국드론항공과학(액션드론) 대표. 치과 3,500곳과 함께해 온 대표가 직접 봅니다.',
    ld: [crumbs('대표', '/about/'), { '@type': 'Person', name: '김상우', jobTitle: '대표', worksFor: { '@id': ORG_ID }, image: SITE + '/img/founder.webp' }] },
  { file: 'faq.html', path: '/faq/', key: 'faq', nav: 'faq', title: '자주 묻는 질문 · 병원 상위 노출 · 토브 파트너스',
    desc: '비용, 순위 보장, 의료광고 기준, 서비스별 진행 방식. 병원 상위 노출 마케팅에 대해 자주 묻는 질문입니다.',
    ld: [crumbs('자주 묻는 질문', '/faq/'), faqLd(FAQ_GROUPS.flatMap(([k]) => FAQ[k]))] },
  { file: 'contact.html', path: '/contact/', key: 'contact', nav: 'contact', noCta: true, title: '상담 신청 · 토브 파트너스',
    desc: `병원 지역과 진료과만 알려 주세요. 전화로 바로 상담합니다. 비용은 상담 때 안내합니다. 전화 ${TEL}`,
    ld: [crumbs('상담 신청', '/contact/')] },
  { file: 'admin.html', path: '/admin/', key: 'admin', noCta: true, noindex: true, script: 'admin.js', title: '관리자 · 토브 파트너스', desc: '관리자 화면' },
  { file: '404.html', path: '/404.html', key: 'notfound', noCta: true, noindex: true, title: '페이지를 찾을 수 없습니다 · 토브 파트너스', desc: '주소가 바뀌었을 수 있습니다.' }
];
for (const p of PAGES) {
  if (!p.service) continue;
  const s = svc(p.service);
  p.nav = 'services';
  p.ld = [serviceLd(s), crumbs(s.name, s.path)];
}

/* ---------------- 예전 #주소 → 새 주소 (홈에서만, 계약 페이지의 '/#admin' 링크도 여기로 온다) ---------------- */
const LEGACY_HASH = `<script>(function(){var h=decodeURIComponent(location.hash.slice(1));if(!h)return;var m={search:'/website/',seo:'/website/','search-top':'/website/',work:'/cases/',press:'/cases/#dendeal',about:'/about/',contact:'/contact/',diagnosis:'/contact/',admin:'/admin/'};var t=m[h];if(!t&&h.indexOf('work-')===0)t='/cases/#'+h.slice(5);if(t){location.replace(t);return;}if(/^(home|home-what|home-plans|program|industries|dental-program|mfg-program|startup-program)$|^(expertise|services-)/.test(h))history.replaceState(null,'','/');})();</script>`;

/* ---------------- 머리 · 메뉴 · 바닥 ---------------- */
const NAV = [['services', '서비스', '/#services'], ['cases', '사례', '/cases/'], ['about', '대표', '/about/'], ['faq', '자주 묻는 질문', '/faq/']];
const cur = (on) => on ? ' aria-current="page"' : '';

function header(p) {
  const links = NAV.map(([k, label, href]) => `<a href="${href}"${cur(p.nav === k)}>${label}</a>`).join('\n      ');
  const mlinks = [...NAV.filter(([k]) => k !== 'services'), ['contact', '상담 신청', '/contact/']]
    .map(([k, label, href]) => `<li><a href="${href}"${cur(p.nav === k)}>${label}</a></li>`).join('');
  const msvc = SERVICES.map(s => `<li><a href="${s.path}"${cur(p.service === s.key)}>${s.name}</a></li>`).join('');
  return `<header class="gnav" id="gnav">
  <div class="gnav-in">
    <a class="brand" href="/">토브 파트너스</a>
    <nav class="gnav-links" aria-label="주 메뉴">
      ${links}
    </nav>
    <a class="btn btn-sm gnav-cta" href="/contact/"${cur(p.nav === 'contact')}>상담 신청</a>
    <button class="burger" type="button" aria-expanded="false" aria-controls="mnav" aria-label="메뉴 열기"><span></span><span></span></button>
  </div>
</header>
<div class="mnav" id="mnav" hidden>
  <nav aria-label="모바일 메뉴">
    <p class="mnav-h">서비스</p>
    <ul class="mnav-svc">${msvc}</ul>
    <ul class="mnav-main">${mlinks}</ul>
    <a class="mnav-tel" href="tel:${TEL.replace(/-/g, '')}">전화 상담 ${TEL}</a>
  </nav>
</div>`;
}

const subnav = p => !p.service ? '' : `<nav class="subnav" aria-label="서비스">
  <ul class="subnav-in">${SERVICES.map(s => `<li><a href="${s.path}"${cur(p.service === s.key)}>${s.short}</a></li>`).join('')}</ul>
</nav>`;

function footer(p) {
  const notes = (p.notes || []).map((k, i) => `<li id="fn${i + 1}">${NOTES[k]}</li>`).join('\n      ');
  const extra = [p.capture ? CAPTURE_NOTE : '', p.photos ? PHOTO_NOTE : ''].filter(Boolean).join(' ');
  return `<footer class="foot">
  <div class="wrap">
    ${notes ? `<ol class="notes">\n      ${notes}\n    </ol>` : ''}
    ${extra ? `<p class="note">${extra}</p>` : ''}
    <nav class="foot-nav" aria-label="사이트 지도">
      <div><h2>서비스</h2><ul>${SERVICES.map(s => `<li><a href="${s.path}">${s.name}</a></li>`).join('')}</ul></div>
      <div><h2>토브 파트너스</h2><ul><li><a href="/cases/">사례</a></li><li><a href="/about/">대표</a></li><li><a href="/faq/">자주 묻는 질문</a></li><li><a href="/contact/">상담 신청</a></li></ul></div>
      <div><h2>상담</h2><ul><li><a href="tel:${TEL.replace(/-/g, '')}">${TEL}</a></li><li>비용은 상담 때 안내합니다.</li></ul></div>
    </nav>
    <div class="foot-bot">
      <p>토브 파트너스 · 대표 김상우</p>
      <p>© 2026 토브 파트너스 · <a href="/admin/" rel="nofollow">관리자</a></p>
    </div>
  </div>
</footer>`;
}

function page(p, body) {
  const url = SITE + (p.path === '/404.html' ? '/' : p.path);
  const ld = p.ld ? `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': p.ld }).replace(/</g, '\\u003c')}</script>` : '';
  const ogTitle = p.title.replace(/ · 토브 파트너스$/, '');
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
<meta property="og:site_name" content="토브 파트너스">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="병원 상위 노출 · 검색하면, 보이는 병원. 토브 파트너스">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="stylesheet" href="/fonts/pretendard.css">
<link rel="stylesheet" href="/css/site.css">
${p.legacyHash ? LEGACY_HASH + '\n' : ''}<script>document.documentElement.classList.add('js')</script>${ld}
</head>
<body data-page="${p.key}">
<a class="skip" href="#main">본문 바로가기</a>
${header(p)}
${subnav(p)}
<main id="main">
${body.trim()}
${p.service ? '  ' + svcMore(p.service) : ''}
${p.noCta ? '' : '  ' + CTA}
</main>
${footer(p)}
<script src="/js/site.js" defer></script>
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
