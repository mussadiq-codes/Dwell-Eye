const groups={"english":[["Q","W","E","R","T"],["Y","U","I","O","P"],["H","J","K","L"],["Z","X","C","V"],["B","N","M"],["A","S","D","F","G"]],"urdu":[["ا","ء","ع"],["ب","پ","ت","ٹ","ث"],["ج","چ","ح","خ"],["د","ڈ","ذ","ر","ڑ"],["ز","س","ش","ص","ض"],["ط","ظ","غ","ف","ق"],["ک","گ","ل","م","ن","ں"],["و","ہ","ھ","ی","ے"]],"sindhi":[["ا","ٻ","ب","پ","ڀ"],["ت","ٿ","ٽ","ٺ"],["ج","ڄ","چ","ڇ","ڃ"],["د","ڌ","ڊ","ڍ","ڏ"],["ر","ڙ","ز","ف","ڦ"],["ڪ","ک","گ","ڳ","ڱ","گھ"],["ل","م","ن","ڻ","س","ش"],["و","ھ","ي"]]};

let language='english', activeGroup=1,activeLetter=null,selectedPhrase=-1,more=0,caps=false,extras=false,hist=[],dwell=1,speaking=false;
const $=id=>document.getElementById(id), composer=$('composer');

/* Dwell Eye browser-local accessibility preferences and multilingual quick phrases. */
const ET_STORAGE_KEY='dwelleye.preferences.v1';
const phraseDefaults={
 english:['I am fine.','I want to go home.','I need help.','Please wait.','I need water.','Thank you.','Yes.','No.','Please call a doctor.','I need some rest.','Please say that again.','I want to talk.'],
 urdu:['میں ٹھیک ہوں۔','مجھے گھر جانا ہے۔','مجھے مدد چاہیے۔','براہِ کرم انتظار کریں۔','مجھے پانی چاہیے۔','شکریہ۔','جی ہاں۔','نہیں۔','براہِ کرم ڈاکٹر کو بلائیں۔','مجھے آرام چاہیے۔','براہِ کرم دوبارہ کہیں۔','مجھے بات کرنی ہے۔'],
 sindhi:['مان ٺيڪ آهيان.','مون کي گهر وڃڻو آهي.','مون کي مدد گهرجي.','مهرباني ڪري انتظار ڪريو.','مون کي پاڻي گهرجي.','مهرباني.','ها.','نه.','مهرباني ڪري ڊاڪٽر کي سڏيو.','مون کي آرام گهرجي.','مهرباني ڪري ٻيهر چئو.','مون کي ڳالهائڻو آهي.']
};
const etDefaultSettings={fontScale:100,composerFont:28,composerHeight:68,layoutVersion:2,dwellSeconds:1,showEnter:true,showCopy:true,showClear:true,phrases:phraseDefaults};
let etPrefs=JSON.parse(JSON.stringify(etDefaultSettings));
try{const saved=JSON.parse(localStorage.getItem(ET_STORAGE_KEY)||'{}');if(saved&&typeof saved==='object'){
 const bounded=(v,lo,hi,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback;
 etPrefs.fontScale=bounded(saved.fontScale,85,145,100);
 etPrefs.composerFont=bounded(saved.composerFont,18,40,28);
 etPrefs.composerHeight=bounded(saved.composerHeight,52,130,68);
 if(saved.layoutVersion!==2&&etPrefs.composerHeight===88)etPrefs.composerHeight=68;
 etPrefs.dwellSeconds=bounded(saved.dwellSeconds,0.5,3,1);
 for(const key of ['showEnter','showCopy','showClear'])if(typeof saved[key]==='boolean')etPrefs[key]=saved[key];
 for(const lang of Object.keys(phraseDefaults))if(Array.isArray(saved.phrases?.[lang])){
  const items=saved.phrases[lang].filter(x=>typeof x==='string').map(x=>x.trim().slice(0,110)).filter(Boolean).slice(0,20);
  if(items.length)etPrefs.phrases[lang]=items;
 }
}}catch{/* local preferences unavailable; use defaults */}
function etSave(){try{localStorage.setItem(ET_STORAGE_KEY,JSON.stringify(etPrefs));}catch{/* private windows can block storage */}}
function etApplyPreferences(){
 const shell=document.querySelector('.app-shell'),screen=document.querySelector('.typing-screen');
 if(!shell||!screen)return;
 screen.style.setProperty('--et-scale',String(etPrefs.fontScale/100));
 screen.style.setProperty('--et-composer-font',etPrefs.composerFont+'px');
 screen.style.setProperty('--et-composer-height',etPrefs.composerHeight+'px');
 dwell=etPrefs.dwellSeconds;const ds=$('dwell');ds.value=dwell.toFixed(1);$('dwell-value').textContent=dwell.toFixed(1)+' s';ds.style.setProperty('--fill',((dwell-.5)/2.5*100)+'%');
 document.getElementById('et-font-size-output').textContent=etPrefs.fontScale+'%';
 document.getElementById('et-message-font-output').textContent=etPrefs.composerFont+' px';
 document.getElementById('et-message-height-output').textContent=etPrefs.composerHeight+' px';
 for(const [id,key] of [['et-font-size','fontScale'],['et-message-font','composerFont'],['et-message-height','composerHeight']])document.getElementById(id).value=etPrefs[key];
 const buttons=[['enter','showEnter'],['copy','showCopy'],['clear','showClear']];
 for(const [id,key] of buttons){document.getElementById(id).hidden=!etPrefs[key];document.getElementById('et-'+(id==='copy'?'show-copy':'show-'+id)).checked=etPrefs[key];}
 const count=3+buttons.filter(([id,key])=>etPrefs[key]).length;
 const row=document.querySelector('.et-compact-action-bar');if(row)row.style.setProperty('--et-edit-count',String(count));
 etSave();
}
function etSyncPhraseEditor(){const lang=document.getElementById('et-phrase-language').value,editor=document.getElementById('et-phrase-editor');editor.value=etPrefs.phrases[lang].join('\n');editor.dir=lang==='english'?'ltr':'rtl';document.getElementById('et-phrases-feedback').textContent='';}
function etEditPhrases(){const lang=document.getElementById('et-phrase-language').value;
 const lines=document.getElementById('et-phrase-editor').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,20).map(x=>x.slice(0,110));
 etPrefs.phrases[lang]=lines;
 etSave();if(lang===language){more=0;selectedPhrase=-1;drawPhrases();}
 document.getElementById('et-phrases-feedback').textContent='Saved locally';
}
function etOpenSettings(){const modal=document.getElementById('preview-settings');modal.hidden=false;document.getElementById('et-phrase-language').value=language;etSyncPhraseEditor();modal.querySelector('.et-settings-dialog').focus();}
function etCloseSettings(){document.getElementById('preview-settings').hidden=true;}
for(const [id,key] of [['et-font-size','fontScale'],['et-message-font','composerFont'],['et-message-height','composerHeight']]){
 document.getElementById(id).addEventListener('input',e=>{etPrefs[key]=Number(e.target.value);etApplyPreferences();});
}
for(const [id,key] of [['et-show-enter','showEnter'],['et-show-copy','showCopy'],['et-show-clear','showClear']]){
 document.getElementById(id).addEventListener('change',e=>{etPrefs[key]=e.target.checked;etApplyPreferences();});
}
document.getElementById('et-phrase-language').addEventListener('change',etSyncPhraseEditor);
document.getElementById('et-phrase-editor').addEventListener('input',etEditPhrases);
document.getElementById('et-phrase-reset').addEventListener('click',()=>{const lang=document.getElementById('et-phrase-language').value;etPrefs.phrases[lang]=[...phraseDefaults[lang]];etSyncPhraseEditor();etSave();if(lang===language){more=0;selectedPhrase=-1;drawPhrases();}document.getElementById('et-phrases-feedback').textContent='Defaults restored';});
document.getElementById('et-settings-defaults').addEventListener('click',()=>{for(const key of ['fontScale','composerFont','composerHeight','dwellSeconds','showEnter','showCopy','showClear'])etPrefs[key]=etDefaultSettings[key];etApplyPreferences();});
document.getElementById('et-settings-done').addEventListener('click',etCloseSettings);
document.getElementById('preview-settings').addEventListener('click',e=>{if(e.target.id==='preview-settings')etCloseSettings();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.getElementById('preview-settings').hidden)etCloseSettings();});
document.getElementById('rate').addEventListener('input',e=>document.getElementById('et-rate-output').textContent=Number(e.target.value).toFixed(1)+'×');

