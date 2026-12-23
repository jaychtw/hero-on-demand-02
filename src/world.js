(function(T){
'use strict';
const {cos,sin,max,min,PI}=Math, vec=(...v)=>new T.Vector3(...v);
const palettes=[null,
// Light tile, dark tile, haze, sky light, ground bounce, sun, backlight
[0xf0cd94,0x239699,0xe7d8bb,0xe4f6ff,0xba9365,0xfff1cf,0x92dfff],
[0xdca259,0x485270,0xffbd8b,0xffdfa8,0xae6557,0xffb765,0x8ddaff],
[0x68608a,0x241e44,0x9b7297,0xc9c4ff,0x945a80,0xff999c,0x63baff],
[0x492d54,0x160f28,0x911438,0xb9b5ff,0x863076,0xff526d,0x4ebfff]];
function mineral(){
 const n=256, bytes=new Uint8Array(n*n*4);let seed=271828;
 const r=()=> (seed=Math.imul(seed,16807)>>>0)/4294967296;
 const grain=Float32Array.from({length:n*n},r);
 const s=(i,j)=>grain[(i&255)+256*(j&255)];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const off=(i+n*j)*4;
  bytes[off]=255*s(i,j);bytes[off+1]=128+(s(i+1,j)-s(i-1,j))*124;
  bytes[off+2]=128+(s(i,j+1)-s(i,j-1))*124;bytes[off+3]=255;
 }
 const tex=new T.DataTexture(bytes,n,n);
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true;return tex;
}
const skyFn=`
uniform sampler2D atlas;
uniform float band, drift;
uniform vec3 mist;
vec3 skyAt(vec2 uv){
 vec2 q=vec2(clamp(.5+(uv.x-.5)*.93+drift,.005,.995),clamp((uv.y-.55)*2.26,0.,1.));
 return mix(mist,texture2D(atlas,vec2(q.x,band+.005+.237*q.y)).rgb,smoothstep(.54,.66,uv.y));
}`;
function plane(scene,skyTex,rt){
 const u={atlas:{value:skyTex},band:{value:0},drift:{value:0},mist:{value:vec()},cho:{value:vec()},cha:{value:vec()},
 glass:{value:rt.texture},noiseMap:{value:mineral()},offsetZ:{value:0},sunX:{value:.13},strobe:{value:0},
 res:{value:new T.Vector2()},useMirror:{value:0}};
 const sky=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,depthWrite:false,depthTest:false,
 vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,1.,1.);}',
 fragmentShader:skyFn+'varying vec2 v;void main(){gl_FragColor=vec4(skyAt(v),1.);}'}));
 sky.frustumCulled=false;sky.renderOrder=-100;
 const floor=new T.Mesh(new T.PlaneGeometry(480,250).rotateX(-PI/2).translate(0,0,-115),new T.ShaderMaterial({
 uniforms:u,vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:skyFn+`
 varying vec3 w;
 uniform vec2 res;
 uniform sampler2D noiseMap,glass;
 uniform vec3 cho,cha;
 uniform float offsetZ,sunX,strobe,useMirror;
 void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec2 xz=w.xz-vec2(0.,offsetZ);
  vec2 p=xz/2.36+vec2(.5,0.);
  vec3 grit=texture2D(noiseMap,xz*.242).rgb-.5;
  vec3 chips=texture2D(noiseMap,xz*.057).rgb-.5;
  float mineral=texture2D(noiseMap,xz*.009+chips.yz*.001).r-.5;
  vec2 cell=floor(p);
  float tone=texture2D(noiseMap,cell/256.).r;
  vec2 side=fract(p+chips.gb*.006+grit.bg*.002);
  vec2 edge=min(side,1.-side);
  float border=min(edge.x,edge.y);
  float range=length(cameraPosition-w);
  float nail=1.-smoothstep(11.,50.,range);
  float sel=mod(cell.x+cell.y,2.);
  vec3 base=mix(cho,cha,mix(.5,sel,1.-smoothstep(49.,96.,range)));
  vec3 c=base*(.98+.12*(tone-.5)+.092*grit.r+.106*chips.r+.15*mineral);
  c*=1.-.14*(1.-smoothstep(.0,.026,abs(mineral+.06*chips.r+.03*grit.r-.22)))*nail;
  c=mix(c,mix(c*.47,vec3(1.),.11),nail*(1.-smoothstep(.001,.007,border)));
  c+=vec3(.26,.21,.15)*nail*smoothstep(.003,.008,border)*(1.-smoothstep(.008,.015,border));
  vec2 disturb=(chips.gb*.016+grit.gb*.011+mineral*.009)*nail;
  vec2 st=vec2(uv.x,1.03-uv.y)+disturb;
  vec3 env=skyAt(st+vec2(0.,.04));
  if(useMirror>.5){
    vec4 refl=texture2D(glass,vec2(uv.x,1.-uv.y)+disturb*.6);
    env=mix(env,sqrt(max(vec3(0.),refl.rgb)),refl.a*.92);
  }
  float fres=pow(1.-clamp(cameraPosition.y/range,.0,1.),2.);
  c=mix(c,env,.135+fres*.28+grit.r*.09);
  float glint=exp(-abs(uv.x+disturb.x*2.-sunX)*16.);
  c+=glint*(.15+.36*grit.r+.25*mineral)*vec3(1.,.82,.55);
  c+=vec3(.15,.47,.86)*strobe*(.3+fres+.21*grit.r);
  gl_FragColor=vec4(mix(c,mist,smoothstep(27.,125.,range)),1.);
 }`}));
 scene.add(sky,floor);return {sky,floor,u};
}
function probe(){
 const c=document.createElement('canvas');c.width=256;c.height=128;
 const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,128);
 for(const [p,v] of [[0,'#799ee8'],[.375,'#d1ebff'],[.482,'#fff7db'],[.5,'#514562'],[.72,'#bb9277'],[1,'#35243b']])g.addColorStop(p,v);
 ctx.fillStyle=g;ctx.fillRect(0,0,256,128);
 ctx.fillStyle='#fffdf4';for(let i=0;i<4;i++)ctx.fillRect(i*72,24,18,43);
 const tex=new T.CanvasTexture(c);tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.SRGBColorSpace;return tex;
}
function shade(){
 const n=64,d=new Uint8Array(n*n*4);
 for(let i=0;i<n*n;i++)d[i*4+3]=min(255,480*max(0,1-Math.hypot(i%64-31.5,(i>>6)-31.5)/32)**1.47);
 const tex=new T.DataTexture(d,n,n);tex.magFilter=T.LinearFilter;tex.needsUpdate=true;
 return new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.64}));
}
function beacon(){
 const g=new T.Group(),s=new T.MeshStandardMaterial({color:0xe3ad52,roughness:.24,metalness:.79}),
  blue=new T.MeshBasicMaterial({color:0x6af9ff}),skin=new T.MeshStandardMaterial({color:0x384266,metalness:.5}),
  ring=(r,t,m)=>new T.Mesh(new T.TorusGeometry(r,t,8,64),m);
 const star=new T.Mesh(new T.OctahedronGeometry(.55),blue);star.scale.y=1.45;g.add(star);
 for(let i=0;i<3;i++){
  const b=ring(.85+i*.28,.065,s);b.add(ring(.85+i*.28+.061,.022,blue));g.add(b);
  for(let j=0;j<6;j++){const n=new T.Mesh(new T.BoxGeometry(.23,.14,.18),skin);n.position.set(cos(j*PI/3)*(.85+i*.28),sin(j*PI/3)*(.85+i*.28),0);n.rotation.z=j*PI/3;b.add(n)}
 }
 return g;
}
class World{
 constructor(canvas,atlas){
  const scene=this.scene=new T.Scene(),cam=this.cam=new T.PerspectiveCamera(48,16/9,.18,240);
  const gl=this.gl=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  gl.outputColorSpace=T.SRGBColorSpace;gl.setClearColor(0,0);
  this.reflect=new T.WebGLRenderTarget(480,270);this.mirror=cam.clone();
  this.res=0;this.resize(1280);this.frame=0;this.reflecting=true;
  const tex=new T.Texture(atlas);tex.needsUpdate=true;
  this.terrain=plane(scene,tex,this.reflect);
  this.skyLight=new T.HemisphereLight(0xffffff,0xffffcc,1.51);this.key=new T.DirectionalLight(0xffffff,2.36);
  this.edge=new T.DirectionalLight(0xbbeeff,1.9);this.edge.position.set(5,2,-8);
  this.fill=new T.DirectionalLight(0xfff3e9,1.27);this.fill.position.set(-3,6,5);
  this.flash=new T.PointLight(0xffc650,0,12,1.5);scene.add(this.skyLight,this.key,this.edge,this.fill,this.flash);
  scene.environment=probe();scene.fog=new T.Fog(0xd8b79d,15,110);
  this.hero=window.createHero();scene.add(this.hero.root);
  this.shots=new window.ShotRenderer(scene);
  this.launch=game=>{
   this.pose(game,true);
   return {x:this.muzzle.x,y:this.muzzle.y,d:-this.muzzle.z};
  };
  this.props=window.makeScenery(scene);this.pool={};this.active={};this.foot=shade();
  this.pickupCenter=vec();this.device=beacon();scene.add(this.device,this.hero.recoveredGun);this.muzzle=vec();this.v=vec();
 }
 resize(width){
  width=Math.round(width/16)*16;if(this.res===width)return;
  this.res=width;this.gl.setSize(width,width*9/16,false);
 }
 color(zone){
  this.zone=zone;const [a,b,h,s,g,k,f]=palettes[zone],u=this.terrain.u;
  const rgb=c=>vec().fromArray(new T.Color(c).convertLinearToSRGB().toArray());
  for(const [p,c] of [[u.mist,h],[u.cho,a],[u.cha,b]])p.value.copy(rgb(c));
  u.band.value=(4-zone)*.25;u.sunX.value=[0,.15,.78,.26,.14][zone];
  this.scene.fog.color.set(h);this.skyLight.color.set(s);this.skyLight.groundColor.set(g);
  this.key.color.set(k);this.key.position.set(zone===2?9:-9,13,-5);this.edge.color.set(f);
  this.fill.intensity=zone<3?1.04:.79;
 }
 lease(name){
  const set=this.pool[name]||(this.pool[name]=[]),i=this.active[name]||0;
  this.active[name]=i+1;
  if(!set[i]){
   const obj=name==='shadow'?this.foot.clone():name.startsWith('pillar')?this.props.obstacle(this.zone):window.makeFoe(name);
   this.scene.add(obj);set.push(obj);
  }
  set[i].visible=true;return set[i];
 }
 shadow(x,z,r,ratio=1){
  const g=this.lease('shadow');g.position.set(x,.022,z);g.scale.set(4*r,1,3*r*ratio);
 }
 project(x,y,d){
  const v=this.v.set(x,y,-d).project(this.cam);return {x:(v.x+1)*640,y:(1-v.y)*360,z:v.z,scale:810/max(1,d+this.cam.position.z)};
 }
 screen(e){return this.project(e.x,e.y,e.d)}
 pose(game,launchOnly=false){
  const {p}=game;
  this.hero.root.position.set(p.x,p.y,0);
  this.hero.update(game.t,p.vx/8.25,p.vy/6.42,game.recoil,game.hurt,game.arc,game.phase==='return',game.lock,launchOnly);
  this.hero.muzzle.getWorldPosition(this.muzzle);
 }
 render(game,calm,fx){
  const arcFlash=fx.lit;
  const {scene,gl,cam,hero,terrain,mirror,device}=this,{sky,floor,u}=terrain;
  const {p,t,zone,phase,hurt,recoil}=game;
  if(zone!==this.zone)this.color(zone);
  const ep=phase==='return',auto=ep&&!game.manual,shake=calm?0:hurt*.083;
  // Follow the bank more closely near the rails to keep K clear of the HUD.
  const followY=3.03+(p.y-1.43)*.391+.19*max(0,p.y-3)-.23*max(0,2.18-p.y);
  const followX=p.x*.50+.84*(1-T.MathUtils.smoothstep(p.x,0,4.4))+.115*min(0,p.x+2);
  cam.position.set(followX+shake*sin(t*80)+(auto?sin(t*1.45)*1.45:0),
   followY+shake*cos(t*74),6.18+(auto?.96+1.3*cos(t*.86):0));
  cam.rotation.set(-.056,0,calm?0:-.012*p.vx/8+shake*.23);
  cam.updateMatrixWorld();u.drift.value=cam.position.x*.008;
  u.offsetZ.value=game.distance;u.strobe.value=arcFlash*(calm?.17:.6);
  u.res.value.set(this.res,this.res*9/16);
  this.props.update(zone,game.distance,t);this.active={};
  this.pose(game);
  this.shots.update(game,fx,this.muzzle,calm);
  this.flash.position.copy(this.muzzle);this.flash.color.set(game.arc?0x50cdff:0xff960f);
  this.flash.intensity=calm?0:recoil*4+arcFlash*13;
  this.shadow(p.x+p.y*.48,-p.y*.52,.66,.92);
  const weapon=hero.recoveredGun,collect=T.MathUtils.smoothstep(game.age,3.02,3.5);
  weapon.visible=phase==='pickup'&&game.pickup==='weapon';
  if(weapon.visible){
   // Present the recovered weapon clear of K, then pull it into his firing hand.
   weapon.position.set(1.92,4.04+.19*sin(5*t),-max(2.7,(3.5-game.age)*6)).lerp(this.muzzle,collect);
   weapon.scale.setScalar(3.36*(1-collect));
   weapon.rotation.set(-.05,-1.51+.53*sin(t*2.7),.14+.18*cos(t*2),'ZXY');
   weapon.localToWorld(this.pickupCenter.set(0,0,-.2));
  }
  device.visible=(phase==='pickup'&&!weapon.visible)||(ep&&game.age>15);
  if(device.visible){
   const end=ep?(19-game.age):3.5-game.age;
   if(ep)device.position.set(0,3.4,-max(.18,end*9));
   else{
    device.position.set(2.23,4.11,-max(2.7,end*6)).lerp(this.muzzle,collect);
    this.pickupCenter.copy(device.position);
   }
   device.scale.setScalar(ep?4:1-collect);device.children.forEach((v,i)=>{v.rotation.z=t*(i+1);v.rotation.y=sin(t*(i+1))*(ep?.11:1)});
  }
  for(const e of game.enemies){
   const {kind:k,x,y,d,r,tilt}=e;if(e.dead||d< -2.5)continue;
   const obstacle=k==='pillar',g=this.lease(obstacle?'pillar'+zone:k);
   g.position.set(x,obstacle?0:y,-d);
   if(obstacle){this.shadow(x,-d,1);continue}
   g.scale.setScalar(r);g.rotation.set(0,-x*.031,tilt);
   if(k==='segment'){
    const prev=game.plates[e.n-2]||game.boss;
    g.lookAt(prev.x,prev.y,-prev.d);
    g.scale.z=max(1,g.position.distanceTo(vec(prev.x,prev.y,-prev.d))/(1.58*r));
    if(e.armor)g.scale.multiplyScalar(1.19);
   }
   window.animateFoe(g,k,e.a+e.id,e.flash,game.open);
   if(k!=='segment'&&d<52)this.shadow(x+.15*y,-d+.21*y,r);
   if(k==='drake'){
    let prev=g;
    for(let j=0;j<e.tail.length;j++){
     const b=e.tail[j],part=this.lease('segment'),w=1.18-j*.065;
     part.position.set(b.x,b.y,-b.d);part.lookAt(prev.position);part.scale.set(w,w,part.position.distanceTo(prev.position)/1.55);
     window.animateFoe(part,'segment',e.a,e.flash);prev=part;
    }
   }
  }
  for(const [k,a] of Object.entries(this.pool))for(let i=this.active[k]||0;i<a.length;i++)a[i].visible=false;
  u.useMirror.value=this.reflecting?1:0;
  if(this.reflecting){
   mirror.position.copy(cam.position);mirror.position.y*=-1;mirror.rotation.x=-cam.rotation.x;mirror.rotation.z=-cam.rotation.z;
   sky.visible=floor.visible=false;gl.setRenderTarget(this.reflect);gl.render(scene,mirror);
   gl.setRenderTarget(null);sky.visible=floor.visible=true;
  }
  gl.render(scene,cam);this.frame++;
 }
}
window.World=World;
})(window.THREE);
