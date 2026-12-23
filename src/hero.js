/* K — articulated in the flight pose. A single indexed surface per material
 * and bone keeps the layered tailoring and individual locks of hair cheap. */
(function (T) {
'use strict';
const {sin,cos,PI,abs}=Math, TAU=2*PI, V=(...p)=>new T.Vector3(...p);
function bone(parent,x=0,y=0,z=0) {
  const o=new T.Group(); o.position.set(x,y,z); if(parent)parent.add(o); return o;
}
const wool=0x192948, coat=0x24395d, edge=0x4b6386, piping=0x8092b0,
  dark=0x090f22, leather=0x141b31, pants=0x242d42, seam=0x0c1528,
  bronze=0xc38239, gold=0xffd388, steel=0x7790a6, silver=0xe1edf3,
  flesh=0xc47a4b, light=0xe29c68, blue=0x49caff;
window.createHero=function createHero(){
  const root=bone(), rig=bone(root), torso=bone(rig), head=bone(torso,0,.876,0);
  root.name='K';torso.name='Torso';head.name='Head';
  const paints=[
    new T.MeshStandardMaterial({roughness:.61,metalness:.025}),
    new T.MeshStandardMaterial({roughness:.27,metalness:.62}),
    new T.MeshBasicMaterial(),
    new T.MeshStandardMaterial({roughness:.37,metalness:.045})
  ];
  paints.forEach(m=>{m.vertexColors=true;m.side=T.DoubleSide});
  const parts=new Map();
  function batch(parent,t){
    if(!parts.has(parent)) parts.set(parent,[]);
    const a=parts.get(parent);return a[t]||(a[t]={p:[],i:[],c:[]});
  }
  function vertex(b,p,c,s=1){
    b.p.push(p.x,p.y,p.z);
    b.c.push(c.r*s,c.g*s,c.b*s);
  }
  const rgb=c=>new T.Color(c);
  function face(b,i,j){b.i.push(i,i+1,j, j,i+1,j+1)}
  // Interlocked rings with wrapped normals, no splits at the back seam.
  function skin(parent,t,col,n,steps,point) {
    const b=batch(parent,t), base=b.p.length/3,c=rgb(col);
    for(let s=0;s<steps;s++)for(let i=0;i<n;i++){
      const a=TAU*i/n,p=point(s,a,i);
      vertex(b,p,c,p.value);
      if(s>0){
        const j=base+s*n+i,k=base+s*n+(i+1)%n;
        b.i.push(j-n,j,k-n,k-n,j,k);
      }
    }
  }
  // Monotone Hermite sections round the sculpted profiles without letting a
  // tangent overshoot a leather welt, a tapered tip or a tight elbow bend.
  function refine(rows,steps) {
    const sections=[];
    const slope=(a,b)=>a*b<=0?0:2*a*b/(a+b);
    for(let j=0;j<rows.length-1;j++){
      const a=rows[j-1]||rows[j],b=rows[j],c=rows[j+1],d=rows[j+2]||c;
      for(let i=0;i<steps;i++){
        const u=i/steps,v=1-u;
        sections.push(b.map((x,k)=>{
          const h=c[k]-x;
          return x+h*u*u*(1+2*v)+u*v*(v*slope(x-a[k],h)-u*slope(h,d[k]-c[k]));
        }));
      }
    }
    sections.push(rows[rows.length-1]);
    return sections;
  }
  function loft(o,c,rows,t=0,n=18,warp){
    const steps=t!==1&&rows.length>=5?2:1;
    if(steps>1)rows=refine(rows.map(([y,w,d,x=0,z=0])=>[y,w,d,x,z]),steps);
    skin(o,t,c,n>=28?48:24,rows.length,(s,a)=>{
      const [y,w,d,x=0,z=0]=rows[s], p=V(x+w*cos(a),y,z+d*sin(a));
      if(warp) warp(p,a,s/steps);return p
    })
  }
  // Sweep a variable elliptical cross section down a curved axis.
  function sweep(o,c,rows,t=0,n=12,up=V(1,0,0),warp) {
    const lock=o===head&&t===3;
    const steps=lock||warp?3:1;
    if(steps>1)rows=refine(rows.map(([x,y,z,r,q=r])=>[x,y,z,r,q]),steps);
    if(lock)n=11;
    else if(n>=16)n=28;
    const pts=rows.map(r=>V(...r.slice(0,3)));
    const frames=pts.map((p,j)=>{
      let lo=Math.max(j-1,0), hi=Math.min(j+1,pts.length-1);
      while(hi<pts.length-1 && pts[hi].distanceToSquared(p)<1e-10)hi++;
      while(lo>0 && pts[lo].distanceToSquared(p)<1e-10)lo--;
      const f=pts[hi].clone().sub(pts[lo]).normalize();
      if(abs(up.dot(f))>.995)up=abs(f.y)>.95?V(0,0,1):V(0,1,0);
      const side=up.clone().cross(f).normalize();
      up=f.clone().cross(side).normalize();
      return [up,side]
    });
    skin(o,t,c,n,rows.length,(j,a)=>{
      const [u,v]=frames[j], r=rows[j],p=pts[j].clone().addScaledVector(u,r[3]*cos(a)).addScaledVector(v,(r[4]||r[3])*sin(a));
      if(lock){
        const t=j/(rows.length-1);
        p.value=(.48+.79*sin(PI*t)+.21*t)*(.96+.22*sin(3*a+1.4*t));
      }
      if(warp) warp(p,a,j/steps);return p
    })
  }
  const line=(o,c,r,path,t=0,n=6)=>sweep(o,c,path.map(p=>[...p,r]),t,n);
  function bead(o,c,x,y,z,w,h,d,t=0,n=12,rot=0){
    const divisions=n>=16?16:9;
    skin(o,t,c,n>=16?28:n,divisions+1,(s,a)=>{
      const v=s*PI/divisions-PI/2,X=w*cos(a)*cos(v),Y=h*sin(v);
      const p=V(x+X*cos(rot)-Y*sin(rot),y+Y*cos(rot)+X*sin(rot),z+d*sin(a)*cos(v));
      p.value=.89+.14*sin(v);
      return p
    })
  }
  // Riveted beveled fittings, with an octagonal edge profile.
  function fit(o,c,x,y,z,w,h,d,t=1,r=.2) {
    const rim=[[-1+r,-1],[1-r,-1],[1,-1+r],[1,1-r],[1-r,1],[-1+r,1],[-1,1-r],[-1,-1+r]];
    skin(o,t,c,8,6,(s,a,i)=>{
      const k=[.001,.89,1,1,.89,.001][s],v=[-1,-1,-.85,.85,1,1][s];
      return V(x+w*rim[i][0]*k,y+h*v,z+d*rim[i][1]*k)
    })
  }
  // Torso, cut just above the hips. The open yoke casts ridges over the back.
  loft(torso,wool,[[-.115,.207,.139],[-.05,.221,.152],[.025,.206,.14],
    [.111,.188,.128],[.15,.204,.145],[.17,.21,.15],[.18,.202,.145],
    [.24,.212,.159],[.262,.23,.158],[.27,.225,.16],[.42,.269,.181],
    [.50,.283,.186],[.578,.306,.172],[.624,.275,.147],[.664,.19,.112],[.688,.095,.10]],0,32,
    (p,a,i)=>{
      const t=p.y,fold=sin(10*a+13*t)+.55*sin(5*a-12*t),belt=Math.exp(-210*(t-.157)**2);
      p.y+=sin(a*2+i*.24)*.009;
      p.z+=sin(a*8)*.003+sin(a)*fold*(.004+.007*belt);
      p.value=(.92-.1*cos(6*a)+.09*sin(i*1.5)+.1*fold)*
        (1-.42*Math.exp(-520*(t-.41)**2)-.29*Math.exp(-1200*(t-.119)**2));
    });
  loft(torso,coat,[[.471,.274,.187],[.479,.284,.192],[.51,.29,.19],[.583,.318,.175],
    [.622,.297,.16],[.67,.184,.129],[.696,.117,.102]],0,32,(p,a,i)=>{
      p.y+=(1-abs(cos(a)))*(-.063+.009*i);
      p.value=(1-.12*cos(a*8))*(.72+.31*sin(i*.66));
    });
  for(const s of [-1,1]){
    // Double welt and narrow brass piping follow the V of the storm flap.
    const hem=[[0,.412,.191],[s*.074,.428,.187],[s*.14,.445,.169],
      [s*.205,.459,.136],[s*.25,.468,.095],[s*.285,.48,.046]];
    line(torso,seam,.011,hem);
    line(torso,bronze,.0046,hem.map(([x,y,z])=>[x,y+.006,z+.008]));
    line(torso,edge,.004,hem.map(([x,y,z])=>[x,y+.02,z+.003]));
    line(torso,seam,.008,[[s*.12,.055,.119],[s*.077,.173,.144],[s*.086,.27,.156],[s*.144,.43,.154]]);
    line(torso,edge,.004,[[s*.107,.055,.123],[s*.067,.173,.15],[s*.076,.27,.159],[s*.132,.43,.158]]);
    line(torso,edge,.006,[[s*.106,.667,.076],[s*.212,.631,.095],[s*.292,.61,.075]]);
    // A small flight brevet in the shape of the sapphire relay.
    for(let i=0;i<3;i++){
      const y=.56-i*.022,k=1-i*.17;
      sweep(torso,i===1?bronze:0xf0ba72,[[s*.035,y,.197,.009,.006],
        [s*.068,y+.003,.194,.009,.006],[s*.103*k,y+.011,.19,.007,.005],
        [s*.146*k,y+.029,.188,.0008,.001]],1,7,V(0,1,0));
    }
    line(torso,bronze,.007,[[0,.598,.199],[s*.035,.547,.202],[0,.481,.205]],1,8);
    line(torso,piping,.003,[[.169*s,.634,.127],[.228*s,.605,.131],[.274*s,.58,.11]]);
  }
  loft(torso,0x45d5ff,[[.5,.001,.001,0,.202],[.546,.024,.012,0,.202],[.583,.001,.001,0,.202]],2,10);
  loft(torso,leather,[[.462,.002,.008,0,.178],[.5,.07,.02,0,.175],
    [.551,.156,.027,0,.163],[.596,.133,.026,0,.146],[.61,.039,.038,0,.144]],3,24);
  line(torso,seam,.007,[[0,.055,.143],[0,.18,.151],[0,.26,.163],[0,.41,.183],[0,.49,.19],[0,.59,.17],[0,.64,.126]]);
  line(torso,edge,.003,[[.009,.08,.143],[.009,.18,.154],[.009,.27,.166],[.009,.42,.19],[.009,.49,.195],[.009,.59,.177],[.009,.64,.131]]);
  loft(torso,flesh,[[.61,.109,.104],[.72,.098,.105],[.845,.101,.101,0,-.023]]);
  loft(torso,0xe9d8b8,[[.605,.14,.134],[.674,.13,.12],[.695,.119,.114]],0,22);
  // Upturned collar wraps the nape.
  loft(torso,leather,[[.6,.143,.126],[.648,.151,.136],[.706,.152,.139],[.751,.17,.15],[.758,.173,.152],[.759,.151,.128]],3,34,
    (p,a)=>{p.y+=.024*sin(a);p.value=1+.28*cos(6*a)});
  loft(torso,edge,[[.743,.17,.152],[.752,.175,.153],[.758,.172,.152]],0,34,(p,a)=>p.y+=.024*sin(a));
  loft(torso,bronze,[[.728,.164,.149],[.733,.166,.15],[.737,.166,.149]],1,34,(p,a)=>p.y+=.024*sin(a));
  loft(torso,leather,[[.007,.205,.141],[.015,.217,.149],[.091,.211,.147],[.1,.196,.137]],3,28);
  for(const y of [.017,.086])loft(torso,edge,[[y,.218,.151],[y+.004,.218,.151]],0,28);
  fit(torso,coat,0,.052,.155,.157,.038,.015,3);
  fit(torso,seam,0,.052,.172,.067,.034,.008,3);
  fit(torso,bronze,0,.052,.18,.052,.026,.007);
  fit(torso,leather,0,.052,.187,.038,.016,.002,3);
  for(let i=0;i<3;i++)fit(torso,steel,(i-1)*.019,.052,.191,.004,.01,.002);
  for(const s of [-1,1]){
    bead(torso,steel,.113*s,.051,.17,.014,.014,.006,1);
    fit(torso,leather,.15*s,.05,.128,.017,.057,.021,3);
    fit(torso,dark,s*.216,.041,0,.04,.064,.074);
    fit(torso,steel,s*.22,.062,.073,.031,.014,.005);
  }
  // Compact utility holster.
  fit(torso,0x392833,.211,-.068,.083,.063,.089,.058,3);
  fit(torso,leather,.211,-.019,.134,.068,.037,.018,3);
  fit(torso,bronze,.219,-.055,.155,.015,.016,.007);
  for(let i=0;i<3;i++)fit(torso,steel,.226,-.089-i*.017,.144,.031,.003,.003);
  // Angular jaw, cheek planes and ears remain visible when banking.
  loft(head,light,[[-.11,.035,.056,0,-.09],[-.098,.065,.082,0,-.074],[-.057,.102,.103,0,-.047],
    [.015,.132,.146,0,-.012],[.054,.129,.138,0,-.009],[.094,.134,.146,0,-.009],
    [.148,.119,.118],[.18,.073,.079],[.195,.005,.005]],0,20,(p,a,i)=>{p.value=.65+.38*Math.min(i/4,1)-.21*sin(a)});
  for(const s of [-1,1]){
    bead(head,flesh,s*.138,.012,.004,.028,.049,.03,0,12,-.2*s);
    bead(head,0x974529,s*.153,.015,.015,.01,.029,.021);
    line(head,light,.006,[[s*.154,-.005,.019],[s*.162,.017,.034],[s*.156,.044,.016],[s*.138,.042,-.014]]);
    line(head,dark,.006,[[s*.025,.056,-.15],[s*.066,.065,-.134],[s*.092,.053,-.116]]);
    bead(head,dark,s*.062,.031,-.135,.025,.006,.008);
  }
  loft(head,flesh,[[-.015,.016,.024,0,-.148],[.003,.018,.026,0,-.159],[.067,.01,.01,0,-.137]]);
  line(head,0x803c25,.004,[[-.036,-.045,-.142],[.003,-.048,-.15],[.037,-.044,-.142]]);
  // Hair is built in swept, tapered locks. Only the fringe reaches the brow.
  loft(head,0x110f1b,[[-.051,.078,.049,0,.076],[-.014,.116,.076,0,.066],[.015,.129,.102,0,.052],
    [.06,.146,.143,0,.018],[.113,.154,.16],[.164,.134,.155],[.203,.096,.115],[.214,.002,.002]],3,24);
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const a=i*.17,d=cos(a),z=sin(a),h=.048+.018*sin(i*2.56)+.055*d-.008*z;
      const pts=[[s*.075*d,.18,.085*z-.05,.036],
        [s*.119*d,.143,.145*z-.018,.052,.04],
        [s*.128*d,.094,.148*z+.012,.046,.033],
        [s*.12*d,.049+.03*d,.141*z+.024,.032,.025],
        [s*(.12*d+.009),.016+.023*d,.136*z+.041,.025,.02],
        [s*(.11*d+.013+.015*cos(i*4)),h-.066-.035*z,.109*z+.05,.001]];
      sweep(head,[0x171625,0x211d2a,0x151625,0x241f2e][i%4],pts,3,8,V(s*z,0,-d));
    }
  }
  // Overlap the lower locks with a staggered, wind-swept layer. Taper
  // toward the collar instead of terminating the hair in a circular rim.
  for(let i=0;i<17;i++){
    const a=.21+i*.17,u=cos(a),z=sin(a),wave=sin(3.8*i);
    const tuft=[[.107*u,.174,.109*z,.037,.03],
      [.152*u,.129,.16*z,.035,.024],
      [.153*u-.012,.087+.015*wave,.162*z+.021,.035,.025],
      [.145*u-.017,.049+.022*wave+.034*abs(u),.163*z+.029,.024,.021],
      [.134*u-.023+.009*wave,.002+.021*wave+.062*abs(u),.159*z+.043+.008*wave,.001]];
    sweep(head,[0x1a1820,0x231d27,0x2a2430,0x191622][i%4],tuft,3,9,V(z,0,-u));
  }
  for(let i=0;i<13;i++){
    const u=(i-6)/6,x=.138*u,h=.238-.1*u*u+.019*sin(i*6.87),d=.16-.07*u*u;
    const pts=[[x*.6,.103,-.111,.031],[x*.79,.145+.022*sin(i),-.123,.036],
      [x-.015,h-.014,-.078,.036],[x-.023,h,.002,.037,.034],
      [x-.02,h-.022,d*.52,.036,.028],[x,h-.059,d*.84,.024,.018],
      [x+.008+.034*sin(i*2.7),h-.093+.04*cos(i*3.9),d+.069,.001]];
    sweep(head,[0x302530,0x181622,0x241d28,0x151524][i%4],pts,3,9);
    // A few wind-swept strands catch the cool light of the sky.
    if(i%2)sweep(head,0x494050,[[x-.037,h+.016,-.043,.001],
      [x-.035,h+.037,.012,.005],[x-.021,h+.004,d*.54,.004],[x-.009,h-.024,d*.75,.001]],3,5)
  }
  // A few unruly crown locks and a brushed-back fringe.
  for(let i=0;i<8;i++){
    const u=(i-4)*.023,y=.231-u*u*4;
    sweep(head,i%3===1?0x221e25:0x1b1926,[[u,.161,-.113,.024],
      [u-.029,y-.019,-.065,.035,.029],[u-.03,y+.009,.009,.028,.026],
      [u-.045+.014*sin(i*4),y+.01,.056,.019,.021],
      [u-.057+.034*sin(i*2),y+.011+.019*sin(i*3),.115+.045*cos(i*3),.001]],3,8)
  }
  const gunArm=bone(torso,.277,.542,0),swing=bone(torso,-.278,.544,0);
  // Raglan sleeves with tapered cuffs and elbow creases.
  function sleeve(o,s,path){
    sweep(o,wool,path,0,18,V(0,1,0),(p,a,i)=>{
      const bend=Math.exp(-.09*(i-6.7)**2),crease=cos(i*3+.95*sin(a*2));
      p.x+=s*.003*cos(4*a);p.z+=sin(5*a+i*.37)*.003+.005*bend*crease;
      p.value=1.07+.09*sin(5*a)+.1*cos(i*.78)+bend*.19*crease;
    });
    bead(o,coat,s*.013,.004,0,.11,.111,.131,0,16);
    const seamPath=path.slice(0,6).map(r=>[r[0],r[1]+r[3]*.4,r[2]+r[3]*.68]);
    line(o,edge,.005,seamPath);
  }
  sleeve(gunArm,1,[[-.027,.018,.015,.077],[.032,0,0,.108],[.095,-.018,-.04,.099],[.178,-.06,-.111,.083],
    [.208,-.077,-.134,.089],[.254,-.1,-.174,.076],[.28,-.116,-.188,.082],[.304,-.118,-.222,.079],
    [.318,-.095,-.25,.082],[.338,-.076,-.28,.069],[.355,-.071,-.298,.077],[.412,-.05,-.39,.068],
    [.456,-.034,-.461,.058],[.49,-.016,-.519,.056]]);
  // Articulated elbow patch, stitched to the outer seam.
  bead(gunArm,leather,.297,-.142,-.157,.066,.066,.045,3,14,-.51);
  line(gunArm,edge,.004,[[.248,-.106,-.137],[.278,-.139,-.112],[.309,-.148,-.113],[.352,-.129,-.135]]);
  sweep(gunArm,leather,[[.42,-.048,-.4,.074],[.433,-.04,-.411,.076],[.487,-.015,-.519,.058]],3,16);
  line(gunArm,edge,.005,[[.205,-.103,-.047],[.274,-.058,-.158],[.337,-.042,-.232],[.409,.004,-.326],[.47,.007,-.402]]);
  for(const i of [0,1])sweep(gunArm,steel,[[.437+i*.028,-.045+i*.016,-.411-i*.06,.078-i*.007],
    [.445+i*.028,-.036+i*.016,-.429-i*.06,.078-i*.007]],1);
  const grip=bone(gunArm,.504,-.008,-.522);
  bead(grip,leather,0,.004,-.031,.059,.068,.094,3);
  for(let i=0;i<4;i++){
    bead(grip,0x242738,-.021,.054-i*.03,-.076,.041,.021,.042,3,10);
    bead(grip,edge,.038,.044-i*.026,-.013,.022,.011,.023,3,8);
  }
  bead(grip,leather,-.038,.023,.011,.035,.029,.068,3,12,-.27);
  fit(grip,bronze,0,.005,.037,.029,.018,.01);
  // Plasma receiver and folding arc assembly, both aligned on the barrel.
  const gun=bone(grip,0,.09,-.053),plasma=bone(gun),arcGun=bone(gun),muzzle=bone(gun,0,.028,-.551);
  fit(gun,leather,0,-.11,0,.04,.108,.045,3);
  fit(gun,bronze,0,-.215,0,.042,.011,.053);
  function barrel(parent,c,z0,z1,r,t=1,x=0,y=.019,n=24){
    const bevel=Math.min(.014,abs(z1-z0)*.2),b=z0>z1?bevel:-bevel;
    sweep(parent,c,[[x,y,z0,.001],[x,y,z0,r*.89],[x,y,z0-b,r],[x,y,z1+b,r],[x,y,z1,r*.89],[x,y,z1,.001]],t,Math.max(16,n))
  }
  barrel(gun,steel,.136,-.275,.108,1,0,.01,10);
  barrel(gun,leather,.162,.126,.104,1,0,.01,10);
  barrel(gun,bronze,.177,.15,.071,1,0,.01,10);
  barrel(gun,0x1871bb,.186,.169,.053,2,0,.01,10);
  barrel(gun,0xc7faff,.189,.18,.028,2,0,.01,10);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    barrel(gun,i%2?steel:gold,.174,.146,.009,1,.083*cos(a),.01+.083*sin(a),8);
  }
  fit(gun,dark,0,.115,-.035,.043,.014,.139);
  fit(gun,gold,0,.139,.05,.039,.015,.043);
  fit(gun,silver,0,.138,-.127,.027,.011,.036);
  for(const s of [-1,1]){
    fit(gun,silver,.091*s,.014,-.033,.027,.061,.158);
    fit(gun,bronze,.115*s,.021,.032,.017,.045,.059);
    fit(gun,dark,.115*s,.009,-.119,.016,.034,.056);
    fit(gun,blue,.133*s,.012,-.119,.005,.014,.043,2);
    fit(gun,bronze,.122*s,-.037,-.026,.009,.008,.074);
    for(let j=0;j<3;j++)fit(gun,leather,.132*s,.02,-.008+j*.04,.006,.011,.01);
  }
  barrel(plasma,leather,-.159,-.487,.106);
  barrel(plasma,bronze,-.172,-.302,.124);
  barrel(plasma,silver,-.235,-.249,.128);
  barrel(plasma,0xffb62c,-.302,-.436,.112,2);
  for(let i=0;i<4;i++)barrel(plasma,steel,-.31-i*.033,-.33-i*.033,.122);
  barrel(plasma,bronze,-.44,-.53,.109);
  barrel(plasma,leather,-.53,-.555,.086);
  barrel(arcGun,steel,-.157,-.478,.126);
  barrel(arcGun,blue,-.213,-.467,.132,2);
  for(let i=0;i<6;i++)barrel(arcGun,leather,-.219-i*.043,-.245-i*.043,.14);
  barrel(arcGun,silver,-.451,-.529,.123);
  for(const s of [-1,1]){
    barrel(arcGun,steel,-.134,-.551,.05,1,.119*s,.059);
    barrel(arcGun,0x6eeeff,-.115,-.498,.025,2,.151*s,.058);
    barrel(arcGun,blue,-.532,-.587,.03,2,.119*s,.059);
  }
  // The free hand trails the slipstream, wearing the relic and sapphire.
  sleeve(swing,-1,[[.051,.028,-.019,.065],[0,.015,.006,.104],[-.032,-.044,.036,.109],[-.066,-.083,.075,.102],
    [-.128,-.163,.124,.093],[-.155,-.196,.138,.087],[-.169,-.211,.158,.094],[-.19,-.233,.171,.077],
    [-.199,-.25,.192,.083],[-.207,-.27,.213,.066],[-.215,-.286,.235,.076],[-.216,-.333,.279,.067],[-.215,-.362,.336,.061]]);
  sweep(swing,bronze,[[-.217,-.321,.282,.073],[-.218,-.331,.291,.076],[-.217,-.401,.381,.062]],1,10);
  for(let i=0;i<3;i++)sweep(swing,gold,[[-.217,-.318-i*.034,.28+i*.045,.079-.005*i],[-.217,-.328-i*.034,.29+i*.045,.079-.005*i]],1,10);
  bead(swing,blue,-.276,-.349,.36,.014,.021,.021,2);
  bead(swing,gold,-.225,-.343,.407,.042,.035,.021,1,14);
  bead(swing,blue,-.225,-.343,.424,.028,.022,.012,2,14);
  bead(swing,leather,-.217,-.433,.408,.064,.084,.061,3);
  for(let i=0;i<4;i++){
    bead(swing,0x362f36,-.258+.028*i,-.474+.005*i,.448,.017,.036,.031,3,10);
    bead(swing,edge,-.258+.028*i,-.454+.005*i,.473,.012,.015,.011,3,8);
  }
  bead(swing,flesh,-.167,-.435,.427,.026,.045,.026);
  const legs=[],jets=[];
  for(const s of [-1,1]){
    // Offset leg poses break mirror symmetry. The nearer knee is flexed.
    const leg=bone(rig,s*.103,-.053,0);legs.push(leg);
    const x=s*.092,k=s>0?-.086:.109;
    sweep(leg,pants,[[0,.046,-.02,.086],[.006,-.055,0,.119,.139],[x*.43,-.175,k*.3,.106,.127],
      [x*.67,-.282,k*.6,.096,.118],[x*.81,-.336,k*.81,.099,.101],[x*.85,-.357,k*.83,.092,.098],
      [x,-.413,k,.086,.092],[x,-.44,k+.029,.095],[x,-.467,k+.077,.08],[x,-.51,k+.117,.081]],0,16,
      V(1,0,0),(p,a,j)=>{p.value=.98+.22*sin(j*2)+.1*cos(4*a);p.y+=.011*sin(3*a+j)});
    sweep(leg,leather,[[x*.48,-.174,k*.33,.114,.132],[x*.57,-.227,k*.46,.111,.132]],3,16);
    fit(leg,steel,x*.5+.091*s,-.197,k*.4+.062,.026,.021,.019);
    line(leg,edge,.004,[[x*.8,-.232,k*.49+.128],[x,-.309,k*.69+.11],[x*1.28,-.394,k+.084]]);
    const shin=bone(leg,x,-.421,k+.021);
    shin.rotation.x=s>0?-1.16:-.54;
    // Jump boots flare at the calf and narrow at the ankle.
    loft(shin,leather,[[-.53,.055,.07],[-.432,.072,.084],[-.411,.075,.094],[-.39,.068,.085],[-.334,.073,.09],
      [-.252,.084,.111,0,.014],[-.163,.089,.108,0,.012],[-.125,.094,.103],[-.079,.09,.103],[-.031,.079,.085]],3,16);
    for(const [y,w,d] of [[-.164,.095,.122],[-.134,.096,.113],[-.317,.08,.104],[-.421,.081,.098]]){
      loft(shin,0x34425a,[[y-.011,w,d],[y-.001,w+.002,d+.002],[y+.008,w,d]],1,16);
    }
    for(let i=0;i<3;i++)fit(shin,steel,s*.078,-.174-i*.086,.036,.014,.015,.041);
    // The rear calf plates narrow towards the exhaust shroud.
    for(let i=0;i<3;i++){
      const y=-.205-i*.054,z=.124-i*.009;
      for(const side of [-1,1]){
        line(shin,i?edge:bronze,.008,[[0,y-.015,z],[side*.032,y-.01,z-.006],[side*.066,y+.007,z-.031]],1,7);
      }
    }
    line(shin,edge,.006,[[s*.053,-.152,.101],[s*.046,-.248,.11],[s*.048,-.315,.086],[s*.044,-.412,.073]]);
    const foot=bone(shin,0,-.477,0);foot.rotation.x=-.51;
    loft(foot,leather,[[-.107,.081,.157,0,-.064],[-.086,.085,.166,0,-.064],[-.049,.087,.165,0,-.063],
      [-.012,.083,.141,0,-.038],[.027,.078,.107,0,-.013],[.075,.071,.081]],3,16);
    loft(foot,dark,[[-.126,.082,.154,0,-.066],[-.106,.089,.167,0,-.066],[-.076,.088,.168,0,-.066]],0,16);
    loft(foot,steel,[[-.133,.07,.077],[-.123,.089,.09],[-.073,.091,.093],[-.048,.077,.097]],1,12);
    for(let j=0;j<3;j++)fit(foot,leather,0,-.125,-.115-.036*j,.066-.007*j,.01,.01,3);
    for(let j=0;j<10;j++){
      const a=TAU*j/10;
      fit(foot,j%2?bronze:seam,.08*cos(a),-.109,.085*sin(a),.011,.022,.011);
    }
    loft(foot,0x008cff,[[-.145,.056,.057],[-.133,.068,.067],[-.119,.066,.065]],2,16);
    bead(foot,0xe3ffff,0,-.143,0,.046,.027,.046,2);
    jets.push(bone(foot,0,-.136,.001));
  }
  for(const [parent,batches] of parts){
    batches.forEach(({p,i,c},t)=>{
      if(!p.length)return;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(i);g.computeVertexNormals();
      const m=new T.Mesh(g,paints[t]);parent.add(m);m.castShadow=t!==2;
    });
  }
  parts.clear();
  // Paired coat panels in the slipstream. Arc distance increases the phase lag,
  // so a turn first reaches the belt and only then pulls the hem behind it.
  const tails=[];
  for(const s of [-1,1]){
    const g=new T.BufferGeometry(),p=[],i=[],c=[],nx=31,ny=22;
    for(let j=0;j<=ny;j++)for(let x=0;x<nx;x++){
      p.push(0,0,0);
      const k=j*nx+x;
      const u=x/(nx-1),v=j/ny;
      const tone=rgb(!x||x===nx-1||j===ny?0x566887:
        x===1||x===nx-2||j===ny-1?seam:coat);
      const shade=(.84+.17*cos(u*15+v)+.08*sin(u*29-2*v)-.09*v)*(.63+.37*Math.min(1,v*6));
      c.push(tone.r*shade,tone.g*shade,tone.b*shade);
      if(x<nx-1&&j<ny)face({i},k,k+nx);
    }
    g.setIndex(i);g.setAttribute('position',new T.Float32BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color',new T.Float32BufferAttribute(c,3));
    const mesh=new T.Mesh(g,paints[0]);mesh.frustumCulled=false;rig.add(mesh);
    tails.push((time,turn,up)=>{
      const pos=g.attributes.position;
      for(let j=0;j<=ny;j++) {
        const v=j/ny,A=sin(time*9-v*5+s),B=sin(time*7-v*4+s);
        for(let x=0;x<nx;x++){
          const u=x/(nx-1),a=u*2.04;
          const width=.218+(.147+.055*A)*v;
          const X=s*(width*sin(a)+v*v*(.12+.16*u))-.17*v*v*turn;
          const Y=.02-v*(.49-.21*v+.18*u+.063*up+(s>0?.029:0))+
            (.035*sin(u*7+time*9-4*v)+.066*A)*v*v;
          const Z=.164*cos(a)+v*(.83-.12*u+.07*B+.077*cos(u*10+v*4))+v*v*.064*sin(u*8+time*6);
          pos.setXYZ(j*nx+x,X,Y,Z)
        }
      }
      pos.needsUpdate=true;g.computeVertexNormals();
    })
  }
  // Each jet uses two crossed tapered streaks and a compact additive halo.
  const flare=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 q;
      void main(){
        float v=1.-q.y, x=abs(q.x-.5)*2.;
        float plume=max(0.,1.-x)*pow(1.-v,.7);
        float core=exp(-x*x*68.)*pow(1.-v,1.6);
        float rim=exp(-abs(x-.29+v*.1)*68.)*pow(1.-v,.56);
        gl_FragColor=vec4(vec3(.04,.32,1.)*plume*plume+vec3(.68,1.,1.)*core+vec3(.1,.34,.61)*rim,1.);
      }`
  });
  const halo=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 q;void main(){q=uv; vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec2 q;void main(){float a=length(q-.5)*2.;gl_FragColor=vec4(vec3(.11,.44,1.)*pow(max(0.,1.-a),3.7),1.);}'
  });
  jets.forEach((j,n)=>{
    const streak=new T.PlaneGeometry(.35,1.54,1,6).translate(0,-.77,0);
    j.rotation.x=n===1?.43:.12;
    const pos=streak.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)*(.96+.45*pos.getY(i)));
    for(let k=0;k<2;k++){
      const plane=new T.Mesh(streak,flare);plane.rotation.y=k*1.57; j.add(plane);
    }
    j.add(new T.Mesh(new T.PlaneGeometry(.62,.62),halo));
  });
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrist=V(),frame=new T.Quaternion(),aim=new T.Euler(0,0,0,'YXZ');
  // Roll into a strafe, then unwind and face downrange as the lane ends.
  // The pistol stays in K's right hand, including during a left turn.
  function update(t,bank=0,pitch=0,recoil=0,damage=0,arc=false,victory=false,target=null,launchOnly=false) {
    const r=clamp(recoil,0,1), hit=clamp(damage,0,1), idle=sin(t*3.8);
    const x=root.position.x,lane=clamp(x/4.5,-1,1);
    const turn=bank*(1-T.MathUtils.smoothstep(Math.sign(bank)*x,2.75,5.25));
    const roll=.51*turn-.32*lane*(1-abs(turn));
    const yaw=.39*lane*(1-.54*abs(turn))-.35*turn;
    rig.rotation.set(-.10+.14*pitch+hit*.091,yaw,-roll+hit*.118*sin(38*t),'YXZ');
    rig.position.y=.019*idle;
    torso.rotation.set(-.275+.022*idle+.11*pitch+.028*r,.08+.14*lane+.092*turn,-.05*turn,'YXZ');
    const look=target?clamp(Math.atan2(x-target.x,target.d),-.45,.45):0;
    head.rotation.set(.275-.22*pitch,.31*lane*(1-.45*abs(turn))-.26*turn+.43*look-.07+.026*sin(2.5*t),.61*roll);
    const reach=T.MathUtils.smoothstep(x-.84*turn,1.75,4.45);
    gunArm.rotation.set(.277+.086*r+(victory?.73:0)+.20*reach,
      .01+.12*turn+.12*lane+1.04*reach,.11+.024*idle+.65*roll);
    gunArm.position.z=.058*r;
    // Solve the grip in world space so banking does not point the barrel
    // toward the scenery. Compute it for the exact fixed step that fires.
    grip.getWorldPosition(wrist);
    gunArm.getWorldQuaternion(frame).invert();
    const dist=target?Math.max(3,target.d+wrist.z):19;
    const aimY=target?clamp(Math.atan2(wrist.x-target.x,dist),-.55,.55):.23*lane-.16*turn;
    const aimX=target?clamp(Math.atan2(target.y-wrist.y-.118,dist),-.38,.4):.08*pitch;
    aim.set(aimX+.09*r+(victory?.74:0),aimY,-.31*roll,'YXZ');
    grip.quaternion.setFromEuler(aim).premultiply(frame);
    muzzle.position.z=arc?-.616:-.587;
    if(launchOnly)return;
    swing.rotation.set(.239+.09*idle-pitch*.14,-.192+turn*.25,.042+.1*turn+.04*idle);
    plasma.visible=!arc;arcGun.visible=!!arc;
    legs.forEach((leg,i)=>{
      leg.rotation.x=(i===0?-.18:-.018)+.062*sin(3.8*t+i*2.7)+.15*pitch;
      leg.rotation.z=(i?.074:-.055)+.09*turn;
      jets[i].scale.y=1+.1*sin(t*61+i*3)+.16*abs(turn);
      tails[i](t,turn,pitch);
    });
    for(let j=0;j<paints.length;j++) if(j!==2)paints[j].emissive.setRGB(.32*hit,.033*hit,.012*hit);
  }
  update(0);
  const recoveredGun=gun.clone();
  recoveredGun.children[gun.children.indexOf(plasma)].visible=false;
  recoveredGun.children[gun.children.indexOf(arcGun)].visible=true;
  return {root,muzzle,update,recoveredGun};
};
})(window.THREE);