function selected(el){ document.querySelectorAll('.is-selected').forEach(x=>{if(x.classList.contains('group-tile')||x.classList.contains('character-tile')||x.classList.contains('phrase-tile'))x.classList.remove('is-selected')});el?.classList.add('is-selected'); }
function setText(next){if(next===composer.value)return;hist.push(composer.value);if(hist.length>80)hist.shift();composer.value=next;updateCount();}function updateCount(){ $('chars').textContent=Array.from(composer.value).length+' chars';$('speak').disabled=!composer.value.trim();}
function insert(s){let cursor=composer.selectionStart,end=composer.selectionEnd,old=composer.value;let value=s;if(s.length>1&&cursor>0&&!/\s/.test(old[cursor-1]))value=' '+s;setText(old.slice(0,cursor)+value+old.slice(end));composer.focus({preventScroll:true});composer.setSelectionRange(cursor+value.length,cursor+value.length);}
/* Dwell Eye / EyeTalk v0.6.3: fixed four-column gaze grid. Each group has one stable button.
   Unused group slots are SPANNED, never filled by repeated duplicate buttons. */
const GRID_GROUP_SLOTS=[[2,1],[2,2],[2,3],[3,1],[4,1],[5,1],[5,2],[5,3]];
const EXTRAS_GROUPS=[['0','1','2'],['3','4','5'],['6','7','8'],['9','.'],[',','?'],['!',';'],[':', '-'],['(', ')', "'"]];
function currentGroups(){return extras?EXTRAS_GROUPS:groups[language]}
function drawGroups(){
 const wrap=$('groups'),available=currentGroups();wrap.replaceChildren();
 wrap.className='group-grid count-'+available.length;wrap.style.display='contents';wrap.dir='ltr';
 available.forEach((entries,i)=>{
   const [row,col]=GRID_GROUP_SLOTS[i];if(row===undefined)return;
   const btn=document.createElement('button');btn.type='button';
   btn.className='group-tile'+(i===activeGroup?' is-selected':'');
   btn.dataset.dwellKey='group:'+(extras?'extras':language)+':'+i;
   btn.setAttribute('aria-pressed',String(i===activeGroup));
   btn.setAttribute('aria-label',(extras?'Symbols':'Group '+(i+1))+': '+entries.join(' '));
   btn.lang=language==='english'?'en':language==='urdu'?'ur':'sd';
   btn.dir=language==='english'||extras?'ltr':'rtl';
   btn.style.gridRow=String(row);
   // With fewer than 8 groups, let the final group occupy the empty adjacent slots.
   const span=(i===available.length-1&&i>=5)?(8-i):1;
   btn.style.gridColumn=col+' / span '+span;
   const letters=document.createElement('span');letters.className='group-letters';letters.textContent=entries.join(' ');
   const number=document.createElement('span');number.className='group-number';number.textContent=String(i+1);
   btn.append(letters,number);
   btn.onclick=()=>{activeGroup=i;activeLetter=null;drawGroups();drawLetters()};
   wrap.append(btn);
 });
}
function letterSlots(n){
 // Six central cells: rows 3–4, columns 2–4. Merge unused cells into larger targets.
 if(n===1)return [[3,2,2,3]];
 if(n===2)return [[3,2,2,2],[3,4,2,1]];
 if(n===3)return [[3,2,2,1],[3,3,2,1],[3,4,2,1]];
 if(n===4)return [[3,2,2,1],[3,3,2,1],[3,4,1,1],[4,4,1,1]];
 if(n===5)return [[3,2,2,1],[3,3,1,1],[3,4,1,1],[4,3,1,1],[4,4,1,1]];
 return [[3,2,1,1],[3,3,1,1],[3,4,1,1],[4,2,1,1],[4,3,1,1],[4,4,1,1]];
}
function drawLetters(){
 const zone=$('letters'),title=$('group-title'),available=currentGroups();zone.replaceChildren();
 zone.className='character-grid';zone.style.display='contents';zone.dir='ltr';
 const chars=activeGroup===null?[]:(available[activeGroup]||[]);
 title.textContent=activeGroup===null?'Choose a group to reveal letters':(extras?'Symbols':'Group '+(activeGroup+1))+' · '+chars.length+' characters';
 // The group tiles never disappear, so a reset control is only needed after a selection.
 $('back').style.display=activeGroup===null?'none':'inline-flex';
 if(!chars.length){
   const empty=document.createElement('div');empty.className='et-grid-empty';
   empty.textContent='Choose a group to show its letters';
   empty.style.gridRow='3 / span 2';empty.style.gridColumn='2 / span 3';zone.append(empty);return;
 }
 const slots=letterSlots(chars.length);
 chars.forEach((letter,i)=>{
   const [row,col,rowSpan,colSpan]=slots[i]||[4,2+(i%3),1,1];
   const btn=document.createElement('button');btn.type='button';
   btn.className='character-tile'+(letter===activeLetter?' is-selected':'');
   btn.textContent=letter;btn.lang=language==='english'?'en':language==='urdu'?'ur':'sd';
   btn.dir=language==='english'||extras?'ltr':'rtl';
   btn.dataset.dwellKey='letter:'+(extras?'extras':language)+':'+String(activeGroup)+':'+letter;
   btn.setAttribute('aria-label','Type '+letter);
   btn.style.gridRow=row+' / span '+rowSpan;
   btn.style.gridColumn=col+' / span '+colSpan;
   btn.onclick=()=>{activeLetter=letter;insert(language==='english'&&!caps&&!extras?letter.toLowerCase():letter);drawLetters()};
   zone.append(btn);
 });
}
function drawPhrases(){let container=$('phrases');container.innerHTML='';const phrases=etPrefs.phrases[language]||[];if(!phrases.length){const el=document.createElement('div');el.className='phrases-not-translated';el.textContent='No quick phrases yet. Add phrases in Settings.';container.append(el);$('next').style.display='none';return;}if(more>=phrases.length)more=0;$('next').style.display=phrases.length>3?'grid':'none';phrases.slice(more,more+3).forEach((p,i)=>{let ix=more+i,b=document.createElement('button');b.className='phrase-tile'+(selectedPhrase===ix?' is-selected':'');b.textContent=p;b.lang=language==='english'?'en':language==='urdu'?'ur':'sd';b.dir=language==='english'?'ltr':'rtl';b.dataset.dwellKey='phrase:'+language+':'+ix;b.onclick=()=>{insert(p);selectedPhrase=ix;drawPhrases()};container.append(b);});}
function drawLanguages(){document.querySelectorAll('[data-language]').forEach(b=>{b.classList.toggle('current',b.dataset.language===language);b.setAttribute('aria-pressed',b.dataset.language===language)});composer.dir=language==='english'?'ltr':'rtl';$('caps').style.display=language==='english'&&!extras?'inline-block':'none';}
document.querySelectorAll('[data-language]').forEach(b=>b.onclick=()=>{language=b.dataset.language;activeGroup=0;activeLetter=null;selectedPhrase=-1;more=0;extras=false;drawLanguages();drawGroups();drawLetters();drawPhrases()});
$('back').onclick=()=>{activeGroup=null;activeLetter=null;drawGroups();drawLetters()};$('caps').onclick=()=>{caps=!caps;$('caps').textContent='Caps '+(caps?'ON':'off');$('caps').classList.toggle('is-selected',caps)};
$('extras').onclick=()=>{extras=!extras;activeGroup=0;activeLetter=null;$('extras').textContent=extras?'ABC':'123 ?!';$('extras').classList.toggle('is-selected',extras);drawLanguages();drawGroups();drawLetters()};
$('undo').onclick=()=>{if(hist.length){composer.value=hist.pop();updateCount()}};
$('space').onclick=()=>insert(' ');$('enter').onclick=()=>insert('\n');$('backspace').onclick=()=>{let s=composer.selectionStart,e=composer.selectionEnd,t=composer.value;if(s!==e){setText(t.slice(0,s)+t.slice(e));return}if(s>0){let before=t.slice(0,s),parts=Array.from(before),cut=parts.at(-1)?.length||1;setText(t.slice(0,s-cut)+t.slice(e));}};
$('copy').onclick=()=>{navigator.clipboard?.writeText(composer.value).then(()=>alert('Copied')).catch(()=>alert('Select text and copy manually.'))};$('clear').onclick=()=>{if(confirm('Clear the message? You can undo this action.'))setText('')};composer.oninput=()=>updateCount();
$('dwell').oninput=()=>{etPrefs.dwellSeconds=Number($('dwell').value);etApplyPreferences()};$('minus').onclick=()=>{$('dwell').value=Math.max(.5,dwell-.1).toFixed(1);$('dwell').oninput()};$('plus').onclick=()=>{$('dwell').value=Math.min(3,dwell+.1).toFixed(1);$('dwell').oninput()};
$('next').onclick=()=>{const total=(etPrefs.phrases[language]||[]).length;more=total>3?(more+3)%total:0;drawPhrases()};$('settings').onclick=etOpenSettings;$('close-settings').onclick=etCloseSettings;
$('speak').onclick=()=>{if(speaking){speechSynthesis.cancel();speaking=false;$('speak-label').textContent='Speak';$('speak').classList.remove('is-selected');return}let voices=speechSynthesis.getVoices(),tag=language==='english'?'en':language==='urdu'?'ur':'sd';let voice=voices.find(v=>v.lang.toLowerCase().startsWith(tag)&&v.localService)||( $('remote').checked &&voices.find(v=>v.lang.toLowerCase().startsWith(tag)));if(!voice){alert('No permitted '+language+' voice available. Text is unchanged.');return}let u=new SpeechSynthesisUtterance(composer.value);u.voice=voice;u.rate=Number($('rate').value);u.onstart=()=>{speaking=true;$('speak-label').textContent='Stop';$('speak').classList.add('is-selected')};u.onend=u.onerror=()=>{speaking=false;$('speak-label').textContent='Speak';$('speak').classList.remove('is-selected')};speechSynthesis.cancel();speechSynthesis.speak(u)};

