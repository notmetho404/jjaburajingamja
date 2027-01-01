/* ==========================================================================
   AFTERIMAGE · BLACK VINYL — 화면 코드 (인물·문구는 data/personas.json, data/site.json 에서 읽음)
   구성: 유틸 → 데이터 가공 → 오디오 → 화면(시네마·음반) → 창(프로필·사진첩·사진 뷰어) → 확대 보기 → 이벤트
   ========================================================================== */
(() => {
'use strict';

const SITE = window.SITE || {};
const P = (window.PERSONAS || []).filter(Boolean);
const N = P.length;
const root = document.getElementById('root'), modal = document.getElementById('modal');
if (!N) { root.innerHTML = '<p style="padding:40px">data/personas.json 에 인물이 없습니다.</p>'; return; }

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const pad = n => String(n).padStart(2, '0'), num = n => pad(n + 1);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const U = s => encodeURI(String(s || '')).replace(/#/g, '%23').replace(/\?/g, '%3F');   // 파일 이름에 띄어쓰기·특수문자가 있어도 OK
const safeUrl = u => (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '');
const T = (k, d) => (SITE[k] != null && SITE[k] !== '' ? SITE[k] : d);

/* ---------- 인물 데이터 가공 ---------- */
const hexOk = c => /^#[0-9a-f]{3,8}$/i.test(String(c || ''));
const accentOf = p => { const t = p.theme || {}; if (hexOk(t.accent)) return t.accent; if (hexOk(t.glow)) return `color-mix(in srgb, ${t.glow} 58%, #fff)`; return '#cfd6dc'; };
const V = P.map(p => {
  const items = [{ src: p.portrait.src, label: '', credit: '' }];                       // 사진첩 = 대표 사진 + 가로 사진 + 미디어 사진들
  if (p.wide && p.wide.src) items.push({ src: p.wide.src, label: '', credit: '' });
  (p.gallery || []).forEach(g => items.push({ src: g.src, label: g.label || '', credit: g.credit || '' }));
  let cover = p.cover ? items.findIndex(x => x.src === p.cover) : -1;
  if (p.cover && cover < 0) { items.push({ src: p.cover, label: '', credit: '' }); cover = items.length - 1; }
  if (cover < 0) cover = items.length > 3 ? 3 : (items.length > 2 ? 2 : 0);              // 비워 두면 미디어 2번째 사진이 음반 재킷
  let rel = p.relPhoto ? items.findIndex(x => x.src === p.relPhoto) : -1;                  // 편집기에서 고른 RELATIONSHIP 사진
  if (p.relPhoto && rel < 0) { items.push({ src: p.relPhoto, label: '', credit: '' }); rel = items.length - 1; }
  if (rel < 0) rel = Math.min(7, items.length - 1);
  return { items, cover, rel, accent: accentOf(p) };
});
const tr = j => (P[j].track && P[j].track.src ? P[j].track : null);
const roleLine = p => [p.worldview, p.role].filter(Boolean).map(esc).join('　 /　 ');
const titleHTML = p => { const w = String(p.nameEn || p.nameKo).trim().split(/\s+/); return w.length > 1 ? esc(w[0]) + ' <em>' + esc(w.slice(1).join(' ')) + '</em>' : '<em>' + esc(w[0]) + '</em>'; };
const songName = j => { const t = P[j].track; return (t && t.title) || (tr(j) ? '제목 없음' : 'Portrait Edition'); };

function dayOf(p) {                                                                // D-day (한국 시간 기준)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(p.ddayDate || '')); if (!m) return null;
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date()).split('-').map(Number);
  const n = Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
  return { n, text: n === 0 ? 'D-DAY' : (n > 0 ? 'D+' + n : 'D-' + (-n)), date: `${m[1]}-${m[2]}-${m[3]}` };
}

/* ==========================================================================
   오디오 (인스턴스 하나, 사용자가 재생을 눌러야만 시작)
   ========================================================================== */
const ICON_VOL = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="v-sp" d="M2 6h2.6L8 3v10L4.6 10H2z"/><path class="v-w1" d="M10.2 5.8a3.2 3.2 0 0 1 0 4.4"/><path class="v-w2" d="M11.9 3.9a5.9 5.9 0 0 1 0 8.2"/><path class="v-x" d="M10.4 6l3.6 4M14 6l-3.6 4"/></svg>';
const sound = new Audio(); sound.preload = 'metadata';
const A = {
  vol: (() => { try { const v = parseFloat(localStorage.getItem('nightorbit.vol')); return isFinite(v) ? clamp(v, 0, 1) : .8; } catch (e) { return .8; } })(),
  muted: false, failed: false, rep: (() => { try { const r = localStorage.getItem('nightorbit.rep'); return r === 'all' || r === 'one' ? r : 'off'; } catch (e) { return 'off'; } })()
};
const applyVol = () => { sound.volume = A.muted ? 0 : A.vol; };
function setVol(v) { A.vol = clamp(v, 0, 1); A.muted = A.vol === 0; applyVol(); try { localStorage.setItem('nightorbit.vol', String(A.vol || .8)); } catch (e) {} sync(); }
function toggleMute() { A.muted = !A.muted; if (!A.muted && A.vol === 0) A.vol = .6; applyVol(); sync(); }
applyVol();
const REP = { off: '반복 끔', all: '전체 반복', one: '한 곡 반복' };
function cycleRep() { A.rep = A.rep === 'off' ? 'all' : (A.rep === 'all' ? 'one' : 'off'); try { localStorage.setItem('nightorbit.rep', A.rep); } catch (e) {} sync(); }

let i = 0, photo = 0, owner = -1, demo = false, frame = 0, demoStart = 0, pendingTime = 0;
let listening = T('startView', 'record') !== 'cinema';
if (location.hash === '#record') listening = true; else if (location.hash === '#cinema' || location.hash === '#album') listening = location.hash === '#album' ? listening : false;
let skipPop = false, originView = 'main', backFn = () => modal.close();
const times = {};
const clock = n => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');

function place() {                                                                 // 지금 인물의 음원을 올려 둠
  if (owner !== i) {
    demo = false; if (owner >= 0) times[owner] = sound.currentTime || 0;
    sound.pause(); owner = i; A.failed = false;
    const t = tr(i);
    if (t) { pendingTime = times[i] || 0; sound.src = U(t.src); }
    else { pendingTime = 0; sound.removeAttribute('src'); sound.load(); }
  }
  sync();
}
function togglePlay() {
  if (!tr(i)) return;
  if (sound.paused) { const p = sound.play(); if (p && p.catch) p.catch(() => { A.failed = true; sync(); }); } else sound.pause();
}
sound.addEventListener('loadedmetadata', () => { if (pendingTime > 0) { try { sound.currentTime = pendingTime; } catch (e) {} } pendingTime = 0; sync(); });
sound.addEventListener('error', () => { if (sound.getAttribute('src')) { A.failed = true; sync(); } });
for (const a of ['timeupdate', 'play', 'pause', 'ended', 'seeked']) sound.addEventListener(a, sync);
const replay = () => { const p = sound.play(); if (p && p.catch) p.catch(() => { A.failed = true; sync(); }); };
sound.addEventListener('ended', () => {                                            // 반복 재생
  if (A.rep === 'off') return;
  const list = P.map((_, k) => k).filter(tr); if (!list.length) return;
  if (A.rep === 'one' || list.length === 1) { sound.currentTime = 0; replay(); return; }
  const nx = list.find(k => k > owner); const k = nx === undefined ? list[0] : nx;    // 전체 반복: 다음 곡 → 마지막이면 처음으로
  times[owner] = 0; times[k] = 0; choose(k); replay();
});

function rotate() {                                                                // 재생 중 LP 라벨이 음악에 맞춰 돕니다
  cancelAnimationFrame(frame);
  const active = !!tr(i) && owner === i && !sound.ended;
  const t = demo ? (performance.now() - demoStart) / 1000 : (active ? sound.currentTime : 0);
  const lp = $('.carrier .lp', root);
  if (lp) lp.style.transform = 'rotate(' + Math.max(0, t - .34) * 48 + 'deg)';
  if (listening && (demo || (active && !sound.paused))) frame = requestAnimationFrame(rotate);
}
function demoToggle() { demo = !demo; demoStart = performance.now(); sync(); }

function sync() {
  const t = tr(i), has = !!t && owner === i, playing = has && !sound.paused;
  root.classList.toggle('out', demo || (has && !sound.ended && (playing || sound.currentTime > 0)));
  const pv = $('.preview', root); if (pv) pv.textContent = demo ? '■ 미리보기 종료' : '▶ 회전 미리보기';
  rotate();
  const q = $('#quick');
  if (q) { q.hidden = !t || listening; q.textContent = ''; q.dataset.s = playing ? 'pause' : 'play'; q.setAttribute('aria-label', playing ? '일시정지' : '음악 재생'); }
  const dur = isFinite(sound.duration) ? sound.duration : 0, vv = A.muted ? 0 : A.vol, cur = has ? sound.currentTime : 0;
  $$('.transport,.mini').forEach(w => {
    w.classList.toggle('muted', vv === 0); w.classList.toggle('vol-low', vv > 0 && vv < .5);
    const pb = $('.play', w); if (pb) { pb.textContent = ''; pb.dataset.s = playing ? 'pause' : 'play'; pb.setAttribute('aria-label', playing ? '일시정지' : '재생'); }
    const rp = $('.rep', w); if (rp) { rp.dataset.m = A.rep; rp.setAttribute('aria-label', REP[A.rep]); rp.title = REP[A.rep]; }
    const vr = $('.volr', w); if (vr && document.activeElement !== vr) vr.value = Math.round(vv * 100);
    const vb = $('.vbtn', w); if (vb) vb.setAttribute('aria-label', vv === 0 ? '음소거 해제' : '음소거');
    const sk = $('[data-act=seek]', w); if (sk && document.activeElement !== sk) sk.value = dur ? Math.round(1000 * cur / dur) : 0;
    const tm = $('.tm', w); if (tm) tm.textContent = A.failed ? '파일을 불러올 수 없어요' : clock(cur) + ' / ' + clock(dur);
  });
}

/* ---------- 재생 막대 (곡이 있으면 재생·위치·시간·볼륨·가사, 없으면 회전 미리보기 버튼) ---------- */
const ICON_REP = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 7.5V6.5a2 2 0 0 1 2-2h7.5M10.5 2.2l2.3 2.3-2.3 2.3M13 8.5v1a2 2 0 0 1-2 2H3.5M5.5 13.8l-2.3-2.3 2.3-2.3"/></svg>';
const volHTML = '<span class="vbox"><button type="button" class="vbtn" data-act="mute" aria-label="음소거">' + ICON_VOL + '</button><input type="range" class="volr" data-act="vol" min="0" max="100" step="1" value="80" aria-label="볼륨"></span>';
const player = j => tr(j)
  ? `<div class="transport" data-p="${j}"><button type="button" class="play" data-act="play" aria-label="재생">▶</button><input type="range" data-act="seek" aria-label="재생 위치" min="0" max="1000" value="0"><small class="tm"></small><button type="button" class="rep" data-act="rep" data-m="off" aria-label="반복 끔" title="반복 끔">${ICON_REP}<i>1</i></button>${volHTML}<button type="button" class="lyr" data-act="lyr" aria-expanded="false" hidden>가사</button><div class="lyrics" role="dialog" aria-label="가사" hidden><div class="ly-h"><b></b><button type="button" data-act="lyx" aria-label="가사 닫기">×</button></div><div class="ly-b" tabindex="0"></div></div></div>`
  : '<div class="player"><button class="preview" type="button" data-act="demo">▶ 회전 미리보기</button></div>';
function hydrate(c) {
  $$('.transport', c).forEach(w => {
    const t = tr(+w.dataset.p); if (!t) return;
    $('.ly-h b', w).textContent = t.title || '';
    const ly = String(t.lyrics || '').replace(/\r\n?/g, '\n').trim();
    if (ly) { $('.ly-b', w).textContent = ly; $('.lyr', w).hidden = false; }
  });
  sync();
}
const setLy = (w, on) => { const ly = $('.lyrics', w), b = $('.lyr', w); ly.hidden = !on; b.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) $('.ly-b', w).scrollTop = 0; };
const lyOpen = () => $$('.lyrics:not([hidden])');

/* ==========================================================================
   화면
   ========================================================================== */
const brand = T('brand', 'AFTERIMAGE');
const galleryLink = SITE.showGallery === false ? '' : `<a href="${esc(String(T('galleryUrl', 'secret.html')).replace(/^\/+/, ''))}">${esc(T('galleryLabel', '갤러리'))} ↗</a>`;
const posterHTML = (q, j) => `<button class="poster" data-act="poster" data-j="${j}" aria-label="${esc(q.nameKo)}" aria-pressed="false"><img class="narrow" alt="" src="${U(q.portrait.src)}"><img class="wide" alt="" src="${U((q.wide || q.portrait).src)}"><small class="no">${num(j)}</small><div class="cap">${esc(q.nameKo)}<small>${esc(String(q.nameEn || '').toUpperCase())}</small></div><article><small>${roleLine(q)}</small><h1>${titleHTML(q)}</h1><div>${esc(q.nameKo)}<span>프로필 보기　↗</span></div></article></button>`;
root.innerHTML = `<header><strong><button type="button" class="brandbtn" data-act="view" data-v="cinema" aria-label="홈 (시네마)"><span class="logo"></span>${esc(brand)}</button></strong><div class="headlinks"><button id="quick" type="button" hidden data-act="play"></button><button id="cin" type="button" data-act="view" data-v="cinema">${esc(T('tabCinema', '시네마'))}</button><button id="ost" type="button" data-act="view" data-v="record">${esc(T('tabRecord', '음반'))}</button><button type="button" data-act="album">${esc(T('tabAlbum', '사진첩'))} ↗</button>${galleryLink}</div></header>
<div class="screen" style="--off:${Math.max(1, N - 1)}">${P.map(posterHTML).join('')}</div>
<div class="rail row"><small id="vol"></small><div class="row"><button type="button" data-act="prev" aria-label="이전">←</button><small><span class="pos"></span> / ${pad(N)}</small><button type="button" data-act="next" aria-label="다음">→</button></div></div>
<div class="deck"><button class="jacket" type="button" data-act="cover" aria-label="음악 재생 / 일시정지"></button><div class="trackinfo"></div><div class="list">${P.map((q, j) => `<button type="button" data-act="track" data-j="${j}"><small>${num(j)}</small>${esc(songName(j))}<span>${esc(q.nameKo)}</span></button>`).join('')}</div></div>
<div class="credits row"><small>${esc(T('owner', ''))}${T('owner', '') && T('guide', '') ? '　 /　 ' : ''}${esc(T('guide', ''))}</small><button type="button" data-act="profile" id="bio"></button></div>`;
document.title = `${brand} — Black Vinyl`;

const img = (j, k) => `<img alt="${esc(P[j].nameKo)} ${num(k)}" src="${U(V[j].items[k].src)}" loading="lazy" decoding="async">`;
const pic = (k, j = i) => `<button class="pic" type="button" data-act="zoomp" data-j="${j}" data-k="${k}">${img(j, k)}</button>`;

function render() {
  const p = P[i], v = V[i];
  root.classList.toggle('listening', listening);
  document.body.style.setProperty('--accent', v.accent);
  $('#cin').classList.toggle('active', !listening); $('#ost').classList.toggle('active', listening);
  $$('.poster', root).forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', i === j); });
  $$('.list button', root).forEach((b, j) => b.classList.toggle('playing', i === j));
  $('.pos', root).textContent = num(i);
  $('#vol').textContent = `${T('volLabel', 'VOL. 01')}　 /　 ${p.work || ''}`;
  const jk = $('.jacket', root), cov = v.cover, coverSrc = U(v.items[cov].src);
  if (jk.dataset.person !== String(i)) {
    jk.dataset.person = i;
    const im = `<img alt="" src="${coverSrc}">`;
    jk.innerHTML = `<div class="carrier"><div class="lp"><div class="labelart">${im}</div></div></div><div class="sleeve">${im}<small>AF — 0${num(i)}　　↗</small></div>`;
  }
  $('.trackinfo', root).innerHTML = `<small class="meta">${tr(i) ? 'ORIGINAL SOUNDTRACK' : 'PHOTOBOOK'}</small><h2>${esc(songName(i))}</h2><p>${esc(p.nameEn || '')}　 /　 ${esc(p.ddayLabel || p.nameKo)}</p>${player(i)}`;
  $('#bio').textContent = `${p.nameKo} 프로필 · 사진 보기 ↗`;
  place(); hydrate(root);
  aimAll(); requestAnimationFrame(aimAll);
}
const choose = j => { i = (j + N) % N; render(); };
function view(v, fromPop) {
  demo = false; listening = v; render(); window.scrollTo(0, 0);
  if (!fromPop && (history.state && history.state.v) !== (v ? 1 : 0)) history.pushState({ v: v ? 1 : 0 }, '');   // 뒤로가기로 이전 화면(음반/시네마)으로
}

/* ---------- 포스터 사진 얼굴 맞춤 (faceCode / 얼굴 위치 선택값으로 계산) ---------- */
function aimImg(im, spec, bw, bh, ax, ay, z) {
  if (!im || !spec || !bw || !bh) return;
  im.style.width = bw + 'px'; im.style.height = bh + 'px';
  const iw = spec.w, ih = spec.h;
  if (!iw || !ih || !spec.eye) { im.style.objectPosition = '50% 35%'; im.style.transform = ''; return; }
  const s = Math.max(bw / iw, bh / ih), ow = iw * s - bw, oh = ih * s - bh;
  const px = ow > 1 ? clamp((spec.eye.x * iw * s - ax * bw) / ow, 0, 1) : .5, py = oh > 1 ? clamp((spec.eye.y * ih * s - ay * bh) / oh, 0, 1) : .5;
  im.style.objectPosition = `${(px * 100).toFixed(2)}% ${(py * 100).toFixed(2)}%`;
  if (z && z > 1) { im.style.transformOrigin = `${ax * 100}% ${ay * 100}%`; im.style.transform = `scale(${z})`; } else im.style.transform = '';
}
/* 카드가 펼쳐지는 중간 크기가 아니라 "펼쳐진 뒤의 최종 크기"를 계산해서 얼굴을 맞춘다 (사진이 튀지 않도록) */
function finalSizes(ps) {
  const scr = ps[0].parentElement, cs = getComputedStyle(scr), on = ps.find(b => b.classList.contains('on')) || ps[0], off = ps.find(b => b !== on) || on;
  if (cs.display !== 'flex') { const a = on.getBoundingClientRect(), b = off.getBoundingClientRect(); return { on: a, off: b }; }
  const grow = cls => { const e = document.createElement('button'); e.className = cls; e.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;transition:none'; scr.appendChild(e); const g = parseFloat(getComputedStyle(e).flexGrow); e.remove(); return g >= 0 ? g : 1; };
  const gOn = grow('poster on'), gOff = grow('poster'), n = ps.length, gap = parseFloat(cs.columnGap) || 0;
  const avail = scr.clientWidth - gap * (n - 1), total = gOn + gOff * (n - 1) || 1, h = scr.clientHeight;
  return { on: { width: avail * gOn / total, height: h }, off: { width: avail * gOff / total, height: h } };
}
function aimAll() {
  const ps = $$('.poster', root); if (!ps.length) return;
  const f = finalSizes(ps), onR = f.on, offR = f.off; if (!onR.width || !offR.width) return;
  ps.forEach((b, j) => {
    const q = P[j], w = q.wide && q.wide.src ? q.wide : q.portrait;
    aimImg($('.narrow', b), q.portrait, offR.width, offR.height, .5, .34);
    const at = w.at || { x: .5, y: .4 };
    aimImg($('.wide', b), w, onR.width, onR.height, at.x, at.y, w.zoom);
  });
}
let rz = 0; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(aimAll, 120); });

