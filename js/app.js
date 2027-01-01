/* ==========================================================================
   NIGHT ORBIT · app.js  — 화면 코드 (인물 데이터는 data/personas.js)
   구성: 유틸 → 이미지 배치 → 지도 → 상세 → 전환(모프) → 미디어 → 오디오 → 라우터
   ========================================================================== */
(() => {
'use strict';

const SITE = window.SITE || {};
const P = (window.PERSONAS || []).filter(Boolean);
const N = P.length;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0');
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const html = document.documentElement;
const body = document.body;
const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduce = mqReduce.matches;
const syncReduce = () => { reduce = mqReduce.matches; body.classList.toggle('reduce', reduce); };
syncReduce(); mqReduce.addEventListener && mqReduce.addEventListener('change', syncReduce);

const MORPH_MS = 550;
const SWAP_MS = 340;

if (!N) { document.body.innerHTML = '<p style="padding:40px;color:#FAF8F2">data/personas.js 에 인물이 없습니다.</p>'; return; }

/* ---------- 상태 ---------- */
const S = {
  view: 'map',          // map | detail | media
  active: 0,            // 지도에서 강조된 인물
  cur: 0,               // 상세·미디어의 인물
  mobile: false,
  W: 0, H: 0, u: 1,
  busy: false, pending: null,
  mediaSel: 0,
  detailScroll: 0,
  geom: [],             // 지도 원 위치 [{x,y}]
  k: 1,
  mPair: null, dPair: null
};

const els = {
  map: $('#map'), detail: $('#detail'), media: $('#media'),
  orbs: $('#orbs'), stars: $('#stars'),
  reveal: $('#d-reveal'), fill: $('#d-fill'), frame: $('#d-frame'), dimg: $('#d-img'), shade: $('#d-shade'),
  orbMain: $('#orbit-main'), orbPair: $('#orbit-pair'), orbFront: $('#orbit-pair-front'),
  bg: $('#bg'), glow: $('.g-pink'), scroll: $('#d-scroll')
};
els.detail.removeAttribute('hidden'); els.media.removeAttribute('hidden');

/* ---------- 사이트 문구 ---------- */
$$('[data-site]').forEach(n => { const v = SITE[n.dataset.site]; if (v != null) n.textContent = v; });
{ const g = $('#m-gallery'); if (g) { g.hidden = SITE.showGallery === false; if (SITE.galleryLabel) $('span', g).textContent = SITE.galleryLabel; if (SITE.galleryUrl) g.href = String(SITE.galleryUrl).replace(/^\/+/, ''); } }   // 지도 오른쪽 위 갤러리 버튼
$('.t-tag').textContent = (SITE.tagline || []).join('\n');
$('#count').textContent = `( ${pad(N)} )`;
document.title = `${SITE.brand || ''} · ${SITE.title1 || ''} ${SITE.title2 || ''}`.trim();

/* ==========================================================================
   이미지 배치: crop·focus·at·zoom → 컨테이너(W×H) 안의 위치
   ========================================================================== */
function geomOf(spec) { const c = spec.crop; return { cx: c ? c.x : 0, cy: c ? c.y : 0, cw: c ? c.w : spec.w, ch: c ? c.h : spec.h }; }
function aspectOf(spec) { const g = geomOf(spec); return g.cw / g.ch; }
function place(spec, W, H, o = {}) {
  const g = geomOf(spec);
  let k = Math.max(W / g.cw, H / g.ch) * (o.zoom || 1);
  if (o.maxK) k = Math.min(k, o.maxK);
  const dw = g.cw * k, dh = g.ch * k;
  const f = o.focus || spec.eye || { x: .5, y: .5 };
  const at = o.at || f;
  let left = at.x * W - f.x * dw, top = at.y * H - f.y * dh;
  if (dw >= W) { left = Math.max(W - dw, left); left = o.gapLeft ? Math.min(left, W * .34) : Math.min(0, left); }
  else left = clamp(left, 0, W - dw);
  if (dh >= H) top = clamp(top, H - dh, 0); else top = clamp(top, 0, H - dh);
  const eye = spec.eye || { x: .5, y: .4, gap: .15 };
  return {
    k, dw, dh, left, top,
    imgLeft: left - g.cx * k, imgTop: top - g.cy * k, imgW: spec.w * k, imgH: spec.h * k,
    eye: { x: left + eye.x * dw, y: top + eye.y * dh }, gap: eye.gap || .15
  };
}
function styleImg(img, pl, W, H, pct) {
  if (pct) {
    img.style.width = (pl.imgW / W * 100) + '%'; img.style.height = (pl.imgH / H * 100) + '%';
    img.style.left = (pl.imgLeft / W * 100) + '%'; img.style.top = (pl.imgTop / H * 100) + '%';
  } else {
    img.style.width = pl.imgW + 'px'; img.style.height = pl.imgH + 'px';
    img.style.left = pl.imgLeft + 'px'; img.style.top = pl.imgTop + 'px';
  }
}
function frame(spec, W, H, o) { // 퍼센트 기반 프레임(크기가 변해도 비율 유지)
  const fr = el('div', 'fr'); const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false;
  const pl = place(spec, W, H, o); styleImg(img, pl, W, H, true); img.src = spec.src; fr.appendChild(img);
  return { fr, pl };
}
const heroSpec = p => p.wide || p.portrait;
const orbSpec = p => p.portrait || p.wide;

/* ==========================================================================
   지도
   ========================================================================== */
const orbEls = [];
const orbPlace = [];

function buildOrbs() {
  P.forEach((p, i) => {
    const a = el('a', 'orb'); a.href = '#/' + p.id; a.dataset.i = i;
    a.setAttribute('aria-label', `${p.nameKo} — ${p.work || ''} 상세 보기`);
    a.style.setProperty('--fd', (7 + (i * 1.7) % 3).toFixed(1) + 's'); a.style.setProperty('--fl', (-i * 2.3) + 's');
    const par = el('span', 'orb-par'), flt = el('span', 'orb-float');
    const disc = el('span', 'orb-disc');
    const spec = orbSpec(p); const o = spec.orb || {};
    let zoom = o.zoom, at = o.at;
    if (!zoom || !at) {                              // 원 안 배치 자동: 두 눈 간격이 원 지름의 약 24%가 되도록
      const g = geomOf(spec), gapW = (spec.eye && spec.eye.gap) || .15, ar = g.cw / g.ch;
      zoom = zoom || clamp(.24 / gapW / Math.max(1, ar) * (spec.orbScale || 1), 1, 3.5);
      at = at || { x: .5, y: .45 };
    }
    const { fr, pl } = frame(spec, 1, 1, { zoom, at });
    orbPlace[i] = pl; disc.appendChild(fr);
    const ring = el('span', 'orb-ring');
    // 위쪽 원호를 따르는 영문명
    const R = 55.5, a1 = 198 * Math.PI / 180, a2 = 342 * Math.PI / 180;
    const pt = a => `${(R * Math.cos(a)).toFixed(2)} ${(R * Math.sin(a)).toFixed(2)}`;
    const arc = svgEl('svg', { class: 'orb-arc', viewBox: '-72.5 -72.5 145 145', 'aria-hidden': 'true' });
    const path = svgEl('path', { id: `arc-${i}`, d: `M ${pt(a1)} A ${R} ${R} 0 0 1 ${pt(a2)}`, fill: 'none' });
    const tx = svgEl('text'); const tp = svgEl('textPath', { href: `#arc-${i}`, startOffset: '50%', 'text-anchor': 'middle' });
    tp.textContent = p.orbLabel || p.nameEn; tx.appendChild(tp); arc.append(path, tx);
    const star = svgEl('svg', { class: 'orb-star sparkle', viewBox: '-1 -1 2 2', 'aria-hidden': 'true' });
    star.appendChild(svgEl('use', { href: '#sp' }));
    const nm = el('span', 'orb-name', `<span>${p.nameKo}</span><span class="arr" aria-hidden="true">↗</span>`);
    flt.append(disc, ring, arc, star, nm); par.appendChild(flt); a.appendChild(par);
    els.orbs.appendChild(a); orbEls.push(a);

    a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); goDetail(i, true); });
    let ht;
    a.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; clearTimeout(ht); ht = setTimeout(() => { if (S.view === 'map' && !S.busy && S.active !== i) setActive(i); }, 110); });
    a.addEventListener('pointerleave', () => clearTimeout(ht));
    a.addEventListener('focus', () => { if (S.view === 'map' && S.active !== i) setActive(i); });
  });
}

