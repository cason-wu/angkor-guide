(function(){
  // ---------- font size
  var fs=parseInt(localStorage.getItem('fs')||'18',10);
  function applyFs(){document.documentElement.style.setProperty('--fs',fs+'px');}
  applyFs();
  document.querySelectorAll('[data-fs]').forEach(function(b){b.onclick=function(){fs=Math.max(14,Math.min(28,fs+parseInt(b.dataset.fs,10)*2));localStorage.setItem('fs',fs);applyFs();};});

  // ---------- lightbox
  document.addEventListener('click',function(e){
    var a=e.target.closest('a.zoom'); if(!a) return; e.preventDefault();
    var d=document.createElement('div'); d.className='lightbox'; d.innerHTML='<img src="'+a.getAttribute('href')+'">';
    d.onclick=function(){d.remove();}; document.body.appendChild(d);
  });

  // ---------- service worker
  var root=document.body.dataset.root||'./';
  if('serviceWorker' in navigator){ navigator.serviceWorker.register(root+'sw.js',{scope:root}).catch(function(){}); }

  // ---------- TTS
  var bar=document.getElementById('tts');
  var synth=window.speechSynthesis;
  if(bar && synth){
    var blocks=[].slice.call(document.querySelectorAll('article.read h1, article.read h2, article.read h3, article.read p, article.read li, article.read blockquote, article.read td'))
      .filter(function(el){return !el.closest('details') && !el.closest('figure') && !el.querySelector('p,li') && el.textContent.trim().length>1 && !el.classList.contains('golink');});
    var voice=null, rates=[1,1.15,0.85], ri=parseInt(localStorage.getItem('ri')||'0',10)%3;
    var playBtn=bar.querySelector('[data-act=play]'), rateBtn=bar.querySelector('[data-act=rate]'), pauseBtn=bar.querySelector('[data-act=pause]');
    rateBtn.textContent=rates[ri].toFixed(rates[ri]===1?1:2)+'×';
    function pickVoice(){
      var vs=synth.getVoices(); var pref=['zh-TW','zh_TW','zh-HK','zh-CN','zh'];
      for(var i=0;i<pref.length;i++){var v=vs.filter(function(x){return x.lang.replace('_','-').indexOf(pref[i].replace('_','-'))===0;});
        if(v.length){voice=v.find(function(x){return /Meijia|美佳/.test(x.name);})||v[0];return;}}
    }
    pickVoice(); if(synth.onvoiceschanged!==undefined) synth.onvoiceschanged=pickVoice;
    var idx=-1, queue=[], qi=0, playing=false, paused=false, token=0;
    function clean(t){return t.replace(/（[A-Za-z0-9 .,'’\-–&\/]+）/g,'').replace(/[→↗›‹]/g,'，').replace(/\s+/g,' ').trim();}
    function chunks(t){var out=[],buf='';t.replace(/([。！？；])/g,'$1\u0001').split('\u0001').forEach(function(s){if((buf+s).length>140&&buf){out.push(buf);buf=s;}else buf+=s;});if(buf.trim())out.push(buf);
      var res=[];out.forEach(function(c){while(c.length>200){res.push(c.slice(0,200));c=c.slice(200);}res.push(c);});return res;}
    function mark(){document.querySelectorAll('.reading').forEach(function(e){e.classList.remove('reading');});
      if(idx>=0&&blocks[idx]){blocks[idx].classList.add('reading');blocks[idx].scrollIntoView({behavior:'smooth',block:'center'});}}
    function speakNext(my){
      if(my!==token) return;
      if(qi>=queue.length){ idx++; if(idx>=blocks.length){stop();return;} queue=chunks(clean(blocks[idx].textContent)); qi=0; mark(); if(!queue.length){speakNext(my);return;} }
      var u=new SpeechSynthesisUtterance(queue[qi++]); u.lang='zh-TW'; if(voice)u.voice=voice; u.rate=rates[ri];
      u.onend=function(){speakNext(my);}; u.onerror=function(e){ if(e.error!=='interrupted'&&e.error!=='canceled') speakNext(my); };
      synth.speak(u);
    }
    function start(from){ token++; synth.cancel(); idx=from-1; queue=[]; qi=0; playing=true; paused=false; pauseBtn.textContent='❚❚'; playBtn.textContent='▶︎ 從頭';
      var my=token; setTimeout(function(){speakNext(my);},120); }
    function stop(){ token++; synth.cancel(); playing=false; paused=false; idx=-1; mark(); playBtn.textContent='▶︎ 朗讀'; pauseBtn.textContent='❚❚'; }
    bar.addEventListener('click',function(e){var b=e.target.closest('button'); if(!b) return;
      var a=b.dataset.act;
      if(a==='play') start(0);
      else if(a==='stop') stop();
      else if(a==='pause'){ if(!playing) return; if(paused){synth.resume();paused=false;b.textContent='❚❚';} else {synth.pause();paused=true;b.textContent='▶︎';} }
      else if(a==='rate'){ ri=(ri+1)%3; localStorage.setItem('ri',ri); b.textContent=rates[ri].toFixed(rates[ri]===1?1:2)+'×'; if(playing&&!paused){var cur=idx; start(cur);} }
    });
    // speaker buttons on headings: read from there
    blocks.forEach(function(el,i){ if(/^H[123]$/.test(el.tagName)){ var s=document.createElement('button'); s.className='speak'; s.textContent='🔊'; s.setAttribute('aria-label','從這段開始朗讀');
      s.onclick=function(ev){ev.preventDefault();start(i);}; el.appendChild(s);} });
    window.addEventListener('pagehide',function(){synth.cancel();});
  }

  // ---------- offline downloader (home page)
  var txt=document.getElementById('offline-text');
  if(txt && 'caches' in window){
    var barEl=document.getElementById('offline-bar'), btn=document.getElementById('offline-btn');
    fetch(root+'precache.json',{cache:'no-cache'}).then(function(r){return r.json();}).then(function(pc){
      var all=pc.core.concat(pc.images).map(function(p){return root+p;}); var name='angkor-'+pc.version;
      caches.open(name).then(function(c){
        var have=0, missing=[];
        Promise.all(all.map(function(u){return c.match(u).then(function(r){if(r)have++;else missing.push(u);});})).then(function(){
          function show(){var pct=Math.round(have*100/all.length); barEl.style.width=pct+'%';
            txt.textContent= pct>=100 ? '✓ 全部 '+all.length+' 個檔案已存在這支手機，可離線使用' : '已離線儲存 '+have+' / '+all.length+' 個檔案（'+pct+'%）';}
          show();
          function run(){ btn.hidden=true; var i=0, running=0, fail=0;
            function next(){ while(running<4&&i<missing.length){ (function(u){ running++; fetch(u,{cache:'no-cache'}).then(function(r){ if(!r.ok) throw 0; return c.put(u,r); }).then(function(){have++;},function(){fail++;}).then(function(){running--;show(); if(i>=missing.length&&running===0){ if(fail){txt.textContent+='（'+fail+' 個失敗，請在網路穩定時重試）';btn.hidden=false;btn.textContent='重試下載';} } else next();}); })(missing[i++]); } }
            next(); }
          if(missing.length){ btn.hidden=false; btn.onclick=function(){missing=missing.slice();run();}; if(navigator.onLine) run(); }
        });
      });
    }).catch(function(){ txt.textContent='離線狀態：無法讀取清單（可能尚未連過網路）'; });
  }
})();