/* ==========================================================================
   창 (프로필 · 사진첩 · 사진 뷰어)
   ========================================================================== */
function show(name, content, back, cls, tools) {
  modal.className = cls || '';
  modal.innerHTML = `<header><button type="button" data-act="back" aria-label="돌아가기">←</button><small>${name}</small><span class="hd-r">${tools || ''}<button type="button" data-act="close" aria-label="닫기">×</button></span></header>${content}`;
  backFn = back || (() => modal.close());
  if (!modal.open) { modal.showModal(); history.pushState({ v: listening ? 1 : 0, m: 1 }, ''); }   // 창이 열리면 기록 한 칸 추가 → 뒤로가기는 창 닫기
  modal.scrollTop = 0; place(); hydrate(modal);
}
const galleryGrid = j => '<div class="grid">' + V[j].items.map((_, k) => pic(k, j)).join('') + '</div>';

function collection() {
  originView = 'all';
  show('PHOTO INDEX', P.map((q, j) => `<div class="album"><br><button type="button" data-act="person" data-j="${j}">${esc(q.nameKo)}　 /　 ${esc(q.nameEn)} ↗</button>${galleryGrid(j)}</div>`).join(''));
}
function detail() {
  originView = 'profile';
  const p = P[i], v = V[i], d = dayOf(p), t = tr(i);
  const work = p.work ? (safeUrl(p.workUrl) ? `<a href="${esc(safeUrl(p.workUrl))}" target="_blank" rel="noopener noreferrer">${esc(p.work)} ↗</a>` : `<span>${esc(p.work)}</span>`) : '';
  const dayLine = d ? `<p class="day">${esc(p.ddayLabel || '')}${p.ddayLabel ? '　' : ''}${d.text}</p>` : (p.ddayLabel ? `<p class="day">${esc(p.ddayLabel)}</p>` : '');
  const rel = d && p.ddayLabel ? `<div class="rel">${pic(v.rel)}<div><small>RELATIONSHIP</small><em>${esc(p.ddayLabel)}</em><p>${d.date} — ${d.text}</p></div></div>` : '';
  show('PERSONA　' + num(i) + ' / ' + pad(N),
    `<section class="info">${pic(0)}<article><small>${roleLine(p)}</small><h2>${titleHTML(p)}</h2><b>${esc(p.nameKo)}</b><p>${esc(p.intro || '')}</p>${work}${dayLine}${t ? `<small>SOUNDTRACK</small><br><em class="song">${esc(songName(i))}</em>` : '<small>미등록 음원</small>'}${player(i)}</article></section>${rel}<div class="album"><small>PHOTOBOOK　 /　 ${v.items.length}</small>${galleryGrid(i)}</div>`);
}

