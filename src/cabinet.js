(function(){
'use strict';
const $=s=>document.getElementById(s),max=Math.max,min=Math.min;
const clamp=v=>max(-1,min(1,v));
const script={
 intro:[
  [0,"This is an in-house task, K. One of our agents... heroes, fell during a mission, and our dimension-jumping drive and an experimental weapon are still lost here. So, the mission is simple: no socializing and no parliament. Just get the drive and the weapon back.","K，這次是內部任務。我們有一名特工……英雄，在任務中殉職了。次元跳躍引擎和一把實驗武器還留在當地。所以，任務很簡單，不必交際，也不用上議會。把引擎和武器帶回來就好。"],
  [1,"A wiping job, huh? What's in it for me?","要我去善後啊？我有什麼好處？"],
  [0,"You get a vacation. And...","你可以放個假。還有……"],
  [1,"What? Spit it!","還有什麼？快說！"],
  [0,"Since this is an in-house job, you'll just use our standard plasma blaster.","既然是內部任務，這次你就用我們的制式電漿槍。"],
  [1,"That's what we're talking about!","這才像話嘛！"]
 ],
 weapon:[
  [1,"Found the experimental weapon. Why does it have a setting marked “EVERYBODY”?","找到實驗武器了。為什麼有一檔寫著「所有人」？"],
  [0,"Chained Electrocutor Blaster. One hit links every target in sight. Give it a second to recharge.","連鎖電弧槍。打中一個，視野內的目標就會全部導電。記得等它充能。"],
  [1,"I like the setting.","我喜歡這一檔。"]
 ],
 drive:[
  [1,"Drive secured. It already has a return address.","引擎到手。上面已經設好返航座標了。"],
  [0,"Good. Bring it home, K. Your vacation starts the moment you land.","很好。K，把它帶回來。你一落地就開始放假。"],
  [1,"Then I'm taking the scenic route. On company time.","那我就繞點路，欣賞一下風景。反正還在上班。"]
 ],
 end:[
  [0,"Welcome back. Where should I forward your calls?","歡迎回來。你的來電要轉到哪裡？"],
  [1,"Try one of your other heroes.","找你們其他的英雄吧。"]
 ]
};
const paths={
 sound:'M3 9H7L13 4V20L7 15H3Z M16 9Q20 12 16 15 M19 5Q26 12 19 19',
 quiet:'M3 9H7L13 4V20L7 15H3Z M16 9L22 15M22 9L16 15',
 full:'M9 4H4V9M15 4H20V9M4 15V20H9M20 15V20H15',
 pause:'M8 5V19M16 5V19', start:'M6 3L20 12L6 21Z',
 scores:'M6 4H18V10Q18 16 12 16T6 10Z M6 6H2Q2 12 7 12M18 6H22Q22 12 17 12M12 16V21M7 21H17',
 settings:'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21 M10 4A2 2 0 1 0 10 8A2 2 0 1 0 10 4 M16 10A2 2 0 1 0 16 14A2 2 0 1 0 16 10 M8 16A2 2 0 1 0 8 20A2 2 0 1 0 8 16',
 fire:'M14 2L4 14H11L10 22L20 9H13Z'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>'}
function read(key,d){try{return JSON.parse(localStorage.getItem('hod02.'+key))??d}catch{return d}}
function write(key,v){try{localStorage.setItem('hod02.'+key,JSON.stringify(v))}catch{}}
class Cabinet{
 constructor(){
  this.host=$('cabinet');this.panel=$('panel');this.c=$('ui').getContext('2d');this.portrait=$('portrait');
  this.keys=new Set();this.prevPad={};this.game=null;this.audio=new Synth();
  this.zh=read('zh',false);this.arcade=read('arcade',false);this.calm=read('calm',matchMedia('(prefers-reduced-motion: reduce)').matches);
  this.inverted=read('inverted',false);this.sound=read('sound',true);this.audio.enabled=this.sound;
  this.mirrorOff=read('mirrorOff',false);
  this.touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches;
  this.leaders=read('leaders',[[],[]]);this.slow=0;this.debt=0;this.ceiling=1920;
  this.inputs();this.show('title');$('load').hidden=true;
  requestAnimationFrame(t=>this.tick(t));
 }
 tr(en,zh){return this.zh?zh:en}
 record(){return this.leaders[+this.arcade][0]?.score||0}
 commit(win){
  if(!this.game||this.saved)return;
  this.saved=true;const g=this.game,l=this.leaders[+g.arcade];
  l.push({score:g.score,zone:win?'★':g.zone,continues:g.continues});
  l.sort((a,b)=>b.score-a.score);l.length=min(5,l.length);write('leaders',this.leaders);
 }
 resetInput(){
  this.keys.clear();this.drag=null;this.fireId=null;this.tap=false;this.stickX=this.stickY=0;
 }
 show(name){
  if(name!==this.state)this.resetInput();
  this.state=name;this.debt=0;this.menu();this.last=performance.now();
  if(name==='title')this.c.clearRect(0,0,1280,720);
  if(name!=='play')this.audio.update(0,false,false,'');
 }
 menu(restore){
  const name=this.state,p=this.panel,zh=this.zh,t=this.tr.bind(this),g=this.game;
  const b=(a,txt,kind='',display=txt)=>'<button data-action="'+a+'" aria-label="'+txt+'" class="'+kind+'"><span>'+display+'</span></button>';
  const tool=(a,txt,i)=>b(a,txt,'',icon(i||a));
  const lang=b('lang',zh?'English':'繁中'),snd=tool('sound',this.sound?t('Sound on','音效開啟'):t('Sound off','音效關閉'),this.sound?'sound':'quiet');
  const tools='<div class="tools">'+lang+snd+tool('settings',t('Settings','設定'))+tool('scores',t('High scores','高分排行'))+(document.fullscreenEnabled?tool('full',t('Fullscreen','全螢幕')):'')+'</div>';
  const mode=this.arcade?t('ARCADE MODE','街機模式'):t('CASUAL MODE','休閒模式');
  const page=(title,body)=>'<div class="card"><h1>'+title+'</h1>'+body+'</div>';
  const back=b('back',t('BACK','返回'),'primary'),leave=b('title',t('TITLE SCREEN','回到標題'));
  const zone=String(g?.zone||1).padStart(2,'0');
  let html='';
  document.documentElement.lang=zh?'zh-Hant':'en';
  document.title=t('Hero on Demand: Lost and Found','英雄隨傳隨到：失物招領')+' · JollyChubby Studio';
  $('tip').textContent=t('Turn your device sideways for a larger view','將裝置轉為橫向，畫面更大');
  $('cover').hidden=!(name==='title'||(['settings','scores','help'].includes(name)&&this.parent==='title'));
  p.className=['title','play','story'].includes(name)?name:'modal';
  if(name==='title'){
   const start=t('START GAME','開始遊戲');
   html='<div class="stack">'+b('start',start,'primary',icon('start')+start)+b('mode',mode)+b('help',t('HOW TO PLAY','操作說明'))+'</div>'+tools;
  }else if(name==='story'){
   const list=script[this.story],line=list[this.line];this.talkingK=!!line[0];
   html='<div class="dialogue"><h2>'+(line[0]?'K':t('THE VOICE','神祕之聲'))+'</h2><p aria-live="polite">'+line[zh?2:1]+'</p>'+
     b('next',(this.line+1)+' / '+list.length+'　'+t('NEXT','繼續')+' ▸')+'</div><div class="tools">'+lang+snd+b('skip',t('SKIP','略過'))+'</div>';
  }else if(name==='play'){
   html=tool('pause',t('Pause','暫停'))+snd;
   if(g.phase==='return')html+=b('takeover',g.manual?t('AUTO FLIGHT','自動飛行'):t('TAKE CONTROL','接手飛行'));
   if(this.touch&&(g.phase!=='return'||g.manual))html+='<div id="stick"><i></i></div>'+(g.phase==='return'?'':'<div id="fire">'+icon('fire')+'</div>');
  }else if(name==='paused'){
   html=page(t('PAUSED','暫停'),'<p>'+mode+'　 /　'+t('ZONE ','區域 ')+zone+'</p>'+b('resume',t('RESUME','繼續遊戲'),'primary')+b('help',t('HOW TO PLAY','操作說明'))+leave+tools);
  }else if(name==='settings'){
   html=page(t('FLIGHT SETTINGS','飛行設定'),b('inverted',t('PITCH  ·  ','垂直操作　')+(this.inverted?t('INVERTED','反向'):t('STANDARD','標準')))+
    b('calm',t('MOTION & FLASH  ·  ','晃動與閃光　')+(this.calm?t('REDUCED','減少'):t('FULL','完整')))+
    b('quality',t('REFLECTIONS  ·  ','鏡面反射　')+(this.mirrorOff?t('OFF','關閉'):t('AUTO','自動')))+back);
  }else if(name==='help'){
   const rows=[
    [t('FLY','移動'),t('WASD or arrows · left stick or D-pad · drag to steer','WASD 或方向鍵、左搖桿或十字鍵、拖曳移動')],
    [t('FIRE','射擊'),t('Hold Space, J, X, mouse, A / RT or the lightning button.','按住空白鍵、J、X、滑鼠左鍵、A／RT 或閃電鍵。')],
    [t('LOCK ON','鎖定'),t('Steer toward a target. A gold reticle confirms lock.','對準目標飛行，準星轉為金色即代表鎖定。')],
    [t('DODGE','迴避'),t('Weave across the lane. Fly high to clear marked pillars.','左右穿梭閃避，飛到高處越過有警示的石柱。')],
    [t('ARC BLASTER','電弧槍'),t('Hold fire. Lightning chains as soon as you lock on.','按住射擊，鎖定後自動連鎖攻擊。注意充能條。')],
    [t('GUARDIAN','守護者'),t('Break four marked plates, then fire when the core opens.','擊破四片有標記的裝甲，等核心開啟再射擊。')],
    [t('PAUSE','暫停'),t('Esc / P / Start    ·    M sound    ·    L language    ·    F fullscreen','Esc／P／Start　·　M 音效　·　L 語言　·　F 全螢幕')]];
   html=page(t('HOW TO PLAY','操作說明'),'<section>'+rows.map(([a,d])=>'<b>'+a+'</b><span>'+d+'</span>').join('')+'</section><p>'+
    (this.arcade?t('Arcade · 3 lives. Faster waves. No continues.','街機模式 · 三條命。敵人更快，無法接關。'):t('Casual · 5 lives. Continue with your score intact.','休閒模式 · 五條命。接關時保留分數。'))+'</p>'+back);
  }else if(name==='scores'){
   const board=this.leaders[+this.arcade];let rows='';
   for(let i=0;i<5;i++){
    const r=board[i];rows+='<b>0'+(i+1)+'</b><span>'+(r?(r.zone==='★'?'★':t('ZONE ','區域 ')+String(Number(r.zone)).padStart(2,'0')):'—')+'</span><span>'+(r?String(Number(r.score)).padStart(7,'0'):'—')+'</span>';
   }
   html=page(t('HIGH SCORES','高分排行'),'<p>'+mode+'　 /　'+t('ON THIS DEVICE','本機紀錄')+'</p><section class="scores">'+rows+'</section>'+back);
  }else if(name==='choice'){
   html=page(t('DRIVE RECOVERED','引擎回收完成'),'<p>'+t('How do you want to fly home?','想怎麼飛回去？')+'</p>'+b('auto',t('WATCH AUTO FLIGHT','觀看自動返航'),'primary')+b('manual',t('FLY IT MYSELF','親自飛回去')));
  }else if(name==='quit'){
   html=page(t('END THIS RUN?','要結束這一局嗎？'),b('resume',t('KEEP FLYING','繼續飛行'),'primary')+b('quit',t('END RUN','結束遊戲')));
  }else{
   const won=name==='win';html=page(won?t('VACATION APPROVED','休假核准'):t('SIGNAL LOST','訊號中斷'),
    '<strong>'+String(g.score).padStart(7,'0')+'</strong><p>'+mode+'　 /　'+(won?t('MISSION COMPLETE','任務完成'):t('ZONE ','區域 ')+zone)+'</p><p>'+t('Targets ','擊破 ')+g.frags+'　 ·　'+t('Best chain ','最大連鎖 ')+'×'+g.bestChain+'</p>'+
    (!won&&!this.arcade?b('continue',t('CONTINUE','接關'),'primary'):'')+b('again',t('PLAY AGAIN','再玩一次'),won||this.arcade?'primary':'')+leave);
  }
  p.innerHTML=html;
  if(restore&&name!=='play')p.querySelector('[data-action="'+restore+'"]')?.focus({preventScroll:true});
 }
 say(scene,index=0){
  this.story=scene;this.line=index;this.show('story');this.audio.fx(script[scene][index][0]?'tap':'voice');
 }
 fly(){
  if(!this.world){this.world=new World($('world'),$('sky'));this.size()}
  this.game.launch=this.world.launch;
  this.show('play');this.events();this.draw();
 }
 advance(skip){
  if(!skip&&this.line+1<script[this.story].length){this.say(this.story,this.line+1);return}
  switch(this.story){
   case 'intro':this.fly();break;
   case 'weapon':this.game.enter(3);this.fx=new Effects();this.fly();break;
   case 'drive':this.show('choice');break;
   case 'end':this.commit(true);this.show('win');break;
  }
 }
 act(action,keyboard=false){
  if(!action)return;
  this.audio.unlock();this.audio.fx('tap');
  const g=this.game;
  if(['mode','lang','sound','calm','inverted','quality'].includes(action)){
   const k={mode:'arcade',lang:'zh',quality:'mirrorOff'}[action]||action;
   this[k]=!this[k];write(k,this[k]);
   if(action==='sound')this.audio.set(this.sound);
   if(action==='quality'){this.slow=0;this.ceiling=1920;this.size()}
   this.menu(keyboard?action:null);return
  }
  switch(action){
   case 'start':case 'again':
    if(action==='again')this.commit(false);
    this.game=new Flight(this.arcade);this.saved=false;this.fx=new Effects();this.say('intro');break;
   case 'skip':case 'next':this.advance(action==='skip');break;
   case 'pause':this.show('paused');break;
   case 'resume':this.show('play');break;
   case 'continue':g.resume();this.show('play');break;
   case 'settings':case 'help':case 'scores':this.parent=this.state;this.show(action);break;
   case 'back':this.show(this.parent);break;
   case 'auto':case 'manual':g.home(action==='manual');this.fly();break;
   case 'takeover':g.manual=!g.manual;this.resetInput();this.menu();break;
   case 'full':if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else if(document.fullscreenEnabled)document.documentElement.requestFullscreen().catch(()=>{});break;
   case 'title':if(this.state==='paused'){this.show('quit');break}
   // fall through
   case 'quit':this.commit(false);this.game=null;this.show('title');break;
  }
 }
 back(){
  if(this.state==='story')this.act('skip');
  else if(this.state==='play')this.act('pause');
  else if(['paused','quit'].includes(this.state))this.act('resume');
  else if(['settings','scores','help'].includes(this.state))this.act('back');
 }
 focus(step,side=false){
  const buttons=Array.from(this.panel.querySelectorAll('button')),i=buttons.indexOf(document.activeElement);
  if(this.state==='title'&&side&&(i<2)){this.act('mode',true);return}
  buttons[(i<0?(step<0?buttons.length-1:0):(i+step+buttons.length)%buttons.length)]?.focus({preventScroll:true});
 }
 confirm(){
  const el=this.panel.contains(document.activeElement)?document.activeElement:this.panel.querySelector('button');
  this.act(el?.dataset.action,true);
 }

 inputs(){
  const host=this.host,btn=e=>e.target.closest('button');
  host.addEventListener('click',e=>{
   if(btn(e))this.act(btn(e).dataset.action,e.detail===0);
   else if(this.state==='story'&&e.target.closest('.dialogue'))this.act('next');
  });
  host.addEventListener('pointerdown',e=>{
   if(btn(e)||this.state!=='play')return;
   this.audio.unlock();
   if(e.pointerType==='touch'&&!this.touch){this.touch=true;this.menu()}
   host.setPointerCapture(e.pointerId);
   const p=this.coords(e),mouse=e.pointerType==='mouse';
   if((mouse||p.x>740)&&this.game.phase!=='return'){this.fireId=e.pointerId;this.tap=true}
   if(mouse||p.x<=740||this.game.phase==='return'){
    this.drag={...p,id:e.pointerId,mouse,initX:this.game.p.x,initY:this.game.p.y};
   }
   e.preventDefault();
  });
  host.addEventListener('pointermove',e=>{
   if(!this.drag||e.pointerId!==this.drag.id)return;
   const p=this.coords(e),d=this.drag;
   if(d.mouse){
    d.gx=d.initX+(p.x-d.x)*.013;d.gy=d.initY-(p.y-d.y)*.009*(this.inverted?-1:1);
   }else{
    this.stickX=clamp((p.x-d.x)/65);this.stickY=clamp((d.y-p.y)/65);
   }
  });
  const drop=e=>{
   if(this.drag?.id===e.pointerId){this.drag=null;this.stickX=this.stickY=0}
   if(this.fireId===e.pointerId)this.fireId=null;
  };
  ['pointerup','pointercancel','lostpointercapture'].forEach(k=>host.addEventListener(k,drop));
  host.oncontextmenu=e=>e.preventDefault();
  window.addEventListener('keydown',e=>{
   const k=e.code;if(e.metaKey||e.ctrlKey||e.altKey||k==='Tab')return;
   const play=this.state==='play';
   if(!/^(Arrow(Up|Left|Right|Down)|Enter|Space|Escape|Key[WASDXJMLPFT])$/.test(k))return;
   e.preventDefault();if(e.repeat)return;
   this.audio.unlock();
   if(k==='Escape'||k==='KeyP'){this.back();return}
   const tool={KeyL:'lang',KeyM:'sound',KeyF:'full'}[k];
   if(tool){this.act(tool,true);return}
   if(play){
    if(k==='KeyT'&&this.game.phase==='return'){this.act('takeover');return}
    this.keys.add(k);if(['KeyJ','KeyX','Space'].includes(k))this.tap=true;
   }else if(k==='Space'||k==='Enter'||k==='KeyJ'||k==='KeyX'){this.confirm()}
   else this.focus(['ArrowUp','KeyW','ArrowLeft','KeyA'].includes(k)?-1:1,['ArrowLeft','KeyA','ArrowRight','KeyD'].includes(k));
  });
  window.addEventListener('keyup',e=>this.keys.delete(e.code));
  const suspend=()=>{this.resetInput();if(this.state==='play')this.show('paused')};
  window.addEventListener('blur',suspend);document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()});
  window.addEventListener('resize',()=>this.size());
  $('world').addEventListener('webglcontextlost',e=>{e.preventDefault();suspend()});
 }
 coords(e){
  const r=this.host.getBoundingClientRect();return {x:(e.clientX-r.x)/r.width*1280,y:(e.clientY-r.y)/r.height*720};
 }
 size(){
  if(this.world){this.world.resize(min(this.ceiling,max(768,this.host.clientWidth*min(devicePixelRatio,1.6))));this.world.reflecting=!this.mirrorOff&&this.ceiling>912}
 }
 pad(){
  let gp;try{gp=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
  const k=i=>!!gp?.buttons[i]?.pressed,dead=a=>Math.abs(a||0)<.17?0:a;
  const x=dead(gp?.axes[0])||Number(k(15))-Number(k(14)),y=-dead(gp?.axes[1])||Number(k(12))-Number(k(13));
  const now={x,y,fire:k(0)||k(2)||k(7),back:k(1),start:k(9)},prev=this.prevPad;this.prevPad=now;
  if(now.start&&!prev.start){if(this.state==='title')this.act('start');else this.back()}
  else if(now.back&&!prev.back)this.back();
  else if(this.state!=='play'){
   if(now.fire&&!prev.fire)this.confirm();
   else if(Math.abs(y)>.53&&Math.abs(prev.y||0)<=.53)this.focus(-Math.sign(y));
   else if(Math.abs(x)>.53&&Math.abs(prev.x||0)<=.53)this.focus(Math.sign(x),true);
  }else if(now.fire&&!prev.fire&&this.game.phase==='return')this.act('takeover');
 }
 controls(){
  const has=(a,b)=>Number(this.keys.has(a)||this.keys.has(b)),q=this.prevPad,d=this.drag;
  let x=has('KeyD','ArrowRight')-has('KeyA','ArrowLeft')||q.x||this.stickX||0,
      y=(has('KeyW','ArrowUp')-has('KeyS','ArrowDown')||q.y||this.stickY||0)*(this.inverted?-1:1);
  if(d?.mouse&&d.gx!=null){
   x=clamp((d.gx-this.game.p.x)*1.7);y=clamp((d.gy-this.game.p.y)*2.1);
  }
  const len=max(1,Math.hypot(x,y)),fire=this.fireId!=null||q.fire||has('KeyJ','Space')||this.keys.has('KeyX');
  // The knob follows the finger even when pitch is inverted.
  const stick=$('stick');
  if(stick)stick.firstElementChild.style.transform='translate('+this.stickX*69+'%,'+-this.stickY*69+'%)';
  $('fire')?.classList.toggle('down',!!fire);
  const tap=this.tap;this.tap=false;return {x:x/len,y:y/len,fire,tap};
 }
 events(){
  for(const o of this.game.events.splice(0)){
   this.fx.event(o,this.game);this.audio.fx(o.type);
   if(o.type==='weapon'||o.type==='drive')this.say(o.type);
   if(o.type==='finish')this.say('end');
   if(o.type==='dead'){if(this.arcade)this.commit(false);this.show('dead')}
  }
 }
 draw(){
  const g=this.game,c=this.c;
  this.world.render(g,this.calm,this.fx);
  c.clearRect(0,0,1280,720);this.fx.draw(c,g,this.world,this.calm);drawHUD(c,g,this.fx,this);
 }
 tick(now){
  const raw=max(0,(now-this.last)/1000),dt=min(.09,raw);
  this.last=now;this.pad();
  const play=this.state==='play';
  if(play){
   this.debt+=dt;
   while(this.debt>=1/60&&this.state==='play'){
    this.fx.step(1/60);this.game.step(1/60,this.controls());this.debt-=1/60;this.events();
   }
   if(this.state==='play')this.draw();
   if(this.game.t>1&&raw>.029){
    if(++this.slow>32&&this.ceiling>800){
     const res=this.world.res;
     this.ceiling=res>1440?1440:res>1120?1120:res>896?896:800;
     this.slow=0;this.size();
    }
   }else this.slow=max(0,this.slow-1);
  }
  const g=this.game;
  this.audio.update(g?.zone||1,this.state==='play',!!g?.arc,g?.phase);
  if(this.state==='story'){
   this.c.clearRect(0,0,1280,720);drawStory(this.c,this,this.calm?0:now*.001);
  }
  requestAnimationFrame(t=>this.tick(t));
 }
}
window.addEventListener('load',()=>{window.cabinet=new Cabinet()});
})();