/* Optional traditional keyboard view, inspired by the promotional interface.
   Grouped view remains the default because larger targets suit gaze typing better.
   Both layouts use the same calibrated dwell engine and multilingual composer. */
const dwOriginalDrawGroups = drawGroups;
const dwOriginalDrawLetters = drawLetters;
let dwKeyboardLayout = 'grouped';
try { if (localStorage.getItem('dwelleye.keyboardLayout') === 'full') dwKeyboardLayout='full'; } catch {}
function dwRefreshLayoutLabel(){
  const button = document.getElementById('layout-mode');
  if (button) {
    button.textContent = dwKeyboardLayout === 'grouped' ? 'Full keyboard' : 'Grouped keys';
    button.title = dwKeyboardLayout === 'grouped' ? 'Switch to a traditional keyboard' : 'Switch to larger grouped gaze targets';
    button.setAttribute('aria-pressed',String(dwKeyboardLayout==='full'));
  }
}
drawGroups = function dwDrawGroups(){
  const board=document.querySelector('.keyboard-board');
  if (dwKeyboardLayout !== 'full') {
    board?.classList.remove('dw-full-layout');
    document.getElementById('character-zone').style.display='';
    dwOriginalDrawGroups();dwRefreshLayoutLabel();return;
  }
  board?.classList.add('dw-full-layout');
  const wrap=document.getElementById('groups');
  wrap.innerHTML='';
  wrap.className='group-grid dw-full-grid';
  wrap.dir=language==='english'?'ltr':'rtl';
  wrap.style.display='grid';
  const cols = language==='english' ? 10 : 9;
  wrap.style.setProperty('--dw-full-cols',String(cols));
  const characters = extras ? '0123456789.,?!;:-()'.split('') : language==='english' ?
    'QWERTYUIOPASDFGHJKLZXCVBNM'.split('') : [...new Set(groups[language].flat())];
  for (const letter of characters) {
    const el=document.createElement('button');
    el.type='button';el.className='group-tile dw-full-key';
    el.textContent=letter;
    el.lang=language==='english'?'en':language==='urdu'?'ur':'sd';
    el.dataset.dwellKey='full:'+language+':'+letter;
    el.setAttribute('aria-label','Type '+letter);
    el.onclick=()=>{
      insert(language==='english' && !caps && !extras ? letter.toLowerCase() : letter);
      wrap.querySelectorAll('.is-selected').forEach(t=>t.classList.remove('is-selected'));
      el.classList.add('is-selected');
    };
    wrap.append(el);
  }
  dwRefreshLayoutLabel();
};
drawLetters = function dwDrawLetters(){
  const zone=document.getElementById('character-zone');
  if(dwKeyboardLayout==='full'){zone.style.display='none';return;}
  zone.style.display='';dwOriginalDrawLetters();
};
document.getElementById('layout-mode').addEventListener('click',()=>{
  dwKeyboardLayout=dwKeyboardLayout==='grouped'?'full':'grouped';
  activeGroup=null;activeLetter=null;
  try{localStorage.setItem('dwelleye.keyboardLayout',dwKeyboardLayout);}catch{}
  drawGroups();drawLetters();
});

