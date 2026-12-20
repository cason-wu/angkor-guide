(function () {
  'use strict';
  var D = null, BY = {}, BM = '';
  var app = document.getElementById('app');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return [].slice.call((el || document).querySelectorAll(sel)); };

  // ---------------------------------------------------------------- settings
  var fs = parseInt(localStorage.getItem('fs') || '17', 10);
  function applyFs() { document.documentElement.style.setProperty('--fs', fs + 'px'); }
  applyFs();

  // ---------------------------------------------------------------- TTS
  var synth = window.speechSynthesis, voice = null, rates = [1, 1.15, 0.85], ri = parseInt(localStorage.getItem('ri') || '0', 10) % 3;
  var tts = { blocks: [], idx: -1, q: [], qi: 0, token: 0, paused: false, on: false };
  var player = $('#player'), plLabel = $('#pl-label'), plPause = $('#pl-pause'), plRate = $('#pl-rate');
  function rateTxt() { return (rates[ri] === 1 ? '1.0' : rates[ri].toFixed(2)) + '×'; }
  plRate.textContent = rateTxt();
  // voices: prefer enhanced / natural Mandarin (Taiwan); the user's pick is remembered
  var GOOD = /Enhanced|Premium|增強|高品質|優化|Natural|Neural|Online|Siri/i;
  function vlang(x) { return String(x.lang || '').replace('_', '-'); }
  // iOS also ships Eloquence voices (Eddy, Flo, Grandma…) and novelty voices in every language; hide them
  var NOVELTY = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Fred|Good News|Jester|Junior|Kathy|Organ|Pipe Organ|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox|Hysterical|Deranged|奶奶|爺爺|祖母|祖父)(\b|\s|（|\(|$)/i;
  function zhVoices() {
    if (!synth) return [];
    var seen = {};
    return synth.getVoices().filter(function (x) {
      if (!/^(zh|cmn|yue)/i.test(vlang(x)) || NOVELTY.test(x.name.trim())) return false;
      var k = x.name + '|' + vlang(x); if (seen[k]) return false; seen[k] = 1; return true;
    });
  }
  function vScore(x) {
    var l = vlang(x), sc = 0;
    if (GOOD.test(x.name)) sc += 100;
    if (/^(zh-TW|cmn-Hant-TW|zh-Hant)/i.test(l)) sc += 40; else if (/^(zh-CN|cmn)/i.test(l)) sc += 20; else if (/^(zh-HK|yue)/i.test(l)) sc += 5;
    if (/Meijia|美佳/.test(x.name)) sc += 6;
    if (x.localService) sc += 2;
    return sc;
  }
  function vLabel(x) {
    var l = vlang(x);
    var where = /TW|Hant/i.test(l) ? '台灣國語' : /HK|yue/i.test(l) ? '粵語' : /CN|cmn|Hans/i.test(l) ? '中國普通話' : l;
    return { name: x.name.replace(/\s*\(.*?\)\s*$/, '') || x.name, where: where, good: GOOD.test(x.name) };
  }
  function pickVoice() {
    var vs = zhVoices(); if (!vs.length) return;
    var saved = localStorage.getItem('voice');
    voice = vs.filter(function (x) { return x.voiceURI === saved; })[0] ||
      vs.slice().sort(function (a, b) { return vScore(b) - vScore(a); })[0];
    if ($('#vlist')) renderVoices();
  }
  if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice); else synth.onvoiceschanged = pickVoice; setTimeout(pickVoice, 600); setTimeout(pickVoice, 2000); }
  function restartReading() {
    if (tts.on && !tts.paused) { var i = tts.idx; tts.token++; synth.cancel(); tts.idx = i - 1; tts.q = []; var my = tts.token; setTimeout(function () { next(my); }, 120); }
  }
  function sample(v) {
    if (!synth) return;
    if (tts.on) stopTTS();
    synth.cancel();
    var u = new SpeechSynthesisUtterance('你好，這是吳哥窟導覽的朗讀聲音。');
    u.lang = vlang(v) || 'zh-TW'; u.voice = v; u.rate = rates[ri]; synth.speak(u);
  }
  function renderVoices() {
    var box = $('#vlist'); if (!box) return;
    var vs = zhVoices().sort(function (a, b) { return vScore(b) - vScore(a); });
    if (!vs.length) { box.innerHTML = '<p class="note">還沒讀到中文語音，請稍等一下再打開，或照下面的方法下載語音。</p>'; return; }
    box.innerHTML = vs.map(function (x, k) {
      var L = vLabel(x), on = voice && voice.voiceURI === x.voiceURI;
      return '<button class="vopt' + (on ? ' on' : '') + '" data-v="' + k + '"><span><b>' + esc(L.name) + '</b>' + (L.good ? '<i class="vb">高品質</i>' : '') +
        '<small>' + esc(L.where) + '</small></span><span class="vp">' + (on ? '✓ 使用中' : '▶︎ 試聽') + '</span></button>';
    }).join('');
    $$('.vopt', box).forEach(function (b) {
      b.onclick = function () {
        var v = vs[+b.dataset.v]; voice = v; localStorage.setItem('voice', v.voiceURI);
        renderVoices(); sample(v);
      };
    });
  }
  var VHINT = '<p class="note">iPhone 的「高品質」聲音和 Siri 的聲音，網頁沒辦法使用，所以不會出現在這裡。想要更自然的聲音，請到 設定 › 輔助使用 › 朗讀內容 › 聲音 › 中文（台灣），下載「美佳（增強版）」等增強版語音，下載後重新打開這個網站就會自動用它。</p>';
  function openVoiceSheet() {
    var sh = $('#sheet');
    sh.innerHTML = '<div class="sh"><div style="display:flex;justify-content:space-between;align-items:center"><b>朗讀聲音</b><button class="ib" id="sh-x">✕</button></div>' +
      '<p class="note">點一個聲音就會試聽並記住，之後都用它。標「高品質」的是增強版或自然語音。</p><div id="vlist"></div>' + VHINT + '</div>';
    sh.hidden = false;
    sh.onclick = function (e) { if (e.target === sh || e.target.id === 'sh-x') sh.hidden = true; };
    pickVoice(); renderVoices();
  }
  function clean(t) { return t.replace(/（[A-Za-z0-9 .,'’\-–&\/]+）/g, '').replace(/[→↗›‹＋－]/g, '，').replace(/\s+/g, ' ').trim(); }
  function chunks(t) {
    var parts = t.replace(/([。！？；])/g, '$1\u0001').split('\u0001'), out = [], buf = '';
    parts.forEach(function (s) { if ((buf + s).length > 140 && buf) { out.push(buf); buf = s; } else buf += s; });
    if (buf.trim()) out.push(buf);
    var res = []; out.forEach(function (c) { while (c.length > 200) { res.push(c.slice(0, 200)); c = c.slice(200); } if (c.trim()) res.push(c); });
    return res;
  }
  function mark() {
    $$('.reading').forEach(function (e) { e.classList.remove('reading'); });
    var b = tts.blocks[tts.idx];
    if (b && b.classList) { b.classList.add('reading'); b.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }
  function next(my) {
    if (my !== tts.token) return;
    if (tts.qi >= tts.q.length) {
      tts.idx++;
      if (tts.idx >= tts.blocks.length) { stopTTS(); return; }
      var b = tts.blocks[tts.idx];
      tts.q = chunks(clean(typeof b === 'string' ? b : b.textContent)); tts.qi = 0; mark();
      if (!tts.q.length) { next(my); return; }
    }
    var u = new SpeechSynthesisUtterance(tts.q[tts.qi++]);
    u.lang = voice ? vlang(voice) : 'zh-TW'; if (voice) u.voice = voice; u.rate = rates[ri];
    u.onend = function () { next(my); };
    u.onerror = function (e) { if (e.error !== 'interrupted' && e.error !== 'canceled') next(my); };
    synth.speak(u);
  }
  function readEl(el, label) {
    if (!synth) { toast('這個瀏覽器不支援朗讀'); return; }
    var blocks = $$('h2,h3,p,li,blockquote,td', el).filter(function (x) {
      return !x.closest('figure') && !x.querySelector('p,li') && !x.closest('.rd') && x.textContent.trim().length > 1;
    });
    if (!blocks.length) blocks = [el];
    tts.token++; synth.cancel();
    tts.blocks = blocks; tts.idx = -1; tts.q = []; tts.qi = 0; tts.paused = false; tts.on = true;
    plLabel.textContent = '🔊 ' + label; plPause.textContent = '❚❚'; player.hidden = false;
    var my = tts.token; setTimeout(function () { next(my); }, 120);
  }
  function stopTTS() {
    tts.token++; if (synth) synth.cancel(); tts.on = false; tts.idx = -1; mark(); player.hidden = true;
  }
  plPause.onclick = function () {
    if (!tts.on) return;
    if (tts.paused) { synth.resume(); tts.paused = false; plPause.textContent = '❚❚'; }
    else { synth.pause(); tts.paused = true; plPause.textContent = '▶︎'; }
  };
  $('#pl-stop').onclick = stopTTS;
  plRate.onclick = function () {
    ri = (ri + 1) % 3; localStorage.setItem('ri', ri); plRate.textContent = rateTxt();
    restartReading();
  };
  $('#pl-voice').onclick = openVoiceSheet;
  window.addEventListener('pagehide', function () { if (synth) synth.cancel(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-read]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var tgt = document.getElementById(b.dataset.read); if (tgt) readEl(tgt, b.dataset.label || '');
  });

  // ---------------------------------------------------------------- toast & sheet
  var toastT;
  function toast(t, ms) { var el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, ms || 2200); }
  function openSheet() {
    var sh = $('#sheet');
    sh.innerHTML = '<div class="sh"><div style="display:flex;justify-content:space-between;align-items:center"><b>設定與說明</b><button class="ib" id="sh-x">✕</button></div>' +
      '<h3>字的大小</h3><button class="ib" data-f="-1">A−</button> <button class="ib" data-f="1">A＋</button> <span class="note" id="fsv">' + fs + 'px</span>' +
      '<h3>離線資料</h3><div id="off-t" class="note">檢查中…</div><div class="prog"><i id="off-b"></i></div><button class="btn" id="off-go" hidden>下載全部照片供離線使用</button>' +
      '<h3>怎麼裝到 iPhone</h3><ol><li>用 Safari 打開這個網站，按分享鈕 › 加入主畫面。</li><li>從主畫面打開「吳哥導覽」，在 Wi-Fi 下等上面的離線進度到 100%。主畫面的 App 和 Safari 各存一份，要在主畫面的 App 裡下載。</li></ol>' +
      '<h3>朗讀（聽的導覽）</h3><p class="note">目前聲音：<b id="vcur">' + (voice ? esc(vLabel(voice).name) : '系統預設') + '</b></p><button class="btn" id="vpick">選擇朗讀聲音</button>' +
      '<ul><li>按任何一段的「🔊 朗讀」，用手機內建語音念，不需網路。</li><li>下方黑色播放列可暫停、停止、切換語速，🗣 可換聲音。</li><li>沒有聲音：確認側邊靜音開關。</li><li>螢幕鎖定時可能會停，聽的時候讓螢幕亮著。</li></ul>' + VHINT +
      '<h3>資料來源</h3><p class="note">景點導覽文字來自你的旅遊筆記；照片多來自 Wikimedia Commons，作者與授權在照片放大後點 ⓘ 查看。地圖底圖 © <a class="ext" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者（ODbL）。區域分類與建議停留時間參考 <a class="ext" target="_blank" rel="noopener" href="' + esc(D.stopasia) + '">StopAsia 包車行程</a>。開放時間、票價與修復範圍以現場公告為準。</p></div>';
    sh.hidden = false;
    sh.onclick = function (e) { if (e.target === sh || e.target.id === 'sh-x') sh.hidden = true; };
    $('#vpick').onclick = function (e) { e.stopPropagation(); openVoiceSheet(); };
    $$('[data-f]', sh).forEach(function (b) { b.onclick = function () { fs = Math.max(14, Math.min(26, fs + parseInt(b.dataset.f, 10))); localStorage.setItem('fs', fs); applyFs(); $('#fsv').textContent = fs + 'px'; }; });
    offline.render();
  }

  // ---------------------------------------------------------------- offline downloader
  var offline = {
    have: 0, total: 0, running: false, done: false, missing: [], cache: null, failed: 0,
    init: function () {
      if (!('caches' in window)) return;
      fetch('precache.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (pc) {
        var all = pc.core.concat(pc.images);
        offline.total = all.length;
        return caches.open('angkor-' + pc.version).then(function (c) {
          offline.cache = c;
          return Promise.all(all.map(function (u) { return c.match(u).then(function (r) { if (r) offline.have++; else offline.missing.push(u); }); }));
        });
      }).then(function () {
        offline.render();
        if (offline.missing.length && navigator.onLine) offline.run();
      }).catch(function () {});
    },
    run: function () {
      if (offline.running || !offline.cache) return;
      offline.running = true; offline.failed = 0;
      var list = offline.missing.slice(), i = 0, act = 0, c = offline.cache;
      offline.missing = [];
      function step() {
        while (act < 4 && i < list.length) {
          (function (u) {
            act++;
            fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return c.put(u, r); })
              .then(function () { offline.have++; }, function () { offline.failed++; offline.missing.push(u); })
              .then(function () { act--; offline.render(); if (i >= list.length && act === 0) { offline.running = false; offline.render(); } else step(); });
          })(list[i++]);
        }
      }
      step();
    },
    render: function () {
      var pct = offline.total ? Math.round(offline.have * 100 / offline.total) : 0;
      var t = $('#off-t'), b = $('#off-b'), g = $('#off-go');
      var msg = !offline.total ? '無法讀取清單（請先連上網路打開一次）' :
        pct >= 100 ? '✓ 全部 ' + offline.total + ' 個檔案都已存在這支手機，可離線使用' :
          (offline.running ? '下載中… ' : '已離線儲存 ') + offline.have + ' / ' + offline.total + '（' + pct + '%）' + (offline.failed && !offline.running ? '，有 ' + offline.failed + ' 個失敗，請重試' : '');
      if (t) { t.textContent = msg; b.style.width = pct + '%'; g.hidden = offline.running || pct >= 100; g.onclick = offline.run; g.textContent = offline.failed ? '重試下載' : '下載全部照片供離線使用'; }
      var badge = $('#offbadge');
      if (badge) badge.textContent = pct >= 100 ? '✓ 離線可用' : (offline.total ? '離線 ' + pct + '%' : '');
    }
  };

  // ---------------------------------------------------------------- map
  var map = { vb: null, svg: null, region: null, sel: null };
  function regionOf(slug) { return BY[slug].region; }
  function fitBox(rid) {
    var r = D.regions.filter(function (x) { return x.id === rid; })[0];
    var pts = r.slugs.map(function (s) { return BY[s]; });
    if (rid === 'outer' || rid === 'far') pts = pts.concat(D.refs);
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.min.apply(0, xs), x1 = Math.max.apply(0, xs), y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys);
    var w = Math.max(x1 - x0, 250), h = Math.max(y1 - y0, 250), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    var el = map.svg.parentNode, ar = el.clientWidth / Math.max(el.clientHeight, 1);
    w *= 1.35; h *= 1.35;
    if (w / h < ar) w = h * ar; else h = w / ar;
    return { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
  }
  function setVB(vb) {
    map.vb = vb;
    map.svg.setAttribute('viewBox', vb.x + ' ' + vb.y + ' ' + vb.w + ' ' + vb.h);
    var el = map.svg.parentNode, upp = Math.max(vb.w / el.clientWidth, vb.h / el.clientHeight);
    $$('.mk,.ref', map.svg).forEach(function (g) { g.setAttribute('transform', 'translate(' + g.dataset.x + ',' + g.dataset.y + ') scale(' + upp + ')'); });
    $$('.bm path', map.svg).forEach(function (p) { p.style.strokeWidth = ''; });
    var bm = $('.bm', map.svg); if (bm) bm.style.setProperty('--u', upp);
    $$('.bm .r1', map.svg).forEach(function (p) { p.style.strokeWidth = Math.max(3.5 * upp, 6); });
    $$('.bm .r2', map.svg).forEach(function (p) { p.style.strokeWidth = Math.max(2.2 * upp, 3); });
    $$('.bm .wl', map.svg).forEach(function (p) { p.style.strokeWidth = Math.max(2 * upp, 2); p.style.strokeDasharray = (6 * upp) + ' ' + (4 * upp); });
    $$('.bm .rv', map.svg).forEach(function (p) { p.style.strokeWidth = Math.max(2.5 * upp, 3); });
  }
  function animateTo(vb) {
    var a = map.vb, t0 = performance.now(), dur = 380;
    if (!a) { setVB(vb); return; }
    function f(t) {
      var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 3);
      setVB({ x: a.x + (vb.x - a.x) * k, y: a.y + (vb.y - a.y) * k, w: a.w + (vb.w - a.w) * k, h: a.h + (vb.h - a.h) * k });
      if (k < 1) requestAnimationFrame(f);
    }
    requestAnimationFrame(f);
  }
  function zoomAt(f, px, py) {
    var vb = map.vb, el = map.svg.parentNode, rect = el.getBoundingClientRect();
    var upp = Math.max(vb.w / rect.width, vb.h / rect.height);
    var ox = vb.x + (vb.w - rect.width * upp) / 2, oy = vb.y + (vb.h - rect.height * upp) / 2;
    var ux = ox + (px - rect.left) * upp, uy = oy + (py - rect.top) * upp;
    var nw = Math.max(60, Math.min(60000, vb.w * f)), k = nw / vb.w, nh = vb.h * k;
    setVB({ x: ux - (ux - vb.x) * k, y: uy - (uy - vb.y) * k, w: nw, h: nh });
  }
  function gestures(el) {
    var pts = {}, last = null, moved = 0;
    function arr() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    el.addEventListener('pointerdown', function (e) { pts[e.pointerId] = { x: e.clientX, y: e.clientY }; last = null; moved = 0; el.setPointerCapture && el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      var p = pts[e.pointerId], a = arr();
      if (a.length === 1) {
        var dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
        var vb = map.vb, rect = el.getBoundingClientRect(), upp = Math.max(vb.w / rect.width, vb.h / rect.height);
        setVB({ x: vb.x - dx * upp, y: vb.y - dy * upp, w: vb.w, h: vb.h });
      } else if (a.length === 2) {
        var o = a[0] === p ? a[1] : a[0];
        var d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (d0 > 0 && d1 > 0) zoomAt(d0 / d1, (e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
        moved += 20;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    function up(e) { delete pts[e.pointerId]; }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.deltaY > 0 ? 1.15 : 0.87, e.clientX, e.clientY); }, { passive: false });
    el.addEventListener('click', function (e) {
      if (moved > 12) return;
      var g = e.target.closest('.mk'); if (!g) return;
      var s = g.dataset.slug;
      if (regionOf(s) !== map.region) { location.hash = '#/r/' + regionOf(s) + '/' + s; return; }
      if (map.sel === s) { location.hash = '#/a/' + s; return; }
      select(s, true);
    });
  }
  function select(slug, scroll) {
    map.sel = slug;
    $$('.mk', map.svg).forEach(function (g) { g.classList.toggle('sel', g.dataset.slug === slug); });
    var g = $('.mk[data-slug="' + slug + '"]', map.svg); if (g) g.parentNode.appendChild(g);
    $$('.sc').forEach(function (c) { c.classList.toggle('sel', c.dataset.slug === slug); });
    if (scroll) { var c = $('.sc[data-slug="' + slug + '"]'); if (c) c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }
    history.replaceState(null, '', '#/r/' + map.region + '/' + slug);
    // keep selected point in view
    var p = BY[slug], vb = map.vb;
    if (vb && (p.x < vb.x || p.x > vb.x + vb.w || p.y < vb.y || p.y > vb.y + vb.h)) animateTo({ x: p.x - vb.w / 2, y: p.y - vb.h / 2, w: vb.w, h: vb.h });
  }

  function viewHome(rid, slug) {
    stopTTS();
    rid = rid || localStorage.getItem('region') || 'small';
    if (!D.regions.some(function (r) { return r.id === rid; })) rid = 'small';
    localStorage.setItem('region', rid);
    var R = D.regions.filter(function (r) { return r.id === rid; })[0];
    var tabs = D.regions.map(function (r) { return '<button class="tab' + (r.id === rid ? ' on' : '') + '" data-r="' + r.id + '">' + esc(r.name) + '</button>'; }).join('');
    var dims = '', acts = '';
    D.sites.forEach(function (s) {
      var on = s.region === rid, n = R.slugs.indexOf(s.slug) + 1;
      var g = '<g class="mk' + (on ? '' : ' dim') + '" data-slug="' + s.slug + '" data-x="' + s.x + '" data-y="' + s.y + '"><circle r="12"/>' +
        (on ? '<text class="n">' + n + '</text>' + label(s) : '') + '</g>';
      if (on) acts += g; else dims += g;
    });
    // dimmed first so active markers draw on top
    var refs = D.refs.map(function (p) { return '<g class="ref" data-x="' + p.x + '" data-y="' + p.y + '"><circle r="5"/><text x="9" y="4">' + esc(p.name) + '</text></g>'; }).join('');
    var cards = R.slugs.map(function (sl, i) {
      var s = BY[sl];
      return '<a class="sc" data-slug="' + sl + '" href="#/a/' + sl + '">' + (s.hero ? '<img src="' + s.hero.th + '" alt="" loading="lazy">' : '') +
        '<span class="tx"><b><span class="num">' + (i + 1) + '</span> ' + esc(s.name) + '</b><small>' + esc(s.hook || s.sub) + '</small>' +
        '<i>' + s.spots.length + ' 個看點' + (s.stay ? '・停留 ' + esc(s.stay) : '') + '</i></span></a>';
    }).join('');
    app.innerHTML = '<div class="home"><div class="bar"><span class="ib" style="visibility:hidden">⚙︎</span><span class="t">吳哥窟景點導覽 <small id="offbadge" class="note"></small></span><button class="ib" id="gear" aria-label="設定">⚙︎</button></div>' +
      '<div class="tabs">' + tabs + '</div>' +
      '<div class="mapwrap" id="mapw"><svg id="map" preserveAspectRatio="xMidYMid meet">' + BM + refs +
      '<g class="dims">' + dims + '</g><g class="acts">' + acts + '</g>' +
      '</svg><div class="mapbtn"><button id="zin" aria-label="放大">＋</button><button id="zout" aria-label="縮小">－</button><button id="zfit" aria-label="全區">⤢</button></div>' +
      '<span class="osm">示意圖・底圖 © OpenStreetMap</span></div>' +
      '<div class="strip" id="strip">' + cards + '</div></div>';
    map.svg = $('#map'); map.region = rid; map.vb = null;
    setVB(fitBox(rid));
    gestures($('#mapw'));
    $$('.tab').forEach(function (b) { b.onclick = function () { location.hash = '#/r/' + b.dataset.r; }; });
    $('#gear').onclick = openSheet;
    var mw = $('#mapw');
    $('#zin').onclick = function () { var r = mw.getBoundingClientRect(); zoomAt(0.6, r.left + r.width / 2, r.top + r.height / 2); };
    $('#zout').onclick = function () { var r = mw.getBoundingClientRect(); zoomAt(1.6, r.left + r.width / 2, r.top + r.height / 2); };
    $('#zfit').onclick = function () { animateTo(fitBox(rid)); };
    // strip scroll -> select
    var strip = $('#strip'), st;
    strip.addEventListener('scroll', function () {
      clearTimeout(st); st = setTimeout(function () {
        var mid = strip.scrollLeft + strip.clientWidth / 2, best = null, bd = 1e9;
        $$('.sc', strip).forEach(function (c) { var d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = c; } });
        if (best && best.dataset.slug !== map.sel) select(best.dataset.slug, false);
      }, 140);
    });
    select(slug && BY[slug] && BY[slug].region === rid ? slug : R.slugs[0], !!slug);
    offline.render();
  }
  var LBL = { 'phimeanakas': [-16, 5, 'end'], 'baphuon': [-16, 8, 'end'], 'victory-gate': [-16, -4, 'end'], 'elephant-terrace': [16, 12, 'start'],
    'leper-king-terrace': [16, -2, 'start'], 'chau-say-tevoda': [-16, 16, 'end'], 'thommanon': [16, -4, 'start'], 'prasat-prei': [16, 14, 'start'],
    'banteay-prei': [-16, -2, 'end'], 'preah-ko': [16, 16, 'start'], 'bakong': [16, 10, 'start'], 'lolei': [16, -4, 'start'], 'roluos': [-16, -10, 'end'], 'srah-srang': [16, 12, 'start'] };
  function label(s) { var o = LBL[s.slug] || [16, 5, 'start']; return '<text class="l" x="' + o[0] + '" y="' + o[1] + '" text-anchor="' + o[2] + '">' + esc(shortName(s.name)) + '</text>'; }
  function shortName(n) { return n.replace(/（[^）]*）/g, '').replace(/｜.*/, ''); }

  // ---------------------------------------------------------------- site
  function regionList(s) { return D.regions.filter(function (r) { return r.id === s.region; })[0].slugs; }
  function viewSite(slug, tab) {
    stopTTS();
    var s = BY[slug]; if (!s) { location.hash = '#/'; return; }
    tab = tab || 'spots';
    var L = regionList(s), i = L.indexOf(slug), prev = L[i - 1], nxt = L[i + 1];
    var R = D.regions.filter(function (r) { return r.id === s.region; })[0];
    var tabs = [['spots', '看點 ' + s.spots.length]];
    if (s.story.length || s.lead) tabs.push(['story', '故事']);
    if (s.photos.length) tabs.push(['photos', '照片 ' + s.photos.length]);
    if (hasPrac(s)) tabs.push(['info', '實用']);
    if (!tabs.some(function (t) { return t[0] === tab; })) tab = 'spots';
    app.innerHTML = '<div class="bar"><a class="ib" href="#/r/' + s.region + '/' + slug + '" aria-label="回地圖">‹ 地圖</a><span class="t">' + esc(shortName(s.name)) + '</span>' +
      '<a class="ib" ' + (prev ? 'href="#/a/' + prev + '/' + tab + '"' : 'disabled') + ' aria-label="上一個景點">‹</a>' +
      '<a class="ib" ' + (nxt ? 'href="#/a/' + nxt + '/' + tab + '"' : 'disabled') + ' aria-label="下一個景點">›</a>' +
      '<button class="ib" id="gear" aria-label="設定">⚙︎</button></div>' +
      '<div class="hero" style="background-image:url(\'' + (s.hero ? s.hero.src : '') + '\')"><div class="ht"><h1>' + esc(s.name) + '</h1>' +
      (s.sub ? '<p>' + esc(s.sub) + '</p>' : '') + '<span class="chip">' + esc(R.name) + ' ' + (i + 1) + '/' + L.length + '</span>' + (s.stay ? '<span class="chip">建議停留 ' + esc(s.stay) + '</span>' : '') + '</div>' +
      (s.hero && credit(s.hero.src) ? '<button class="cr" data-cr="' + s.hero.src + '" aria-label="照片來源">ⓘ</button>' : '') + '</div>' +
      '<div class="stabs">' + tabs.map(function (t) { return '<button class="stab' + (t[0] === tab ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="panel" id="panel"></div>';
    $('#gear').onclick = openSheet;
    bindCredits(app);
    $$('.stab').forEach(function (b) { b.onclick = function () { history.replaceState(null, '', '#/a/' + slug + '/' + b.dataset.t); renderPanel(s, b.dataset.t); $$('.stab').forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    renderPanel(s, tab);
    window.scrollTo(0, 0);
    swipeNav(app, prev ? '#/a/' + prev + '/' + tab : null, nxt ? '#/a/' + nxt + '/' + tab : null, '.hero');
  }
  function renderPanel(s, tab) {
    stopTTS();
    var p = $('#panel'), h = '';
    if (tab === 'spots') {
      // overview map(s) with every spot's number placed on the site plan
      var groups = {};
      s.spots.forEach(function (sp, i) {
        if (sp.loc && sp.loc.id != null && s.views[sp.loc.v]) {
          var k = sp.loc.v + '|' + sp.loc.id;
          (groups[k] = groups[k] || { v: sp.loc.v, x: sp.loc.x, y: sp.loc.y, label: sp.loc.label, n: [] }).n.push(i + 1);
        }
      });
      var used = {};
      Object.keys(groups).forEach(function (k) { used[groups[k].v] = 1; });
      // nudge pins that would overlap so each number stays tappable
      var gl = Object.keys(groups).map(function (k) { return groups[k]; });
      gl.forEach(function (a, i) {
        gl.slice(0, i).forEach(function (b) {
          if (a.v === b.v && Math.abs(a.x - b.x) < 0.07 && Math.abs(a.y - b.y) < 0.05) { a.y = b.y + 0.06; }
        });
      });
      var vlist = Object.keys(used).map(Number);
      if (!vlist.length && s.views.length) vlist = [0];
      h += vlist.map(function (vi) {
        var v = s.views[vi];
        var pins = Object.keys(groups).filter(function (k) { return groups[k].v === vi; }).map(function (k) {
          var g = groups[k];
          return '<a class="opin" href="#/a/' + s.slug + '/s/' + g.n[0] + '" style="left:' + (g.x * 100) + '%;top:' + (g.y * 100) + '%" title="' + esc(g.label) + '">' + g.n.join('·') + '</a>';
        }).join('');
        return '<div class="omap"><img src="' + v.src + '" alt="位置圖" data-ov="' + vi + '">' + pins + '</div>';
      }).join('');
      if (vlist.length) h += '<p class="note omnote">紅色數字＝下面的看點編號，點數字直接打開。沒有標在圖上的看點，是資料裡沒有可靠位置。</p>';
      h += s.spots.map(function (sp, i) {
        var im = sp.imgs[0];
        var where = (sp.loc && sp.loc.id != null ? '📍 ' + esc(sp.loc.label) : '📍 圖上沒有單獨標號，看內文描述') +
          (sp.stories && sp.stories.length ? '・含 ' + sp.stories.length + ' 段故事' : '') + (sp.imgs.length > 1 ? '・' + sp.imgs.length + ' 張照片' : '');
        return '<a class="spl" href="#/a/' + s.slug + '/s/' + (i + 1) + '">' + (im ? '<img src="' + im.th + '" alt="" loading="lazy">' : '<span class="ph">' + (i + 1) + '</span>') +
          '<span><b><span class="num">' + (i + 1) + '</span> ' + esc(sp.h) + '</b><small>' + esc(sp.pv) + '</small><small class="wh">' + where + '</small></span></a>';
      }).join('');
      if (s.spotIntro) h += '<details class="acc"><summary><b>到了現場怎麼看</b><small>整體參觀順序與提醒</small></summary><div class="in" id="si">' +
        '<button class="rd" data-read="si" data-label="現場怎麼看">🔊 朗讀</button>' + s.spotIntro + '</div></details>';
      if (!s.spots.length) h += '<p class="note">這篇沒有分看點，請看「故事」。</p>';
    } else if (tab === 'story') {
      if (s.lead) h += '<div class="card" id="lead"><button class="rd" data-read="lead" data-label="' + esc(shortName(s.name)) + '開場">🔊 朗讀</button>' + s.lead + '</div>';
      h += s.story.map(function (st, i) {
        return '<details class="acc"><summary><b>' + esc(st.h) + '</b><small>' + esc(st.pv) + '</small></summary><div class="in" id="st' + i + '">' +
          '<button class="rd" data-read="st' + i + '" data-label="' + esc(st.h) + '">🔊 朗讀這段</button>' + st.html + '</div></details>';
      }).join('');
    } else if (tab === 'photos') {
      h += '<p class="note">這些照片沒有對應到單一看點。點照片看大圖，ⓘ 是作者與授權。</p>';
      h += '<div class="grid">' + s.photos.map(function (ph, i) { return '<img src="' + ph.th + '" alt="' + esc(capt(ph.alt)) + '" loading="lazy" data-g="' + i + '">'; }).join('') + '</div>';
    } else {
      var P = s.prac || {};
      if (P['重點']) h += '<div class="card pr"><b>一句話重點</b><p>' + P['重點'] + '</p></div>';
      var finds = P['現場找'] || [];
      var tipSpots = s.spots.map(function (sp, i) { return sp.tips && sp.tips.length ? i + 1 : 0; }).filter(Boolean);
      if (finds.length || tipSpots.length) {
        h += '<div class="card pr"><b>現場可以找</b><ul>' + finds.map(function (t) { return '<li>' + t + '</li>'; }).join('') +
          tipSpots.map(function (n) { var sp = s.spots[n - 1]; return '<li>' + sp.tips.join('；') + ' <a href="#/a/' + s.slug + '/s/' + n + '">→ 看點 ' + n + '</a></li>'; }).join('') + '</ul></div>';
      }
      if (P['提醒']) h += '<div class="card pr"><b>提醒</b><p>' + P['提醒'] + '</p></div>';
      if (P['規範']) h += '<details class="acc"><summary><b>參觀規範</b><small>服裝、行為與限制</small></summary><div class="in">' + P['規範'] + '</div></details>';
      if (P['重點'] || P['提醒'] || finds.length || tipSpots.length) h += '<p class="note">重點、現場可以找與提醒整理自 <a class="ext" target="_blank" rel="noopener" href="' + esc(D.stopasia) + '">StopAsia 包車業者介紹</a>，未另行查證；開放時間與封閉範圍以現場公告為準。</p>';
      if (s.lat) h += '<a class="btn" target="_blank" rel="noopener" href="https://maps.apple.com/?ll=' + s.lat + ',' + s.lon + '&q=' + encodeURIComponent(shortName(s.name)) + '">📍 用 Apple 地圖導航到這裡</a>';
    }
    p.innerHTML = h;
    $$('[data-g]', p).forEach(function (im) { im.onclick = function () { lightbox(s.photos, +im.dataset.g); }; });
    $$('[data-ov]', p).forEach(function (im) { im.onclick = function () { lightbox([{ src: im.getAttribute('src'), alt: '位置圖' }], 0); }; });
    $$('figure img[data-zoom]', p).forEach(function (im) { im.onclick = function () { lightbox([{ src: im.getAttribute('src'), alt: im.alt }], 0); }; });
    $$('figure figcaption', p).forEach(function (fc) { fc.textContent = capt(fc.textContent); });
  }

  // ---------------------------------------------------------------- spots carousel
  function viewSpot(slug, n) {
    stopTTS();
    var s = BY[slug]; if (!s || !s.spots.length) { location.hash = '#/a/' + slug; return; }
    n = Math.max(1, Math.min(s.spots.length, n || 1));
    var slides = s.spots.map(function (sp, i) {
      var pics = sp.imgs.length ? '<div class="pics' + (sp.imgs.length > 1 ? ' many' : '') + '">' + sp.imgs.map(function (im, j) { return '<img src="' + im.src + '" alt="' + esc(im.alt) + '" data-i="' + i + '" data-j="' + j + '">'; }).join('') + '</div>' +
        '<div class="cap">' + esc(capt(sp.imgs[0].alt)) + (sp.imgs.length > 1 ? '（左右滑看 ' + sp.imgs.length + ' 張）' : '') + '</div>' : '';
      var loc = '';
      if (sp.loc && sp.loc.id != null && s.views && s.views[sp.loc.v]) {
        var v = s.views[sp.loc.v], has = sp.loc.id != null;
        loc = '<div class="loc"><div class="locmap" data-i="' + i + '" data-src="' + v.src + '" data-w="' + v.w + '" data-h="' + v.h + '"' +
          (has ? ' data-x="' + sp.loc.x + '" data-y="' + sp.loc.y + '"' : '') + '>' + (has ? '<i class="ring"></i>' : '') + '<span class="zm">⤢ 看全圖</span></div>' +
          '<div class="cap">📍 ' + esc(sp.loc.label) + '（大約範圍，不是精確拍照點）</div></div>';
      }
      return '<section class="sl">' + pics + '<div class="bd" id="sp' + i + '"><h2><span class="num">' + (i + 1) + '</span><span>' + esc(sp.h) + '</span></h2>' +
        '<button class="rd" data-read="sp' + i + '" data-label="' + esc(sp.h) + '">🔊 朗讀這個看點</button>' + loc +
        (sp.tips && sp.tips.length ? '<div class="tip"><b>現場可以找</b><ul>' + sp.tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul><small>整理自 StopAsia 包車業者介紹</small></div>' : '') + sp.html +
        (sp.stories || []).map(function (st, k) {
          return '<details class="acc"><summary><b>相關故事：' + esc(st.h) + '</b><small>' + esc(st.pv) + '</small></summary><div class="in" id="sps' + i + '_' + k + '">' +
            '<button class="rd" data-read="sps' + i + '_' + k + '" data-label="' + esc(st.h) + '">🔊 朗讀這段</button>' + st.html + '</div></details>';
        }).join('') + '</div></section>';
    }).join('');
    app.innerHTML = '<div class="spv"><div class="bar"><a class="ib" href="#/a/' + slug + '/spots" aria-label="回景點">✕</a><span class="t" id="spt"></span><button class="ib" id="sprev" aria-label="上一個看點">‹</button><button class="ib" id="snext" aria-label="下一個看點">›</button></div>' +
      '<div class="car" id="car">' + slides + '</div><div class="swipehint">左右滑動切換看點</div><div class="dots" id="dots">' + s.spots.map(function () { return '<i></i>'; }).join('') + '</div></div>';
    var car = $('#car'), cur = n - 1;
    function upd(i) {
      cur = i;
      $('#spt').textContent = shortName(s.name) + '・看點 ' + (i + 1) + '/' + s.spots.length;
      $$('#dots i').forEach(function (d, k) { d.classList.toggle('on', k === i); });
      $('#sprev').disabled = i === 0; $('#snext').disabled = i === s.spots.length - 1;
      history.replaceState(null, '', '#/a/' + slug + '/s/' + (i + 1));
    }
    requestAnimationFrame(function () { car.scrollLeft = cur * car.clientWidth; upd(cur); });
    var t;
    car.addEventListener('scroll', function () {
      clearTimeout(t); t = setTimeout(function () { var i = Math.round(car.scrollLeft / car.clientWidth); if (i !== cur) { stopTTS(); upd(i); } }, 90);
    });
    function go(i) { car.scrollTo({ left: i * car.clientWidth, behavior: 'smooth' }); }
    $('#sprev').onclick = function () { go(Math.max(0, cur - 1)); };
    $('#snext').onclick = function () { go(Math.min(s.spots.length - 1, cur + 1)); };
    function layoutLoc() {
      $$('.locmap', car).forEach(function (m) {
        var W = +m.dataset.w, H = +m.dataset.h, cw = m.clientWidth, has = m.dataset.x != null;
        if (!cw) return;
        var sc = has ? (cw * 2.2) / W : cw / W, bw = W * sc, bh = H * sc, ch = has ? Math.min(cw * 0.72, 300) : bh;
        m.style.height = ch + 'px'; m.style.backgroundImage = 'url(' + m.dataset.src + ')'; m.style.backgroundSize = bw + 'px ' + bh + 'px';
        if (has) {
          var mx = +m.dataset.x * bw, my = +m.dataset.y * bh;
          var ox = Math.max(0, Math.min(bw - cw, mx - cw / 2)), oy = Math.max(0, Math.min(bh - ch, my - ch / 2));
          m.style.backgroundPosition = (-ox) + 'px ' + (-oy) + 'px';
          var r = $('.ring', m); r.style.left = (mx - ox) + 'px'; r.style.top = (my - oy) + 'px';
        } else m.style.backgroundPosition = '0 0';
        m.onclick = function () { lightbox([{ src: m.dataset.src, alt: m.nextElementSibling ? m.nextElementSibling.textContent : '' }], 0); };
      });
    }
    requestAnimationFrame(layoutLoc);
    window.addEventListener('resize', layoutLoc);
    $$('.pics img', car).forEach(function (im) { im.onclick = function () { var sp = s.spots[+im.dataset.i]; lightbox(sp.imgs, +im.dataset.j); }; });
    $$('figure img[data-zoom]', car).forEach(function (im) { im.onclick = function () { lightbox([{ src: im.getAttribute('src'), alt: im.alt }], 0); }; });
    $$('figure figcaption', car).forEach(function (fc) { fc.textContent = capt(fc.textContent); });
  }

  // ---------------------------------------------------------------- lightbox
  function lightbox(list, i) {
    var d = document.createElement('div'); d.className = 'lb';
    d.innerHTML = '<span class="ct" id="lbc"></span><button class="x" aria-label="關閉">✕</button><div class="car" id="lbcar">' +
      list.map(function (p) {
        var c = credit(p.src);
        return '<section class="sl"><img src="' + p.src + '" alt=""><div class="cap">' + esc(capt(p.alt)) +
          (c ? ' <button class="crb" aria-label="照片來源">ⓘ</button><span class="crt" hidden>' + c + '</span>' : '') + '</div></section>';
      }).join('') + '</div>';
    document.body.appendChild(d);
    var car = $('#lbcar', d);
    function upd() { var k = Math.round(car.scrollLeft / car.clientWidth); $('#lbc', d).textContent = list.length > 1 ? (k + 1) + ' / ' + list.length : ''; }
    requestAnimationFrame(function () { car.scrollLeft = i * car.clientWidth; upd(); });
    car.addEventListener('scroll', upd);
    $('.x', d).onclick = function () { d.remove(); };
    $$('.crb', d).forEach(function (b) { b.onclick = function () { var t = b.nextElementSibling; t.hidden = !t.hidden; }; });
  }
  function capt(a) { return String(a || '').replace(/^(照片|圖)\s*\d+\s*[：:]\s*/, ''); }
  function credit(src) {
    var c = D.credits && D.credits[src]; if (!c) return '';
    return '📷 ' + esc(c[0]) + (c[1] ? '・' + esc(c[1]) : '') + (c[2] ? '・<a class="ext" target="_blank" rel="noopener" href="' + esc(c[2]) + '">原始頁面</a>' : '');
  }
  function bindCredits(root) {
    $$('[data-cr]', root).forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var old = $('.crpop', root); if (old) { old.remove(); return; }
        var p = document.createElement('div'); p.className = 'crpop'; p.innerHTML = credit(b.dataset.cr);
        b.parentNode.appendChild(p);
      };
    });
  }
  function hasPrac(s) { var p = s.prac || {}; return !!(p['重點'] || p['提醒'] || (p['現場找'] || []).length || p['規範'] || s.lat); }

  // ---------------------------------------------------------------- swipe between sites (on hero)
  function swipeNav(root, prevH, nextH, sel) {
    var el = $(sel, root); if (!el) return;
    var x0 = null, y0 = null;
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0 && nextH) location.hash = nextH; if (dx > 0 && prevH) location.hash = prevH; }
    });
  }

  // ---------------------------------------------------------------- router
  function route() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    if (h[0] === 'a' && h[1]) {
      if (h[2] === 's') viewSpot(h[1], parseInt(h[3], 10)); else viewSite(h[1], h[2]);
    } else if (h[0] === 'r') viewHome(h[1], h[2]);
    else viewHome();
  }
  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- boot
  Promise.all([fetch('data.json').then(function (r) { return r.json(); }), fetch('basemap.svg').then(function (r) { return r.text(); }).catch(function () { return ''; })])
    .then(function (res) {
      D = res[0]; BM = res[1];
      D.sites.forEach(function (s) { BY[s.slug] = s; });
      route(); offline.init();
    }).catch(function () { app.innerHTML = '<div class="loading">載入失敗。第一次使用需要連上網路。</div>'; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();