const STAR_SPOTS = [
  [.483, .152, 26, 0], [.514, .267, 14, 1.2], [.907, .137, 40, .4], [.796, .664, 14, 2.1], [.93, .706, 24, 1.6],
  [.777, .81, 26, .8], [.242, .718, 30, 2.6], [.366, .765, 26, 1.9], [.67, .42, 24, 3]
];
const STAR_SPOTS_M = [[.86, .14, 34, 0], [.9, .72, 26, .6], [.72, .82, 24, 1.8], [.09, .6, 18, 2.4], [.34, .86, 14, 1.4]];
function buildStars() {
  els.stars.innerHTML = '';
  (S.mobile ? STAR_SPOTS_M : STAR_SPOTS).forEach(([x, y, s, d], i) => {
    const n = svgEl('svg', { class: 'sp sparkle', viewBox: '-1 -1 2 2' }); n.appendChild(svgEl('use', { href: '#sp' }));
    n.style.cssText = `left:${x * 100}%;top:${y * 100}%;--s:calc(${s}*var(--u));--dl:${d}s;--t:${4 + (i % 3)}s`; els.stars.appendChild(n);
  });
}

function buildDots(nav, cb) {
  nav.innerHTML = '';
  P.forEach((p, i) => {
    const b = el('button', null, '<i></i>'); b.type = 'button'; b.setAttribute('aria-label', `${pad(i + 1)} ${p.nameKo}`);
    b.addEventListener('click', () => cb(i)); nav.appendChild(b);
  });
}
function markDots(nav, i) { $$('button', nav).forEach((b, j) => b.setAttribute('aria-current', j === i ? 'true' : 'false')); }

const MAP_SLOTS = [[.514, .548], [.804, .325], [.66, .82], [.935, .68], [.37, .17], [.17, .93]];   // 3명째부터는 자동 배치 (인물별 map:{x,y} 로 직접 지정 가능)
const MAP_SLOTS_3 = [[.56, .5], [.84, .32], [.35, .615]];            // 3명일 때는 위아래 여유가 좁아 가로로 펼쳐 둠 (원이 작아지지 않게)
const MAP_SLOTS_4 = [[.624, .66], [.86, .449], [.316, .614], [.545, .309]];   // 4명: 궤도선이 각 원을 지나도록 배치
const MAP_SLOTS_M4 = [[.692, .696], [.559, .419], [.224, .502], [.215, .69]];
const MAP_SLOTS_M3 = [[.3, .52], [.72, .39], [.62, .665]];
const MAP_SLOTS_M = [[.32, .608], [.726, .408], [.74, .74], [.2, .36], [.78, .1]];

function pairParamsMap() {
  const { W, H, u } = S;
  if (S.mobile) return { cx: W * .62, cy: H * .52, rx1: 330 * u, ry1: 78 * u, rx2: 330 * u, ry2: 82 * u, rot: 32 };
  return { cx: W * 754 / 1200, cy: H * 376 / 800, rx1: 539 * u, ry1: 146 * u, rx2: 539 * u, ry2: 150 * u, rot: 32 };
}
function setPair(g, q) {
  const [e1, e2] = g.children;
  [[e1, q.rx1, q.ry1], [e2, q.rx2, q.ry2]].forEach(([e, rx, ry]) => {
    e.setAttribute('cx', q.cx); e.setAttribute('cy', q.cy); e.setAttribute('rx', Math.max(1, rx)); e.setAttribute('ry', Math.max(1, ry));
    e.setAttribute('transform', `rotate(${q.rot} ${q.cx} ${q.cy})`);
  });
}
function drawOrbits() {
  const { W, H, u } = S; const g = els.orbMain; g.innerHTML = '';
  const c = S.mobile ? { x: W * .6, y: H * .53, rot: -60, s: u * 1.0, k: 1.0 } : { x: W * 754 / 1200, y: H * 376 / 800, rot: -21, s: u, k: 1 };
  const radii = S.mobile ? [[300, 120], [370, 160], [440, 200]] : [[460, 205], [516, 261], [572, 317]];
  radii.forEach(([rx, ry]) => {
    const e = svgEl('ellipse', { cx: c.x, cy: c.y, rx: rx * c.s, ry: ry * c.s, transform: `rotate(${c.rot} ${c.x} ${c.y})` }); g.appendChild(e);
  });
  [els.orbPair, els.orbFront].forEach(gp => { if (!gp.children.length) { gp.append(svgEl('ellipse'), svgEl('ellipse')); } });
  S.mPair = pairParamsMap();
  if (S.view === 'map' && !S.busy) { setPair(els.orbPair, S.mPair); }
}

function layoutMap() {
  const W = html.clientWidth, H = window.innerHeight; S.W = W; S.H = H;
  const mobile = W < 761 || (W < 1100 && W / H < .8);
  S.mobile = mobile; body.classList.toggle('mobile', mobile);
  if (S._sm !== mobile) { S._sm = mobile; buildStars(); }
  S.u = mobile ? Math.min(W / 390, H / 844) : Math.min(W / 1200, H / 800);
  html.style.setProperty('--H', H + 'px');
  const u = S.u;
  const slots = mobile ? (N === 3 ? MAP_SLOTS_M3 : N === 4 ? MAP_SLOTS_M4 : MAP_SLOTS_M) : (N === 3 ? MAP_SLOTS_3 : N === 4 ? MAP_SLOTS_4 : MAP_SLOTS);
  const dA = mobile ? Math.min(W * .5, 198 * u) : 308 * u, dI = mobile ? Math.min(W * .364, 142 * u) : 220 * u;
  const pos = P.map((p, i) => {
    if (p.map) return { x: p.map.x * W, y: p.map.y * H };
    if (slots[i]) return { x: slots[i][0] * W, y: slots[i][1] * H };
    const ang = (200 + (i - 2) * 58) * Math.PI / 180, c = mobile ? { x: W * .55, y: H * .5 } : { x: W * 754 / 1200, y: H * 376 / 800 };
    const rx = (mobile ? 330 : 516) * u, ry = (mobile ? 130 : 261) * u, t = -(mobile ? 60 : 21) * Math.PI / 180;
    const ex = rx * Math.cos(ang), ey = ry * Math.sin(ang);
    return { x: c.x + ex * Math.cos(t) - ey * Math.sin(t), y: c.y + ex * Math.sin(t) + ey * Math.cos(t) };
  });
  // 공간이 좁으면 원과 간격을 함께 줄임
  let k = 1;
  const ok = (kk, act) => {
    const rs = pos.map((_, i) => (i === act ? dA : dI) * kk / 2);
    const gap = 26 * u;
    for (let i = 0; i < pos.length; i++) {
      const arc = (!mobile && i === act) ? rs[i] * .2 : 0;
      if (pos[i].y - rs[i] - arc < (mobile ? 212 : 54) * u) return false;
      if (pos[i].y + rs[i] + 34 * u > H - (mobile ? 140 : 112) * u) return false;
      if (pos[i].x - rs[i] < 4 || pos[i].x + rs[i] > W - 4) return false;
      for (let j = i + 1; j < pos.length; j++) if (Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y) < rs[i] + rs[j] + gap) return false;
    }
    return true;
  };
  for (let n = 0; n < 40; n++) { let all = true; for (let a = 0; a < N; a++) if (!ok(k, a)) all = false; if (all) break; k *= .96; }
  S.k = k; S.geom = pos; S.dA = dA * k; S.dI = dI * k;
  orbEls.forEach((o, i) => { o.style.setProperty('--cx', pos[i].x + 'px'); o.style.setProperty('--cy', pos[i].y + 'px'); });
  applySizes();
  drawOrbits();
  placeGlow(true);
}
function applySizes() {
  orbEls.forEach((o, i) => { o.style.setProperty('--d', (i === S.active ? S.dA : S.dI) + 'px'); o.classList.toggle('is-active', i === S.active); });
}
function placeGlow(instant) {
  if (!S.geom.length) return;
  const a = S.geom[S.active]; let mx = 0, my = 0; S.geom.forEach(g => { mx += g.x; my += g.y; }); mx /= N; my /= N;
  const gx = lerp(mx, a.x, .3) + (S.mobile ? 0 : S.W * .01), gy = lerp(my, a.y, .3) - S.H * (S.mobile ? .03 : .085);
  const g = els.glow; if (instant) g.style.transition = 'none';
  g.style.setProperty('--gx', gx + 'px'); g.style.setProperty('--gy', gy + 'px');
  if (instant) { void g.offsetWidth; g.style.transition = ''; }
}
function fillCaption(i) {
  const p = P[i];
  $('.cap-num').textContent = pad(i + 1); $('.cw-name').textContent = p.nameKo; $('.cw-work').textContent = p.work || '';
  $('.cw-slash').style.display = p.work ? '' : 'none';
  $('#map .fs-num').textContent = pad(i + 1);
}
function setActive(i, instant) {
  i = (i + N) % N;
  const same = i === S.active;
  S.active = i;
  if (instant) body.classList.add('no-tr');
  applySizes(); placeGlow(!!instant); markDots($('#dots-map'), i);
  if (!same) {
    if (instant || reduce) fillCaption(i);
    else { els.map.classList.add('is-swap'); setTimeout(() => { fillCaption(i); els.map.classList.remove('is-swap'); }, 160); }
  } else fillCaption(i);
  if (instant) requestAnimationFrame(() => requestAnimationFrame(() => body.classList.remove('no-tr')));
}

