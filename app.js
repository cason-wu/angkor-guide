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
  var tts = { blocks: [], idx: -1, q: [], qi: 0, token: 0, paused: false, on: false, startQi: 0, id: '', label: '', pending: null, resume: null };
  // keep the screen on while reading: iOS suspends speech when the screen sleeps
  var wake = null;
  function wakeOn() {
    if (!navigator.wakeLock || wake || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (l) {
      wake = l; l.addEventListener('release', function () { if (wake === l) wake = null; });
    }).catch(function () {});
  }
  function wakeOff() { if (wake) { var l = wake; wake = null; l.release().catch(function () {}); } }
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
      var k = x.voiceURI || (x.name + '|' + vlang(x)); if (seen[k]) return false; seen[k] = 1; return true;
    });
  }
  function vScore(x) {
    var l = vlang(x), sc = 0;
    if (GOOD.test(x.name) || GOOD.test(x.voiceURI || '')) sc += 100;
    if (/^(zh-TW|cmn-Hant-TW|zh-Hant)/i.test(l)) sc += 40; else if (/^(zh-CN|cmn)/i.test(l)) sc += 20; else if (/^(zh-HK|yue)/i.test(l)) sc += 5;
    if (/Meijia|美佳/.test(x.name)) sc += 6;
    if (x.localService) sc += 2;
    return sc;
  }
  function vLabel(x) {
    var l = vlang(x);
    var where = /TW|Hant/i.test(l) ? '台灣國語' : /HK|yue/i.test(l) ? '粵語' : /CN|cmn|Hans/i.test(l) ? '中國普通話' : l;
    return { name: x.name, where: where, good: GOOD.test(x.name) || GOOD.test(x.voiceURI || '') };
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
  var ZHNUM = '零一二三四五六七八九';
  function numZh(n) {
    n = parseInt(n, 10); if (isNaN(n)) return '';
    if (n < 10) return ZHNUM[n];
    var units = ['', '十', '百', '千', '萬', '十萬', '百萬', '千萬', '億'], s = '', str = String(n);
    for (var i = 0; i < str.length; i++) {
      var d = +str[i], u = units[str.length - 1 - i];
      if (d === 0) { if (s && s[s.length - 1] !== '零' && i < str.length - 1) s += '零'; }
      else s += (d === 1 && u === '十' && i === 0 ? '' : ZHNUM[d]) + u;
    }
    return s.replace(/零$/, '') || '零';
  }
  function decZh(x) { var p = String(x).split('.'); return numZh(p[0]) + (p[1] ? '點' + p[1].split('').map(function (d) { return ZHNUM[+d]; }).join('') : ''); }
  function digitsZh(x) { return String(x).split('').map(function (d) { return ZHNUM[+d]; }).join(''); }
  function timeZh(a, b) { return numZh(a) + '點' + (+b === 0 ? '' : +b === 30 ? '半' : numZh(b) + '分'); }
  function clean(t) {
    return t.replace(/（[A-Za-z0-9 .,'’\-–&\/]+）/g, '')
      .replace(/Devata 女神像/g, '女神像').replace(/Devata/g, '女神像').replace(/Bakan/g, '中央上層').replace(/Gopura/g, '門樓')
      .replace(/US\$\s?(\d+(?:\.\d+)?)/g, '$1 美元')
      .replace(/(\d),(\d)/g, '$1$2')
      // clock times first, so "7:30-9:00" is not read as a number range
      .replace(/(\d{1,2}):(\d{2})\s*[–—~～-]\s*(\d{1,2}):(\d{2})/g, function (_, a, b, c, d) { return timeZh(a, b) + '到' + timeZh(c, d); })
      .replace(/(\d{1,2}):(\d{2})/g, function (_, a, b) { return timeZh(a, b); })
      // calendar years are read digit by digit: 1113 年 → 一一一三年
      .replace(/(^|[^\d])(1\d{3}|20\d{2})(\s*)年(?![前後來間代])/g, function (_, p, y, sp) { return p + digitsZh(y) + '年'; })
      .replace(/(在|於|西元|公元)\s*(\d{3,4})\s*年(?![前後來間代])/g, function (_, p, y) { return p + digitsZh(y) + '年'; })
      .replace(/(\d+(?:\.\d+)?)\s*[–—~～-]\s*(\d+(?:\.\d+)?)/g, function (_, a, b) { return decZh(a) + '到' + decZh(b); })
      .replace(/(\d+)\.(\d+)/g, function (_, a, b) { return numZh(a) + '點' + digitsZh(b); })
      .replace(/\d+/g, function (m) { return numZh(m); })
      .replace(/——|—/g, '，').replace(/[→↗›‹＋－]/g, '，')
      .replace(/\s+/g, ' ').trim();
  }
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
  function saveReadPos() {
    try {
      localStorage.setItem('readpos', JSON.stringify({ hash: location.hash, id: tts.id, label: tts.label,
        idx: Math.max(0, tts.idx), qi: Math.max(0, tts.qi - 1), t: Date.now() }));
    } catch (e) {}
  }
  function next(my) {
    if (my !== tts.token) return;
    if (document.hidden) { tts.pending = { idx: tts.idx, qi: tts.qi }; return; } // screen off: hold here, resume on return
    if (tts.qi >= tts.q.length) {
      tts.idx++;
      if (tts.idx >= tts.blocks.length) { stopTTS(); return; }
      var b = tts.blocks[tts.idx];
      tts.q = chunks(clean(typeof b === 'string' ? b : b.textContent)); tts.qi = Math.min(tts.startQi || 0, tts.q.length); tts.startQi = 0; mark();
      if (!tts.q.length || tts.qi >= tts.q.length) { next(my); return; }
    }
    var u = new SpeechSynthesisUtterance(tts.q[tts.qi++]);
    u.lang = voice ? vlang(voice) : 'zh-TW'; if (voice) u.voice = voice; u.rate = rates[ri];
    u.onend = function () { next(my); };
    u.onerror = function (e) { if (e.error !== 'interrupted' && e.error !== 'canceled') next(my); };
    synth.speak(u);
    saveReadPos();
  }
  function resumeAt(idx, qi) {
    tts.token++; synth.cancel(); if (synth.paused) synth.resume();
    tts.idx = idx - 1; tts.q = []; tts.qi = 0; tts.startQi = qi; tts.pending = null; tts.paused = false;
    plPause.textContent = '❚❚';
    var my = tts.token; setTimeout(function () { next(my); }, 150);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (tts.on) saveReadPos(); return; }
    if (!tts.on) return;
    wakeOn();
    if (tts.paused) return;
    setTimeout(function () {
      if (!tts.on || tts.paused) return;
      if (tts.pending) { var p = tts.pending; resumeAt(p.idx, p.qi); return; }
      if (!synth.speaking || synth.paused) resumeAt(tts.idx, Math.max(0, tts.qi - 1)); // restart the sentence that was cut off
    }, 500);
  });
  function readEl(el, label, startIdx, startQi) {
    if (!synth) { toast('這個瀏覽器不支援朗讀'); return; }
    var blocks = $$('h2,h3,p,li,blockquote,td,.findbox', el).filter(function (x) {
      if (x.closest('figure') || x.closest('.rd') || x.textContent.trim().length <= 1) return false;
      if (x.classList.contains('findbox')) return true;
      if (x.closest('.findbox')) return false;
      if (x.querySelector('p,li')) return false;
      return !/^(來源|照片\d|故事圖)/.test(x.textContent.trim());
    });
    if (!blocks.length) blocks = [el];
    tts.token++; synth.cancel();
    tts.blocks = blocks; tts.idx = Math.min(startIdx || 0, blocks.length - 1) - 1; tts.q = []; tts.qi = 0; tts.startQi = startQi || 0;
    tts.paused = false; tts.on = true; tts.pending = null; tts.resume = null; tts.id = el.id || ''; tts.label = label;
    plLabel.innerHTML = ic('volume') + ' ' + esc(label); plPause.textContent = '❚❚'; player.hidden = false;
    wakeOn();
    var my = tts.token; setTimeout(function () { next(my); }, 120);
  }
  function stopSpeech() {
    tts.token++; if (synth) synth.cancel(); tts.on = false; tts.idx = -1; tts.pending = null; mark(); wakeOff();
  }
  function stopTTS() {
    var was = tts.on || tts.resume || am.on;
    stopSpeech(); stopAudio(); tts.resume = null; player.hidden = true;
    if (was) localStorage.removeItem('readpos'); // a reading that ended or was stopped leaves no resume point
  }

  // ---- recorded audio for viewpoints: a real <audio> keeps playing with the screen locked
  var aud = document.createElement('audio'); aud.preload = 'none'; aud.setAttribute('playsinline', ''); aud.setAttribute('webkit-playsinline', '');
  document.body.appendChild(aud);
  var am = { on: false, src: '', label: '', site: '', lastSave: 0 };
  var seek = $('#pl-seek'), plTime = $('#pl-time');
  function mmss(x) { x = Math.max(0, Math.floor(x || 0)); return Math.floor(x / 60) + ':' + ('0' + x % 60).slice(-2); }
  function audioMode(on) { player.classList.toggle('audio', on); $('#pl-voice').hidden = on; }
  function saveAudioPos() {
    if (!am.on) return;
    try { localStorage.setItem('readpos', JSON.stringify({ hash: location.hash, audio: am.src, label: am.label, site: am.site, at: aud.currentTime || 0, t: Date.now() })); } catch (e) {}
  }
  function playAudio(src, label, site, at) {
    stopSpeech(); tts.resume = null;
    am.on = true; am.src = src; am.label = label; am.site = site || '';
    if (aud.getAttribute('src') !== src) { aud.setAttribute('src', src); aud.load(); }
    aud.playbackRate = rates[ri]; aud.defaultPlaybackRate = rates[ri];
    if ('preservesPitch' in aud) aud.preservesPitch = true;
    if (at) {
      var go = function () { try { aud.currentTime = at; } catch (e) {} aud.removeEventListener('loadedmetadata', go); };
      if (aud.readyState >= 1) go(); else aud.addEventListener('loadedmetadata', go);
    }
    var pr = aud.play(); if (pr && pr.catch) pr.catch(function () { plPause.textContent = '▶︎'; });
    plLabel.innerHTML = ic('volume') + ' ' + esc(label); plPause.textContent = '❚❚'; player.hidden = false; audioMode(true);
    if ('mediaSession' in navigator && window.MediaMetadata) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: label, artist: am.site, album: '吳哥導覽',
        artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
    }
  }
  function stopAudio() {
    if (!am.on && aud.paused) return;
    am.on = false; try { aud.pause(); } catch (e) {} audioMode(false);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
  }
  aud.addEventListener('play', function () { plPause.textContent = '❚❚'; if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'; });
  aud.addEventListener('pause', function () { if (am.on) { plPause.textContent = '▶︎'; saveAudioPos(); } if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'; });
  aud.addEventListener('ended', function () { stopTTS(); });
  aud.addEventListener('timeupdate', function () {
    if (!am.on) return;
    if (aud.duration) { seek.value = Math.round(aud.currentTime / aud.duration * 1000); plTime.textContent = mmss(aud.currentTime) + ' / ' + mmss(aud.duration); }
    if (Date.now() - am.lastSave > 4000) { am.lastSave = Date.now(); saveAudioPos(); }
  });
  aud.addEventListener('error', function () { if (am.on) toast('錄音還沒下載到手機，連上網路再試一次'); });
  seek.addEventListener('input', function () { if (aud.duration) aud.currentTime = seek.value / 1000 * aud.duration; });
  if ('mediaSession' in navigator) {
    var ms = navigator.mediaSession, set = function (a, f) { try { ms.setActionHandler(a, f); } catch (e) {} };
    set('play', function () { if (am.src) { am.on = true; audioMode(true); player.hidden = false; aud.play(); } });
    set('pause', function () { aud.pause(); });
    set('seekbackward', function (d) { aud.currentTime = Math.max(0, aud.currentTime - (d && d.seekOffset || 10)); });
    set('seekforward', function (d) { aud.currentTime = Math.min(aud.duration || 0, aud.currentTime + (d && d.seekOffset || 10)); });
    set('seekto', function (d) { if (d && d.seekTime != null) aud.currentTime = d.seekTime; });
  }
  // after iOS reloads the app: offer to continue the reading where it stopped
  function offerResume() {
    var rp = null; try { rp = JSON.parse(localStorage.getItem('readpos') || 'null'); } catch (e) {}
    if (!rp || !(rp.id || rp.audio) || rp.hash !== location.hash || Date.now() - rp.t > 12 * 3600e3) return;
    if (rp.id && !document.getElementById(rp.id)) return;
    tts.resume = rp;
    plLabel.innerHTML = ic('volume') + ' 繼續朗讀：' + esc(rp.label || '');
    plPause.textContent = '▶︎'; player.hidden = false;
  }
  plPause.onclick = function () {
    if (am.on) { if (aud.paused) aud.play(); else aud.pause(); return; }
    if (!tts.on && tts.resume && tts.resume.audio) { var ra = tts.resume; playAudio(ra.audio, ra.label || '', ra.site || '', ra.at || 0); return; }
    if (!tts.on && tts.resume) {
      var rp = tts.resume, el = document.getElementById(rp.id);
      if (!el) { stopTTS(); return; }
      for (var d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
      readEl(el, rp.label || '', rp.idx, rp.qi);
      return;
    }
    if (!tts.on) return;
    if (tts.paused) {
      tts.paused = false; plPause.textContent = '❚❚'; wakeOn();
      if (synth.paused && synth.speaking) synth.resume(); else resumeAt(tts.pending ? tts.pending.idx : tts.idx, tts.pending ? tts.pending.qi : Math.max(0, tts.qi - 1));
    }
    else { synth.pause(); tts.paused = true; plPause.textContent = '▶︎'; saveReadPos(); wakeOff(); }
  };
  $('#pl-stop').onclick = stopTTS;
  plRate.onclick = function () {
    ri = (ri + 1) % 3; localStorage.setItem('ri', ri); plRate.textContent = rateTxt();
    if (am.on) { aud.playbackRate = rates[ri]; aud.defaultPlaybackRate = rates[ri]; return; }
    restartReading();
  };
  $('#pl-voice').onclick = openVoiceSheet;
  window.addEventListener('pagehide', function () { if (tts.on) saveReadPos(); saveAudioPos(); saveState(); if (synth) synth.cancel(); });
  document.addEventListener('click', function (e) {
    var gb = e.target.closest('[data-gem]');
    if (gb && location.hash.indexOf('/s/') > 0) {
      var slug2 = location.hash.split('/')[2];
      var k2 = 'gem:' + slug2 + ':' + gb.dataset.gem;
      if (localStorage.getItem(k2) === '1') localStorage.removeItem(k2); else localStorage.setItem(k2, '1');
      gb.classList.toggle('done');
      gb.querySelector('.gembox').textContent = gb.classList.contains('done') ? '✓' : '';
      return;
    }
    var b = e.target.closest('[data-read]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.dataset.audio) { playAudio(b.dataset.audio, b.dataset.label || '', b.dataset.site || ''); return; }
    var tgt = document.getElementById(b.dataset.read); if (tgt) readEl(tgt, b.dataset.label || '');
  });

  // ---------------------------------------------------------------- toast & sheet
  var toastT;
  function toast(t, ms) { var el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, ms || 2200); }
  function openSheet() {
    var sh = $('#sheet');
    sh.innerHTML = '<div class="sh"><div style="display:flex;justify-content:space-between;align-items:center"><b>設定與說明</b><button class="ib" id="sh-x">✕</button></div>' +
      '<h3>字的大小</h3><button class="ib" data-f="-1">A−</button> <button class="ib" data-f="1">A＋</button> <span class="note" id="fsv">' + fs + 'px</span>' +
      '<h3>離線資料</h3><div id="off-t" class="note">檢查中…</div><div class="prog"><i id="off-b"></i></div>' +
      '<button class="btn" id="off-go" hidden>下載全部照片供離線使用</button>' +
      '<button class="btn" id="off-verify">重新檢查離線完整性</button><p class="note" id="off-size"></p>' +
      '<h3>怎麼裝到 iPhone</h3><ol><li>用 Safari 打開這個網站，按分享鈕 › 加入主畫面。</li><li>從主畫面打開「吳哥導覽」，在 Wi-Fi 下等上面的離線進度到 100%（約 <span id="off-mb">' + (offline.mb || 36) + '</span> MB，下載時讓螢幕亮著）。主畫面的 App 和 Safari 各存一份，要在主畫面的 App 裡下載。</li>' +
      '<li>出發前開飛航模式打開一次，確認地圖、景點和照片都出得來，才算真的離線可用。</li></ol>' +
      '<h3>朗讀（聽的導覽）</h3><p class="note">目前聲音：<b id="vcur">' + (voice ? esc(vLabel(voice).name) : '系統預設') + '</b></p><button class="btn" id="vpick">選擇朗讀聲音</button>' +
      '<ul><li>按任何一段的「朗讀」，用手機內建語音念，不需網路。</li><li>下方黑色播放列可暫停、停止、切換語速，播放列的聲音鈕可換聲音。</li><li>沒有聲音：確認側邊靜音開關。</li><li>螢幕鎖定時可能會停，聽的時候讓螢幕亮著。</li></ul>' + VHINT +
      '<h3>資料來源</h3><p class="note">景點導覽文字來自你的旅遊筆記；照片多來自 Wikimedia Commons，作者與授權在照片放大後點 ⓘ 查看。地圖底圖 © <a class="ext" target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 貢獻者（ODbL）。區域分類與建議停留時間參考 <a class="ext" target="_blank" rel="noopener" href="' + esc(D.stopasia) + '">StopAsia 包車行程</a>。開放時間、票價與修復範圍以現場公告為準。</p></div>';
    sh.hidden = false;
    sh.onclick = function (e) { if (e.target === sh || e.target.id === 'sh-x') sh.hidden = true; };
    $('#vpick').onclick = function (e) { e.stopPropagation(); openVoiceSheet(); };
    $$('[data-f]', sh).forEach(function (b) { b.onclick = function () { fs = Math.max(14, Math.min(26, fs + parseInt(b.dataset.f, 10))); localStorage.setItem('fs', fs); applyFs(); $('#fsv').textContent = fs + 'px'; }; });
    offline.render();
    var vb = $('#off-verify', sh);
    if (vb) vb.onclick = function () { offline.verify(); };
    if (navigator.storage && navigator.storage.estimate) {
      navigator.storage.estimate().then(function (e) {
        var el = $('#off-size', sh);
        if (el && e.usage) el.textContent = '目前這個 App 在手機上約佔 ' + (e.usage / 1048576).toFixed(1) + ' MB。';
      }).catch(function () {});
    }
  }

  // ---------------------------------------------------------------- offline downloader
  var offline = {
    have: 0, total: 0, running: false, done: false, missing: [], cache: null, failed: 0,
    init: function () {
      if (!('caches' in window)) return;
      // Ask iOS not to evict the offline cache under storage pressure.
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      fetch('precache.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (pc) {
        var all = pc.core.concat(pc.images);
        offline.all = all;
        if (pc.mb) offline.mb = pc.mb;
        offline.total = all.length;
        var prio = {};
        D.sites.forEach(function (s) {
          if (CLASSIC.indexOf(s.slug) < 0 && !(s.brief && s.brief.why && s.brief.why.length)) return;
          [s.hero].concat(s.photos || []).forEach(function (im) { if (im) { prio[im.src] = 1; prio[im.th] = 1; } });
          (s.views || []).forEach(function (v) { prio[v.src] = 1; });
          s.spots.forEach(function (sp) { (sp.imgs || []).forEach(function (im) { prio[im.src] = 1; prio[im.th] = 1; }); });
        });
        offline.prio = prio;
        return caches.open('angkor-' + pc.version).then(function (c) {
          offline.cache = c;
          return Promise.all(all.map(function (u) { return c.match(u).then(function (r) { if (r) offline.have++; else offline.missing.push(u); }); }));
        });
      }).then(function () {
        offline.missing.sort(function (a, b) { return (offline.prio[b] ? 1 : 0) - (offline.prio[a] ? 1 : 0); });
        offline.render();
        if (offline.missing.length && navigator.onLine) offline.run();
      }).catch(function () {});
    },
    run: function () {
      if (offline.running || !offline.cache) return;
      offline.running = true; offline.failed = 0;
      // Keep the screen awake while downloading (iOS 16.4+); harmless elsewhere.
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { offline.lock = l; }).catch(function () {});
      var list = offline.missing.slice(), i = 0, act = 0, c = offline.cache;
      offline.missing = [];
      function step() {
        while (act < 4 && i < list.length) {
          (function (u) {
            act++;
            fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return c.put(u, r); })
              .then(function () { offline.have++; }, function () { offline.failed++; offline.missing.push(u); })
              .then(function () { act--; offline.render(); if (i >= list.length && act === 0) { offline.running = false; if (offline.lock) { offline.lock.release(); offline.lock = null; } offline.render(); if (!offline.failed) toast('✓ 離線資料下載完成，可開飛航模式測試'); } else step(); });
          })(list[i++]);
        }
      }
      step();
    },
    verify: function () {
      if (!offline.cache || !offline.all) { toast('還沒讀到離線清單，請連上網路打開一次'); return; }
      var have = 0, missing = [];
      Promise.all(offline.all.map(function (u) {
        return offline.cache.match(u).then(function (r) { if (r) have++; else missing.push(u); });
      })).then(function () {
        offline.have = have; offline.missing = missing; offline.render();
        toast(missing.length ? '還缺 ' + missing.length + ' 個檔案，請按下載補齊' : '✓ 全部 ' + offline.total + ' 個檔案都在手機裡');
      });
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


  // ---------------------------------------------------------------- visitor modes
  // Two use modes, not an itinerary: read the background before arriving
  // (出發前), then follow the spots in walking order on site (現場走).

  var PRACTICAL = {
    'angkor-wat': ['日出看北側倒影池，五塔倒影最完整；12 月日出約 6:10–6:25，旺季 5:15 前到池邊占前排。',
      '日出後 6:45–8:00 多數人回飯店吃早餐，浮雕長廊人最少，適合慢慢看。',
      '中央上層約 7:40 開放（以現場公告為準），12 歲以上、肩膝須遮蔽（圍巾遮肩不算），排隊 9:00 後變長。',
      '下午西向立面順光，拍照比早上好；避開 8:30–12:00 人潮高峰。'],
    'phnom-bakheng': ['日落熱門，山頂可能有人數管制，旺季建議 15:30–16:00 到山腳，爬山約 15–20 分鐘。',
      '下山天色已暗，帶手電筒或用手機燈。', '人太多可改去變身塔看日落，人少很多。'],
    'ta-prohm': ['10:00 前最安靜，11:00 後團客塞滿、樹根門洞要排隊拍照；次佳時段是 14:00 後。'],
    'banteay-srei': ['7:30–9:00 到最好，團客約 9:00 後抵達，粉紅砂岩晨光最美。開放時間說法不一，保守安排 16:30 前離開。'],
    'bayon': ['中午旅行團去吃飯時人較少，頂光正好照亮面塔微笑。'],
    'pre-rup': ['日落替代選擇，人比巴肯山少很多，階梯陡，扶好再上下。'],
    'beng-mealea': ['不在吳哥通票內，另購票約 US$10。'],
    'kbal-spean': ['不在吳哥通票內，另購票約 US$5。'],
    'koh-ker': ['不在吳哥通票內，另購票約 US$15；暹粒出發車程約 2–2.5 小時，排一整天。'],
    'phnom-kulen': ['不在吳哥通票內，門票約 US$20 現金；車輛上山限 7:00–11:00。']
  };
  var CLASSIC = ['angkor-wat', 'south-gate', 'bayon', 'ta-prohm', 'banteay-srei'];
  function doneKey(slug, n) { return 'done:' + slug + ':' + n; }
  function isDone(slug, n) { return localStorage.getItem(doneKey(slug, n)) === '1'; }
  function doneCount(s) { return s.spots.filter(function (_, i) { return isDone(s.slug, i + 1); }).length; }
  function nextUndone(s) { for (var i = 0; i < s.spots.length; i++) if (!isDone(s.slug, i + 1)) return i + 1; return 1; }
  function isMust(s, n) { return (s.must || []).indexOf(n) >= 0; }
  // stay text from the notes may already say 約 (or describe a group); add 約 only to a bare number
  function stayTxt(t) { t = String(t || '').trim(); return /^\d/.test(t) ? '約 ' + t : t; }
  function briefOne(s) { return (s.brief && s.brief.one) || s.hook || s.sub || ''; }

  // minimal outline icons (stroke, currentColor)
  var ICONS = {
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    sunrise: '<path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="9" x2="12" y2="2"/><polyline points="4.22 10.22 5.64 11.64"/><polyline points="1 18 2 18"/><polyline points="21 18 23 18"/><polyline points="18.36 11.64 19.78 10.22"/><polyline points="23 22 1 22"/><polyline points="8 6 12 2 16 6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="6.34" y2="17.66"/><line x1="17.66" y1="6.34" x2="19.07" y2="4.93"/>',
    sunset: '<path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="2" x2="12" y2="9"/><polyline points="4.22 10.22 5.64 11.64"/><polyline points="1 18 2 18"/><polyline points="21 18 23 18"/><polyline points="18.36 11.64 19.78 10.22"/><polyline points="23 22 1 22"/><polyline points="16 5 12 9 8 5"/>',
    car: '<path d="M5 17h-2v-6l2-5h9l4 5h3a2 2 0 0 1 2 2v4h-2"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><line x1="10" y1="17.5" x2="15" y2="17.5"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    landmark: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>'
  };
  function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + '</svg>'; }
  var TIMEICON = { sunrise: 'sunrise', morning: 'sun', midday: 'sun', afternoon: 'sun', sunset: 'sunset', anytime: 'clock', daytrip: 'car', closed: 'ban' };
  function timeBadge(s) { return s.time ? '<em class="timebadge">' + ic(TIMEICON[s.time.cat] || 'clock') + esc(s.time.label) + '</em>' : ''; }
  // External links are dead weight offline; keep their text only.
  function cleanHtml(html) {
    return String(html || '').replace(/<a [^>]*class="ext"[^>]*>(.*?)<\/a>/g, '$1')
      .replace(/<a [^>]*href="https?:[^"]*"[^>]*>(.*?)<\/a>/g, '$1');
  }
  var STORY_MORE = /真臘風土記|延伸閱讀|帶走|參觀時帶著|先知道這是什麼|修復|來源/;
  // ---- keep each fact in one place: helpers to spot text already shown elsewhere
  function bgs(t) {
    t = String(t || '').replace(/<[^>]+>/g, '').replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '');
    var o = {}; for (var i = 0; i < t.length - 1; i++) o[t.substr(i, 2)] = 1; return o;
  }
  function sentencesOf(t) { return String(t || '').replace(/<[^>]+>/g, ' ').replace(/([。！？；])/g, '$1\u0001').split('\u0001').filter(function (x) { return x.trim().length > 3; }); }
  // true when most of `t` already appears in one of the texts in `list`
  function covered(t, list, thr) {
    var a = bgs(t), n = 0, x; for (x in a) n++;
    if (n < 4) return false;
    return list.some(function (u) { var b = bgs(u), k = 0; for (x in a) if (b[x]) k++; return k / n >= (thr || 0.6); });
  }
  function spotTexts(sp) { return [sp.find || ''].concat(sentencesOf(sp.short)); }
  function storyOwner(s) { // story index -> spot number that tells it on site
    var o = {}; s.spots.forEach(function (sp, i) { (sp.storyIdx || []).forEach(function (si) { if (o[si] == null) o[si] = i + 1; }); }); return o;
  }
  function gemShown(s, gi) { // hide a hidden-viewpoint item when its spot already says the same thing
    var g = s.gems && s.gems.gems && s.gems.gems[gi]; if (!g) return false;
    var sp = s.spots.filter(function (x) { return (x.gemIdx || []).indexOf(gi) >= 0; })[0];
    return !(sp && covered(g, spotTexts(sp)));
  }
  function spotTips(s, sp) { // StopAsia finds for this spot that the spot text and its gems don't already cover
    var pool = spotTexts(sp).concat((sp.gemIdx || []).map(function (gi) { return s.gems && s.gems.gems ? s.gems.gems[gi] : ''; }));
    return (sp.tips || []).filter(function (t) { return !covered(t, pool); });
  }
  function storySplit(s) {
    var main = [], more = [];
    var own = storyOwner(s);
    (s.story || []).forEach(function (st, i) { if (own[i] == null) (STORY_MORE.test(st.h) ? more : main).push(st); });
    return { main: main.slice(0, 2), more: main.slice(2).concat(more) };
  }
  function storyTitle(h) { return h.replace(/^(一|二|三|四|五|六)、/, '').replace(/^先把故事講完：/, '').replace(/^第二個故事：/, '').replace(/^第三個故事：/, ''); }

  // ---------------------------------------------------------------- time filter
  // 現在適合: map the phone's local time to a time slot. At night show all.
  function nowCat() {
    var d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    if (m >= 300 && m < 420) return 'sunrise';      // 5:00–7:00
    if (m >= 420 && m < 630) return 'morning';      // 7:00–10:30
    if (m >= 630 && m < 810) return 'midday';       // 10:30–13:30
    if (m >= 810 && m < 990) return 'afternoon';    // 13:30–16:30
    if (m >= 990 && m < 1110) return 'sunset';      // 16:30–18:30
    return 'all';
  }
  var CATNAME = { sunrise: '日出', morning: '上午', midday: '中午', afternoon: '下午', sunset: '日落', daytrip: '一日遠程' };
  function fits(s, tc) {
    if (tc === 'all') return true;
    if (!s.time) return false;
    if (tc === 'now') { var c = nowCat(); return c === 'all' || s.time.cat === c || s.time.cat === 'anytime'; }
    return s.time.cat === tc;
  }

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
    var pts = {}, moved = 0;
    function arr() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    el.addEventListener('pointerdown', function (e) { pts[e.pointerId] = { x: e.clientX, y: e.clientY }; moved = 0; el.setPointerCapture && el.setPointerCapture(e.pointerId); });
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


  function siteCard(s) {
    var dc = doneCount(s);
    return '<div class="sitecard">' +
      (s.hero ? '<img src="' + s.hero.th + '" alt="" loading="lazy">' : '<span class="ph">' + ic('landmark') + '</span>') +
      '<div class="scb"><b>' + esc(s.name) + (s.status ? '<em class="closed">目前關閉</em>' : '') + '</b>' +
      '<small>' + esc(briefOne(s)) + '</small>' +
      '<span class="metarow">' + timeBadge(s) + '<i>' + s.spots.length + ' 個看點' +
      (s.stay ? '・' + esc(stayTxt(s.stay)) : '') +
      ((s.must || []).length ? '・必看 ' + s.must.length : '') +
      (dc ? '・已走 ' + dc + '/' + s.spots.length : '') +
      (s.gems && s.gems.gems ? '・隱藏看點 ' + s.gems.gems.length : '') + '</i></span>' +
      '<div class="modebtns"><a href="#/a/' + s.slug + '/pre">'+ic('book')+' 出發前</a>' +
      '<a class="go" href="#/a/' + s.slug + '/onsite">'+ic('compass')+' 現場走</a></div></div></div>';
  }
  function viewList() {
    stopTTS();
    var last = null;
    try { last = JSON.parse(localStorage.getItem('last') || 'null'); } catch (e) {}
    var lastHtml = '';
    if (last && BY[last.slug]) {
      var ls = BY[last.slug];
      lastHtml = '<a class="continue" href="#/a/' + last.slug + '/s/' + last.n + '">▶ 繼續上次：' +
        esc(shortName(ls.name)) + '・看點 ' + last.n + '/' + ls.spots.length + '</a>';
    }
    var chips = [['all', '全部']].concat(D.regions.map(function (r) { return [r.id, r.name]; }))
      .map(function (c) { return '<button class="chipbtn' + (c[0] === 'all' ? ' on' : '') + '" data-f="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    app.innerHTML = '<div class="bar"><span class="ib" style="visibility:hidden">'+ic('gear')+'</span>' +
      '<span class="t">吳哥窟景點導覽 <small id="offbadge" class="note"></small></span>' +
      '<a class="ib" href="#/" aria-label="回地圖">'+ic('map')+'</a><button class="ib" id="gear" aria-label="設定">'+ic('gear')+'</button></div>' +
      '<div class="panel home-list">' +
      '<p class="howto"><b>出發前</b>先看故事和必看清單，<b>到了現場</b>照看點順序走，每點先找一個細節，再聽一小段故事。</p>' +
      lastHtml +
      '<input id="q" class="search" type="search" placeholder="搜尋景點，例如：女王宮、樹根、微笑" aria-label="搜尋景點">' +
      '<button class="btn randstory" id="rand">'+ic('shuffle')+' 隨機一個故事（不知道先看哪座時）</button>' +
      '<div class="chips">' + chips + '</div>' +
      '<h2 class="sec">第一次來，先看這幾座</h2><div id="classic">' +
      CLASSIC.map(function (sl) { return siteCard(BY[sl]); }).join('') + '</div>' +
      '<h2 class="sec">遠一點，但值得專程去</h2><div id="far">' +
      ['kbal-spean', 'beng-mealea', 'koh-ker', 'preah-vihear'].map(function (sl) { return siteCard(BY[sl]); }).join('') + '</div>' +
      '<h2 class="sec" id="allsec">全部景點</h2><div id="all"></div>' +
      '<p class="note">景點依小圈／大圈／外圈／遠程分區，順序自由調動；開放與封閉範圍以現場公告為準。</p></div>';
    $('#gear').onclick = openSheet;
    var filter = 'all', q = '';
    function draw() {
      var list = D.sites.filter(function (s) {
        if (filter !== 'all' && s.region !== filter) return false;
        if (!q) return true;
        return (s.name + s.sub + s.hook + briefOne(s) + s.spots.map(function (sp) { return sp.h + (sp.short || ''); }).join('')).toLowerCase().indexOf(q.toLowerCase()) >= 0;
      });
      $('#all').innerHTML = list.length ? list.map(siteCard).join('') :
        '<p class="note">找不到符合的景點，換個關鍵字試試。</p>';
      var showTop = (filter === 'all' && !q);
      $('#classic').style.display = showTop ? '' : 'none';
      $('#far').style.display = showTop ? '' : 'none';
      $$('.sec', app).forEach(function (el) {
        if (el.id !== 'allsec') el.style.display = showTop ? '' : 'none';
      });
      $('#allsec').textContent = (filter === 'all' && !q) ? '全部景點' : '符合的景點（' + list.length + '）';
    }
    $$('.chipbtn').forEach(function (b) {
      b.onclick = function () {
        filter = b.dataset.f;
        $$('.chipbtn').forEach(function (x) { x.classList.toggle('on', x === b); });
        draw();
      };
    });
    $('#q').addEventListener('input', function (e) { q = e.target.value.trim(); draw(); });
    $('#rand').onclick = function () {
      var pool = [];
      D.sites.forEach(function (s) { s.spots.forEach(function (sp, i) { if (sp.short) pool.push('#/a/' + s.slug + '/s/' + (i + 1)); }); });
      if (!pool.length) return;
      var pick = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && pick === location.hash) pick = pool[(pool.indexOf(pick) + 1) % pool.length];
      location.hash = pick;
    };
    draw();
    offline.render();
  }

  function viewMap(rid, slug) {
    stopTTS();
    var tcat = localStorage.getItem('tcat') || 'all';
    rid = rid || localStorage.getItem('region') || 'small';
    if (!D.regions.some(function (r) { return r.id === rid; })) rid = 'small';
    localStorage.setItem('region', rid);
    var R = D.regions.filter(function (r) { return r.id === rid; })[0];
    var tabs = D.regions.map(function (r) { return '<button class="tab' + (r.id === rid ? ' on' : '') + '" data-r="' + r.id + '">' + esc(r.name) + '</button>'; }).join('');
    var dims = '', acts = '';
    D.sites.forEach(function (s) {
      if (s.x == null || s.y == null) return;
      var on = s.region === rid && fits(s, tcat), n = R.slugs.indexOf(s.slug) + 1;
      var g = '<g class="mk' + (on ? '' : ' dim') + '" data-slug="' + s.slug + '" data-x="' + s.x + '" data-y="' + s.y + '"><circle r="12"/>' +
        (on ? '<text class="n">' + n + '</text>' + label(s) +
          (s.gems && s.gems.gems ? '<g class="gembadge"><circle cx="10" cy="-10" r="7"/><g transform="translate(6.2,-13.8) scale(0.32)" fill="none" stroke="#7a4a12" stroke-width="2.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></g></g>' : '') : '') + '</g>';
      if (on) acts += g; else dims += g;
    });
    // dimmed first so active markers draw on top
    var refs = D.refs.map(function (p) { return '<g class="ref" data-x="' + p.x + '" data-y="' + p.y + '"><circle r="5"/><text x="9" y="4">' + esc(p.name) + '</text></g>'; }).join('');
    var shown = R.slugs.filter(function (sl) { return fits(BY[sl], tcat); });
    var cards = (shown.length ? shown : R.slugs).map(function (sl) {
      var s = BY[sl], i = R.slugs.indexOf(sl);
      return '<div class="sc" data-slug="' + sl + '"><a class="scmain" href="#/a/' + sl + '/pre">' + (s.hero ? '<img src="' + s.hero.th + '" alt="" loading="lazy">' : '') +
        '<span class="tx"><b><span class="num">' + (i + 1) + '</span> ' + esc(s.name) +
        (s.status ? '<em class="closed">目前關閉</em>' : '') + '</b><small>' + esc(briefOne(s)) + '</small>' +
        '<span class="metarow">' + timeBadge(s) + '<i>' + s.spots.length + ' 個看點' + (s.stay ? '・停留 ' + esc(s.stay) : '') +
        (s.gems && s.gems.gems ? '・隱藏 ' + s.gems.gems.length : '') + '</i></span></span></a>' +
        '<div class="modebtns"><a href="#/a/' + sl + '/pre">'+ic('book')+' 出發前</a><a class="go" href="#/a/' + sl + '/onsite">'+ic('compass')+' 現場走</a></div></div>';
    }).join('');
    var isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
    var standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    var hint = (isIOS && !standalone && !localStorage.getItem('installHintOff')) ?
      '<div class="installhint"><span>'+ic('download')+' 離線使用：按 Safari 分享鈕 › <b>加入主畫面</b>，再從主畫面打開下載離線資料。</span><button id="hint-x" aria-label="關閉提示">知道了</button></div>' : '';
    app.innerHTML = '<div class="home"><div class="bar"><span class="ib" style="visibility:hidden">'+ic('gear')+'</span><span class="t">吳哥窟景點導覽 <small id="offbadge" class="note"></small></span><a class="ib" href="#/list" aria-label="景點清單">'+ic('list')+'</a><button class="ib" id="gear" aria-label="設定">'+ic('gear')+'</button></div>' +
      hint + '<div class="tabs">' + tabs + '</div>' +
      '<div class="chips timechips">' + [['now', ic('clock') + ' 現在適合'], ['all', '全部時段'], ['sunrise', ic('sunrise') + ' 日出'], ['morning', ic('sun') + ' 上午'], ['midday', ic('sun') + ' 中午'], ['afternoon', ic('sun') + ' 下午'], ['sunset', ic('sunset') + ' 日落'], ['daytrip', ic('car') + ' 一日遠程']]
        .map(function (c) { return '<button class="chipbtn' + (c[0] === tcat ? ' on' : '') + '" data-tc="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>' +
      (tcat === 'now' ? '<p class="note" style="padding:0 .8rem">' + (nowCat() === 'all' ? '現在是晚上，先顯示全部景點。' : '依手機時間，顯示適合「' + CATNAME[nowCat()] + '」去的景點，以及任何時間都可以去的景點。') + '</p>' : '') +
      (tcat !== 'all' && !shown.length ? '<p class="note" style="padding:0 .8rem">這個區域沒有標示該時段的景點，已顯示全部。</p>' : '') +
      (R.slugs.some(function (sl) { return BY[sl].gems && BY[sl].gems.gems; }) ? '<p class="note gemlegend">地圖標記右上角的放大鏡 = 這座景點有隱藏看點，點進去在「現場走」清單最後邊走邊找</p>' : '') +
      '<div class="mapwrap" id="mapw"><svg id="map" preserveAspectRatio="xMidYMid meet">' + BM + refs +
      '<g class="dims">' + dims + '</g><g class="acts">' + acts + '</g>' +
      '</svg><div class="mapbtn"><button id="zin" aria-label="放大">＋</button><button id="zout" aria-label="縮小">－</button><button id="zfit" aria-label="全區">⤢</button></div>' +
      '<span class="osm">' + (rid === 'extra' ? '順遊景點不在吳哥地圖範圍內，請看下方卡片' : '示意圖・底圖 © OpenStreetMap') + '</span></div>' +
      '<div class="strip" id="strip">' + cards + '</div></div>';
    map.svg = $('#map'); map.region = rid; map.vb = null;
    setVB(fitBox(rid));
    gestures($('#mapw'));
    $$('.tab').forEach(function (b) { b.onclick = function () { location.hash = '#/r/' + b.dataset.r; }; });
    $$('[data-tc]').forEach(function (b) {
      b.onclick = function () {
        var tc = b.dataset.tc;
        localStorage.setItem('tcat', tc);
        var target = rid;
        if (tc !== 'all' && !D.regions.filter(function (r) { return r.id === rid; })[0].slugs.some(function (sl) { return fits(BY[sl], tc); })) {
          var found = D.regions.filter(function (r) { return r.slugs.some(function (sl) { return fits(BY[sl], tc); }); })[0];
          if (found) target = found.id;
        }
        viewMap(target, null);
      };
    });
    var hx = $('#hint-x');
    if (hx) hx.onclick = function () { localStorage.setItem('installHintOff', '1'); hx.parentNode.remove(); };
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
    select(slug && BY[slug] && BY[slug].region === rid ? slug : (shown[0] || R.slugs[0]), !!slug);
    offline.render();
  }
  // Re-fit the map when the phone rotates (width changes); ignore the
  // height-only resizes Safari fires as its toolbar shows and hides.
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastW) return; lastW = window.innerWidth;
    if (map.svg && document.body.contains(map.svg)) setVB(fitBox(map.region));
  });
  var LBL = { 'phimeanakas': [-16, 5, 'end'], 'baphuon': [-16, 8, 'end'], 'victory-gate': [-16, -4, 'end'], 'elephant-terrace': [16, 12, 'start'],
    'leper-king-terrace': [16, -2, 'start'], 'chau-say-tevoda': [-16, 16, 'end'], 'thommanon': [16, -4, 'start'], 'prasat-prei': [16, 14, 'start'],
    'banteay-prei': [-16, -2, 'end'], 'preah-ko': [16, 16, 'start'], 'bakong': [16, 10, 'start'], 'lolei': [16, -4, 'start'], 'roluos': [-16, -10, 'end'], 'srah-srang': [16, 12, 'start'] };
  function label(s) { var o = LBL[s.slug] || [16, 5, 'start']; return '<text class="l" x="' + o[0] + '" y="' + o[1] + '" text-anchor="' + o[2] + '">' + esc(shortName(s.name)) + '</text>'; }
  function shortName(n) { return n.replace(/（[^）]*）/g, '').replace(/｜.*/, ''); }

  // ---------------------------------------------------------------- site
  function overviewMap(s, cur) {
    var groups = {};
    s.spots.forEach(function (sp, i) {
      if (sp.loc && sp.loc.id != null && s.views[sp.loc.v]) {
        var k = sp.loc.v + '|' + sp.loc.id;
        (groups[k] = groups[k] || { v: sp.loc.v, x: sp.loc.x, y: sp.loc.y, label: sp.loc.label, n: [] }).n.push(i + 1);
      }
    });
    var used = {};
    Object.keys(groups).forEach(function (k) { used[groups[k].v] = 1; });
    var gl = Object.keys(groups).map(function (k) { return groups[k]; });
    gl.forEach(function (a, i) {
      gl.slice(0, i).forEach(function (b) {
        if (a.v === b.v && Math.abs(a.x - b.x) < 0.07 && Math.abs(a.y - b.y) < 0.05) { a.y = b.y + 0.06; }
      });
    });
    var vlist = Object.keys(used).map(Number);
    if (!vlist.length && s.views.length) vlist = [0];
    var h = vlist.map(function (vi) {
      var v = s.views[vi];
      var pins = Object.keys(groups).filter(function (k) { return groups[k].v === vi; }).map(function (k) {
        var g = groups[k];
        var cls = 'opin' + (cur != null && g.n.indexOf(cur + 1) >= 0 ? ' cur' : '') +
          (cur != null && g.n.indexOf(cur + 2) >= 0 ? ' nxt' : '');
        var hasGem = g.n.some(function (n) { return (s.spots[n - 1].gemIdx || []).length; });
        return '<a class="' + cls + '" href="#/a/' + s.slug + '/s/' + g.n[0] + '" style="left:' + (g.x * 100) + '%;top:' + (g.y * 100) + '%" title="' + esc(g.label) + '">' + g.n.join('·') +
          (hasGem ? '<span class="pingem">' + ic('search') + '</span>' : '') + '</a>';
      }).join('');
      var gem = (vi === vlist[0] && s.gems && s.gems.gems) ?
        '<a class="omapgem" href="#/a/' + s.slug + '/onsite" title="隱藏看點">' + ic('search') + s.gems.gems.length + '</a>' : '';
      return '<div class="omap"><img src="' + v.src + '" alt="位置圖" data-ov="' + vi + '">' + pins + gem + '</div>';
    }).join('');
    var curPinned = cur != null && gl.some(function (g) { return g.n.indexOf(cur + 1) >= 0; });
    if (vlist.length) h += '<p class="note omnote">數字＝看點編號，點數字直接打開' +
      (cur != null ? (curPinned ? '；實心＝你現在這點' : '；這一點沒有標在圖上，請看上面的位置說明') + '，虛線圈＝下一點' : '') +
      (s.gems && s.gems.gems ? '；右上角放大鏡＝' + s.gems.gems.length + ' 個隱藏看點（清單在現場走最後）' : '') + '。</p>';
    return h;
  }
  function spotRow(s, sp, i, compact) {
    var im = sp.imgs && sp.imgs[0];
    var done = isDone(s.slug, i + 1);
    return '<a class="spl' + (done ? ' done' : '') + '" href="#/a/' + s.slug + '/s/' + (i + 1) + '">' +
      (im ? '<img src="' + im.th + '" alt="" loading="lazy">' : '<span class="ph">' + (i + 1) + '</span>') +
      '<span class="spb"><b><span class="num">' + (i + 1) + '</span> ' + esc(sp.h) +
      (isMust(s, i + 1) ? '<em class="must">必看</em>' : '') + (done ? '<em class="donemark">✓ 已走</em>' : '') + '</b>' +
      (sp.where ? '<small class="wh">'+ic('pin')+' ' + esc(sp.where) + '</small>' : '') +
      (sp.find && !compact ? '<small>先找：' + esc(sp.find) + '</small>' : '') + '</span></a>';
  }
  function viewSite(slug, tab) {
    stopTTS();
    var s = BY[slug]; if (!s) { location.hash = '#/'; return; }
    tab = { spots: 'onsite', story: 'pre', photos: 'pre' }[tab] || tab || 'pre';
    if (['pre', 'onsite', 'info'].indexOf(tab) < 0) tab = 'pre';
    var R = D.regions.filter(function (r) { return r.id === s.region; })[0];
    var tabs = [['pre', ''+ic('book')+' 出發前'], ['onsite', ''+ic('compass')+' 現場走 ' + s.spots.length], ['info', '實用']];
    app.innerHTML = '<div class="bar"><a class="ib" href="#/map/' + s.region + '/' + slug + '" aria-label="回地圖">‹ 地圖</a><span class="t">' + esc(shortName(s.name)) + '</span>' +
      '<a class="ib" href="#/list" aria-label="景點清單">'+ic('list')+'</a>' +
      '<button class="ib" id="gear" aria-label="設定">'+ic('gear')+'</button></div>' +
      '<div class="hero"' + (s.hero ? ' style="background-image:url(\'' + s.hero.src + '\')"' : '') + '><div class="ht"><h1>' + esc(s.name) + '</h1>' +
      (s.sub ? '<p>' + esc(s.sub) + '</p>' : '') + '<span class="chip">' + esc(R.name) + '</span>' +
      (s.stay ? '<span class="chip">' + esc(stayTxt(s.stay)) + '</span>' : '') +
      '<span class="chip">' + s.spots.length + ' 個看點</span>' +
      (s.time ? '<span class="chip timechip">' + ic(TIMEICON[s.time.cat] || 'clock') + esc(s.time.label) + '</span>' : '') +
      (s.gems && s.gems.rating ? '<span class="chip">'+ic('star')+' Mr.Angkor 推薦 ' + s.gems.rating + '</span>' : '') + '</div>' +
      (s.hero && credit(s.hero.src) ? '<button class="cr" data-cr="' + s.hero.src + '" aria-label="照片來源">ⓘ</button>' : '') + '</div>' +
      '<div class="stabs">' + tabs.map(function (t) { return '<button class="stab' + (t[0] === tab ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div class="panel" id="panel"></div>';
    $('#gear').onclick = openSheet;
    bindCredits(app);
    $$('.stab').forEach(function (b) { b.onclick = function () { history.replaceState(null, '', '#/a/' + slug + '/' + b.dataset.t); renderPanel(s, b.dataset.t); $$('.stab').forEach(function (x) { x.classList.toggle('on', x === b); }); window.scrollTo(0, 0); }; });
    renderPanel(s, tab);
    window.scrollTo(0, 0);
  }
  function renderPanel(s, tab) {
    stopTTS();
    var p = $('#panel'), h = '', B = s.brief || {};
    if (tab === 'pre') {
      if (s.status) h += '<div class="card statuswarn">'+ic('alert')+' ' + esc(s.status) + '</div>';
      if (s.time) h += '<div class="card timecard"><b>' + ic(TIMEICON[s.time.cat] || 'clock') + ' 建議時段：' + esc(s.time.label) + '</b><p>' + esc(s.time.why) + '</p></div>';
      h += '<div class="card brief" id="brief"><h3>30 秒看懂</h3><p>' + esc(briefOne(s)) + '</p>';
      if (B.why && B.why.length) h += '<ul>' + B.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>';
      if (B.route) h += '<p><b>怎麼走：</b>' + esc(B.route) + '</p>';
      if (B.skip) h += '<p><b>累了刪：</b>' + esc(B.skip) + '</p>';
      h += '<button class="rd" data-read="brief" data-label="' + esc(shortName(s.name)) + '簡介">'+ic('volume')+' 朗讀簡介</button></div>';
      if ((s.must || []).length) {
        if (s.gems && s.gems.gems) h += '<a class="card gemlink" href="#/a/' + s.slug + '/onsite">'+ic('search')+' 這座有 ' + s.gems.gems.length + ' 個隱藏看點，在「現場走」清單最後，邊走邊找 ›</a>';
      h += '<h2 class="sec">必看清單</h2>' + s.must.map(function (n) { return spotRow(s, s.spots[n - 1], n - 1, true); }).join('');
      }
      var sp2 = storySplit(s);
      if (s.lead && !(B.why && B.why.length)) h += '<div class="card" id="lead">' + cleanHtml(s.lead) + '</div>';
      var own = storyOwner(s), ownedList = Object.keys(own).map(Number).sort(function (a, b) { return own[a] - own[b] || a - b; });
      if (sp2.main.length || ownedList.length) h += '<h2 class="sec">背景故事</h2>';
      h += ownedList.map(function (si) {
        var st = s.story[si], n = own[si];
        return '<a class="spl storylink" href="#/a/' + s.slug + '/s/' + n + '"><span class="ph">' + ic('book') + '</span><span class="spb"><b>' + esc(storyTitle(st.h)) + '</b>' +
          '<small>在看點 ' + n + '「' + esc(s.spots[n - 1].h) + '」裡，可以先讀，到現場再聽</small></span></a>';
      }).join('');
      h += sp2.main.map(function (st, i) {
        return '<details class="acc"' + (i === 0 ? ' open' : '') + '><summary><b>' + esc(storyTitle(st.h)) + '</b><small>' + esc(st.pv) + '</small></summary><div class="in" id="st' + i + '">' +
          '<button class="rd" data-read="st' + i + '" data-label="' + esc(storyTitle(st.h)) + '">'+ic('volume')+' 朗讀這段</button>' + cleanHtml(st.html) + '</div></details>';
      }).join('');
      if (sp2.more.length) {
        h += '<details class="acc more"><summary><b>想多知道（考證與延伸）</b><small>' + sp2.more.length + ' 段，現場不用讀</small></summary><div class="in">' +
          sp2.more.map(function (st, i) {
            return '<details class="acc"><summary><b>' + esc(storyTitle(st.h)) + '</b><small>' + esc(st.pv) + '</small></summary><div class="in" id="stm' + i + '">' +
              '<button class="rd" data-read="stm' + i + '" data-label="' + esc(storyTitle(st.h)) + '">'+ic('volume')+' 朗讀這段</button>' + cleanHtml(st.html) + '</div></details>';
          }).join('') + '</div></details>';
      }
      if (s.photos.length) {
        h += '<h2 class="sec">照片</h2><div class="grid">' + s.photos.map(function (ph, i) { return '<img src="' + ph.th + '" alt="' + esc(capt(ph.alt)) + '" loading="lazy" data-g="' + i + '">'; }).join('') + '</div>';
      }
      h += '<a class="bigbtn" href="#/a/' + s.slug + '/onsite">到了？開始現場導覽 →</a>';
    } else if (tab === 'onsite') {
      var dc = doneCount(s), nx = nextUndone(s);
      var mustOnly = localStorage.getItem('mustOnly') === '1' && (s.must || []).length;
      if (mustOnly) { var nm = s.must.filter(function (n) { return !isDone(s.slug, n); }); nx = nm.length ? nm[0] : s.must[0]; }
      h += '<a class="bigbtn" href="#/a/' + s.slug + '/s/' + nx + '">' +
        (dc === 0 ? '▶ 從第 1 個看點開始' : dc >= s.spots.length ? '↺ 全部走完了，再走一次' : '▶ 繼續第 ' + nx + ' 個看點') + '</a>';
      h += '<p class="note progline">已走 ' + dc + ' / ' + s.spots.length + ' 個看點' +
        (dc ? '　<button class="linkbtn" id="resetdone">清除進度</button>' : '') + '</p>';
      if ((s.must || []).length) {
        h += '<div class="chips"><button class="chipbtn' + (!mustOnly ? ' on' : '') + '" data-mo="0">全部看點</button>' +
          '<button class="chipbtn' + (mustOnly ? ' on' : '') + '" data-mo="1">時間有限，只看必看（' + s.must.length + '）</button></div>';
      }
      h += overviewMap(s);
      h += s.spots.map(function (sp, i) {
        return (!mustOnly || isMust(s, i + 1)) ? spotRow(s, sp, i) : '';
      }).join('');
      if (s.gems && s.gems.gems) {
        h += '<h2 class="sec">'+ic('search')+' 隱藏看點（邊走邊找）</h2>' + s.gems.gems.map(function (g, i) {
          if (!gemShown(s, i)) return '';
          var done = localStorage.getItem('gem:' + s.slug + ':' + i) === '1';
          return '<button class="gemrow' + (done ? ' done' : '') + '" data-gem="' + i + '">' +
            '<span class="gembox">' + (done ? '✓' : '') + '</span><span>' + esc(g) + '</span></button>';
        }).join('');
      }
      if (s.lat) {
        var near = D.sites.filter(function (x) { return x.slug !== s.slug && x.lat; }).map(function (x) {
          var dx = (x.lon - s.lon) * 96, dy = (x.lat - s.lat) * 111;
          return { x: x, km: Math.sqrt(dx * dx + dy * dy) };
        }).sort(function (a, b) { return a.km - b.km; }).slice(0, 3);
        h += '<h2 class="sec">附近可以接著去</h2>' + near.map(function (n) {
          return '<a class="spl" href="#/a/' + n.x.slug + '/pre">' +
            (n.x.hero ? '<img src="' + n.x.hero.th + '" alt="" loading="lazy">' : '<span class="ph">' + ic('landmark') + '</span>') +
            '<span class="spb"><b>' + esc(n.x.name) + (n.x.status ? '<em class="closed">目前關閉</em>' : '') + '</b>' +
            '<small>直線約 ' + (n.km < 1 ? Math.round(n.km * 1000) + ' 公尺' : n.km.toFixed(1) + ' 公里') + '・' + esc(briefOne(n.x)) + '</small></span></a>';
        }).join('');
      }
      if (s.spotIntro) h += '<details class="acc"><summary><b>浮雕長廊方位對照</b><small>找不到某段浮雕時再打開</small></summary><div class="in">' + cleanHtml(s.spotIntro) + '</div></details>';
    } else {
      var P = s.prac || {};
      var said = [B.one || '', B.route || '', B.skip || ''].concat(B.why || [], s.time ? [s.time.why || ''] : [],
        s.spots.reduce(function (a, sp) { return a.concat(spotTexts(sp), sp.tips || []); }, []),
        (s.gems && s.gems.gems) || []);
      if (s.region === 'extra') h += '<div class="card pr"><b>照片出處</b><p>Wikimedia Commons，作者與授權在照片放大後點 ⓘ 查看。</p></div>';
      var knack = (PRACTICAL[s.slug] || []).filter(function (t) { return !covered(t, said, 0.5); });
      if (knack.length) h += '<div class="card pr"><b>現場訣竅</b><ul>' + knack.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>';
      var tipsLeft = sentencesOf(P['提醒']).filter(function (t) { return !covered(t, said); });
      if (tipsLeft.length) h += '<div class="card pr"><b>提醒</b><p>' + tipsLeft.join('') + '</p></div>';
      var finds = (P['現場找'] || []).filter(function (t) { return !covered(t, said); });
      if (finds.length) h += '<div class="card pr"><b>現場可以找</b><ul>' + finds.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>';
      h += '<div class="card pr"><b>通用提醒</b><ul>' +
        '<li>通票在各寺入口掃 QR code，票隨身帶，不要放車上。</li>' +
        '<li>衣著遮蔽肩膀與膝部，不觸摸雕刻、不攀爬脆弱構造；無人機未經許可禁止。</li>' +
        '<li>備水、防曬、好走的鞋；拍攝僧侶先取得同意。</li>' +
        '<li>8:30–12:00 全園最擠，8:00 前或 15:00 後各寺明顯較空；11:30–14:30 避開無遮蔭石寺。</li>' +
        '<li>開放時間與封閉範圍以現場公告為準。</li></ul></div>';
      if (P['規範']) h += '<details class="acc"><summary><b>參觀規範</b><small>服裝、行為與限制</small></summary><div class="in">' + cleanHtml(P['規範']) + '</div></details>';
      if (s.lat) h += '<a class="btn" target="_blank" rel="noopener" href="https://maps.apple.com/?ll=' + s.lat + ',' + s.lon + '&q=' + encodeURIComponent(shortName(s.name)) + '">'+ic('pin')+' 用 Apple 地圖導航到這裡</a>';
    }
    p.innerHTML = h;
    $$('[data-gem]', p).forEach(function (b) {
      b.onclick = function () {
        var k = 'gem:' + s.slug + ':' + b.dataset.gem;
        if (localStorage.getItem(k) === '1') localStorage.removeItem(k); else localStorage.setItem(k, '1');
        renderPanel(s, 'onsite');
      };
    });
    $$('[data-mo]', p).forEach(function (b) {
      b.onclick = function () { localStorage.setItem('mustOnly', b.dataset.mo); renderPanel(s, 'onsite'); };
    });
    var rd = $('#resetdone', p);
    if (rd) rd.onclick = function () {
      s.spots.forEach(function (_, i) { localStorage.removeItem(doneKey(s.slug, i + 1)); });
      renderPanel(s, 'onsite');
    };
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
      var pics = sp.imgs.length ? '<div class="pics' + (sp.imgs.length > 1 ? ' many' : '') + '">' + sp.imgs.map(function (im, j) { return '<img data-src="' + im.src + '" alt="' + esc(im.alt) + '" data-i="' + i + '" data-j="' + j + '">'; }).join('') + '</div>' +
        '<div class="cap">' + esc(capt(sp.imgs[0].alt)) + (sp.imgs.length > 1 ? '（左右滑看 ' + sp.imgs.length + ' 張）' : '') + '</div>' : '';
      var loc = '';
      if (s.views && s.views.length) {
        loc = '<details class="acc locacc"><summary><b>' + ic('map') + ' 地圖：你在哪、下一點在哪</b><small>' +
          esc(sp.where ? '' : (sp.loc && sp.loc.label || '')) + '</small></summary><div class="in">' +
          overviewMap(s, i) + '</div></details>';
      }
      var nxt = s.spots[i + 1];
      return '<section class="sl">' + pics + '<div class="bd"><h2><span class="num">' + (i + 1) + '</span><span>' + esc(sp.h) +
        (isMust(s, i + 1) ? '<em class="must">必看</em>' : '') + '</span></h2>' +
        (sp.where ? '<p class="where">'+ic('pin')+' ' + esc(sp.where) + '</p>' : '') +
        '<div id="sp' + i + '">' +
        (sp.find ? '<div class="findbox"><b>先找這個</b><p>' + esc(sp.find) + '</p></div>' : '') +
        '<p class="short">' + esc(sp.short || '') + '</p>' +
        (spotTips(s, sp).length ? '<div class="tiplist"><b>現場還可以找</b><ul>' + spotTips(s, sp).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div>' : '') + '</div>' +
        (sp.audio ? '<button class="rd big" data-read="sp' + i + '" data-audio="' + sp.audio.src + '" data-site="' + esc(shortName(s.name)) + '" data-label="' + esc(sp.h) + '">' + ic('volume') + ' 聽這個看點（錄音 ' + mmss(sp.audio.dur) + '，鎖螢幕也能聽）</button>'
          : '<button class="rd big" data-read="sp' + i + '" data-label="' + esc(sp.h) + '">'+ic('volume')+' 朗讀這個看點</button>') +
        (sp.storyIdx || []).map(function (si) {
          var st = (s.story || [])[si]; if (!st) return '';
          return '<details class="acc"><summary><b>這個看點的故事：' + esc(storyTitle(st.h)) + '</b></summary><div class="in" id="sts' + si + '">' +
            '<button class="rd" data-read="sts' + si + '" data-label="' + esc(storyTitle(st.h)) + '">' + ic('volume') + ' 朗讀這段</button>' +
            cleanHtml(st.html) + '</div></details>';
        }).join('') +
        ((sp.gemIdx || []).filter(function (gi) { return gemShown(s, gi); }).length && s.gems ? '<h3 class="gemnear">' + ic('search') + ' 這附近的隱藏看點</h3>' +
          sp.gemIdx.filter(function (gi) { return gemShown(s, gi); }).map(function (gi) {
            var done = localStorage.getItem('gem:' + slug + ':' + gi) === '1';
            return '<button class="gemrow' + (done ? ' done' : '') + '" data-gem="' + gi + '">' +
              '<span class="gembox">' + (done ? '✓' : '') + '</span><span>' + esc(s.gems.gems[gi]) + '</span></button>';
          }).join('') : '') +
        loc +
        (nxt ? '<p class="nextline">下一個：<b>' + esc(nxt.h) + '</b>' + (nxt.where ? '（' + esc(nxt.where) + '）' : '') + '</p>'
             : '<p class="nextline">這是最後一個看點。回到<a href="#/a/' + slug + '/pre">出發前</a>可以補背景故事。</p>') +
        '</div></section>';
    }).join('');
    app.innerHTML = '<div class="spv"><div class="bar"><a class="ib" href="#/a/' + slug + '/onsite" aria-label="回看點清單">✕ 清單</a><span class="t" id="spt"></span>' +
      '<a class="ib" href="#/a/' + slug + '/pre" aria-label="出發前背景">'+ic('book')+'</a></div>' +
      '<div class="car" id="car">' + slides + '</div>' +
      '<div class="spotnav"><button id="sprev">‹ 上一個</button>' +
      '<button id="sdone" class="donebtn"></button>' +
      '<button id="snext">下一個 ›</button></div>' +
      '<div class="dots" id="dots">' + s.spots.map(function () { return '<i></i>'; }).join('') + '</div></div>';
    var car = $('#car'), cur = n - 1;
    function upd(i) {
      if (!document.body.contains(car)) return; // left the spot page
      cur = i;
      $('#spt').textContent = shortName(s.name) + '・看點 ' + (i + 1) + '/' + s.spots.length;
      $$('#dots i').forEach(function (d, k) { d.classList.toggle('on', k === i); });
      $('#sprev').disabled = i === 0;
      $('#snext').disabled = i === s.spots.length - 1;
      var done = isDone(slug, i + 1);
      $('#sdone').textContent = done ? '✓ 已走（再按取消）' : (i === s.spots.length - 1 ? '✓ 完成' : '✓ 看完了，下一點');
      $('#sdone').classList.toggle('isdone', done);
      localStorage.setItem('last', JSON.stringify({ slug: slug, n: i + 1 }));
      history.replaceState(null, '', '#/a/' + slug + '/s/' + (i + 1));
      // load photos only for this slide and its neighbours
      [].slice.call(car.querySelectorAll('.sl')).forEach(function (sl, k) {
        if (Math.abs(k - i) > 1) return;
        [].slice.call(sl.querySelectorAll('img[data-src]')).forEach(function (im) { im.src = im.dataset.src; im.removeAttribute('data-src'); });
      });
    }
    requestAnimationFrame(function () { car.scrollLeft = cur * car.clientWidth; upd(cur); });
    var t;
    car.addEventListener('scroll', function () {
      clearTimeout(t); t = setTimeout(function () { var i = Math.round(car.scrollLeft / car.clientWidth); if (i !== cur) { stopTTS(); upd(i); } }, 90);
    });
    function go(i) { car.scrollTo({ left: i * car.clientWidth, behavior: 'smooth' }); }
    $('#sprev').onclick = function () { go(Math.max(0, cur - 1)); };
    $('#snext').onclick = function () { go(Math.min(s.spots.length - 1, cur + 1)); };
    $('#sdone').onclick = function () {
      var k = doneKey(slug, cur + 1);
      if (isDone(slug, cur + 1)) { localStorage.removeItem(k); upd(cur); }
      else {
        localStorage.setItem(k, '1');
        if (cur < s.spots.length - 1) go(cur + 1); else upd(cur);
      }
    };
    $$('.pics img', car).forEach(function (im) { im.onclick = function () { var sp = s.spots[+im.dataset.i]; lightbox(sp.imgs, +im.dataset.j); }; });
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
    return ''+ic('camera')+' ' + esc(c[0]) + (c[1] ? '・' + esc(c[1]) : '') + (c[2] ? '・<a class="ext" target="_blank" rel="noopener" href="' + esc(c[2]) + '">原始頁面</a>' : '');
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

  // ---------------------------------------------------------------- page state
  var restoring = false, stT = null;
  function scroller() { var c = $('#car'); if (c) { var sl = c.querySelectorAll('.sl')[Math.round(c.scrollLeft / Math.max(1, c.clientWidth))]; return sl || null; } return null; }
  function saveState() {
    if (restoring || !D) return;
    try {
      var sc = scroller();
      localStorage.setItem('state', JSON.stringify({ hash: location.hash || '#/', y: sc ? sc.scrollTop : window.scrollY, t: Date.now(),
        open: $$('#app details').map(function (d, i) { return d.open ? i : -1; }).filter(function (i) { return i >= 0; }) }));
    } catch (e) {}
  }
  function saveSoon() { clearTimeout(stT); stT = setTimeout(saveState, 250); }
  document.addEventListener('scroll', saveSoon, true);
  document.addEventListener('toggle', saveSoon, true);
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveState(); });
  var _replace = history.replaceState;
  history.replaceState = function () { _replace.apply(history, arguments); saveSoon(); };
  function restoreState(st) {
    restoring = true;
    var dl = $$('#app details');
    (st.open || []).forEach(function (i) { if (dl[i]) dl[i].open = true; });
    function apply() { var sc = scroller(); if (sc) sc.scrollTop = st.y || 0; else window.scrollTo(0, st.y || 0); }
    requestAnimationFrame(apply); setTimeout(apply, 350); setTimeout(apply, 900);
    setTimeout(function () { restoring = false; saveState(); }, 1200);
  }

  // ---------------------------------------------------------------- router
  function route() {
    // close the settings sheet and any open photo viewer when the page changes
    var sh = document.getElementById('sheet'); if (sh) sh.hidden = true;
    [].slice.call(document.querySelectorAll('.lb')).forEach(function (el) { el.remove(); });
    try { routeInner(); }
    catch (err) {
      // A bad saved setting must never lock the user out of the guide.
      ['tcat', 'region', 'mustOnly'].forEach(function (k) { localStorage.removeItem(k); });
      try { if (location.hash && location.hash !== '#/') { location.hash = '#/'; return; } viewMap(); }
      catch (err2) { app.innerHTML = '<div class="loading">畫面出了問題。<a href="#/list">打開景點清單</a></div>'; }
    }
  }
  function routeInner() {
    var h = location.hash.replace(/^#\/?/, '').split('/');
    if (h[0] === 'a' && h[1]) {
      if (h[2] === 's') viewSpot(h[1], parseInt(h[3], 10)); else viewSite(h[1], h[2]);
    } else if (h[0] === 'list') viewList();
    else if (h[0] === 'r' || h[0] === 'map') viewMap(h[1], h[2]);
    else viewMap();
  }
  window.addEventListener('hashchange', function () { route(); saveSoon(); });

  // ---------------------------------------------------------------- boot
  Promise.all([fetch('data.json').then(function (r) { return r.json(); }), fetch('basemap.svg').then(function (r) { return r.text(); }).catch(function () { return ''; })])
    .then(function (res) {
      D = res[0]; BM = res[1];
      D.sites.forEach(function (s) { BY[s.slug] = s; });
    }).then(function () {
      // reopened from the home screen (no hash) or reloaded by iOS: go back to the last page
      var st = null; try { st = JSON.parse(localStorage.getItem('state') || 'null'); } catch (e) {}
      var bare = !location.hash || location.hash === '#' || location.hash === '#/';
      if (st && st.hash && Date.now() - st.t < 7 * 864e5 && (bare || st.hash === location.hash)) {
        if (bare && st.hash !== '#/') _replace.call(history, null, '', st.hash);
      } else st = null;
      route();
      if (st) restoreState(st);
      offerResume();
      offline.init();
    },
      function () { app.innerHTML = '<div class="loading">載入失敗。第一次使用需要連上網路。</div>'; });
  if ('serviceWorker' in navigator) {
    // A new version takes over in the background; offer a one-tap reload
    // instead of making the user open the app twice.
    var hadCtrl = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadCtrl) { hadCtrl = true; return; }
      if (document.getElementById('updbar')) return;
      var b = document.createElement('button'); b.id = 'updbar'; b.className = 'updbar';
      b.textContent = '網站有新版，點這裡更新';
      b.onclick = function () { location.reload(); };
      document.body.appendChild(b);
    });
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