/* 사진 뷰어: 한 장 크게 + 아래 목록, 위쪽에 재생·볼륨, 사진을 누르면 확대 보기 */
function viewer(k) {
  const v = V[i], p = P[i], n = v.items.length;
  photo = (k + n) % n;
  const it = v.items[photo], credit = safeUrl(it.credit);
  const tools = tr(i) ? `<span class="mini" data-p="${i}"><button type="button" class="play" data-act="play" aria-label="재생">▶</button>${volHTML}</span>` : '';
  show(`${esc(p.nameKo)}　${num(photo)} / ${pad(n)}`,
    `<div class="vstage"><img class="full" data-act="openzoom" alt="${esc(p.nameKo)} ${num(photo)}" src="${U(it.src)}"></div>
<div class="row controls"><button type="button" data-act="vprev" aria-label="이전 사진">←</button><span class="mid">${it.label ? `<small>${esc(it.label)}</small>` : ''}${credit ? `<a class="credit" href="${esc(credit)}" target="_blank" rel="noopener noreferrer">${esc(T('creditLabel', 'PROMPT CREDIT'))} ↗</a>` : (it.label ? '' : '<small>AFTERIMAGE</small>')}</span><button type="button" data-act="vnext" aria-label="다음 사진">→</button></div>
<div class="thumbs" role="list">${v.items.map((x, q) => `<button type="button" role="listitem" class="${q === photo ? 'on' : ''}" data-act="vgo" data-k="${q}" aria-label="${num(q)}번 사진"><img alt="" src="${U(x.src)}" loading="lazy" decoding="async"></button>`).join('')}</div>`,
    originView === 'all' ? collection : originView === 'profile' ? detail : () => modal.close(), 'viewer', tools);
  const on = $('.thumbs .on', modal); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
}
modal.addEventListener('close', () => { originView = 'main'; modal.className = ''; place(); if (history.state && history.state.m) { skipPop = true; history.back(); } });
modal.addEventListener('click', e => { if (e.target === modal) modal.close(); });