/* ---------- 포인터 시차 ---------- */
let tx = 0, ty = 0, cx = 0, cy = 0, rafP = 0;
function parallaxLoop() {
  cx += (tx - cx) * .07; cy += (ty - cy) * .07;
  html.style.setProperty('--mx', cx.toFixed(4)); html.style.setProperty('--my', cy.toFixed(4));
  rafP = (Math.abs(tx - cx) > .001 || Math.abs(ty - cy) > .001) ? requestAnimationFrame(parallaxLoop) : 0;
}
window.addEventListener('pointermove', e => {
  if (reduce || e.pointerType === 'touch') return;
  tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2;
  if (!rafP) rafP = requestAnimationFrame(parallaxLoop);
}, { passive: true });

/* ==========================================================================
   상세
   ========================================================================== */
const D = {
  name: $('#d-name'), n1: $('#d-name .n1'), n2: $('#d-name .n2'),
  ko: $('.ko-name'), wv: $('.ko-wv'), role: $('.ko-role'), meta: $('.ko-meta'), work: $('.d-work'), day: $('.d-day'),
  intro: $('#d-intro'), more: $('#d-more'), tags: $('.d-tags'), pslot: $('#d-player-slot'), media: $('#d-media'),
  count: $('#d-count'), content: $('.d-content'), img: $('#d-img img')
};
let heroInfo = null;
let introOpen = false;

/* 디데이: ddayDate(YYYY-MM-DD) 기준, 한국 날짜로 계산. 지난 날이면 D+N, 앞으로면 D-N, 당일은 D-DAY. 색은 인물 광원색(theme.glow). */
function renderDay(p) {
  const d = D.day, m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(p.ddayDate || ''));
  if (!m) { d.hidden = true; return; }
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()).split('-').map(Number);
  const n = Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
  d.querySelector('.dd-n').textContent = n === 0 ? 'D-DAY' : (n > 0 ? 'D+' + n : 'D-' + (-n));
  d.querySelector('.dd-l').textContent = p.ddayLabel || '';
  const g = p.theme && /^#[0-9a-f]{3,8}$/i.test(p.theme.glow || '') ? p.theme.glow : '';
  d.style.setProperty('--dd', g || 'var(--lime)');
  d.hidden = false;
}

function renderDetail(i) {
  const p = P[i]; S.cur = i; introOpen = false;
  D.name.setAttribute('aria-label', p.nameEn);
  const words = String(p.nameEn || '').trim().split(/\s+/);
  D.name.classList.toggle('one', words.length === 1);
  D.n1.textContent = words[0] || ''; D.n2.textContent = words.slice(1).join(' ');
  D.ko.textContent = p.nameKo;
  D.wv.textContent = p.worldview || ''; D.role.textContent = p.role || '';
  D.meta.querySelector('i').style.display = (p.worldview && p.role) ? '' : 'none';
  if (p.work) {
    D.work.hidden = false;
    D.work.innerHTML = '';
    if (p.workUrl) { const a = el('a'); a.href = p.workUrl; a.target = '_blank'; a.rel = 'noopener'; a.textContent = p.work + ' ↗'; D.work.appendChild(a); }
    else D.work.textContent = p.work;
  } else D.work.hidden = true;
  renderDay(p);
  D.intro.textContent = p.intro || ''; D.intro.classList.add('clamp'); D.intro.style.maxHeight = '';
  D.more.hidden = true; D.more.textContent = '더 읽기';
  D.count.textContent = `${pad(i + 1)}  /  ${pad(N)}`;
  $('#detail .fs-num').textContent = pad(i + 1);
  markDots($('#dots-detail'), i);

  // 태그 / 플레이어
  D.pslot.innerHTML = '';
  D.tags.innerHTML = (p.tags || []).map(t => `<span>${t}</span>`).join('<i>·</i>');
  const hasTrack = !!(p.track && p.track.src);
  AUD.release(); if (hasTrack) AUD.attach(i);
  if (hasTrack) D.pslot.appendChild(AUD.makeUI(i));
  syncTagsSlot();

  // 폴라로이드
  buildPols(i);

  // 이미지
  const spec = S.mobile ? orbSpec(p) : heroSpec(p); D.img.src = spec.src; D.img.alt = '';
}
function syncTagsSlot() {
  const p = P[S.cur]; const tagsOn = (p.tags || []).length > 0;
  const showPlayer = D.pslot.querySelector('.player:not([hidden])');
  D.tags.classList.toggle('slot', tagsOn && !showPlayer);
  D.pslot.style.display = '';
  if (tagsOn && showPlayer) { D.tags.classList.remove('slot'); D.tags.style.display = 'none'; } else D.tags.style.display = '';
}

function buildPols(i) {
  const p = P[i]; const g = p.gallery || []; D.media.innerHTML = '';
  D.media.classList.remove('plain');
  if (!g.length) { D.media.hidden = true; return; }
  D.media.hidden = false;
  const panel = !p.wide;
  const single = g.length === 1;
  const labelTxt = single ? `${SITE.singlePhotoLabel || '대표 사진'} ( ${pad(1)} )` : `${SITE.mediaLabel || '미디어'} ( ${pad(g.length)} )`;
  const lab = el('button', 'pol-label', labelTxt); lab.type = 'button'; lab.addEventListener('click', () => openMedia(0));
  const pols = el('div', 'pols');
  const show = (single && panel) ? [] : g.slice(0, 2);
  show.forEach((it, k) => {
    const b = el('button', 'pol'); b.type = 'button'; b.setAttribute('aria-label', `${it.label || ''} ${pad(k + 1)} 크게 보기`);
    const t = it.thumb || { x: .5, y: .36 };
    const { fr } = frame(it, 1.5, 1, { focus: t, at: t });
    b.appendChild(fr); b.appendChild(el('cite', null, `${pad(k + 1)}   /   ${it.label || pad(g.length)}`));
    b.addEventListener('click', () => openMedia(k)); pols.appendChild(b);
  });
  if (show.length === 1) { pols.firstChild.style.cssText = 'left:calc(130*var(--u));bottom:0;transform:rotate(-5deg)'; }
  D.media.append(lab, pols);
  if (!show.length) D.media.classList.add('plain');
}

function fitName() {
  const { W, H, u } = S, mob = S.mobile;
  const base = mob ? clamp(88 * u, 56, 150) : clamp(150 * u, 64, 230);
  const maxW = mob ? W * .86 : W * .46;
  D.name.style.setProperty('--nfs', base + 'px');
  const meas = () => Math.max(D.n1.scrollWidth, D.name.classList.contains('one') ? 0 : D.n2.offsetLeft + D.n2.scrollWidth);
  let w = meas();
  if (w > maxW && w > 0) D.name.style.setProperty('--nfs', Math.floor(base * maxW / w) + 'px');
  // 한글명과 겹치지 않도록 이름 블록은 흐름 안에서 높이를 차지함
}

