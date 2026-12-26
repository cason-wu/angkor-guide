// Viewpoint texts for recording, normalised with the app's own read-aloud rules (clean()).
// Usage: node tools/audio_text.js out.json
const fs=require('fs');const src=fs.readFileSync(require('path').resolve(__dirname,'..')+'/app.js','utf8');
const pick=n=>{const i=src.indexOf('function '+n+'(');let d=0,j=src.indexOf('{',i);for(let k=j;k<src.length;k++){if(src[k]=='{')d++;if(src[k]=='}'){d--;if(!d)return src.slice(i,k+1)}}};
const zl=src.match(/var ZHNUM = [^;]+;/)[0];
eval(zl+['numZh','decZh','digitsZh','timeZh','clean'].map(pick).join('\n'));
const D=JSON.parse(fs.readFileSync(require('path').resolve(__dirname,'..')+'/data.json','utf8'));
const out={};
for(const s of D.sites){ s.spots.forEach((sp,i)=>{ const parts=[]; if(sp.find) parts.push('先找這個。'+sp.find+'。'); if(sp.short) parts.push(sp.short);
  out[s.slug+'/'+(i+1)]={raw:parts.join(''), text:clean(parts.join('')), h:require('crypto').createHash('sha256').update((sp.find||'')+'|'+(sp.short||''),'utf8').digest('hex').slice(0,12)}; }); }
fs.writeFileSync(process.argv[2],JSON.stringify(out,null,0));
console.log(Object.keys(out).length+' viewpoint texts');