/* Dwell Eye business site and accessible typing application navigation.
   This is deliberately a pilot/evaluation website, not a claim of a validated medical device. */
const pageTitles = {
  home: 'Discover Dwell Eye', typing: 'Communication workspace',
  demo: 'Interactive demo', help: 'Help & accessibility'
};
const pageOrder = [
  ['home', '⌂', 'Home'], ['typing', '⌨', 'Eye-Gaze Typing'],
  ['demo', '▶', 'Practice Demo'], ['help', '?', 'Help & Setup']
];
const typingPage = document.querySelector('main.page-typing');
const extraPage = document.createElement('main');
extraPage.className = 'page-content offline-extra-page dw-page-container';
extraPage.id = 'business-content';
extraPage.hidden = true;
extraPage.setAttribute('aria-label', 'Dwell Eye website');
document.querySelector('.app-main').append(extraPage);
let activePage = 'home';
let demoRunning = false, demoFinished = false, demoProgress = 0, demoTimer = null;
const dwMark = './assets/dwell-mark.png';
const dwBrand = `<span class="dw-brand"><img src="${dwMark}" alt=""/><span><strong>DWELL <em>EYE</em></strong><small>LOOK, IT’S POSSIBLE.</small></span></span>`;

function businessHome() {
  return `<div class="dw-site" id="dw-site-top">
    <header class="dw-sitebar">
      <div class="dw-sitebar-inner">
        <button type="button" class="dw-brand-button" data-scroll-to="dw-site-top" aria-label="Dwell Eye, top of page">${dwBrand}</button>
        <nav class="dw-site-links" aria-label="Website navigation">
          <button type="button" data-scroll-to="dw-features">Features</button>
          <button type="button" data-scroll-to="dw-how">How it works</button>
          <button type="button" data-scroll-to="dw-for">Who it helps</button>
          <button type="button" data-scroll-to="dw-pricing">Pilot & plans</button>
          <button type="button" data-scroll-to="dw-contact">Contact</button>
        </nav>
        <button type="button" class="dw-nav-cta" data-go="typing">Try the prototype <span>↗</span></button>
        <button type="button" class="dw-mobile-menu" data-dw-menu aria-label="Show website sections" aria-expanded="false">☰</button>
      </div>
      <nav class="dw-mobile-nav" hidden aria-label="Mobile website navigation">
        <button data-scroll-to="dw-features">Features</button><button data-scroll-to="dw-how">How it works</button>
        <button data-scroll-to="dw-for">Who it helps</button><button data-scroll-to="dw-pricing">Pilot & plans</button>
        <button data-scroll-to="dw-contact">Contact</button><button data-go="typing">Try the prototype</button>
      </nav>
    </header>
    <section class="dw-hero dw-container" aria-labelledby="dw-hero-title">
      <div class="dw-hero-copy">
        <div class="dw-eyebrow"><span class="dw-glow-dot"></span> WEBCAM-BASED ASSISTIVE COMMUNICATION</div>
        <h1 id="dw-hero-title">A different way<br/><em>to be heard.</em></h1>
        <p class="dw-hero-lede">Not every voice needs a keyboard. Dwell Eye is exploring a more accessible way to communicate: <strong>look, hold, type and speak.</strong></p>
        <p class="dw-hero-detail">Designed around standard webcams, adjustable dwell selection and text entry in English, Urdu and Sindhi. Currently available as a research prototype for demonstration and evaluation.</p>
        <div class="dw-hero-actions">
          <button type="button" class="dw-btn dw-btn-primary" data-go="typing">Explore live typing <span>↗</span></button>
          <button type="button" class="dw-btn dw-btn-quiet" data-scroll-to="dw-how">See how it works <span>↓</span></button>
        </div>
        <div class="dw-hero-facts" aria-label="Product facts"><span>◉ Standard webcam</span><span>文 Three languages</span><span>⏱ Adjustable dwell</span></div>
      </div>
      <div class="dw-hero-visual">
        <div class="dw-hero-orbit dw-hero-orbit-one"></div><div class="dw-hero-orbit dw-hero-orbit-two"></div>
        <div class="dw-hero-image-frame"><img src="./assets/dwell-laptop-hero.webp" alt="Dwell Eye communication keyboard on a laptop, shown in a promotional concept" fetchpriority="high"/><div class="dw-hero-image-note"><span class="dw-glow-dot"></span> Communication, at your own pace</div></div>
        <div class="dw-hero-stamp">LOOK.<br/>SELECT.<br/><b>COMMUNICATE.</b></div>
      </div>
    </section>
    <div class="dw-slimline"><div class="dw-container"><span>ACCESSIBLE BY DESIGN</span><span>DESKTOP-FIRST EXPERIENCE</span><span>LOCAL-LANGUAGE SUPPORT</span><span>PROTOTYPE · PILOT STAGE</span></div></div>
    <section class="dw-section dw-container" id="dw-features" aria-labelledby="dw-features-title">
      <div class="dw-section-heading"><div><span class="dw-kicker">BUILT FOR COMMUNICATION</span><h2 id="dw-features-title">Tools that give words <em>another way out.</em></h2></div><p>Large controls, clear feedback and personal settings support different typing needs. Features below are prototype capabilities, not a promise that webcam gaze estimation will work for every user.</p></div>
      <div class="dw-feature-grid">
        <article class="dw-feature-card"><span class="dw-feature-icon">◉</span><h3>Eye-gaze selection</h3><p>Face and eye landmark processing with nine-point calibration and independent validation before live gaze typing.</p><small>LOCAL CAMERA WORKFLOW</small></article>
        <article class="dw-feature-card"><span class="dw-feature-icon">文</span><h3>English, Urdu & Sindhi</h3><p>Choose larger grouped gaze targets or a traditional keyboard, with language-aware typing direction and editable quick phrases.</p><small>LOCAL-LANGUAGE FIRST</small></article>
        <article class="dw-feature-card"><span class="dw-feature-icon">◴</span><h3>Personalized dwell</h3><p>Adjust the time needed to select a key. To type the same key again, the gaze must first move away and return.</p><small>INTENTIONAL INPUT</small></article>
        <article class="dw-feature-card"><span class="dw-feature-icon">◖))</span><h3>Speech when you choose</h3><p>Compose a message and activate Speak separately. Available voices depend on the user’s browser and operating system.</p><small>USER CONTROLLED</small></article>
        <article class="dw-feature-card"><span class="dw-feature-icon">✎</span><h3>Quick phrases & editing</h3><p>Common requests, Undo, Space, Backspace and optional utility keys. Phrase lists are editable for each language.</p><small>EVERYDAY COMMUNICATION</small></article>
        <article class="dw-feature-card"><span class="dw-feature-icon">⚙</span><h3>Accessible display</h3><p>Adjust font and message-box size, choose which action buttons appear, and practice without turning on the camera.</p><small>FLEXIBLE INTERFACE</small></article>
      </div>
    </section>
    <section class="dw-section dw-how-section" id="dw-how" aria-labelledby="dw-how-title">
      <div class="dw-container dw-how-content">
        <div class="dw-how-copy"><span class="dw-kicker">THREE SIMPLE STAGES</span><h2 id="dw-how-title">How it works.<br/><em>Just look.</em></h2><p>A familiar webcam may offer a way to access communication without a conventional mouse or keyboard. Performance varies with the user, posture, camera and lighting.</p>
          <div class="dw-steps">
            <div class="dw-step"><b>01</b><div><h3>Set up & calibrate</h3><p>Position your face in the guide, follow nine calibration targets and complete independent validation.</p></div></div>
            <div class="dw-step"><b>02</b><div><h3>Look & hold</h3><p>Focus a grouped key or phrase for your chosen dwell time; on-screen feedback shows the selection state.</p></div></div>
            <div class="dw-step"><b>03</b><div><h3>Type & speak</h3><p>Build a message, edit it and press Speak when you decide to share it aloud.</p></div></div>
          </div><button type="button" class="dw-btn dw-btn-primary" data-go="typing">Open typing workspace <span>↗</span></button>
        </div>
        <div class="dw-how-visual"><img src="./assets/dwell-how-it-works.webp" alt="Promotional illustration describing webcam calibration, gaze dwell and spoken output" loading="lazy"/></div>
      </div>
    </section>
    <section class="dw-section dw-container" id="dw-for" aria-labelledby="dw-audience-title"><div class="dw-section-heading"><div><span class="dw-kicker">BUILT AROUND REAL NEEDS</span><h2 id="dw-audience-title">Connection <em>changes everything.</em></h2></div><p>We are developing Dwell Eye with people who experience speech or movement barriers in mind. Suitability is individual and must be tested, not assumed from a diagnosis.</p></div>
      <div class="dw-audience-grid"><div class="dw-audience-photo"><img src="./assets/dwell-connection.webp" alt="Promotional concept of a wheelchair user communicating with a caregiver using a laptop" loading="lazy"/></div>
        <div class="dw-audience-panel"><div class="dw-audience-item"><span>01 / FOR INDIVIDUALS</span><h3>Everyday expression</h3><p>Explore ways to share choices, thoughts and basic needs with less reliance on conventional hand input.</p></div><div class="dw-audience-item"><span>02 / FOR FAMILIES</span><h3>More shared moments</h3><p>Support daily conversations through a tool that can be practiced with a caregiver or family member.</p></div><div class="dw-audience-item"><span>03 / FOR PROFESSIONALS</span><h3>Supervised evaluation</h3><p>Rehabilitation centers, special education institutions, hospitals and NGOs can explore pilots before making adoption decisions.</p></div></div>
      </div>
      <div class="dw-respect-note">Dwell Eye is an assistive communication software prototype, not a diagnostic device, treatment, emergency service or guaranteed replacement for dedicated eye-tracking hardware.</div>
    </section>
    <section class="dw-section dw-stories-section"><div class="dw-container"><div class="dw-section-heading"><div><span class="dw-kicker">A VISION FOR EVERYDAY USE</span><h2>Everyday moments. <em>Your way.</em></h2></div><p>These are conceptual promotional visuals illustrating how the product could be used. They are not photographs of tested customers or evidence of clinical outcomes.</p></div>
       <div class="dw-story-grid"><figure><img src="./assets/dwell-everyday.webp" alt="Concept illustration of communication at a desktop computer" loading="lazy"/><figcaption>Communicate at home</figcaption></figure><figure><img src="./assets/dwell-sindhi.webp" alt="Sindhi-language keyboard concept shown on a laptop" loading="lazy"/><figcaption>Connect in local languages</figcaption></figure><figure><img src="./assets/dwell-audiences.webp" alt="Concept poster describing audiences for assistive communication" loading="lazy"/><figcaption>Designed around accessibility</figcaption></figure></div>
      </div></section>
    <section class="dw-section dw-container" id="dw-pricing" aria-labelledby="dw-pricing-title"><div class="dw-section-heading"><div><span class="dw-kicker">EVALUATE BEFORE YOU COMMIT</span><h2 id="dw-pricing-title">Pilot first. <em>Build with feedback.</em></h2></div><p>Our mini business plan proposes supervised pilots and future licensing for institutions and families. The amounts below are illustrative planning hypotheses, not active purchase offers.</p></div>
       <div class="dw-pricing-grid">
         <article class="dw-price-card dw-price-highlight"><span class="dw-price-label">FIRST STEP</span><h3>Supervised evaluation</h3><div class="dw-price-value">No charge <small>for a limited pilot</small></div><p>Explore the prototype with setup guidance, a feedback session and documented limitations.</p><button class="dw-price-button" type="button" data-scroll-to="dw-contact">Prepare a pilot inquiry ↗</button></article>
         <article class="dw-price-card"><span class="dw-price-label">PLANNED PERSONAL</span><h3>Single-device license</h3><div class="dw-price-value">PKR 15,000 <small>one-time · proposed</small></div><p>A planning estimate for a personal version with basic documentation, subject to future validation.</p><button class="dw-price-button" type="button" data-scroll-to="dw-contact">Ask about availability ↗</button></article>
         <article class="dw-price-card"><span class="dw-price-label">PLANNED INSTITUTIONAL</span><h3>Organization license</h3><div class="dw-price-value">PKR 40,000 <small>/year · proposed</small></div><p>An illustrative institution license with a defined number of devices, updates and email support.</p><button class="dw-price-button" type="button" data-scroll-to="dw-contact">Discuss an institutional pilot ↗</button></article>
       </div><p class="dw-price-footnote">The plan also estimates PKR 5,000 per setup/training session and PKR 8,000/year for optional support renewal. No online payment, order processing or license issuance is connected to this prototype.</p>
    </section>
    <section class="dw-section dw-contact-section" id="dw-contact" aria-labelledby="dw-contact-title"><div class="dw-container dw-contact-grid"><div class="dw-contact-copy"><span class="dw-kicker">LET’S EXPLORE WHAT’S POSSIBLE</span><h2 id="dw-contact-title">Start a <em>conversation.</em></h2><p>Dwell Eye plans early demonstration and evaluation activity in Sukkur and nearby areas of Sindh, Pakistan, with expansion dependent on successful pilots and support capacity.</p><p>Tell us about your institution, personal use case or feedback. Because a public contact inbox has not been configured yet, the form prepares an inquiry for you to copy or open in your own email app. <strong>It does not send or store information on a server.</strong></p><div class="dw-contact-facts"><span>⌖ Sindh, Pakistan</span><span>◉ Prototype & pilot evaluation</span><span>◌ No message storage on this website</span></div></div>
      <form class="dw-contact-form" id="dw-inquiry-form"><h3>Prepare an inquiry</h3><div class="dw-field-grid"><label>Your name<input name="name" autocomplete="name" maxlength="100" placeholder="Your name" required/></label><label>Email address<input name="email" type="email" autocomplete="email" maxlength="180" placeholder="you@example.com" required/></label></div><label>I'm contacting as<select name="audience"><option>Individual / family</option><option>Rehabilitation center</option><option>Special education institution</option><option>Hospital / NGO</option><option>Researcher / professional</option><option>Other</option></select></label><label>Tell us what you need<textarea name="message" rows="4" maxlength="1500" placeholder="I would like to arrange a supervised pilot..." required></textarea></label>
      <div class="dw-contact-actions"><button type="submit" class="dw-btn dw-btn-primary">Prepare email draft ↗</button><button type="button" class="dw-btn dw-btn-quiet" data-dw-download>Save request as text</button></div><p class="dw-form-message" id="dw-form-feedback" role="status">No message is submitted automatically.</p></form></div>
    </section>
    <footer class="dw-footer"><div class="dw-container"><div class="dw-footer-top"><div>${dwBrand}<p>Webcam-based assistive communication, being developed with accessibility, affordability and user dignity in mind.</p></div><div class="dw-footer-links"><button data-scroll-to="dw-features">Features</button><button data-scroll-to="dw-how">How it works</button><button data-scroll-to="dw-pricing">Pilot & plans</button><button data-go="help">Help & privacy</button></div></div><div class="dw-footer-bottom"><span>© Dwell Eye · Concept & prototype stage · Sindh, Pakistan</span><span>LOOK, IT’S POSSIBLE.</span></div></div></footer>
  </div>`;
}
function businessDemo() {
  return `<section class="dw-app-info-page"><div class="dw-app-backline"><button type="button" data-go="home">← Dwell Eye Home</button><span>CAMERA-FREE LEARNING</span></div><div class="dw-app-info-top"><span class="dw-kicker">ONE SELECTION AT A TIME</span><h1>Dwell selection <em>practice.</em></h1><p>This animation demonstrates the dwell concept. It is a simulation, not live eye tracking, and it does not require camera permission.</p></div><div class="dw-practice-grid"><div class="dw-practice-steps"><h2>Practice the steps</h2><div class="dw-step"><b>01</b><div><h3>Look at M</h3><p>Imagine your gaze staying on a single key.</p></div></div><div class="dw-step"><b>02</b><div><h3>Hold for ${dwell.toFixed(1)} seconds</h3><p>Watch the progress ring fill up around the key.</p></div></div><div class="dw-step"><b>03</b><div><h3>One selection</h3><p>The key activates once; moving away and back permits the next activation.</p></div></div><div class="dw-hero-actions"><button type="button" class="dw-btn dw-btn-primary" data-demo-action="play" ${demoRunning ? 'disabled' : ''}>${demoRunning ? 'Running…' : 'Play practice'}</button><button type="button" class="dw-btn dw-btn-quiet" data-demo-action="reset">Reset</button></div></div><div class="dw-practice-preview"><div class="dw-practice-key ${demoFinished ? 'is-complete' : ''}" style="--progress:${demoProgress}%">M</div><div class="dw-practice-result">Composed message: <strong>${demoFinished ? 'm' : 'Nothing yet'}</strong></div><button type="button" class="dw-btn dw-btn-primary" data-go="typing">Try the keyboard ↗</button></div></div></section>`;
}
function businessHelp() {
  return `<section class="dw-app-info-page"><div class="dw-app-backline"><button type="button" data-go="home">← Dwell Eye Home</button><span>SETUP & ACCESSIBILITY</span></div><div class="dw-app-info-top"><span class="dw-kicker">GETTING STARTED</span><h1>Help when <em>you need it.</em></h1><p>Short, practical guidance for the Dwell Eye communication prototype.</p></div><div class="dw-help-grid"><div><h2>Using Dwell Eye</h2><details open><summary>How do I begin?</summary><p>Click Try the prototype, then choose Simulation Mode to type with mouse input or Real Eye-Gaze Mode for webcam setup and calibration.</p></details><details><summary>What languages can I use?</summary><p>English, Urdu and Sindhi. Select the language at the top of the typing workspace. Quick phrases can be edited in Settings, and a message is never spoken until you activate Speak.</p></details><details><summary>How does the nine-point calibration work?</summary><p>The camera must detect stable facial landmarks. Look at each of nine targets, then complete three independent validation targets. Passing prototype thresholds opens the keyboard; these thresholds do not guarantee reliable performance for every user.</p></details><details><summary>How do I repeat the same letter?</summary><p>After a dwell selection, look away from the key, then return and hold again. Simply staring longer should not type repeated characters.</p></details></div><div><h2>Privacy & limitations</h2><details open><summary>Does Dwell Eye upload my webcam video?</summary><p>The prototype processes camera frames locally in the browser. Numerical eye features and face reference points are sent to the local FastAPI backend for gaze calibration. It is not configured to upload raw video to a remote service.</p></details><details><summary>Why isn’t tracking accurate?</summary><p>Camera quality, lighting, posture, glasses, visual attention and fatigue can affect eye-gaze estimates. You can use the simulation mode or keyboard/mouse fallback, stop tracking or recalibrate.</p></details><details><summary>Can I rely on this for urgent care?</summary><p>No. Dwell Eye is a research prototype and not an emergency alerting tool, a medical treatment or a guaranteed communication method. Keep established support arrangements in place.</p></details><details><summary>How can an institution evaluate it?</summary><p>View the proposed pilot and pricing information on Home, then prepare an inquiry. Commercial terms are not active yet.</p></details></div></div><div class="dw-hero-actions"><button type="button" class="dw-btn dw-btn-primary" data-go="typing">Open typing workspace ↗</button><button type="button" class="dw-btn dw-btn-quiet" data-go="demo">Play practice demo</button></div></section>`;
}
const pageContent = {home:businessHome,demo:businessDemo,help:businessHelp};