function layoutDetail() {
  const p = P[S.cur]; const { W, H, u } = S; const mob = S.mobile;
  const box = els.dimg, img = D.img; let pl, bx = 0, by = 0, bw = W, bh = H, mask = '';
  const sh = (p.detail && p.detail.shade != null) ? p.detail.shade : 1;
  els.reveal.style.setProperty('--sh', sh); els.shade.style.setProperty('--sh', sh);
  els.detail.style.setProperty('--ty', ((p.detail && p.detail.textShiftY) || 0) + 'vh');
  let spec;
  if (mob) {
    spec = orbSpec(p); const heroH = clamp(H * .545, 300, 640); bh = heroH; els.detail.style.setProperty('--heroH', heroH + 'px');
    const at = spec.mobileAt || { x: .5, y: .38 };
    pl = place(spec, bw, bh, { at, maxK: spec.maxUpscale || 4 });
    if (pl.dw < bw || pl.dh < bh) { /* 저해상도: 작게 두고 가장자리를 배경에 녹임 */ mask = 'linear-gradient(0deg,transparent,#000 24%)'; }
  } else if (p.wide) {
    spec = p.wide; pl = place(spec, W, H, { at: spec.at || { x: .62, y: .3 }, zoom: spec.zoom || 1, gapLeft: true });
    if (pl.left > 2) mask = `linear-gradient(90deg,transparent ${pl.left}px,#000 ${pl.left + W * .16}px)`;
  } else {
    spec = p.portrait; const maxUp = spec.maxUpscale || 4; const Wp = W * .5;
    const g = geomOf(spec); const k0 = Math.max(Wp / g.cw, H / g.ch); const k = Math.min(k0, maxUp);
    const dw = g.cw * k, dh = g.ch * k; bw = Math.min(Wp, dw); bh = Math.min(H, dh);
    bx = W - bw; by = dh >= H ? 0 : (H - dh) / 2;
    pl = place(spec, bw, bh, { focus: spec.eye, at: spec.panelAt || { x: .5, y: .42 }, maxK: k });
    const m = [`linear-gradient(90deg,transparent 0,#000 ${bx > 0 ? 26 : 0}%)`]; if (bh < H) m.push('linear-gradient(180deg,transparent 0,#000 14%,#000 86%,transparent 100%)');
    mask = m.join(','); box.dataset.maskMulti = m.length > 1 ? '1' : '';
  }
  Object.assign(box.style, { left: bx + 'px', top: by + 'px', width: bw + 'px', height: bh + 'px' });
  styleImg(img, pl, bw, bh, false);
  if (mask) {
    box.style.webkitMaskImage = box.style.maskImage = mask;
    const multi = mask.includes('),linear');
    box.style.webkitMaskComposite = multi ? 'source-in' : ''; box.style.maskComposite = multi ? 'intersect' : '';
  } else { box.style.webkitMaskImage = box.style.maskImage = 'none'; }
  const eye = { x: bx + pl.eye.x, y: by + pl.eye.y };
  const vis = { x0: Math.max(bx, bx + pl.left), y0: Math.max(by, by + pl.top), x1: Math.min(bx + bw, bx + pl.left + pl.dw), y1: Math.min(by + bh, by + pl.top + pl.dh) };
  heroInfo = { eye, dw: pl.dw, gap: pl.gap, vis, spec };

  fitName();
  // 모바일: 이름이 원화 하단에 걸치도록 여백 계산
  if (mob) {
    const nh = D.name.offsetHeight; const heroH = bh;
    els.detail.style.setProperty('--heroSpace', Math.max(160, heroH - nh * .92) + 'px');
    els.shade.style.height = heroH + 'px';
  } else { els.shade.style.height = ''; }
  // 소개 더 읽기
  requestAnimationFrame(() => {
    if (introOpen) return;
    D.intro.classList.add('clamp');
    D.more.hidden = !(D.intro.scrollHeight > D.intro.clientHeight + 2);
  });
  layoutDetailPair();
}
function layoutDetailPair() {
  const { W, H } = S;
  if (!els.detail.classList.contains('on') && !S.busy) { /* 측정은 visibility만 숨겨져 있어 항상 가능 */ }
  const r = D.name.getBoundingClientRect();
  const nr = { l: r.left, t: r.top, w: Math.max(r.width, 10), h: Math.max(r.height, 10) };
  // 한 줄/두 줄 이름 폭은 실제 글자 폭 기준
  const tw = Math.max(D.n1.scrollWidth, D.name.classList.contains('one') ? 0 : D.n2.offsetLeft + D.n2.scrollWidth);
  if (S.mobile) {
    S.dPair = { cx: nr.l + tw * .5, cy: nr.t + nr.h * .5, rx1: Math.max(tw * .78, W * .52), ry1: nr.h * .46 + 14, rx2: Math.max(tw * .78, W * .52), ry2: nr.h * .46 + 18, rot: -18 };
  } else {
    const rx = Math.max(tw * .88, W * .2);
    S.dPair = { cx: nr.l + tw * .46, cy: nr.t + nr.h * .5, rx1: rx, ry1: Math.max(tw * .33, H * .1), rx2: rx, ry2: Math.max(tw * .33, H * .1) + 5, rot: -19 };
  }
  if (!S.busy && S.view !== 'map') setPair(els.orbFront, S.dPair);
}

D.more.addEventListener('click', () => {
  introOpen = !introOpen;
  if (introOpen) {
    D.intro.classList.remove('clamp');
    if (!S.mobile) {
      const slot = D.pslot.getBoundingClientRect().top || S.H * .82; const top = D.intro.getBoundingClientRect().top;
      D.intro.style.maxHeight = Math.max(120, slot - top - 24) + 'px'; D.intro.style.overflowY = 'auto';
    }
    D.more.textContent = '접기';
  } else { D.intro.classList.add('clamp'); D.intro.style.maxHeight = ''; D.intro.style.overflowY = ''; D.more.textContent = '더 읽기'; }
});

/* ==========================================================================
   전환(모프): 원형 초상 ↔ 가로 화보
   ========================================================================== */
function tween(dur, cb, ease = easeIO) {
  return new Promise(res => {
    const t0 = performance.now();
    const f = () => { const t = clamp((performance.now() - t0) / dur, 0, 1); cb(ease(t), t); if (t < 1) requestAnimationFrame(f); else res(); };
    requestAnimationFrame(f);
  });
}
function orbMetrics(i) {
  const disc = orbEls[i].querySelector('.orb-disc'); const r = disc.getBoundingClientRect();
  const pl = orbPlace[i]; const size = r.width; const spec = orbSpec(P[i]);
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2, eye: { x: r.left + pl.eye.x * size, y: r.top + pl.eye.y * size }, dw: pl.dw * size, gap: pl.gap, spec };
}
function buildMorph(i) {
  const o = orbMetrics(i), h = heroInfo, { W, H } = S;
  const R = Math.max(Math.hypot(o.cx, o.cy), Math.hypot(W - o.cx, o.cy), Math.hypot(o.cx, H - o.cy), Math.hypot(W - o.cx, H - o.cy)) + 4;
  let s0 = (o.dw * o.gap) / (h.dw * h.gap); if (!isFinite(s0) || s0 <= 0) s0 = .6;
  // 시작 원 전체가 이미지 안에 들어오도록 최소 배율 보장
  const v = h.vis; let sMin = 0;
  const need = (a, b) => { if (b > 1) sMin = Math.max(sMin, a / b); };
  need(o.eye.x - (o.cx - o.r), h.eye.x - v.x0); need((o.cx + o.r) - o.eye.x, v.x1 - h.eye.x);
  need(o.eye.y - (o.cy - o.r), h.eye.y - v.y0); need((o.cy + o.r) - o.eye.y, v.y1 - h.eye.y);
  const sS = clamp(Math.max(s0, sMin * 1.02), .12, 3);
  return { o, h, R, sS };
}
function applyMorph(e, M) {
  const { o, h, R, sS } = M;
  els.reveal.style.clipPath = `circle(${lerp(o.r, R, e).toFixed(1)}px at ${o.cx.toFixed(1)}px ${o.cy.toFixed(1)}px)`;
  const eT = 1 - Math.pow(1 - clamp(e / .72, 0, 1), 2.2); // 화보는 원보다 먼저 자리를 잡음
  const s = lerp(sS, 1, eT), ex = lerp(o.eye.x, h.eye.x, eT), ey = lerp(o.eye.y, h.eye.y, eT);
  els.frame.style.transform = `translate(${(ex - s * h.eye.x).toFixed(2)}px,${(ey - s * h.eye.y).toFixed(2)}px) scale(${s.toFixed(4)})`;
  els.frame.style.opacity = smooth(0, .5, e).toFixed(3);
  els.fill.style.opacity = smooth(.18, .75, e).toFixed(3);
  els.shade.style.opacity = smooth(.3, 1, e).toFixed(3);
  // 궤도 두 줄: 지도 위치 → 영문 이름을 감싸는 위치
  const a = S.mPair, b = S.dPair; const q = {}; for (const k in a) q[k] = lerp(a[k], b[k], e);
  setPair(els.orbPair, q); setPair(els.orbFront, q);
  els.orbPair.style.opacity = (1 - smooth(0, .4, e)).toFixed(3);
  els.orbFront.style.opacity = smooth(.38, 1, e).toFixed(3);
  els.orbMain.style.opacity = (1 - smooth(0, .5, e)).toFixed(3);
}
function resetMorphStyles(final) {
  els.reveal.style.clipPath = final ? 'none' : '';
  els.frame.style.transform = ''; els.frame.style.opacity = ''; els.fill.style.opacity = ''; els.shade.style.opacity = '';
  els.orbPair.style.opacity = ''; els.orbFront.style.opacity = ''; els.orbMain.style.opacity = '';
}

async function enterDetail(i, { morph = true } = {}) {
  S.busy = true;
  renderDetail(i);
  body.classList.remove('is-map'); body.classList.add('is-detail');
  els.detail.classList.add('on'); els.detail.classList.remove('show', 'swap');
  layoutDetail(); els.scroll.scrollTop = 0;
  if (morph && !reduce) {
    const M = buildMorph(i);
    orbEls[i].classList.add('morphing');
    orbEls.forEach((o, j) => { if (j !== i) o.classList.add('is-out'); });
    els.map.classList.add('leaving');
    applyMorph(0, M);
    let shown = false;
    await tween(MORPH_MS * (NightOrbit.slow || 1), (e, t) => { applyMorph(e, M); if (!shown && e > .5) { shown = true; els.detail.classList.add('show'); } });
    if (!shown) els.detail.classList.add('show');
  } else {
    resetMorphStyles(false); els.reveal.style.clipPath = 'none'; els.detail.classList.add('fadein');
    els.map.classList.add('leaving');
    requestAnimationFrame(() => els.detail.classList.add('show'));
    setPair(els.orbFront, S.dPair); els.orbFront.style.opacity = 1; els.orbPair.style.opacity = 0; els.orbMain.style.opacity = 0;
    await wait(reduce ? 220 : 60);
  }
  resetMorphStyles(true);
  els.orbFront.style.opacity = '1'; els.orbPair.style.opacity = '0'; els.orbMain.style.opacity = '0';
  els.detail.classList.remove('fadein');
  els.map.classList.add('dead'); els.map.setAttribute('inert', '');
  S.view = 'detail'; S.busy = false;
  S.active = i; setActive(i, true);
  const bk = $('#d-back'); try { bk.focus({ preventScroll: true }); } catch (e) {}
  flush();
}

