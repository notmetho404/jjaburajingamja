/* GALLERY — 작품 캐릭터 짤 갤러리 (인물 지도와 별개) */
(function () {
  'use strict';
  var D = window.SECRET || {}, $ = function (s) { return document.querySelector(s); };
  var clean = function (v) { return typeof v === 'string' ? v.trim() : ''; };
  var items = (Array.isArray(D.items) ? D.items : []).map(function (it) {
    return { src: clean(it && it.src).replace(/^\/+/, ''), label: clean(it && it.label), character: clean(it && it.character), work: clean(it && it.work), credit: clean(it && it.credit) };
  }).filter(function (it) { return it.src; });
  /* 헤더: 본사이트와 같은 로고·메뉴 이름 (data/site.json) */
  function head(S) {
    S = S || {}; var t = function (k, d) { return clean(S[k]) || d; };
    $('#brand-t').textContent = t('brand', 'AFTERIMAGE'); $('#n-cin').textContent = t('tabCinema', '시네마'); $('#n-ost').textContent = t('tabRecord', '음반');
    $('#n-alb').textContent = t('tabAlbum', '사진첩') + ' ↗'; $('#n-gal').textContent = t('galleryLabel', '갤러리') + ' ↗';
  }
  if (location.protocol === 'file:') head(window.NIGHT_ORBIT_DATA && window.NIGHT_ORBIT_DATA.site);
  else fetch('data/site.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : {}; }).then(head, function () { head({}); });
  if (clean(D.title)) { $('#title').textContent = D.title; document.title = D.title; }
  if (clean(D.eyebrow)) $('#eyebrow').textContent = D.eyebrow;
  $('#intro').textContent = clean(D.intro); $('#intro').hidden = !clean(D.intro);
  var bg = clean(D.background);
  if (bg) {
    var r = document.documentElement.style; r.setProperty('--bg-img', 'url("' + new URL(bg.replace(/^\/+/, ''), location.href).href + '")');
    var dim = parseFloat(D.backgroundDim); r.setProperty('--bg-dim', isFinite(dim) ? Math.max(0, Math.min(1, dim)) : .45); $('.bg').classList.add('has-bg');
  }

  /* ----- 필터 ----- */
  var fil = { work: '', character: '' }, view = [];
  var uniq = function (k) { var r = []; items.forEach(function (it) { if (it[k] && r.indexOf(it[k]) < 0) r.push(it[k]); }); return r; };
  function chips(k, label) {
    var vals = uniq(k); if (!vals.length) return;
    var row = document.createElement('div'); row.className = 'chips'; row.dataset.k = k;
    var lb = document.createElement('span'); lb.className = 'lb'; lb.textContent = label; row.appendChild(lb);
    ['전체'].concat(vals).forEach(function (v, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i === 0 ? ' on' : ''); b.textContent = v;
      b.addEventListener('click', function () { fil[k] = i === 0 ? '' : v; [].forEach.call(row.querySelectorAll('.chip'), function (c) { c.classList.toggle('on', c === b); }); render(); });
      row.appendChild(b);
    });
    $('#filters').appendChild(row);
  }
  chips('work', 'WORK'); chips('character', 'CHARACTER');

  /* ----- 그리드 ----- */
  function render() {
    view = items.filter(function (it) { return (!fil.work || it.work === fil.work) && (!fil.character || it.character === fil.character); });
    var g = $('#grid'); g.innerHTML = '';
    view.forEach(function (it, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'card'; b.setAttribute('aria-label', (it.label || it.character || '사진') + ' 크게 보기');
      var im = new Image(); im.src = it.src; im.alt = it.label || ''; im.loading = 'lazy'; im.decoding = 'async'; b.appendChild(im);
      var meta = [it.character, it.work].filter(Boolean).join(' · ');
      if (it.label || meta) { var c = document.createElement('span'); c.className = 'cap'; c.textContent = it.label || meta; if (it.label && meta) { var s = document.createElement('small'); s.textContent = meta; c.appendChild(s); } b.appendChild(c); }
      b.addEventListener('click', function () { open(i); }); g.appendChild(b);
    });
    $('#count').textContent = items.length ? String(view.length).padStart(2, '0') + ' / ' + String(items.length).padStart(2, '0') + ' IMAGES' : '';
    $('#empty').hidden = !!view.length;
  }

  /* ----- 보기 창 (확대·축소·이동) ----- */
  var Z = { on: false, i: 0, s: 1, fit: 1, tx: 0, ty: 0, nw: 0, nh: 0, ptr: new Map(), p0: null, moved: false };
  var lb = $('#lb'), st = $('#stage'), im = $('#img'), pct = $('#pct');
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  function vp() { var r = st.getBoundingClientRect(); return { w: r.width, h: r.height, l: r.left, t: r.top }; }
  function apply() {
    var v = vp(), w = Z.nw * Z.s, h = Z.nh * Z.s, mx = Math.max(0, (w - v.w) / 2), my = Math.max(0, (h - v.h) / 2);
    Z.tx = w <= v.w ? 0 : clamp(Z.tx, -mx, mx); Z.ty = h <= v.h ? 0 : clamp(Z.ty, -my, my);
    im.style.transform = 'translate(' + (Z.tx - w / 2) + 'px,' + (Z.ty - h / 2) + 'px) scale(' + Z.s + ')'; pct.textContent = Math.round(Z.s * 100) + '%';
  }
  function reset() { var v = vp(); Z.fit = Math.min(v.w * .94 / Z.nw, v.h * .84 / Z.nh); Z.s = Z.fit; Z.tx = Z.ty = 0; apply(); }
  function zoomAt(ns, cx, cy) { ns = clamp(ns, Math.min(Z.fit, 1) * .5, Math.max(5, Z.fit * 5)); var k = ns / Z.s; Z.tx = cx - (cx - Z.tx) * k; Z.ty = cy - (cy - Z.ty) * k; Z.s = ns; apply(); }
  function rel(e) { var v = vp(); return { x: e.clientX - v.l - v.w / 2, y: e.clientY - v.t - v.h / 2 }; }
  function show(i) {
    var it = view[i]; if (!it) return; Z.i = i; Z.nw = Z.nh = 0; Z.ptr.clear(); im.style.visibility = 'hidden';
    $('#i-label').textContent = it.label || ''; $('#i-meta').textContent = [it.character, it.work].filter(Boolean).join(' · ');
    var cr = $('#i-credit'); if (/^https?:\/\//i.test(it.credit)) { cr.href = it.credit; cr.textContent = 'PROMPT CREDIT ↗'; cr.hidden = false; } else { cr.hidden = true; cr.removeAttribute('href'); }
    $('#prev').disabled = i === 0; $('#next').disabled = i === view.length - 1;
    im.onload = function () { Z.nw = im.naturalWidth; Z.nh = im.naturalHeight; im.style.width = Z.nw + 'px'; im.style.height = Z.nh + 'px'; reset(); im.style.visibility = ''; };
    im.src = it.src; if (im.complete && im.naturalWidth) im.onload();
  }
  function open(i) { Z.on = true; lb.hidden = false; document.documentElement.style.overflow = 'hidden'; show(i); $('#close').focus({ preventScroll: true }); }
  function close() { if (!Z.on) return; Z.on = false; lb.hidden = true; document.documentElement.style.overflow = ''; im.removeAttribute('src'); }
  st.addEventListener('wheel', function (e) { if (!Z.on || !Z.nw) return; e.preventDefault(); var p = rel(e); zoomAt(Z.s * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), p.x, p.y); }, { passive: false });
  st.addEventListener('pointerdown', function (e) {
    st.setPointerCapture(e.pointerId); Z.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); Z.moved = false; st.classList.add('drag');
    if (Z.ptr.size === 2) { var a = Array.from(Z.ptr.values()); Z.p0 = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), s: Z.s }; }
  });
  st.addEventListener('pointermove', function (e) {
    var p = Z.ptr.get(e.pointerId); if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 5) Z.moved = true;
    if (Z.ptr.size === 2 && Z.p0) { var a = Array.from(Z.ptr.values()), v = vp(); zoomAt(Z.p0.s * Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / Z.p0.d, (a[0].x + a[1].x) / 2 - v.l - v.w / 2, (a[0].y + a[1].y) / 2 - v.t - v.h / 2); }
    else if (Z.ptr.size === 1) { Z.tx += dx; Z.ty += dy; apply(); }
  });
  function up(e) { Z.ptr.delete(e.pointerId); Z.p0 = null; if (!Z.ptr.size) st.classList.remove('drag'); }
  st.addEventListener('pointerup', function (e) {
    var tap = !Z.moved && Z.ptr.size === 1; up(e);
    if (tap) { var r = im.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); }
  });
  st.addEventListener('pointercancel', up);
  st.addEventListener('dblclick', function (e) { if (!Z.nw) return; var p = rel(e); zoomAt(Math.abs(Z.s - 1) < .02 ? Z.fit : 1, p.x, p.y); });
  $('#zp').addEventListener('click', function () { zoomAt(Z.s * 1.25, 0, 0); }); $('#zm').addEventListener('click', function () { zoomAt(Z.s * .8, 0, 0); });
  $('#zf').addEventListener('click', reset); $('#zo').addEventListener('click', function () { zoomAt(1, 0, 0); });
  $('#close').addEventListener('click', close); $('#prev').addEventListener('click', function () { show(Z.i - 1); }); $('#next').addEventListener('click', function () { show(Z.i + 1); });
  document.addEventListener('keydown', function (e) {
    if (!Z.on) return; var k = e.key;
    if (k === 'Escape') close(); else if (k === 'ArrowRight') show(Math.min(view.length - 1, Z.i + 1)); else if (k === 'ArrowLeft') show(Math.max(0, Z.i - 1));
    else if (k === '+' || k === '=') zoomAt(Z.s * 1.25, 0, 0); else if (k === '-' || k === '_') zoomAt(Z.s * .8, 0, 0); else if (k === '0') reset(); else return;
    e.preventDefault();
  });
  window.addEventListener('resize', function () { if (Z.on && Z.nw) { var was = Math.abs(Z.s - Z.fit) < 1e-3, v = vp(); Z.fit = Math.min(v.w * .94 / Z.nw, v.h * .84 / Z.nh); if (was) Z.s = Z.fit; apply(); } });

  render();
})();
