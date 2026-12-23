// Projection-matched luminance passes. All hit tests run in world space.
(function(){
'use strict';
const {PI,sin,cos,min,max,random}=Math, tau=PI*2;
const colors={blue:'#51d8ff',amber:'#ff9a23',red:'#ff4126'};
const flares={};
function flare(c,x,y,r,col,alpha=1){
 if(!flares[col]){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ct=canvas.getContext('2d'),g=ct.createRadialGradient(64,64,0,64,64,64);
  for(const [s,v] of [[0,'#ffffff'],[.09,'#fffced'],[.22,col+'d0'],[.52,col+'52'],[1,col+'00']])g.addColorStop(s,v);
  ct.fillStyle=g;ct.fillRect(0,0,128,128);flares[col]=canvas;
 }
 if(alpha<=0)return;
 c.save();c.globalCompositeOperation='lighter';c.globalAlpha*=alpha;c.drawImage(flares[col],x-r,y-r,r*2,r*2);c.restore();
}
function trace(c,pts,col,w,alpha=1){
 c.save();c.strokeStyle=col;c.lineWidth=w;c.globalAlpha*=alpha;
 c.beginPath();for(const p of pts)c.lineTo(p.x,p.y);c.stroke();c.restore();
}
function arc(c,x,y,r,col,w,start=0,end=tau){
 c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(x,y,r,start,end);c.stroke();
}
function zigzag(c,a,b,energy,calm){
 const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
 if(len<1)return;
 const n=max(3,Math.floor(len/12)),points=[a],strength=min(17,len*.095)*(calm?.42:1);
 for(let i=1;i<n;i++){
  const f=i/n,k=(random()-.5)*strength;
  points.push({x:a.x+dx*f+k*dy/len,y:a.y+dy*f-k*dx/len});
 }
 points.push(b);
 trace(c,points,'#1c68ff',19*energy,.23);trace(c,points,'#48cfff',9*energy,.7);
 trace(c,points,'#e2ffff',3.5*energy);trace(c,points,'white',1.7*energy);
 for(let i=3;i<n-1;i+=6){
  let p=points[i];const seg=[p];
  for(let k=0;k<4;k++)seg.push(p={x:p.x+random()*23-9,y:p.y+random()*16-4});
  trace(c,seg,'#d8f9ff',1.1*energy,.85);
 }
}
function sight(c,a,r,col,rot=0){
 c.save();c.translate(a.x,a.y);c.rotate(rot);c.lineCap='butt';
 for(let j=0;j<4;j++){
  c.rotate(PI/2);
  for(const [size,ink] of [[5,'#031c38bd'],[2.4,col]]){
   arc(c,0,0,r,ink,size,.26,1.19);
   trace(c,[{x:0,y:r+5},{x:0,y:r-4}],ink,size);
  }
 }
 c.restore();
}
class Effects{
 constructor(){
  this.particles=[];this.links=[];this.lit=0;this.letters=[];this.banner='';this.expiry=0;
 }
 event(o,g){
  if(o.type==='chain'){
   this.links=o.list.map(e=>({...e}));this.lit=1;this.count=this.links.length;
  }
  if(o.type==='impact'||o.type==='burst'||o.type==='shield'){
   const e=o.e,big=o.type==='burst',power=big?min(1.8,e.r):.5;
   const ink=o.type==='shield'||g.arc&&!big?colors.blue:colors.amber;
   if(big)this.letters.push({e:{...e},text:'+'+o.pts,a:0});
   this.particles.push({x:e.x,y:e.y,d:e.d,blast:true,age:0,life:big?.52:.17,size:power,ink});
   for(let i=0;i<(big?25:6);i++){
    let az=random()*tau,speed=(5+random()*9)*power;
    this.particles.push({x:e.x,y:e.y,d:e.d,vx:cos(az)*speed,vy:sin(az)*speed,vz:random()*6-9,life:.15+random()*.52,age:0,ink:i%3===1?'#fff5b4':ink});
   }
  }
  if(['boss','life','zone','signal'].includes(o.type)){this.banner=o.type;this.expiry=g.t+1.65}
 }
 step(dt){
  this.lit=max(0,this.lit-2.65*dt);
  for(const p of this.particles){
   p.age+=dt;
   if(!p.blast){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy-=18*dt;p.d+=p.vz*dt}
   p.d-=dt*5;
  }
  this.particles=this.particles.filter(p=>p.age<p.life&&p.d>0);
  for(const l of this.letters)l.a+=dt;this.letters=this.letters.filter(l=>l.a<.66);
 }
 draw(c,g,w,calm){
  const muzzle=w.muzzle,a=w.project(muzzle.x,muzzle.y,-muzzle.z),ink=g.arc?colors.blue:colors.amber;
  c.save();c.lineCap='round';c.lineJoin='round';
  for(const e of g.enemies){
   if(e.kind==='segment'&&e.armor&&!e.dead)sight(c,w.screen(e),max(12,w.screen(e).scale*e.r),'#ffc444',.785);
   if(e.kind==='pillar'&&e.d>0&&e.d<32&&Math.abs(e.x-g.p.x)<1.6&&g.p.y<5.07){
    const b=w.screen(e);c.save();c.translate(b.x,b.y);c.fillStyle='#ff4014';c.strokeStyle='white';c.lineWidth=2;
    c.beginPath();c.moveTo(-15,12);c.lineTo(0,-15);c.lineTo(15,12);c.closePath();c.fill();c.stroke();
    c.fillStyle='white';c.textAlign='center';c.font='bold 20px Arial';c.fillText('!',0,9);c.restore();
   }
  }
  if(g.phase==='fly'||g.phase==='boss'){
   const l=g.lock,aim=l?w.screen(l):w.project(g.p.x,g.p.y+.45,19);
   sight(c,aim,l?min(46,max(17,l.r*aim.scale*.92)):16,l?'#ffe57a':'#d4ffff',l?g.t*.56:0);
   c.fillStyle='white';c.fillRect(aim.x-1.7,aim.y-1.7,3.4,3.4);
   if(g.recoil>0)flare(c,a.x,a.y,18+53*g.recoil,ink,calm?.46:.94);
   if(this.lit>0){
    const targets=this.links.map(e=>w.screen(e));
    c.save();c.globalAlpha=min(1,this.lit*1.8)*(calm?.72:1);c.globalCompositeOperation='lighter';
    for(let i=0;i<targets.length;i++){
     const p=targets[i],origin=i===0?a:targets.slice(0,i).reduce((best,b)=>Math.hypot(b.x-p.x,b.y-p.y)<Math.hypot(best.x-p.x,best.y-p.y)?b:best);
     zigzag(c,origin,p,(i?.7:1)*(.71+.36*this.lit),calm);
     flare(c,p.x,p.y,38*this.lit+12,colors.blue,calm?.4:.88);
    }
    c.restore();
   }
  }
  for(const b of g.bolts){
   const p=w.screen(b),q=w.project(b.x,b.y,max(.9,b.d-3.8)),r=max(1.6,.064*p.scale);
   c.save();c.globalCompositeOperation='lighter';
   trace(c,[q,p],ink,5*r,.32);trace(c,[q,p],ink,2.1*r);trace(c,[q,p],'white',r);
   flare(c,p.x,p.y,r*5,ink);c.restore();
  }
  for(const e of g.danger){
   const b=w.screen(e),r=b.scale*e.r;
   if(e.kind==='pulse'){
    arc(c,b.x,b.y,r,'#c72d15ac',max(5,r*.16));arc(c,b.x,b.y,r,'#ff9b21',max(4,r*.108));arc(c,b.x,b.y,r,'#fffada',max(1.7,r*.047));
    for(let j=0;j<5;j++){
     const a=g.t*3+j*tau/5;
     flare(c,b.x+r*cos(a),b.y+r*sin(a),r*.4,colors.amber);
    }
   }else{
    c.fillStyle='#fc2e1f';c.beginPath();c.arc(b.x,b.y,r*.94,0,tau);c.fill();
    arc(c,b.x,b.y,r,'#fff783',2.5);
    flare(c,b.x,b.y,r*2.9,colors.red);
   }
  }
  for(const p of this.particles){
   const b=w.screen(p),life=1-p.age/p.life;
   if(p.blast){
    const r=p.size*b.scale*(1-life*.9);
    c.save();c.globalAlpha=life;
    arc(c,b.x,b.y,r*1.45,p.ink,3*life);flare(c,b.x,b.y,r*2.4,p.ink,calm?.45:.94);
    c.restore();
   }else{
    trace(c,[b,{x:b.x-p.vx*b.scale*.034,y:b.y-p.vy*b.scale*.034}],p.ink,max(1.4,b.scale*.085*life),life);
   }
  }
  for(const l of this.letters){
   const b=w.screen(l.e);
   c.globalAlpha=min(1,3-l.a*4.5);c.textAlign='center';c.font='italic 800 24px Barlow, sans-serif';
   c.strokeStyle='#312038';c.lineWidth=4;c.fillStyle='#ffe899';
   c.strokeText(l.text,b.x,b.y-9-74*l.a);c.fillText(l.text,b.x,b.y-9-74*l.a);
  }
  c.globalAlpha=1;
  if(g.phase==='pickup'){
   const pos=w.pickupCenter,b=w.project(pos.x,pos.y,-pos.z);
   if(g.pickup==='weapon'){
    b.scale*=w.hero.recoveredGun.scale.x/3.36;
    arc(c,b.x,b.y,b.scale*1.75,'#7ceeff96',2,g.t*2,g.t*2+4);
    arc(c,b.x,b.y,b.scale*1.82,'#ffedb8b0',2,-g.t*2,-g.t*2+3);
    flare(c,b.x,b.y,155,colors.blue,.17);
   }else flare(c,b.x,b.y,101,colors.blue,.65);
  }
  if(g.hurt){
   const grad=c.createRadialGradient(640,360,210,640,360,681);
   grad.addColorStop(0,'#ff290000');grad.addColorStop(1,'#ec2b18');c.fillStyle=grad;
   c.globalAlpha=g.hurt*(calm?.29:.88);c.fillRect(0,0,1280,720);
  }
  c.restore();
 }
}
window.Effects=Effects;
})();