async function leaveDetail(i) {
  S.busy = true;
  AUD.release();
  S.active = i; setActive(i, true);
  els.map.classList.remove('dead'); els.map.removeAttribute('inert');
  els.detail.classList.remove('show');
  body.classList.remove('is-detail'); body.classList.add('is-map');
  const wasSwapSel = els.detail.classList.contains('on');
  if (!reduce) {
    await wait(30); // 지도 크기 안정화(no-tr 해제 전)
    body.classList.add('no-tr'); layoutMap(); void els.map.offsetWidth;
    layoutDetail();
    const M = buildMorph(i);
    orbEls[i].classList.add('morphing'); orbEls.forEach((o, j) => { if (j !== i) o.classList.add('is-out'); });
    applyMorph(1, M);
    els.map.classList.add('leaving');
    requestAnimationFrame(() => { els.map.classList.remove('leaving'); });
    await tween(MORPH_MS * (NightOrbit.slow || 1), e => applyMorph(1 - e, M), easeIO);
  } else {
    els.detail.classList.add('fadein'); await wait(180);
  }
  els.detail.classList.remove('on', 'fadein', 'swap');
  resetMorphStyles(false);
  els.orbPair.style.opacity = ''; els.orbFront.style.opacity = '0'; els.orbMain.style.opacity = '';
  setPair(els.orbPair, S.mPair);
  orbEls.forEach(o => o.classList.remove('morphing', 'is-out'));
  els.map.classList.remove('leaving');
  body.classList.remove('no-tr');
  S.view = 'map'; S.busy = false;
  try { orbEls[i].focus({ preventScroll: true }); } catch (e) {}
  flush();
}

async function switchDetail(i, dir = 1) {
  if (i === S.cur) return;
  S.busy = true; AUD.release();
  const d = els.detail;
  if (!reduce) { d.classList.add('swap'); await wait(230); } else await wait(1);
  renderDetail(i); layoutDetail(); els.scroll.scrollTop = 0;
  if (S.dPair) {
    // 궤도를 새 이름 위치로 이동
    const from = readPair(els.orbFront), to = S.dPair;
    if (!reduce) { await tween(380, e => { const q = {}; for (const k in to) q[k] = lerp(from[k], to[k], e); setPair(els.orbFront, q); }); } else setPair(els.orbFront, to);
  }
  d.classList.remove('swap');
  S.active = i; fillCaption(i); applySizes(); markDots($('#dots-map'), i); placeGlow(true);
  S.busy = false; flush();
}
function readPair(g) {
  const [a, b] = g.children; const t = (a.getAttribute('transform') || '').match(/rotate\(([-\d.]+)/);
  return { cx: +a.getAttribute('cx') || 0, cy: +a.getAttribute('cy') || 0, rx1: +a.getAttribute('rx') || 1, ry1: +a.getAttribute('ry') || 1, rx2: +b.getAttribute('rx') || 1, ry2: +b.getAttribute('ry') || 1, rot: t ? +t[1] : 0 };
}
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ==========================================================================
   미디어
   ========================================================================== */
const X = { stage: $('#x-stage'), view: $('#x-view'), thumbs: $('#x-thumbs'), cap: $('#x-cap'), capbar: $('#x-capbar'), credit: $('#x-credit'), prev: $('#x-prev'), next: $('#x-next'), tools: $('#x-tools') };
let xItems = [];

function renderMedia(i, sel = 0) {
  const p = P[i]; const g = p.gallery || [];
  X.view.innerHTML = ''; X.thumbs.innerHTML = ''; xItems = [];
  g.forEach((it, k) => {
    const slide = el('div', 'x-slide');
    const { fr } = frame(it, 1, 1 / aspectOf(it), {});            // 비율이 컨테이너와 같아 잘리지 않음
    slide.appendChild(fr); X.view.appendChild(slide);
    const th = el('button', 'x-th'); th.type = 'button'; th.setAttribute('aria-label', `${it.label || ''} ${pad(k + 1)} 보기`);
    const t = it.thumb || { x: .5, y: .4 };
    th.appendChild(frame(it, 1, 1, { focus: t, at: t }).fr);
    th.addEventListener('click', () => goMedia(k)); X.thumbs.appendChild(th);
    xItems.push({ slide, th, ar: aspectOf(it), spec: it });
  });
  const multi = g.length > 1; X.thumbs.hidden = !multi; X.prev.hidden = X.next.hidden = !multi;
  setMedia(sel, true); mountXPlayer(); layoutMedia();
}
function setMedia(n, first) {
  if (!xItems.length) return;
  n = clamp(n, 0, xItems.length - 1); S.mediaSel = n;
  xItems.forEach((x, k) => {
    x.slide.classList.toggle('on', k === n); x.slide.classList.toggle('before', k < n); x.slide.classList.toggle('after', k > n);
    x.th.classList.toggle('on', k === n); x.th.setAttribute('aria-current', k === n ? 'true' : 'false');
  });
  X.cap.textContent = `${pad(n + 1)}   /   ${xItems[n].spec.label || pad(xItems.length)}`;
  const cr = String(xItems[n].spec.credit || '').trim();           // 프롬프트 크레딧 링크 (http/https만)
  if (/^https?:\/\//i.test(cr)) { X.credit.href = cr; X.credit.textContent = `${SITE.creditLabel || 'PROMPT CREDIT'} ↗`; X.credit.hidden = false; }
  else { X.credit.hidden = true; X.credit.removeAttribute('href'); }
  if (xItems[n].w) X.capbar.style.setProperty('--cw', xItems[n].w + 'px');
  X.prev.disabled = n === 0; X.next.disabled = n === xItems.length - 1;
  if (xItems.length > 1) {   // 목록 안에서만 가로 스크롤(페이지가 움직이지 않게)
    const th = xItems[n].th, box = X.thumbs;
    box.scrollTo({ left: th.offsetLeft - (box.clientWidth - th.offsetWidth) / 2, behavior: first || reduce ? 'auto' : 'smooth' });
  }
}
function goMedia(n) { if (n === S.mediaSel || n < 0 || n >= xItems.length) return; setMedia(n); }
function layoutMedia() {
  if (!xItems.length) return;
  X.stage.style.flex = ''; X.stage.style.height = '';                 // 먼저 가용 영역을 잰다
  const r = X.stage.getBoundingClientRect(); if (!r.width || !r.height) return;
  let maxH = 0;
  xItems.forEach(x => {
    const g = geomOf(x.spec); let w = Math.min(r.width, r.height * x.ar), h = w / x.ar;
    if (w > g.cw * 2) { w = g.cw * 2; h = w / x.ar; }               // 저해상도 원본은 2배까지만 키움
    x.w = w; x.h = h; maxH = Math.max(maxH, h);
    x.slide.style.setProperty('--pw', w + 'px'); x.slide.style.setProperty('--ph', h + 'px');
  });
  X.stage.style.flex = 'none'; X.stage.style.height = maxH + 'px';
  const cur = xItems[S.mediaSel]; if (cur) X.capbar.style.setProperty('--cw', cur.w + 'px');  // 사진 바로 아래에 목록이 붙도록
}
function mountXPlayer() {
  const p = P[S.cur]; $$('.x-mini', X.tools).forEach(n => n.remove());
  if (!(p.track && p.track.src)) return;
  AUD.attach(S.cur); X.tools.insertBefore(AUD.makeMini(S.cur), X.tools.firstChild);
}
X.prev.addEventListener('click', () => goMedia(S.mediaSel - 1));
X.next.addEventListener('click', () => goMedia(S.mediaSel + 1));
let swipe = null, dragged = false;                                  // 좌우로 밀어서 이동
X.stage.addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY }; dragged = false; });
X.stage.addEventListener('pointerup', e => {
  if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { dragged = true; setTimeout(() => { dragged = false; }, 0); }
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) goMedia(S.mediaSel + (dx < 0 ? 1 : -1));
});
// 사진·목록·버튼 바깥(어두운 배경)을 누르면 닫기
els.media.addEventListener('click', e => {
  if (dragged || S.view !== 'media') return;
  if (!e.target.closest('.x-slide, .x-arrow, .x-th, .x-tools, .x-capbar')) closeMedia();
});
X.stage.addEventListener('pointercancel', () => { swipe = null; });

/* ==========================================================================
   사진 확대(원본) 보기 — 미디어 사진을 누르면 열림. 휠/버튼으로 확대·축소, 끌어서 이동, 더블클릭 100% 토글, 두 손가락 핀치
   ========================================================================== */
