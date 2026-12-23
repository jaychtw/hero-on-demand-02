(function(){
'use strict';
const {sin,cos,PI,min,max}=Math;
const FONT='Barlow, PingFang TC, Microsoft JhengHei, FlightTC, sans-serif';
function label(c,str,x,y,n,color,align='left',italic=false){
 c.fillStyle=color;c.textAlign=align;c.font=(italic?'italic ':'')+'bold '+n+'px '+FONT;c.textBaseline='middle';c.fillText(str,x,y);
}
function path(c,xy,fill,stroke,w=1){
 c.beginPath();for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);c.closePath();
 if(fill){c.fillStyle=fill;c.fill()} if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}
}
const letters={
 0:'0e11131519110e',1:'040c040404040e',2:'0e11010204081f',3:'1e01010e01011e',4:'02060a121f0202',5:'1f10101e01011e',6:'0e10101e11110e',7:'1f010204080808',8:'0e11110e11110e',9:'0e11110f01010e',
 P:'1e11111e101010',L:'1010101010101f',A:'0e11111f111111',Y:'1111110a040404',E:'1f10101e10101f',R:'1e11111e141211',
 H:'1111111f111111',I:'0e04040404040e','-':'0000001f000000',S:'0f10100e01011e',C:'0f10101010100f',O:'0e11111111110e',Z:'1f01020408101f',N:'11191915131311'
};
function pixel(c,text,x,y,color){
 c.fillStyle=color;
 for(const ch of text){
  if(letters[ch])for(let i=0;i<7;i++){
   const bits=parseInt(letters[ch].slice(i*2,i*2+2),16);
   for(let j=0;j<5;j++)if(bits&(16>>j))c.fillRect(x+j*3,y+i*3,3,3);
  }
  x+=ch===' '?11:19;
 }
}
const pad=(v,n=7)=>String(v).padStart(n,'0');
function gun(c,arc){
 const hue=arc?'#65efff':'#ffcb71';c.save();c.translate(870,691);
 path(c,[-18,0,5,0,-5,16,-17,16,-13,5,-22,5], '#31415b','#81a8b4',1.5);
 path(c,[-28,-10,-22,-14,8,-14,16,-10,23,-10,23,2,3,2,-2,5,-20,5,-20,1,-28,0],'#7796ac','#bcd6dd',1.5);
 c.fillStyle='#092239';c.fillRect(-24,-9,41,7);c.fillStyle=hue;c.fillRect(-20,-8,33,4);
 c.fillStyle='#dab071';for(let i=0;i<3;i++)c.fillRect(-14+i*5,-13,2,13);
 if(arc){c.fillStyle='#b8eeff';c.fillRect(13,-13,16,4);c.fillRect(13,0,16,4)}
 c.fillStyle=hue;c.fillRect(22,-8,4,8);c.restore();
}
function hud(c,g,fx,app){
 const zh=app.zh,a=g.arc?'#84eaff':'#ffde85',co='#080b13',w='#fffef2';
 c.save();c.fillStyle=co;c.fillRect(0,0,1280,44);c.fillRect(0,680,1280,40);
 c.fillStyle=a+'92';c.fillRect(0,43,1280,1);
 function header(en,cn,x,num,col=x+163){
  if(zh)label(c,cn,x,23,24,a);else pixel(c,en,x,11,a);
  pixel(c,num,col,11,w);
 }
 header('PLAYER 1','玩家 1',22,pad(g.score),zh?123:190);
 header('HI-SCORE','最高分',zh?517:480,pad(max(g.score,app.record())),zh?623:653);
 header('ZONE','區域',zh?1004:980,pad(g.zone,2),1074);
 path(c,[346,681,366,663,910,663,930,681,930,720,346,720],co);
 c.beginPath();c.moveTo(346,681);c.lineTo(366,663);c.lineTo(910,663);c.lineTo(930,681);
 c.strokeStyle='#68d3ff';c.lineWidth=1.5;c.stroke();
 c.fillStyle=co;c.fillRect(348,681,580,3);
 c.drawImage(app.portrait,135,0,458,463,372,667,49,49);
 label(c,'× '+g.lives,421,692,27,w);
 c.save();c.translate(495,678);c.transform(1,0,-.27,1,0,0);
 c.strokeStyle='#8accc1';c.lineWidth=2;c.strokeRect(-5,-4,194,32);c.fillStyle='#1c353e';c.fillRect(-2,0,188,24);
 for(let i=0;i<15;i++){
  c.fillStyle=i<g.hp*15/g.maxHP?(g.hp===1?'#ff5d44':'hsl('+(157-i*7)+',88%,67%)'):'#3d4e55';c.fillRect(i*12.5,0,10.6,24)
 }
 c.restore();
 c.strokeStyle='#478baf';c.lineWidth=1.8;c.strokeRect(712,673,192,36);gun(c,g.arc);
 label(c,g.arc?(zh?'電弧槍':'ARC BLASTER'):(zh?'電漿槍':'PLASMA'),779,690,zh?21:23,g.arc?'#a9faff':'#ffdc8c','center');
 c.fillStyle=a;c.fillRect(712,709,192*(1-(g.arc?g.cd/(g.arcade?1.17:.94):0)),3);
 const bar=(txt,y,color='#ffd874')=>{
  c.font='bold 24px '+FONT;const k=c.measureText(txt).width*.5+36;
  path(c,[640-k,y-18,656+k,y-18,640+k,y+18,624-k,y+18],'#071328e5',color,1.5);
  label(c,txt,640,y,24,color,'center',!zh);
 };
 if(g.phase==='boss'){
  const b=g.boss;
  const n=g.plates.filter(e=>e.armor&&!e.dead).length;
  const txt=n?(zh?'擊破裝甲  × '+n:'BREAK ARMOR  × '+n):g.open?(zh?'核心開啟！':'CORE EXPOSED'):(zh?'護盾啟動':'SHIELD ACTIVE');
  bar((zh?'三角機甲龍':'TRI-HORN')+'    /    '+txt,78,g.open?'#79faff':'#ffca76');
  c.fillStyle=co;c.fillRect(464,99,352,8);c.fillStyle='#ff486f';c.fillRect(466,101,348*b.hp/b.max,4);
 }else if(g.phase==='pickup'){bar(g.pickup==='weapon'?(zh?'找到武器訊號':'WEAPON SIGNAL'):(zh?'找到跳躍引擎':'DRIVE LOCATED'),101)}
 else if(g.phase==='return'){bar(g.manual?(zh?'返航  ·  手動飛行':'EXTRACTION   /   MANUAL'):(zh?'返航  ·  自動飛行':'EXTRACTION   /   AUTO'),92,'#86efff')}
 else if(fx.expiry>g.t){
  const names=zh?['','晴空長廊','琥珀峽谷','風暴螺旋','黑曜之環']:['','SUNLIT ARCADE','AMBER RIFT','TEMPEST SPIRAL','OBSIDIAN HALO'];
  c.globalAlpha=min(1,(fx.expiry-g.t)*3);
  bar(fx.banner==='life'?(zh?'護盾重啟':'SHIELD REBOOT'):(pad(g.zone,2)+'    /    '+names[g.zone]),94,a);c.globalAlpha=1;
 }
 if(fx.count>1&&fx.lit>.05){
  c.save();c.shadowColor='#0042af';c.shadowBlur=6;
  label(c,(zh?'連鎖 ×':'CHAIN ×')+fx.count,1246,114,28,'#d5ffff','right',true);c.restore();
 }
 if(g.combo>=4){c.save();c.shadowColor='#161023';c.shadowBlur=4;label(c,(zh?'連擊 ':'COMBO  ')+g.combo,27,82,28,'white','left',true);c.restore()}
 c.restore();
}
// The palm relay never depicts a human face for the voice on the other end.
function relay(c,t,lit){
 c.save();c.translate(906,307);c.globalAlpha=lit?1:.49;
 const fog=c.createRadialGradient(0,0,8,0,0,263);fog.addColorStop(0,'#38d7ff98');fog.addColorStop(1,'#008cff00');
 c.fillStyle=fog;c.fillRect(-266,-266,532,532);
 for(let j=0;j<3;j++){
  c.save();c.rotate(t*(j%2?.09:-.17));const r=[186,159,139][j];
  c.strokeStyle=['#41ccff83','#ffbc64','#55ddff'][j];c.lineWidth=j===1?4:2;
  c.setLineDash(j===1?[47,65]:j===2?[2,8]:[133,20]);
  c.beginPath();c.arc(0,0,r,0,PI*2);c.stroke();c.restore();
 }
 path(c,[0,-115,71,-25,0,115,-71,-25],'#07152d','#eab566',7);
 const poly=[[0,-102,0,23,-59,-24],[0,-102,59,-24,0,23],[-59,-24,0,23,0,100],[59,-24,0,100,0,23]];
 poly.forEach((p,i)=>path(c,p,['#38ddff','#107ad8','#113f89','#207cff'][i],'#a7eeff',1.3));
 c.shadowColor='#36f5ff';c.shadowBlur=9;
 for(let i=-32;i<=32;i++){
  let h=2+(lit?.6:0)*Math.abs(43*sin(i*.67+5*t)*cos(i*.29-3*t))+4*cos(i*.3+t);
  c.fillStyle='white';c.fillRect(i*7,-h,3,h*2+1);
 }
 c.restore();
}
function drawStory(c,app,t){
 c.save();
 if(app.story==='intro'){
  const sky=c.createRadialGradient(640,314,20,640,314,731);
  sky.addColorStop(0,'#2f6a9a');sky.addColorStop(.45,'#0d2548');sky.addColorStop(1,'#020916');
  c.fillStyle=sky;c.fillRect(0,0,1280,720);
  for(let j=0;j<165;j++){
   const a=j*1.736,b=(j*.637+t*.18)%1,r=78+b*b*935;
   c.fillStyle='#55bfff';c.globalAlpha=.17+b*.51;c.save();c.translate(637,315);c.rotate(a);c.fillRect(r,0,5+b**4*98,1+j%2);c.restore();
  }
 }
 c.globalAlpha=1;c.fillStyle='#04091885';c.fillRect(0,0,1280,720);
 const k=app.talkingK;
 c.globalAlpha=k?1:.66;
 c.drawImage(app.portrait,68,48+3*sin(t*2),457,613);
 c.globalAlpha=1;relay(c,t,!k);c.restore();
}
window.drawHUD=hud;window.drawStory=drawStory;
})();
