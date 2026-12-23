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
// All outgoing fire shares the scene's depth buffer. The two endpoints are
// world positions, including the exact muzzle pose at launch. Expand each
// streak in view space, so it also faces the camera in the floor reflection.
// A zero-length streak is a point flash.
class ShotRenderer{
 constructor(scene){
  const T=window.THREE,geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,-1,0, 1,-1,0, 1,1,0, 0,1,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  this.data=new T.InstancedInterleavedBuffer(new Float32Array(1024*10),10).setUsage(T.DynamicDrawUsage);
  for(const [name,n,offset] of [['startPoint',3,0],['endPoint',3,3],['style',4,6]]){
   geometry.setAttribute(name,new T.InterleavedBufferAttribute(this.data,n,offset));
  }
  const material=new T.ShaderMaterial({
   transparent:true,depthTest:true,depthWrite:false,
   blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
   vertexShader:`
    attribute vec3 startPoint, endPoint;
    // Radius in metres, minimum radius at 720p, colour index and brightness.
    attribute vec4 style;
    varying vec3 local;
    varying vec4 beam;
    void main(){
     vec3 a=(modelViewMatrix*vec4(startPoint,1.)).xyz;
     vec3 b=(modelViewMatrix*vec4(endPoint,1.)).xyz;
     vec2 delta=b.xy/(-b.z)-a.xy/(-a.z);
     float len=length(delta);
     vec2 axis=len>.000001?delta/len:vec2(1.,0.);
     float radius=max(2.*style.x/(-a.z-b.z),style.y/(360.*projectionMatrix[1][1]));
     vec3 v=mix(a,b,position.x);
     float cap=2.*position.x-1.;
     v.xy-=v.z*radius*(axis*cap+vec2(-axis.y,axis.x)*position.y);
     // Cancel perspective correction for the distance field only. The GPU
     // still interpolates actual depth along the streak for occlusion.
     float extent=len/radius;
     local=vec3(position.x*extent+cap,position.y,1.)*(-v.z);
     beam=vec4(extent,style.zw,style.y);
     gl_Position=projectionMatrix*vec4(v,1.);
    }`,
   fragmentShader:`
    varying vec3 local;
    varying vec4 beam;
    void main(){
     vec2 p=local.xy/local.z;
     p.x-=clamp(p.x,0.,beam.x);
     float r=length(p);
     if(r>=1.)discard;
     vec3 ink=beam.y<.5?vec3(1.,.43,.035):beam.y<1.5?vec3(.035,.62,1.):vec3(1.,.84,.41);
     float glow=(1.-r)*(1.-r);
     float core=1.-smoothstep(.065,.20,r);
     float rim=0.;
     if(beam.w<0.){
      // Expanding shock front and fading centre of a hit.
      rim=1.-smoothstep(.008,.05,abs(r-.62));
      glow=glow*glow;
     }
     float intensity=beam.z;
     vec3 color=ink*(glow*1.28+.9*rim)+vec3(core*1.14);
     float coverage=min(1.,glow*.76+rim*.58+core);
     gl_FragColor=vec4(color*intensity,coverage*intensity);
    }`
  });
  this.mesh=new T.Mesh(geometry,material);
  this.mesh.name='Blaster fire';this.mesh.frustumCulled=false;
  this.mesh.renderOrder=5;this.mesh.visible=false;
  scene.add(this.mesh);
 }
 // The simulation uses positive forward distance. Convert to -Z only here.
 beam(a,b,radius,pixels,tint,power){
  const buf=this.data.array;
  if(this.used>=buf.length)return;
  let i=this.used;
  buf[i++]=a.x;buf[i++]=a.y;buf[i++]=-a.d;
  buf[i++]=b.x;buf[i++]=b.y;buf[i++]=-b.d;
  buf[i++]=radius;buf[i++]=pixels;buf[i++]=tint;buf[i++]=power;
  this.used=i;
 }
 discharge(a,b,scale,power,calm){
  const dx=b.x-a.x,dy=b.y-a.y,dd=b.d-a.d;
  const dist=Math.hypot(dx,dy,dd),n=min(30,Math.ceil(5+dist*.87));
  let point=a;
  for(let i=1;i<=n;i++){
   const f=i/n,d=a.d+dd*f,jitter=min(.085*dist,.019*(d+6))*(calm?.43:1);
   const q=i===n?b:{x:a.x+dx*f+jitter*(random()-.5),y:a.y+dy*f+jitter*(random()-.5),d};
   this.beam(point,q,0,12*scale,1,power);
   if(i%7===4&&i+1<n){
    const angle=random()*tau;
    let twig=q;
    for(let k=0;k<4;k++){
     const step=(d+6)*.013;
     const tip={x:twig.x+step*(cos(angle)+random()-.5),y:twig.y+step*(sin(angle)+random()-.5),d};
     this.beam(twig,tip,0,4-k*.63,1,power*.71);twig=tip;
    }
   }
   point=q;
  }
 }
 update(g,fx,muzzle,calm){
  this.used=0;
  const origin={x:muzzle.x,y:muzzle.y,d:-muzzle.z};
  for(const b of g.bolts){
   this.beam(b.tail,b,.208,5.8,+b.arc,1);
   this.beam(b,b,.32,8,+b.arc,.63);
  }
  if(g.phase==='fly'||g.phase==='boss'){
   if(g.recoil>0)this.beam(origin,origin,.19+.49*g.recoil,0,+g.arc,(calm?.41:.85)*g.recoil);
   if(fx.lit>0){
    const power=min(1,fx.lit*1.8)*(calm?.69:1);
    for(let i=0;i<fx.links.length;i++){
     const b=fx.links[i];
     let a=origin,nearest=Infinity;
     for(let j=0;j<i;j++){
      const p=fx.links[j],distance=(b.x-p.x)**2+(b.y-p.y)**2+(b.d-p.d)**2;
      if(distance<nearest){a=p;nearest=distance}
     }
     this.discharge(a,b,(i?.78:1)*(.71+.36*fx.lit),power,calm);
     this.beam(b,b,0,38*fx.lit+12,1,power*.8);
    }
   }
  }
  for(const p of fx.particles){
   const life=1-p.age/p.life,tint=p.ink===colors.amber?0:p.ink===colors.blue?1:2;
   if(p.blast){
    this.beam(p,p,2.4*p.size*(1-life*.9),-1,tint,life*(calm?.45:.88));
   }else{
    const tail={x:p.x-p.vx*.034,y:p.y-p.vy*.034,d:p.d-(p.vz-5)*.034};
    this.beam(tail,p,.082,1.6,tint,life);
   }
  }
  this.mesh.visible=this.used>0;
  this.mesh.geometry.instanceCount=this.used/this.data.stride;
  if(this.used){
   this.data.clearUpdateRanges();this.data.addUpdateRange(0,this.used);this.data.needsUpdate=true;
  }
 }
}
window.ShotRenderer=ShotRenderer;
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