const ZM = {
  on: false, s: 1, fit: 1, tx: 0, ty: 0, nw: 0, nh: 0, ptr: new Map(), pinch0: null, moved: false,
  el: $('#zoom'), stage: $('#z-stage'), img: $('#z-img'), pct: $('#z-pct'),
  open() {
    const it = xItems[S.mediaSel]; if (!it || !it.spec.src) return;
    this.on = true; this.el.hidden = false; this.ptr.clear();
    this.img.style.visibility = 'hidden'; this.nw = this.nh = 0;
    this.img.onload = () => { this.nw = this.img.naturalWidth; this.nh = this.img.naturalHeight; this.img.style.width = this.nw + 'px'; this.img.style.height = this.nh + 'px'; this.reset(); this.img.style.visibility = ''; };
    this.img.src = it.spec.src; if (this.img.complete && this.img.naturalWidth) this.img.onload();
    try { $('#z-close').focus({ preventScroll: true }); } catch (e) {}
  },
  close() { if (!this.on) return; this.on = false; this.el.hidden = true; this.img.removeAttribute('src'); this.ptr.clear(); },
  vp() { const r = this.stage.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, t: r.top }; },
  reset() { const v = this.vp(); this.fit = Math.min(v.w * .94 / this.nw, v.h * .86 / this.nh); this.s = this.fit; this.tx = this.ty = 0; this.apply(); },
  lim() { return { min: Math.min(this.fit, 1) * .5, max: Math.max(5, this.fit * 5) }; },
  clampT() {
    const v = this.vp(), w = this.nw * this.s, h = this.nh * this.s;
    const mx = Math.max(0, (w - v.w) / 2), my = Math.max(0, (h - v.h) / 2);
    this.tx = w <= v.w ? 0 : clamp(this.tx, -mx, mx); this.ty = h <= v.h ? 0 : clamp(this.ty, -my, my);
  },
  apply() {
    this.clampT();
    // 이미지 중심이 화면 중심 + (tx,ty)에 오도록: 좌상단 = 중심 - (크기*s)/2
    this.img.style.transform = `translate(${this.tx - this.nw * this.s / 2}px,${this.ty - this.nh * this.s / 2}px) scale(${this.s})`;
    this.pct.textContent = Math.round(this.s * 100) + '%';
  },
  zoomAt(ns, cx, cy) {   // (cx,cy): 화면 중심 기준 좌표
    const l = this.lim(); ns = clamp(ns, l.min, l.max); const k = ns / this.s;
    this.tx = cx - (cx - this.tx) * k; this.ty = cy - (cy - this.ty) * k; this.s = ns; this.apply();
  },
  rel(e) { const v = this.vp(); return { x: e.clientX - v.l - v.w / 2, y: e.clientY - v.t - v.h / 2 }; },
  go(d) { const n = S.mediaSel + d; if (n < 0 || n >= xItems.length) return; setMedia(n); this.open(); }
};
(function () {
  const st = ZM.stage;
  st.addEventListener('wheel', e => { if (!ZM.on || !ZM.nw) return; e.preventDefault(); const p = ZM.rel(e); ZM.zoomAt(ZM.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), p.x, p.y); }, { passive: false });
  st.addEventListener('pointerdown', e => {
    if (!ZM.on) return; st.setPointerCapture(e.pointerId); ZM.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); ZM.moved = false; st.classList.add('drag');
    if (ZM.ptr.size === 2) { const [a, b] = [...ZM.ptr.values()]; ZM.pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), s: ZM.s }; }
  });
  st.addEventListener('pointermove', e => {
    const p = ZM.ptr.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 5) ZM.moved = true;
    if (ZM.ptr.size === 2 && ZM.pinch0) {
      const [a, b] = [...ZM.ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), v = ZM.vp();
      ZM.zoomAt(ZM.pinch0.s * d / ZM.pinch0.d, (a.x + b.x) / 2 - v.l - v.w / 2, (a.y + b.y) / 2 - v.t - v.h / 2);
    } else if (ZM.ptr.size === 1) { ZM.tx += dx; ZM.ty += dy; ZM.apply(); }
  });
  const up = e => { ZM.ptr.delete(e.pointerId); ZM.pinch0 = null; if (!ZM.ptr.size) st.classList.remove('drag'); };
  st.addEventListener('pointerup', e => {
    const wasTap = !ZM.moved && ZM.ptr.size === 1; up(e);
    if (wasTap && ZM.on) {   // 사진 밖 빈 곳을 한 번 누르면 닫기
      const r = ZM.img.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) ZM.close();
    }
  });
  st.addEventListener('pointercancel', up);
  st.addEventListener('dblclick', e => { if (!ZM.on || !ZM.nw) return; const p = ZM.rel(e); if (Math.abs(ZM.s - 1) < .02) ZM.zoomAt(ZM.fit, p.x, p.y); else ZM.zoomAt(1, p.x, p.y); });
  const step = f => () => ZM.zoomAt(ZM.s * f, 0, 0);
  $('#z-plus').addEventListener('click', step(1.25)); $('#z-minus').addEventListener('click', step(.8));
  $('#z-fit').addEventListener('click', () => ZM.reset()); $('#z-orig').addEventListener('click', () => ZM.zoomAt(1, 0, 0));
  $('#z-close').addEventListener('click', () => ZM.close());
  document.addEventListener('keydown', e => {
    if (!ZM.on) return; const k = e.key;
    if (k === 'Escape') ZM.close();
    else if (k === '+' || k === '=') ZM.zoomAt(ZM.s * 1.25, 0, 0);
    else if (k === '-' || k === '_') ZM.zoomAt(ZM.s * .8, 0, 0);
    else if (k === '0') ZM.reset();
    else if (k === 'ArrowRight') ZM.go(1); else if (k === 'ArrowLeft') ZM.go(-1);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  window.addEventListener('resize', () => { if (ZM.on && ZM.nw) { const was = Math.abs(ZM.s - ZM.fit) < 1e-3; const v = ZM.vp(); ZM.fit = Math.min(v.w * .94 / ZM.nw, v.h * .86 / ZM.nh); if (was) ZM.s = ZM.fit; ZM.apply(); } });
  X.view.addEventListener('click', e => { if (dragged || S.view !== 'media') return; if (e.target.closest('.x-slide.on')) ZM.open(); });
})();

async function openMedia(sel = 0, instant = false) {
  if (S.busy) return;
  S.detailScroll = els.scroll.scrollTop;
  navigate({ view: 'media', idx: S.cur, sel }, { push: true });
}
async function showMedia(i, sel, instant) {
  S.busy = true; renderMedia(i, sel);
  body.classList.add('is-media');
  els.media.classList.add('on'); S.view = 'media';
  els.detail.setAttribute('inert', '');
  await wait(instant || reduce ? 30 : 360);
  layoutMedia();
  const f = xItems.length > 1 && xItems[S.mediaSel] ? xItems[S.mediaSel].th : $('#x-close'); try { f.focus({ preventScroll: true }); } catch (e) {}
  S.busy = false; flush();
}
async function hideMedia(instant) {
  S.busy = true;
  els.media.classList.remove('on'); body.classList.remove('is-media');
  els.detail.removeAttribute('inert');
  // 상세의 플레이어를 다시 연결 (재생 위치 유지)
  D.pslot.innerHTML = ''; const p = P[S.cur];
  if (p.track && p.track.src) { AUD.attach(S.cur); D.pslot.appendChild(AUD.makeUI(S.cur)); }
  syncTagsSlot();
  S.view = 'detail';
  els.scroll.scrollTop = S.detailScroll || 0;
  await wait(instant || reduce ? 20 : 360);
  const b = D.media.querySelector('.pol, .pol-label'); try { (b || $('#d-back')).focus({ preventScroll: true }); } catch (e) {}
  S.busy = false; flush();
}

/* ==========================================================================
   오디오 · 플레이어 (사용자가 재생을 눌러야만 시작, 인스턴스는 하나)
   ========================================================================== */