/* 사진 좌우로 밀어서 넘기기 + 사진 누르면 확대 */
let swipe = null, dragged = false;
modal.addEventListener('pointerdown', e => { swipe = e.target.closest('.vstage') ? { x: e.clientX, y: e.clientY } : null; dragged = false; });
modal.addEventListener('pointerup', e => {
  if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
  if (Math.abs(dx) > 10 || Math.abs(dy) > 10) { dragged = true; setTimeout(() => { dragged = false; }, 0); }
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) viewer(photo + (dx < 0 ? 1 : -1));
});
modal.addEventListener('pointercancel', () => { swipe = null; });

/* ==========================================================================
   사진 확대(원본) 보기 — 휠/버튼으로 확대·축소, 끌어서 이동, 더블클릭 100% 토글, 두 손가락 핀치
   ========================================================================== */
const ZM = {
  on: false, s: 1, fit: 1, tx: 0, ty: 0, nw: 0, nh: 0, ptr: new Map(), pinch0: null, moved: false,
  el: $('#zoom'), stage: $('#z-stage'), img: $('#z-img'), pct: $('#z-pct'),
  src() { return U(V[i].items[photo].src); },
  open() { this.on = true; if (!this.el.open) this.el.showModal(); this.ptr.clear(); this.load(); try { $('#z-close').focus({ preventScroll: true }); } catch (e) {} },
  load() {
    this.img.style.visibility = 'hidden'; this.nw = this.nh = 0;
    this.img.onload = () => { this.nw = this.img.naturalWidth; this.nh = this.img.naturalHeight; this.img.style.width = this.nw + 'px'; this.img.style.height = this.nh + 'px'; this.reset(); this.img.style.visibility = ''; };
    this.img.src = this.src(); if (this.img.complete && this.img.naturalWidth) this.img.onload();
  },
  close() { if (this.el.open) this.el.close(); },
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
    this.img.style.transform = `translate(${this.tx - this.nw * this.s / 2}px,${this.ty - this.nh * this.s / 2}px) scale(${this.s})`;
    this.pct.textContent = Math.round(this.s * 100) + '%';
  },
  zoomAt(ns, cx, cy) {
    const l = this.lim(); ns = clamp(ns, l.min, l.max); const k = ns / this.s;
    this.tx = cx - (cx - this.tx) * k; this.ty = cy - (cy - this.ty) * k; this.s = ns; this.apply();
  },
  rel(e) { const v = this.vp(); return { x: e.clientX - v.l - v.w / 2, y: e.clientY - v.t - v.h / 2 }; },
  go(d) { const n = photo + d; if (n < 0 || n >= V[i].items.length) return; viewer(n); this.load(); }
};
ZM.el.addEventListener('close', () => { ZM.on = false; ZM.img.removeAttribute('src'); ZM.ptr.clear(); });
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
    if (wasTap && ZM.on) { const r = ZM.img.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) ZM.close(); }   // 사진 밖 빈 곳을 누르면 닫기
  });
  st.addEventListener('pointercancel', up);
  st.addEventListener('dblclick', e => { if (!ZM.on || !ZM.nw) return; const p = ZM.rel(e); if (Math.abs(ZM.s - 1) < .02) ZM.zoomAt(ZM.fit, p.x, p.y); else ZM.zoomAt(1, p.x, p.y); });
  const step = f => () => ZM.zoomAt(ZM.s * f, 0, 0);
  $('#z-plus').addEventListener('click', step(1.25)); $('#z-minus').addEventListener('click', step(.8));
  $('#z-fit').addEventListener('click', () => ZM.reset()); $('#z-orig').addEventListener('click', () => ZM.zoomAt(1, 0, 0));
  $('#z-close').addEventListener('click', () => ZM.close());
  document.addEventListener('keydown', e => {
    if (!ZM.on) return; const k = e.key;
    if (k === '+' || k === '=') ZM.zoomAt(ZM.s * 1.25, 0, 0);
    else if (k === '-' || k === '_') ZM.zoomAt(ZM.s * .8, 0, 0);
    else if (k === '0') ZM.reset();
    else if (k === 'ArrowRight') ZM.go(1); else if (k === 'ArrowLeft') ZM.go(-1);
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  window.addEventListener('resize', () => { if (ZM.on && ZM.nw) { const was = Math.abs(ZM.s - ZM.fit) < 1e-3; const v = ZM.vp(); ZM.fit = Math.min(v.w * .94 / ZM.nw, v.h * .86 / ZM.nh); if (was) ZM.s = ZM.fit; ZM.apply(); } });
})();