function closeMenu() {
  document.querySelector('.preview-sidebar-menu')?.remove();
  $('sidebar').classList.remove('open');
  $('menu').setAttribute('aria-expanded', 'false');
  $('menu').setAttribute('aria-label', 'Open navigation menu');
  $('side-brand').style.display = 'flex';
  $('sidebar').scrollTop = 0;
}
function openMenu() {
  closeMenu();
  $('sidebar').classList.add('open');
  $('menu').setAttribute('aria-expanded','true');
  $('menu').setAttribute('aria-label','Close navigation menu');
  $('side-brand').style.display='none';
  const nav=document.createElement('nav');
  nav.className='preview-sidebar-menu sidebar-menu';
  nav.setAttribute('aria-label','Pages');
  nav.innerHTML=`<div class="menu-caption">YOUR WORKSPACE</div>${pageOrder.map(([id,icon,title])=>`<button type="button" data-go="${id}" class="nav-entry ${id===activePage?'is-current':''}" ${id===activePage?'aria-current="page"':''}><span aria-hidden="true">${icon}</span><span>${title}</span></button>`).join('')}`;
  $('menu').after(nav);
}
$('menu').onclick=()=> $('sidebar').classList.contains('open')?closeMenu():openMenu();
function stopDemo(){if(demoTimer!==null){clearInterval(demoTimer);demoTimer=null;}demoRunning=false;}
function renderExtra() {if(activePage!=='typing')extraPage.innerHTML=pageContent[activePage]();}
function navigateTo(page, writeHash=true, chooseMode=true) {
  if (!(page in pageTitles)) page='home';
  if (page!==activePage) stopDemo();
  activePage=page;
  typingPage.hidden=page!=='typing';
  extraPage.hidden=page==='typing';
  document.querySelector('.header-descriptor').textContent=pageTitles[page];
  document.querySelector('.app-shell').classList.toggle('dw-marketing-route',page==='home');
  document.querySelector('.app-shell').classList.toggle('dw-info-route',page==='demo'||page==='help');
  closeMenu();renderExtra();
  if(page==='home')extraPage.scrollTop=0;
  if (writeHash && window.location.hash!==`#${page}`) window.location.hash=page;
  window.dispatchEvent(new CustomEvent('eyetalk:navigation',{detail:{page,chooseMode}}));
}
window.addEventListener('eyetalk:show-keyboard',()=>navigateTo('typing',true,false));
window.addEventListener('eyetalk:show-home',()=>navigateTo('home',true,false));
function playDemo(){
  if(demoRunning)return;
  stopDemo();demoRunning=true;demoProgress=0;demoFinished=false;renderExtra();
  const began=Date.now(),duration=Math.max(650,dwell*1000);
  demoTimer=setInterval(()=>{
    demoProgress=Math.min(100,Math.round((Date.now()-began)/duration*100));
    if(demoProgress>=100){stopDemo();demoFinished=true;}
    if(activePage==='demo')renderExtra();
  },50);
}
function scrollBusinessSection(id){
  const target=document.getElementById(id);
  if(target){target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-go]');
  if(button) {navigateTo(button.dataset.go);return;}
  const scrollButton=event.target.closest('button[data-scroll-to]');
  if(scrollButton){document.querySelector('.dw-mobile-nav')?.setAttribute('hidden','');scrollBusinessSection(scrollButton.dataset.scrollTo);return;}
  const menuButton=event.target.closest('[data-dw-menu]');
  if(menuButton){const nav=document.querySelector('.dw-mobile-nav');if(nav){nav.hidden=!nav.hidden;menuButton.setAttribute('aria-expanded',String(!nav.hidden));}return;}
  const demoButton=event.target.closest('[data-demo-action]');
  if(demoButton && activePage==='demo'){if(demoButton.dataset.demoAction==='play')playDemo();else{stopDemo();demoProgress=0;demoFinished=false;renderExtra();}}
  const saveButton=event.target.closest('[data-dw-download]');
  if(saveButton){downloadInquiry();}
});
function buildInquiry(form){
  const fields=new FormData(form);
  return `Dwell Eye — Pilot / Product Inquiry\n\nName: ${fields.get('name')||''}\nEmail: ${fields.get('email')||''}\nI am contacting as: ${fields.get('audience')||''}\n\nMessage:\n${fields.get('message')||''}\n\nDwell Eye is currently in prototype/pilot evaluation. Please confirm product availability, current pricing and accessibility suitability before any commitment.`;
}
function downloadInquiry(){
  const form=document.getElementById('dw-inquiry-form'),status=document.getElementById('dw-form-feedback');
  if(!form)return;
  if(!form.reportValidity())return;
  const blob=new Blob([buildInquiry(form)],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='Dwell_Eye_Inquiry.txt';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent='Inquiry saved locally. No message has been sent.';
}
extraPage.addEventListener('submit',async event=>{
  if(event.target?.id!=='dw-inquiry-form')return;
  event.preventDefault();
  const form=event.target,status=document.getElementById('dw-form-feedback');
  const body=buildInquiry(form);
  const subject=encodeURIComponent('Dwell Eye — Product / Pilot Inquiry');
  const mail=window.DWELL_EYE_CONTACT_EMAIL || '';
  try{
    if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(body);status.textContent='Inquiry copied. Opening your email app; add the recipient address if needed. Nothing has been submitted on the website.';}
    else {status.textContent='Opening your email app. No message has been sent; you must review and send the draft yourself.';}
  }catch {status.textContent='Clipboard unavailable. Opening an email draft; review and send manually.';}
  window.location.href=`mailto:${encodeURIComponent(mail)}?subject=${subject}&body=${encodeURIComponent(body)}`;
});
window.addEventListener('hashchange',()=>{
  const requested=window.location.hash.slice(1);
  if(requested in pageTitles && requested!==activePage)navigateTo(requested,false);
});
// Keep Home as the first screen when Dwell Eye starts.
if(window.location.hash!=='#home') history.replaceState(null,'',window.location.pathname+window.location.search+'#home');
navigateTo('home',false,false);
drawLanguages();drawGroups();drawLetters();drawPhrases();updateCount();etApplyPreferences();