const ICON_PLAY = '<svg class="i-play" viewBox="0 0 10 12" aria-hidden="true"><path d="M1 0.6 9.4 6 1 11.4z"/></svg><svg class="i-pause" viewBox="0 0 10 12" aria-hidden="true"><path d="M1 0.5h2.8v11H1zM6.2 0.5H9v11H6.2z"/></svg>';
const ICON_VOL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="v-sp" d="M2 6h2.6L8 3v10L4.6 10H2z"/><path class="v-w1" d="M10.2 5.8a3.2 3.2 0 0 1 0 4.4"/><path class="v-w2" d="M11.9 3.9a5.9 5.9 0 0 1 0 8.2"/><path class="v-x" d="M10.4 6l3.6 4M14 6l-3.6 4"/></svg>';
const fmt = s => { if (!isFinite(s)) return '--:--'; s = Math.max(0, Math.round(s)); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

const AUD = {
  a: null, idx: -1, state: 'none', dur: 0, peaks: null, uis: new Set(), token: 0,
  vol: (() => { try { const v = parseFloat(localStorage.getItem('nightorbit.vol')); return isFinite(v) ? clamp(v, 0, 1) : .8; } catch (e) { return .8; } })(),
  muted: false,
  setVol(v) { this.vol = clamp(v, 0, 1); this.muted = this.vol === 0 ? true : false; this.applyVol(); try { localStorage.setItem('nightorbit.vol', String(this.vol || .8)); } catch (e) {} this.uis.forEach(u => u.sync()); },
  toggleMute() { this.muted = !this.muted; if (!this.muted && this.vol === 0) this.vol = .6; this.applyVol(); this.uis.forEach(u => u.sync()); },
  applyVol() { if (this.a) this.a.volume = this.muted ? 0 : this.vol; },
  attach(i) {
    if (this.idx === i && this.a) return;
    this.release(); const t = P[i].track; if (!t || !t.src) return;
    this.idx = i; this.state = 'loading'; const tok = ++this.token;
    const a = new Audio(); a.preload = 'metadata'; this.a = a; this.applyVol();
    a.addEventListener('loadedmetadata', () => {
      if (tok !== this.token) return;
      this.dur = a.duration; this.analyze(t.src, tok).then(() => { if (tok !== this.token) return; this.state = 'ready'; this.uis.forEach(u => u.sync(true)); syncTagsSlot(); });
    });
    a.addEventListener('error', () => { if (tok !== this.token) return; this.state = 'error'; this.uis.forEach(u => u.sync(true)); syncTagsSlot(); });
    a.addEventListener('play', () => this.uis.forEach(u => u.sync()));
    a.addEventListener('pause', () => this.uis.forEach(u => u.sync()));
    a.addEventListener('ended', () => { a.currentTime = 0; this.uis.forEach(u => u.sync()); });
    a.addEventListener('timeupdate', () => this.uis.forEach(u => u.sync()));
    a.addEventListener('seeked', () => this.uis.forEach(u => u.sync()));
    a.src = t.src; try { a.load(); } catch (e) {}
  },
  async analyze(src, tok) {
    this.peaks = null;
    const race = Promise.race([
      (async () => {
        try {
          const r = await fetch(src); if (!r.ok) throw 0; const buf = await r.arrayBuffer();
          const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
          const dec = await new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
          const ch = dec.getChannelData(0), n = 360, step = Math.floor(ch.length / n), out = new Float32Array(n);
          for (let k = 0; k < n; k++) { let m = 0; const s0 = k * step; for (let j = 0; j < step; j += 24) { const v = Math.abs(ch[s0 + j]); if (v > m) m = v; } out[k] = m; }
          let mx = 0; out.forEach(v => { if (v > mx) mx = v; }); if (mx > 0) for (let k = 0; k < n; k++) out[k] = Math.pow(out[k] / mx, .8);
          if (tok === this.token) this.peaks = out; try { ctx.close(); } catch (e) {}
        } catch (e) { this.peaks = null; }
      })(),
      wait(2200)
    ]);
    await race;
  },
  release() {
    this.token++; if (this.a) { try { this.a.pause(); this.a.removeAttribute('src'); this.a.load(); } catch (e) {} }
    this.a = null; this.idx = -1; this.state = 'none'; this.dur = 0; this.peaks = null; this.uis.forEach(u => u.destroy()); this.uis.clear();
  },
  toggle() { const a = this.a; if (!a) return; if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } else a.pause(); },
  seek(r) { const a = this.a; if (!a || !isFinite(this.dur)) return; a.currentTime = clamp(r, 0, 1) * this.dur; },
  makeMini(i) {   // 미디어 팝업용: 재생/일시정지 + 볼륨만 (X 버튼 옆)
    const self = this;
    const root = el('div', 'x-mini'); root.hidden = true;
    root.innerHTML = `<button type="button" class="xm-play pl-btn-s" aria-label="재생">${ICON_PLAY}</button><span class="pl-volbox"><button type="button" class="pl-vol" aria-label="음소거">${ICON_VOL}</button><input class="pl-volr" type="range" min="0" max="100" step="1" value="80" aria-label="볼륨"></span>`;
    const pb = $('.xm-play', root), vbtn = $('.pl-vol', root), vr = $('.pl-volr', root);
    pb.addEventListener('click', () => self.toggle());
    vbtn.addEventListener('click', () => self.toggleMute());
    vr.addEventListener('input', () => self.setVol(vr.value / 100));
    vr.addEventListener('keydown', e => e.stopPropagation());
    const api = {
      root,
      sync() {
        const st = self.state; if (st !== 'ready') { root.hidden = true; return; }
        root.hidden = false; const a = self.a, playing = a && !a.paused;
        root.classList.toggle('playing', !!playing); pb.setAttribute('aria-label', playing ? '일시정지' : '재생');
        const vv = self.muted ? 0 : self.vol; root.classList.toggle('muted', vv === 0); root.classList.toggle('vol-low', vv > 0 && vv < .5);
        if (document.activeElement !== vr) vr.value = Math.round(vv * 100); vr.style.setProperty('--p', Math.round(vv * 100) + '%');
        vbtn.setAttribute('aria-label', vv === 0 ? '음소거 해제' : '음소거');
      },
      destroy() { root.remove(); }
    };
    this.uis.add(api); if (this.state === 'ready') api.sync();
    return root;
  },
  makeUI(i) {
    const t = P[i].track; const self = this;
    const root = el('div', 'player'); root.hidden = true;
    root.innerHTML = `<button type="button" class="pl-btn" aria-label="재생">${ICON_PLAY}</button>
      <div class="pl-main"><div class="pl-row"><span class="pl-title"></span>
        <span class="pl-tools"><span class="pl-volbox"><button type="button" class="pl-vol" aria-label="음소거">${ICON_VOL}</button><input class="pl-volr" type="range" min="0" max="100" step="1" value="80" aria-label="볼륨"></span><button type="button" class="pl-lyr" aria-expanded="false" hidden>가사</button></span>
        <span class="pl-time">--:--</span></div>
      <div class="pl-wave" role="slider" aria-label="재생 위치" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><canvas></canvas></div>
      <input class="pl-seek" type="range" min="0" max="1000" value="0" aria-label="재생 위치" hidden></div>
      <div class="pl-lyrics" role="dialog" aria-label="가사" hidden><div class="pl-ly-h"><b class="pl-ly-t"></b><button type="button" class="pl-ly-x" aria-label="가사 닫기">×</button></div><div class="pl-ly-b" tabindex="0"></div></div>`;
    const btn = $('.pl-btn', root), title = $('.pl-title', root), time = $('.pl-time', root), wave = $('.pl-wave', root), cv = $('canvas', wave), seek = $('.pl-seek', root);
    title.textContent = t.title || '';
    const vbtn = $('.pl-vol', root), vr = $('.pl-volr', root), lbtn = $('.pl-lyr', root), lyp = $('.pl-lyrics', root), lyb = $('.pl-ly-b', root);
    const lyrics = String(t.lyrics || '').replace(/\r\n?/g, '\n').trim();
    $('.pl-ly-t', root).textContent = t.title || '';
    if (lyrics) { lyb.textContent = lyrics; lbtn.hidden = false; }
    const setLy = on => { lyp.hidden = !on; lbtn.setAttribute('aria-expanded', on ? 'true' : 'false'); root.classList.toggle('ly-open', on); if (on) lyb.scrollTop = 0; };
    lbtn.addEventListener('click', () => setLy(lyp.hidden));
    $('.pl-ly-x', root).addEventListener('click', () => setLy(false));
    const onDoc = e => { if (!lyp.hidden && !root.contains(e.target)) setLy(false); };
    const onKey = e => { if (e.key === 'Escape' && !lyp.hidden) { e.stopImmediatePropagation(); e.preventDefault(); setLy(false); } };
    document.addEventListener('pointerdown', onDoc, true); document.addEventListener('keydown', onKey, true);
    lyp.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    vbtn.addEventListener('click', () => self.toggleMute());
    vr.addEventListener('input', () => self.setVol(vr.value / 100));
    vr.addEventListener('keydown', e => e.stopPropagation());
    let mode = 'wave', ro = null, drag = false;
    const draw = () => {
      const w = wave.clientWidth, h = wave.clientHeight; if (!w || !h) return; const dpr = Math.min(2, devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
      const pitch = 4 * dpr, bw = 2 * dpr, n = Math.floor(cv.width / pitch), pk = self.peaks; const prog = self.dur && self.a ? self.a.currentTime / self.dur : 0;
      for (let k = 0; k < n; k++) {
        const x = k * pitch; const src = pk ? pk[Math.min(pk.length - 1, Math.floor(k / n * pk.length))] : .2;
        const hh = Math.max(2 * dpr, src * cv.height * .96); const played = (k + .5) / n <= prog;
        c.fillStyle = played ? '#E5FE86' : 'rgba(250,248,242,.92)'; c.fillRect(x, (cv.height - hh) / 2, bw, hh);
      }
    };
    const api = {
      root,
      sync(full) {
        const st = self.state;
        if (st === 'error' || st === 'none') { root.hidden = true; return; }
        if (st === 'loading') { root.hidden = true; return; }
        if (full) {
          mode = self.peaks ? 'wave' : 'seek'; wave.hidden = mode !== 'wave'; seek.hidden = mode !== 'seek';
          if (mode === 'wave' && !ro && window.ResizeObserver) { ro = new ResizeObserver(draw); ro.observe(wave); }
        }
        root.hidden = false;
        const a = self.a, playing = a && !a.paused; root.classList.toggle('playing', !!playing);
        btn.setAttribute('aria-label', playing ? '일시정지' : '재생');
        time.textContent = fmt(self.dur); // 실제 길이 (오른쪽)
        const vv = self.muted ? 0 : self.vol; root.classList.toggle('muted', vv === 0); root.classList.toggle('vol-low', vv > 0 && vv < .5);
        if (document.activeElement !== vr) vr.value = Math.round(vv * 100); vr.style.setProperty('--p', Math.round(vv * 100) + '%');
        vbtn.setAttribute('aria-label', vv === 0 ? '음소거 해제' : '음소거');
        const r = self.dur ? a.currentTime / self.dur : 0;
        if (mode === 'wave') { draw(); wave.setAttribute('aria-valuenow', Math.round(r * 100)); }
        else if (!drag) { seek.value = Math.round(r * 1000); seek.style.setProperty('--p', (r * 100) + '%'); }
      },
      destroy() { if (ro) ro.disconnect(); document.removeEventListener('pointerdown', onDoc, true); document.removeEventListener('keydown', onKey, true); root.remove(); }
    };
    btn.addEventListener('click', () => self.toggle());
    const seekFromEvent = e => { const b = wave.getBoundingClientRect(); self.seek((e.clientX - b.left) / b.width); };
    wave.addEventListener('pointerdown', e => { drag = true; wave.setPointerCapture(e.pointerId); seekFromEvent(e); });
    wave.addEventListener('pointermove', e => { if (drag) seekFromEvent(e); });
    wave.addEventListener('pointerup', () => { drag = false; }); wave.addEventListener('pointercancel', () => { drag = false; });
    wave.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.stopPropagation(); const a = self.a; if (a) a.currentTime = clamp(a.currentTime + (e.key === 'ArrowRight' ? 5 : -5), 0, self.dur); e.preventDefault(); } });
    seek.addEventListener('input', () => { drag = true; self.seek(seek.value / 1000); seek.style.setProperty('--p', (seek.value / 10) + '%'); });
    seek.addEventListener('change', () => { drag = false; });
    seek.addEventListener('keydown', e => e.stopPropagation());
    this.uis.add(api);
    if (this.state === 'ready') api.sync(true);
    return root;
  }
};

