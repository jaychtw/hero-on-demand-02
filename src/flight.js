// All simulation distances are in metres, d is forward from the pilot.
(function (root) {
'use strict';
const {sin,cos,abs,hypot,min,max,exp}=Math, clamp=(v,a,b)=>max(a,min(b,v));
const info = {
 ray:[.97,2,200], ring:[1.08,2,300], head:[2.6,9,1100],
 walker:[1.52,6,600], drake:[1.52,7,970], boss:[3.15,30,15000],
 segment:[1.32,6,800], pillar:[.9,Infinity,0]
};
const duration=[0,43,48,48,41];
// Time, formation, horizontal centre, altitude, optional approach direction.
const routes=[[],
 [[0,'first'],[4,'vee',-1,4.5],[7,'head',3,4.6],[9,'ray',-4,2.4],[11,'gate',-1.7],
 [13,'rings',1,4.8],[16,'vee',1,2.4],[19,'head',-3,5],[20,'gate',3],[22,'rings',-1,4],
 [25,'walker',2],[26,'vee',-2,5],[29,'gate',0],[31,'head',2,4.5],[32,'rings',-3,4.8],
 [35,'vee',1,3.7],[37,'gate',-3]],
 [[0,'patrol',-3],[1,'vee',1,5.4],[3,'pair',-4],[5,'drake',0,4],[7,'gate',1],[9,'patrol',2],
 [11,'head',-2,5],[13,'pair',-2.8],[14,'vee',2,2.8],[17,'drake',0,4],[18,'patrol',-2],
 [20,'pair',-4.5],[22,'rings',0,3.6],[24,'gate',2],[25,'walker',-2],[26,'drake',1,4],
 [28,'pair',-2],[30,'head',-4,5.3],[31,'patrol',2],[34,'vee',1,4.3],[35,'pair',-4.4],
 [37,'drake',-1,4],[39,'rings',0,2.4],[41,'patrol',-3]],
 [[0,'storm'],[3,'drake',0,3],[4,'rings',0,4.5],[6,'pair',-4.4],[8,'patrol',-2],
 [9,'vee',2,5],[11,'head',1,5.7],[13,'gate',-3],[14,'rings',1,3.6],[16,'drake',-1,4],
 [17,'pair',-2.6],[19,'head',-3,5.1],[20,'patrol',2],[21,'vee',-1,4.5],[24,'pair',-4],
 [25,'rings',-2,4],[27,'drake',1,4.2],[28,'gate',2],[30,'head',4,4],[31,'vee',-3,4.3],
 [32,'patrol',-3],[34,'pair',-3.4],[36,'drake',0,4],[37,'rings',2,4],[38,'head',-3,5],
 [40,'vee',0,4.4],[42,'gate',-2]],
 [[0,'head',-2,4.8],[0,'rings',2,3.2],[2,'patrol',-3],[4,'pair',-2],[5,'vee',1,5.7],
 [7,'drake',0,4],[8,'gate',-2],[10,'rings',-1,2],[12,'head',2,4.2],[13,'pair',-4],
 [14,'vee',-3,4.9],[16,'patrol',-2],[17,'drake',1,4],[19,'pair',-2.7],[20,'head',-3,5],
 [21,'rings',1,4],[23,'gate',3],[24,'patrol',-2],[25,'head',3,5],[27,'pair',-4],
 [28,'vee',-2,4],[30,'drake',1,3],[31,'pair',-2.5],[32,'rings',1,5],[34,'patrol',2]]
];
function point(x,y,d){return {x,y,d}}
class Flight {
 constructor(arcade=false) {
  this.arcade=arcade; this.score=0; this.lives=arcade?3:5; this.maxHP=arcade?3:5;
  this.hp=this.maxHP; this.t=0;this.distance=0;this.inv=0;this.hurt=0;this.cd=0;this.recoil=0;
  this.p={x:-1.45,y:2.18,d:0,vx:0,vy:0};this.events=[];this.id=0;this.combo=0;this.comboTime=0;
  this.shots=0;this.frags=0;this.continues=0;this.chains=0;this.bestChain=0;
  this.enter(1);
 }
 enter(zone) {
  this.zone=zone;this.phase='fly';this.age=0;this.cursor=0;this.arc=zone>=3;this.fireWait=0;
  this.enemies=[];this.bolts=[];this.danger=[];this.boss=null;this.lock=null;this.pickup=null;
  this.hp=min(this.maxHP,this.hp+1);this.inv=1.1;this.cd=0;this.attackClock=0;
  this.route=routes[zone].slice();
  if(this.arcade) for(let i=5;i<duration[zone]-7;i+=7)this.route.push([i+.33,'ring',4*sin(i),3+cos(i)*1.6]);
  this.route.sort((a,b)=>a[0]-b[0]);this.waves();this.emit('zone');
 }
 emit(type,data={}){this.events.push({type,...data})}
 add(kind,x,y,d=69,v=13) {
  const [r,hp,pts]=info[kind],id=++this.id;
  const e={kind,x,y,d,x0:x,y0:y,r,hp,pts,id,v:v*(this.arcade?1.18:1),a:0,flash:0,tilt:0,
    next:1.1+(id%5)*.26,tail:[],dead:false};
  this.enemies.push(e);return e;
 }
 waves() {
  while (this.cursor<this.route.length && this.age>=this.route[this.cursor][0]){
   const [,k,x,y]=this.route[this.cursor++];
   const add=(...args)=>this.add(...args);
   if(k==='first'||k==='storm'){
    const storm=k==='storm';
    add('head',3.5,6.2,44,6.8).next=1.65;
    add('walker',4.3,1.52,32,9);
    for(let i=-2;i<=2;i++) add(storm?'ring':'ray',i*3.65-2,5.2+abs(i)*.9,18+abs(i)*7,6.2+abs(i));
    if(storm)add('drake',-4,6.7,56,8);
   } else if(k==='vee'||k==='rings'){
    for(let i=-2;i<=2;i++)add(k==='vee'?'ray':'ring',x+i*2.6,y+abs(i)*.6,55+abs(i)*5,12.8);
   } else if(k==='patrol'){
    add('walker',x,1.52,60,12);add('walker',-x,1.52,74,13.4);
   } else if(k==='gate'||k==='pair'){
    add('pillar',x,2.35,87,0);if(k==='pair')add('pillar',x+5.7,2.35,87,0);
   } else if(k==='walker')add(k,x,1.52,66,11);
   else add(k,x,y,68,k==='head'?8.6:11.4);
  }
 }
 guardian(){
  this.phase='boss';this.age=0;this.enemies=[];this.danger=[];this.bolts=[];
  this.boss=this.add('boss',0,5,60,0);
  this.boss.hp=this.boss.max=this.arcade?45:30;this.boss.next=2.3;
  this.plates=[];
  for(let i=0;i<12;i++){
   const e=this.add('segment',0,4,65,0);e.n=i+1;e.r=1.85-i*.095;
   e.armor=i%3===1;e.hp=e.armor?(this.arcade?8:6):Infinity;this.plates.push(e);
  }
  this.emit('boss');
 }
 volley(e,kind,spread=0) {
  const p=this.p,spd=(kind==='pulse'?19:22)*(this.arcade?1.28:1), time=max(.55,e.d/spd);
  const dx=(p.x-e.x+spread)/time,dy=(p.y-e.y)/time;
  this.danger.push({...point(e.x,e.y,e.d),kind,dx,dy,v:e.d/time,r:kind==='pulse'?1.05:.31});
  this.emit('incoming',{kind});
 }
 updateEnemies(dt) {
  const p=this.p;
  if(this.boss){
   this.shield=this.plates.some(e=>e.armor&&!e.dead);
   this.open=!this.shield && (this.age%6.5<3.9);
  }
  for (const e of this.enemies){
   if(e.dead)continue;
   const a=e.a+=dt,k=e.kind,i=e.id,o=a+i*.7;
   e.d-=(k==='pillar'?this.speed:e.v)*dt;e.flash=max(0,e.flash-7*dt);
   if(k==='head'){e.x=e.x0+sin(o*.96)*1.15;e.y=e.y0+.52*sin(a*1.4)}
   if(k==='walker'){e.x=e.x0+sin(a*1.5+i)*1.42;e.y=1.52+abs(sin(a*6))*.09}
   if(k==='ray'||k==='ring'){
    e.x=e.x0+sin(a*1.45+i*.25)*(k==='ray'?2.22:1.66);
    e.y=e.y0+.77*sin(a*2+i*.4);e.tilt=-.38*cos(a*1.45+i*.25);
   }
   if(k==='drake'){
    const limb=(b)=>point(e.x0+5.5*sin(b*1.55+i),e.y0+1.6*cos(b*2.6+i),e.d+(a-b)*e.v);
    Object.assign(e,limb(a));e.tilt=-.34*cos(a*1.55+i);
    for(let j=0;j<14;j++)e.tail[j]=limb(a-.16*(j+1));
   }
   if(k==='boss'||k==='segment'){
    const n=e.n||0,b=a-.24*n;
    e.d=19+38*exp(-a*1.6)+4.4*sin(.94*b)+n*1.75;
    e.x=(5+n*.78)*sin(.89*b)+sin(b*2);
    e.y=5.1+1.33*sin(1.84*b)+n*.29+.3*n*cos(b*1.1);e.tilt=-.2*cos(.89*b);
    if(k==='boss' && a>e.next){
     e.next+=this.arcade?1.38:1.92;
     for(const shift of [-3,0,3])this.volley(e,'orb',shift);
     if(Math.floor(a/2)%2===1)this.volley(e,'pulse');
    }
    continue;
   }
   if(a>e.next && e.d>14 && e.d<52 && k!=='pillar'){
    if(k==='head'||k==='drake'||k==='walker'||(i%(this.arcade?2:3)===0)){
     this.volley(e,k==='head'?'pulse':'orb');
    }
    e.next+=k==='head'?1.7:3.3;
   }
   if(!e.passed && e.d<=0){
    e.passed=true;
    if(k==='pillar'?abs(e.x-p.x)<1.21&&p.y<5.05:hypot(p.x-e.x,p.y-e.y)<e.r*.78+.32)this.damage();
   }
  }
  this.enemies=this.enemies.filter(e=>!e.dead&&e.d> -4);
  for(const b of this.danger){
   b.x+=dt*b.dx;b.y+=dt*b.dy;b.d-=dt*b.v;
   if(!b.passed&&b.d<=0){b.passed=true;if(hypot(b.x-p.x,b.y-p.y)<b.r+.35)this.damage()}
  }
  this.danger=this.danger.filter(b=>b.d> -3);
 }
 damage(){
  if(this.inv>0||this.phase==='dead')return;
  this.hp--; this.inv=this.arcade?1.25:1.65; this.hurt=1; this.combo=0;this.emit('hurt');
  if(this.hp===0){
   this.lives--;this.inv=3;
   if(!this.lives){this.resumePhase=this.phase;this.phase='dead';this.emit('dead')}
   else{this.hp=this.maxHP;this.emit('life')}
  }
 }
 resume() {
  if(this.phase!=='dead'||this.arcade)return;
  this.lives=5;this.hp=this.maxHP;this.continues++;this.inv=3;this.danger=[];this.phase=this.resumePhase;
 }
 viable(e){return e.d>1.3&&e.d<62&&!e.dead&&e.kind!=='pillar'&&(e.kind!=='segment'||e.armor)}
 acquire(){
  let best=null,value=Infinity;
  for(const e of this.enemies){
   if(!this.viable(e))continue;
   const dx=e.x-this.p.x,dy=e.y-this.p.y;
   const delta=hypot(dx,dy*1.12);
   if(delta>e.r+(this.arcade?3.05:4.4)+.035*e.d && e.kind!=='boss')continue;
   if(e.kind==='boss'&&this.shield)continue;
   const rank=delta*.83+e.d*.078-e.r*.49-(this.lock===e?.6:0);
   if(rank<value){value=rank;best=e}
  }
  this.lock=best;
 }
 hit(e,dmg){
  if(!e||e.dead||e.d<=0)return;
  if(e.kind==='boss'&&!this.open){this.emit('shield',{e});return}
  e.flash=1;e.hp-=dmg;
  if(e.hp>0){this.emit('impact',{e});return}
  e.dead=true;this.combo=min(8,this.combo+1);this.comboTime=2.35;this.frags++;
  const pts=e.pts*(1+Math.floor(this.combo/4));this.score+=pts;this.emit('burst',{e,pts});
 }
 shoot(){
  // Keep a held trigger (or a brief buffered tap) ready until the Arc has a lock.
  if(this.arc&&!this.lock)return;
  this.fireWait=0;
  const p=this.p;this.shots++;this.recoil=1;this.cd=this.arc?(this.arcade?1.17:.94):.121;
  this.emit(this.arc?'arc':'shot');
  if(this.arc){
   // A direct shot can ping a closed core. Secondary arcs need a damageable target.
   const list=[this.lock,...this.enemies.filter(e=>
    e!==this.lock&&!e.dead&&e.d>0&&e.kind!=='pillar'&&
    (e.kind!=='segment'||e.armor)&&(e.kind!=='boss'||this.open))];
   this.emit('chain',{list});this.chains++;this.bestChain=max(this.bestChain,list.length);
   for(const e of list)this.hit(e,e.kind==='segment'?2:5);
  }else{
   // A launch is sampled once, even when a browser frame spans several ticks.
   // Tests without the character rig use the neutral pose.
   const start=this.launch?this.launch(this):point(p.x+.9,p.y+.42,1.22);
   this.bolts.push({...start,tail:start,target:this.lock,tx:p.x,ty:p.y+.45,arc:this.arc});
  }
 }
 updateShots(dt){
  for(const b of this.bolts){
   const e=b.target,step=dt*94;
   if(e&&(e.dead||e.d<0))b.target=null;
   const f=min(1,step/max(.01,(b.target?e.d:19)-b.d));
   b.x+=((b.target?e.x:b.tx)-b.x)*f;b.y+=((b.target?e.y:b.ty)-b.y)*f;b.d+=step;
   // Grow from the barrel, then let the wake follow the bolt along its path.
   const trail=b.tail,dist=b.d-trail.d;
   if(dist>3.8){
    const k=1-3.8/dist;
    trail.x+=(b.x-trail.x)*k;trail.y+=(b.y-trail.y)*k;trail.d=b.d-3.8;
   }
   if(b.target&&b.d>=e.d-e.r*.5){this.hit(e,1);b.done=true}
  }
  this.bolts=this.bolts.filter(b=>!b.done&&b.d<94);
 }
 retrieve(type){
  this.phase='pickup';this.age=0;this.pickup=type;this.enemies=[];this.bolts=[];this.danger=[];this.lock=null;
  this.emit('signal');
 }
 home(manual){
  this.phase='return';this.manual=manual;this.age=0;this.pickup=null;this.emit('zone');
 }
 step(dt,input={}){
  if(this.phase==='dead'||this.phase==='complete'||this.phase==='brief')return;
  this.t+=dt;this.age+=dt;
  const p=this.p,home=this.phase==='return',pickup=this.phase==='pickup';
  this.speed=(home?36:this.phase==='boss'?10:pickup?14:22+this.zone*1.1)*(this.arcade?1.13:1);
  this.distance+=this.speed*dt;
  let ax=input.x||0,ay=input.y||0;
  if(pickup||(home&&!this.manual)){
   ax=clamp(((home?3.25*sin(this.age*1.3):0)-p.x)*.53,-1,1);
   ay=clamp(((home?3.2+1.65*sin(this.age*1.8):2.8)-p.y)*.56,-1,1);
  }
  const f=1-exp(-dt*13);
  p.vx+=(ax*8.25-p.vx)*f;p.vy+=(ay*6.42-p.vy)*f;
  p.x=clamp(p.x+p.vx*dt,-5.25,5.25);p.y=clamp(p.y+p.vy*dt,1.43,5.82);
  for(const k of ['cd','inv','comboTime','fireWait'])this[k]=max(0,this[k]-dt);
  this.hurt=max(0,this.hurt-dt*2.8);this.recoil=max(0,this.recoil-dt*8);
  if(!this.comboTime)this.combo=0;
  if(pickup){
   if(this.age>=3.5){this.phase='brief';this.emit(this.pickup)}
   return;
  }
  if(home){
   const zone=max(1,4-Math.floor(this.age/4.5));
   if(zone!==this.zone){this.zone=zone;this.emit('zone')}
   if(this.age>19){this.phase='complete';this.score+=5000;this.emit('finish')}
   return;
  }
  if(this.phase==='fly')this.waves();
  this.updateEnemies(dt);
  if(this.phase==='dead')return;
  this.updateShots(dt);this.acquire();
  if(input.fire||input.tap)this.fireWait=.13;
  if(!this.cd&&this.fireWait>0)this.shoot();
  if(this.boss?.dead){this.retrieve('drive');this.boss=null;return}
  if(this.phase==='fly'&&this.age>duration[this.zone]){
   if(this.zone===4)this.guardian();
   else if(this.zone===2)this.retrieve('weapon');
   else this.enter(this.zone+1);
  }
 }
}
root.Flight=Flight;
})(globalThis);