/* ==========================================================================
   이벤트 (버튼 하나하나에 붙이지 않고 한 곳에서 받음)
   ========================================================================== */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, j = +b.dataset.j, k = +b.dataset.k;
  if (b.tagName === 'INPUT') return;
  if (a === 'poster') { if (i === j) detail(); else choose(j); }
  else if (a === 'prev') choose(i - 1); else if (a === 'next') choose(i + 1);
  else if (a === 'view') view(b.dataset.v === 'record');
  else if (a === 'album') collection();
  else if (a === 'profile') detail();
  else if (a === 'cover') { if (tr(i)) togglePlay(); else demoToggle(); }
  else if (a === 'track') choose(j);
  else if (a === 'person') { choose(j); detail(); }
  else if (a === 'zoomp') { if (j !== i) { i = j; render(); } viewer(k); }
  else if (a === 'vprev') viewer(photo - 1); else if (a === 'vnext') viewer(photo + 1);
  else if (a === 'vgo') viewer(k);
  else if (a === 'openzoom') { if (!dragged) ZM.open(); }
  else if (a === 'back') backFn(); else if (a === 'close') modal.close();
  else if (a === 'play') togglePlay();
  else if (a === 'mute') toggleMute();
  else if (a === 'demo') demoToggle();
  else if (a === 'rep') cycleRep();
  else if (a === 'lyr') { const w = b.closest('.transport'); setLy(w, $('.lyrics', w).hidden); }
  else if (a === 'lyx') setLy(b.closest('.transport'), false);
});
document.addEventListener('input', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'vol') setVol(b.value / 100);
  else if (b.dataset.act === 'seek') { if (isFinite(sound.duration) && owner === i) sound.currentTime = b.value * sound.duration / 1000; }
});
document.addEventListener('pointerdown', e => { lyOpen().forEach(ly => { const w = ly.closest('.transport'); if (!w.contains(e.target)) setLy(w, false); }); }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && lyOpen().length) { e.preventDefault(); e.stopImmediatePropagation(); lyOpen().forEach(ly => setLy(ly.closest('.transport'), false)); return; }
  if (e.target.closest('input,textarea,audio') || ZM.on) return;
  const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!n) return;
  if (!modal.open) choose(i + n); else if ($('.full', modal)) viewer(photo + n);
}, true);

render();
/* ---------- 브라우저 뒤로가기: 사이트를 떠나지 않고 창 닫기 → 이전 화면 순서로 ---------- */
const deep = location.hash;
history.replaceState({ v: listening ? 1 : 0 }, '', location.pathname + location.search);   // 주소의 #표시는 지움
if (deep === '#album') collection();
window.addEventListener('popstate', e => {
  if (skipPop) { skipPop = false; return; }
  if (ZM.el.open) ZM.el.close();
  if (modal.open) modal.close();
  const v = !!(e.state && e.state.v);
  if (v !== listening) view(v, true);
});
window.NightOrbit = { audio: sound, zoom: ZM, personas: P, state: () => ({ i, listening, photo }) };
})();