/* ==========================================================================
   라우터 (history + hash).  지도 ⇄ 상세 ⇄ 미디어
   ========================================================================== */
function parseHash() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, '')); if (!h) return { view: 'map' };
  const [id, sub] = h.split('/'); const idx = P.findIndex(p => p.id === id); if (idx < 0) return { view: 'map' };
  return sub === 'media' ? { view: 'media', idx, sel: 0 } : { view: 'detail', idx };
}
const hashOf = r => r.view === 'map' ? '#/' : `#/${P[r.idx].id}${r.view === 'media' ? '/media' : ''}`;

function navigate(r, { push = false, replace = false, fromMap } = {}) {
  const prev = history.state || {};
  const st = { view: r.view, idx: r.idx, sel: r.sel || 0, fromMap: fromMap != null ? fromMap : (r.view === 'detail' ? !!prev.fromMap : false), fromDetail: r.view === 'media' };
  if (r.view === 'media') st.fromMap = !!prev.fromMap;
  try { if (push) history.pushState(st, '', hashOf(r)); else history.replaceState(st, '', hashOf(r)); } catch (e) { /* file:// 일부 환경 */ }
  return show(r);
}
function flush() { if (S.pending && !S.busy) { const r = S.pending; S.pending = null; show(r); } }

async function show(r) {
  ZM.close();
  if (S.busy) { S.pending = r; return; }
  const from = S.view;
  if (r.view === 'map') {
    if (from === 'media') { await hideMedia(true); }
    if (S.view === 'detail') { await leaveDetail(r.idx != null ? r.idx : S.cur); }
    else if (S.view === 'map' && r.idx != null) setActive(r.idx);
  } else if (r.view === 'detail') {
    if (from === 'map') await enterDetail(r.idx, { morph: !r.instant });
    else if (from === 'media') { if (r.idx !== S.cur) { await hideMedia(true); await switchDetail(r.idx); } else await hideMedia(); }
    else if (from === 'detail') await switchDetail(r.idx);
  } else if (r.view === 'media') {
    if (from === 'map') { await enterDetail(r.idx, { morph: false }); }
    else if (from === 'detail' && r.idx !== S.cur) await switchDetail(r.idx);
    if (S.view === 'detail') await showMedia(r.idx, r.sel || 0, !!r.instant);
  }
}

window.addEventListener('popstate', e => {
  const r = e.state && e.state.view ? { view: e.state.view, idx: e.state.idx, sel: e.state.sel } : parseHash();
  show(r);
});

function goDetail(i, fromMap) { if (S.busy) return; navigate({ view: 'detail', idx: i }, { push: true, fromMap: true }); }
function goMap() {
  if (S.busy) return; const st = history.state || {};
  if (S.view === 'detail' && st.fromMap) history.back();
  else navigate({ view: 'map', idx: S.cur }, { replace: true });
}
function closeMedia() {
  if (S.busy || S.view !== 'media') return; const st = history.state || {};
  if (st.fromDetail) history.back(); else navigate({ view: 'detail', idx: S.cur }, { replace: true });
}
function stepDetail(d) {
  if (S.busy) return; const i = (S.cur + d + N) % N; const st = history.state || {};
  history.replaceState({ ...st, view: 'detail', idx: i }, '', hashOf({ view: 'detail', idx: i }));
  switchDetail(i, d);
}

/* ---------- 이벤트 ---------- */
// 키보드로 조작할 때만 포커스 링을 보여 줌
window.addEventListener('keydown', e => { if (['Tab', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(e.key)) body.classList.add('kbd'); }, true);
window.addEventListener('pointerdown', () => body.classList.remove('kbd'), true);
$('#next-map').addEventListener('click', () => { if (!S.busy) setActive(S.active + 1); });
$('#next-detail').addEventListener('click', () => stepDetail(1));
$('#d-back').addEventListener('click', goMap);
$('#x-close').addEventListener('click', closeMedia);

window.addEventListener('keydown', e => {
  if (e.defaultPrevented) return;
  const k = e.key;
  if (k === 'Escape') {
    if (S.view === 'media') { closeMedia(); e.preventDefault(); }
    return;
  }
  if (e.target && (e.target.matches('input,textarea,select') )) return;
  if (k === 'ArrowRight' || k === 'ArrowLeft') {
    const d = k === 'ArrowRight' ? 1 : -1;
    if (S.view === 'detail') { stepDetail(d); e.preventDefault(); }
    else if (S.view === 'map' && !S.busy) { setActive(S.active + d); e.preventDefault(); }
    else if (S.view === 'media') { goMedia(S.mediaSel + d); e.preventDefault(); }
  }
});

let rt;
function onResize() {
  const wasMobile = S.mobile;
  layoutMap();
  if (S.view !== 'map' || S.busy) { if (!S.busy) { layoutDetail(); } }
  if (S.view === 'media') layoutMedia();
  if (S.view === 'detail' && wasMobile !== S.mobile) { renderDetail(S.cur); layoutDetail(); els.detail.classList.add('show'); }
}
window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(onResize, 80); });
window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.view !== 'map') layoutDetail(); });

const NightOrbit = window.NightOrbit = { state: S, audio: AUD, zoom: ZM, personas: P, slow: 1 };   // 콘솔 점검용

/* ---------- 시작 ---------- */
function init() {
  buildOrbs();
  buildDots($('#dots-map'), i => { if (!S.busy) setActive(i); });
  buildDots($('#dots-detail'), i => { if (!S.busy && i !== S.cur) { const st = history.state || {}; history.replaceState({ ...st, view: 'detail', idx: i }, '', hashOf({ view: 'detail', idx: i })); switchDetail(i, i > S.cur ? 1 : -1); } });
  layoutMap(); setActive(0, true);
  const r = parseHash();
  const st0 = history.state;
  if (!st0 || !st0.view) { try { history.replaceState({ view: r.view, idx: r.idx, sel: 0, fromMap: false }, '', location.hash || '#/'); } catch (e) {} }
  if (r.view !== 'map') { S.active = r.idx; setActive(r.idx, true); show({ ...r, instant: true }); }
  document.body.classList.add('ready');
}
// 첫 이미지 준비 후 시작 (깜빡임 방지)
const imgs = []; P.forEach(p => { const s = orbSpec(p); if (s) imgs.push(s.src); });
Promise.all(imgs.map(src => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = src; }))).then(init);

})();
