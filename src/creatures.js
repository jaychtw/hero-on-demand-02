/* Lost and Found · the sentinels of the signal plane.
   All distances are in body radii. +Z is the leading edge of a creature. */
(function (T) {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI, sin = Math.sin, cos = Math.cos;
  const V = (...xyz) => new T.Vector3(...xyz);
  const twins = [-1, 1];
  const blueprints = Object.create(null);
  // Vertex finishes let armour, joints and lamps share a single draw per moving part.
  const finish = {
    carbon: [0x131a2e, .54, .28], gap: [0x060d1d, .32, .3],
    gun: [0x39465e, .44, .48], enamel: [0x314881, .33, .42],
    azure: [0x7395b8, .29, .49], pewter: [0x9aafc8, .36, .5],
    silver: [0xdce7ec, .23, .52], bone: [0xffedc6, .43, .19],
    bronze: [0x985229, .38, .5], brass: [0xe2a048, .32, .47],
    gold: [0xffd278, .26, .53], red: [0xab2915, .32, .36],
    wine: [0x562341, .37, .43], indigo: [0x393756, .32, .36],
    shale: [0x675044, .94, .02], sand: [0xad8057, .8, .08],
    stone: [0xc89c6c, .84, .06], chalk: [0xe3c491, .72, .07],
    ice: [0xadefff, .23, .04, 2.7], electric: [0x087efa, .22, .2, 1.65],
    arc: [0x14d8ff, .3, .13, 1.4], fire: [0xff5807, .27, .16, 2],
    flame: [0xffb02a, .33, .13, 2], sun: [0xffefab, .25, .04, 2.2],
    ruby: [0xff1453, .35, .11, 1.75]
  };
  for (const f of Object.values(finish)) {
    const c = new T.Color(f[0]);
    if (+T.REVISION < 152) c.convertSRGBToLinear();
    f[0] = c;
  }
  function finishShader(shader) {
    shader.vertexShader = 'attribute vec3 finish; varying vec3 surface;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurface = finish;');
    shader.fragmentShader = 'varying vec3 surface;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = surface.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * surface.z;');
  }
  const alloy = Array.from({length: 8}, (_,i) => {
    const m = new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide});
    const a = i / 7;
    m.emissive.setRGB(1.8*a, 1.23*a, .75*a);
    m.onBeforeCompile = finishShader;
    return m;
  });
  const ghosts = {};
  const lightMap = (() => {
    const n = 64, raw = new Uint8Array(n*n*4);
    for (let i=0; i<n*n; ++i) {
      const r = Math.hypot(i%n - 31.5, (i>>6)-31.5) / 32;
      raw.set([255,255,255, 255*Math.max(0,1-r)**2.35],i*4);
    }
    const tex = new T.DataTexture(raw,n,n,T.RGBAFormat);
    tex.magFilter = tex.minFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  })();
  function glow(root, x,y,z,size, tint = 0x478bff, name = 'glow') {
    const material = ghosts[tint] || (ghosts[tint] = new T.SpriteMaterial({
      map:lightMap, color:tint, transparent:true, depthWrite:false, blending:T.AdditiveBlending
    }));
    const g = new T.Sprite(material);
    g.name = name;
    g.position.set(x,y,z);
    g.userData.radius = size;
    g.scale.set(size,size,1);
    root.add(g);
  }
  // A die is one rigid part. Bake the tessellations into a single indexed buffer.
  class Die {
    constructor() {
      this.p = []; this.n = []; this.c = []; this.f = []; this.i = [];
    }
    add(g, paint, pos, turn, scale) {
      if (scale) g.scale(...scale);
      if (turn) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)));
      if (pos) g.translate(...pos);
      if (!g.attributes.normal) g.computeVertexNormals();
      const {position:p, normal:n} = g.attributes, base = this.p.length/3;
      const [c,r,m,e=0] = finish[paint];
      for (let j=0;j<p.count;j++) {
        this.p.push(p.getX(j),p.getY(j),p.getZ(j));
        this.n.push(n.getX(j),n.getY(j),n.getZ(j));
        // Subtle occlusion baked under each lip and on the undersides of the shell.
        const shade = e ? 1 : .84 + .16 * n.getY(j);
        this.c.push(c.r*shade,c.g*shade,c.b*shade);
        this.f.push(r,m,e);
      }
      const start=this.i.length;
      if (g.index) for (const i of g.index.array) this.i.push(base+i);
      else for (let i=0;i<p.count;i++) this.i.push(base+i);
      if (scale && scale[0]*scale[1]*scale[2]<0) {
        for(let j=start;j<this.i.length;j+=3) {
          const swap=this.i[j];this.i[j]=this.i[j+1];this.i[j+1]=swap;
        }
      }
      g.dispose();
      return this;
    }
    ball(paint,pos,scale,turn,detail=12) {
      return this.add(new T.SphereGeometry(1,detail,Math.max(4,Math.round(detail*.57))),paint,pos,turn,scale);
    }
    hoop(paint,pos,r,t,turn,arc=TAU,sides=24) {
      return this.add(new T.TorusGeometry(r,t,6,sides,arc),paint,pos,turn);
    }
    disc(paint,pos,r,d,turn=[PI/2,0,0],sides=16) {
      return this.add(new T.CylinderGeometry(r,r,d,sides),paint,pos,turn);
    }
    line(paint,a,b,ra,rb=ra,sides=8) {
      const A=V(...a), B=V(...b), dir=B.clone().sub(A);
      const geo=new T.CylinderGeometry(rb,ra,dir.length(),sides);
      geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()));
      return this.add(geo,paint,A.lerp(B,.5).toArray());
    }
    // XY outline, chamfered toward camera. Optional signed size mirrors a plate.
    plate(paint,path,pos,d=.04,bevel=.01,turn,scale) {
      const shape = new T.Shape(path.map(p=>new T.Vector2(...p)));
      shape.closePath();
      const g = new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:!!bevel,bevelThickness:bevel,
        bevelSize:bevel,bevelSegments:1,curveSegments:2,steps:1});
      return this.add(g,paint,pos,turn,scale);
    }
    // Oval lofts along z. Each section is [z,x,y,width,height].
    hull(paint,sections,n=12,offset=0,hard=false) {
      const pts=[], faces=[];
      sections.forEach(([z,x,y,w,h],k)=>{
        for(let j=0;j<n;j++){
          const a=TAU*j/n+offset;
          pts.push(x+w*cos(a),y+h*sin(a),z);
          if (k) {
            const l=(k-1)*n+j, r=(k-1)*n+(j+1)%n;
            faces.push(l,r,l+n,l+n,r,r+n);
          }
        }
      });
      for (let i=1,base=(sections.length-1)*n;i<n-1;i++) faces.push(0,i+1,i,base,base+i,base+i+1);
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pts,3)); g.setIndex(faces);
      return this.add(hard?g.toNonIndexed():g,paint);
    }
    // Swept horns: the fourth coordinate is the radius at each control point.
    horn(paint,points,sides=8) {
      const path = new T.CatmullRomCurve3(points.map(p=>V(p[0],p[1],p[2])));
      const steps=(points.length-1)*3;
      const frames=path.computeFrenetFrames(steps,false), pts=[], faces=[];
      for(let i=0;i<=steps;i++) {
        const t=i/steps, p=path.getPointAt(t), s=t*(points.length-1), k=Math.min(points.length-2,Math.floor(s));
        const r=points[k][3]+(points[k+1][3]-points[k][3])*(s-k);
        for(let j=0;j<sides;j++) {
          const a=TAU*j/sides;
          const v=p.clone().addScaledVector(frames.normals[i],cos(a)*r).addScaledVector(frames.binormals[i],sin(a)*r);
          pts.push(...v.toArray());
          if(i){
            const l=(i-1)*sides+j, h=(i-1)*sides+(j+1)%sides;
            faces.push(l,h,l+sides,l+sides,h,h+sides);
          }
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(faces);
      return this.add(g,paint);
    }
    mount(root,name='shell',pivot=[0,0,0]) {
      const geo=new T.BufferGeometry();
      for(const [key,data] of Object.entries({position:this.p,normal:this.n,color:this.c,finish:this.f}))
        geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
      geo.setIndex(this.i);
      const mesh=new T.Mesh(geo,alloy[0]);
      mesh.name=name; mesh.position.set(...pivot);
      root.add(mesh);
      return mesh;
    }
  }
  // The sky rays have twin forward-facing turbine irises and delicate swept winglets.
  function ray(g) {
    const b=new Die();
    b.hull('gun',[[-.82,0,.18,.02,.02],[-.37,0,.12,.28,.23],[.1,0,.04,.41,.3],[.53,0,0,.3,.23],[.86,0,-.08,.045,.055]],12)
     .hull('silver',[[-.44,0,.21,.11,.08],[.15,0,.17,.32,.18],[.55,0,.07,.22,.13],[.88,0,-.06,.038,.035]],10)
     .hull('enamel',[[-.42,0,.29,.08,.06],[.02,0,.27,.19,.16],[.35,0,.2,.16,.12],[.6,0,.125,.025,.012]])
     .plate('azure',[[-.05,.2],[0,.72],[.086,.29]], [0,0,-.48],.28,.018,[.46,0,0])
     .line('gold',[0,.153,.57],[0,-.01,.87],.034,.016)
     .hull('pewter',[[.2,0,-.082,.34,.181],[.49,0,-.064,.29,.162],[.74,0,-.053,.159,.103],[.893,0,-.087,.045,.047]],10)
     .hull('gold',[[.743,0,-.053,.158,.103],[.78,0,-.059,.134,.089]],10)
     .hull('gap',[[.781,0,-.059,.133,.088],[.91,0,-.081,.038,.035]],10)
     .line('arc',[0,-.031,.87],[0,-.083,.929],.016,.009);
    for(const s of twins) {
      const x=.445*s;
      b.hull('pewter',[[-.78,x,.12,.07,.08],[-.32,x,.035,.19,.19],[.24,x,-.04,.235,.23],[.4,x,-.045,.195,.19]])
       .disc('carbon',[x,-.045,.399],.194,.06)
       .hoop('brass',[x,-.045,.43],.185,.023)
       .hoop('electric',[x,-.045,.448],.136,.026)
       .ball('ice',[x,-.045,.458],[.112,.112,.056])
       .line('gun',[x,.09,.13],[.72*s,.46,-.41],.052,.018)
       .line('silver',[s*.029,.398,.173],[s*.171,.29,.296],.011,.006)
       .line('gold',[s*.126,.204,.528],[s*.226,.121,.502],.021,.014);
      glow(g,x,-.045,.535,.81);
      const w=new Die();
      w.plate('azure',[[0,-.065],[.39,-.12],[1.02,-.02],[1.105,.24],[.97,.062],[.49,.075],[.08,.116]], [0,0,-.18],.23,.017,[0,.54*s,0],[s,1,1])
       .plate('gun',[[.01,-.042],[.41,-.115],[.96,-.028],[.55,.008],[.05,.076]],[.107*s,0,.033],.022,.009,[0,.54*s,0],[s,1,1])
       .line('gold',[s*.094,.102,.091],[s*.924,.041,-.366],.028,.021)
       .line('arc',[s*.658,-.043,-.252],[s*.882,-.034,-.39],.017,.012)
       .line('silver',[s*.923,.026,-.416],[s*.992,.231,-.492],.032,.011)
       .line('red',[s*.958,.133,-.439],[s*.991,.208,-.477],.028,.016);
      w.mount(g,s===1?'wingR':'wingL',[s*.545,.025,.074]);
    }
    b.mount(g);
  }
  function ring(g) {
    const b=new Die(), rotor=new Die();
    b.hoop('carbon',[0,0,0],.721,.133,null,TAU,36)
     .hoop('pewter',[0,0,.096],.804,.044,null,TAU,40)
     .hoop('electric',[0,0,.05],.585,.035,null,TAU,42)
     .hoop('arc',[0,0,.089],.572,.015,null,TAU,48)
     .hoop('brass',[0,0,.093],.641,.026,null,TAU,40);
    for(let j=0;j<6;j++) {
      const a=TAU*j/6;
      b.hoop(j%2?'gun':'azure',[0,0,.128],.736,.071,[0,0,a+.09],.88,9)
       .hoop(j%2?'flame':'ice',[0,0,.19],.734,.014,[0,0,a+.22],.45,6);
      if (j%2===0) {
        rotor.plate('brass',[[.645,-.075],[.832,-.203],[1.013,.166],[.72,.057]], [0,0,.154],.113,.019,[0,0,a])
             .plate('gun',[[.71,-.052],[.82,-.142],[.943,.094]], [0,0,.27],.026,.009,[0,0,a])
             .disc('ice',[.785*cos(a),.785*sin(a),.315],.044,.024);
      }
    }
    b.mount(g,'wheel');rotor.mount(g,'caliper');
  }
  function head(g) {
    const b=new Die();
    // Square-cut obelisk, broad chisel planes, detached jaw and crown stones.
    b.hull('shale',[[-.53,0,.092,.46,.65],[-.29,0,.07,.696,.908],[.229,0,.048,.69,.93],[.41,0,.074,.578,.81]],8,PI/8,true)
      .plate('sand',[[-.543,.79],[-.575,.08],[-.29,-.506],[0,-.685],[.29,-.506],[.575,.08],[.543,.79],[0,.887]],[0,0,.334],.09,.042)
      .plate('shale',[[-.39,-.57],[0,-.46],[.39,-.57],[.239,-.86],[-.239,-.86]],[0,0,.335],.135,.026)
      .plate('stone',[[-.285,-.709],[-.164,-.92],[.164,-.92],[.285,-.709],[.157,-.64],[-.157,-.64]],[0,0,.47],.081,.027)
      .plate('stone',[[-.14,.97],[-.114,.56],[0,.428],[.114,.56],[.14,.97]], [0,0,.437],.083,.022)
      .plate('bronze',[[-.089,.885],[-.065,.638],[0,.558],[.065,.638],[.089,.885]],[0,0,.542],.02,.008)
      .plate('gold',[[-.049,.849],[-.028,.676],[0,.632],[.028,.676],[.049,.849]],[0,0,.572],.006,.006)
      .plate('chalk',[[-.049,.226],[-.118,-.091],[0,-.168],[.118,-.091],[.049,.226]],[0,0,.54],.11,.022)
      .hull('sand',[[.431,0,-.078,.207,.12],[.661,0,-.126,.114,.059]],6,0,true);
    for(const s of twins){
      const mirror=[s,1,1];
      const plaque=(paint,outline,z,d,bev,turn)=>b.plate(paint,outline,[0,0,z],d,bev,turn,mirror);
      plaque('stone',[[.137,.55],[.192,.935],[.36,.897],[.359,.477]],.423,.086,.013);
      plaque('stone',[[.405,.445],[.4,.89],[.548,.808],[.588,.389]],.369,.091,.017);
      plaque('shale',[[.051,.216],[.225,.39],[.5,.305],[.455,.115],[.19,.071]],.448,.026,.02);
      plaque('stone',[[.039,.25],[.119,.491],[.272,.48],[.565,.351],[.526,.304],[.249,.373]],.495,.085,.021);
      plaque('chalk',[[.083,.258],[.236,.374],[.512,.291],[.257,.31]],.584,.019,.006);
      plaque('stone',[[.202,.016],[.479,.099],[.516,-.127],[.297,-.393],[.16,-.196]],.426,.097,.024);
      plaque('sand',[[.318,-.352],[.537,-.108],[.491,-.452],[.305,-.711]],.33,.108,.022);
      plaque('chalk',[[.171,-.194],[.287,-.38],[.236,-.605],[.148,-.479]],.524,.053,.012);
      plaque('stone',[[.551,.261],[.67,.332],[.68,-.11],[.574,-.221]],.199,.14,.026);
      plaque('bronze',[[.592,.174],[.636,.233],[.635,-.081],[.591,-.116]],.361,.016,.006);
      plaque('sand',[[.261,-.033],[.53,.089],[.461,-.028],[.374,-.26],[.248,-.186]],.531,.008,.005);
      plaque('shale',[[.298,-.036],[.443,.03],[.447,-.007],[.351,-.058],[.351,-.144],[.327,-.179]],.545,.004,.002);
      plaque('gold',[[.286,-.009],[.46,.071],[.451,.041],[.294,-.033]],.543,.008,.003);
      plaque('sand',[[.196,.9],[.23,.591],[.307,.546],[.328,.853]],.522,.012,.003);
      plaque('shale',[[.221,.865],[.254,.616],[.279,.631],[.293,.822]],.541,.008,.003);
      plaque('bronze',[[.225,.62],[.267,.576],[.326,.624],[.269,.666]],.556,.005,.002);
      plaque('chalk',[[.463,.472],[.553,.438],[.526,.76],[.433,.822]],.478,.004,.004);
      plaque('sand',[[.48,.528],[.533,.503],[.503,.724],[.467,.74]],.49,.004,.003);
      b.ball('fire',[s*.283,.219,.49],[.184,.095,.052],[0,0,.135*s])
       .ball('sun',[s*.283,.219,.523],[.137,.063,.043],[0,0,.135*s]);
      glow(g,s*.283,.219,.584,.73,0xff8829);
    }
    b.disc('carbon',[0,-.427,.547],.242,.072,undefined,12)
     .hoop('brass',[0,-.427,.606],.225,.034)
     .hoop('flame',[0,-.427,.61],.156,.017)
     .disc('fire',[0,-.427,.606],.118,.026)
     .ball('sun',[0,-.427,.643],[.094,.094,.054]);
    for(let i=0;i<8;i++){
      const a=TAU*i/8+PI/8;
      b.disc('gold',[.227*cos(a),-.427+.227*sin(a),.641],.018,.014,undefined,6);
    }
    b.mount(g);
    glow(g,0,-.427,.69,.89,0xff821c);
  }
  // Tuskwalkers: each step follows a diagonal couple. Pivots are at the hip.
  function walker(g) {
    const b=new Die();
    b.hull('gun',[[-1.04,0,.039,.37,.326],[-.673,0,.076,.583,.531],[0,0,.159,.703,.615],[.41,0,.243,.623,.492],[.6,0,.262,.338,.326]])
     .hull('bronze',[[-.8,0,.24,.351,.347],[-.12,0,.252,.65,.549],[.387,0,.25,.61,.56]],10)
     .hull('brass',[[-.42,0,.35,.498,.48],[.201,0,.298,.687,.604],[.398,0,.324,.585,.474]],10)
     .hull('gun',[[.243,0,.285,.483,.445],[.67,0,.181,.543,.491],[.847,0,.134,.291,.301]],10)
     .hull('pewter',[[.196,0,.601,.335,.31],[.641,0,.509,.433,.311],[.878,0,.438,.164,.104]],8,0,true)
     .plate('gold',[[-.083,.744],[0,.934],[.083,.744],[0,.528]], [0,0,.673],.101,.015,[-.057,0,0])
     .disc('carbon',[0,.244,.854],.302,.142)
     .hoop('brass',[0,.244,.918],.278,.049)
     .hoop('azure',[0,.244,.96],.202,.023)
     .ball('electric',[0,.244,.959],[.17,.17,.081])
     .ball('ice',[0,.244,1.018],[.101,.101,.048]);
    for(const s of twins) {
      b.ball('gun',[s*.594,.226,.276],[.318,.522,.29],[.02,0,-s*.191])
       .ball('brass',[s*.607,.241,.34],[.294,.486,.259],[.02,0,-s*.191])
       .disc('bronze',[s*.629,.254,.555],.205,.086,undefined,10)
       .disc('gold',[s*.629,.254,.61],.113,.038,undefined,8)
       .disc('gun',[s*.629,.254,.634],.068,.018,undefined,8)
       .disc('arc',[s*.629,.254,.649],.038,.012,undefined,8)
       .line('bronze',[s*.222,.691,.705],[s*.347,.451,.74],.036,.022)
       .line('silver',[s*.223,.683,.747],[s*.335,.458,.789],.019,.009)
       .ball('pewter',[s*.339,-.026,.677],[.206,.2,.227])
       .line('bronze',[s*.377,-.075,.745],[s*.449,-.161,.863],.169,.161)
       .line('gold',[s*.447,-.16,.859],[s*.471,-.181,.884],.162,.143)
       .horn('bone',[[s*.45,-.16,.85,.142],[s*.614,-.363,1.092,.107],[s*.86,-.365,1.237,.073],[s*1.017,-.171,1.27,.042],[s*1.023,.072,1.203,.002]],10);
      for(let j=-1;j<=1;j++)
        b.disc('carbon',[s*(.628+j*.093),.584-.087*Math.abs(j),.565],.027,.04,undefined,7);
      for (const front of twins) {
        const leg=new Die(), x=s*.14;
        leg.ball('carbon',[0,-.139,0],[.241,.348,.243])
           .line('gun',[.021*s,-.163,0],[x,-.46,.121*front],.172,.131)
           .line('silver',[.135*s,-.207,.13*front],[x*1.39,-.558,.172*front],.056)
           .ball('bronze',[x,-.438,.114*front],[.186,.19,.177],null,8)
           .line('gun',[x,-.49,.137*front],[x,-.86,.027],.117,.175)
           .line('pewter',[x,-.559,.118*front],[x,-.734,.057],.181,.157)
           .line('brass',[x,-.749,.057],[x,-.793,.036],.176,.17)
           .line('carbon',[x,-.79,.054],[x,-1,.084],.161,.251,10);
        for(const j of twins)
          leg.ball('gun',[x+j*.102,-.935,.249],[.113,.074,.152],[.07,.164*j,0],8);
        leg.mount(g,'foot',[s*(front>0 ? .567 : .494),0,front>0 ? .308 : -.62]).userData.stride=s*front;
      }
    }
    const trunk=new Die();
    for (let i=0;i<7;i++) {
      const r=.147-i*.011;
      trunk.line(i===0||i===6?'brass':'gun',[0,-i*.079,.043*i],[0,-i*.079-.069,.043*i+.036],r,r*.957,9);
      if(i<6)trunk.line('carbon',[0,-i*.079-.069,.043*i+.036],[0,-i*.079-.079,.043*i+.043],r*.82);
    }
    trunk.mount(g,'trunk',[0,-.089,.864]);
    b.mount(g);
    glow(g,0,.243,1.09,1.05,0x039dfc);
  }
  function segment(g) {
    const b=new Die();
    // Ball and socket joint beneath overlapping scales. Avoid expensive curves on the tail.
    b.hull('carbon',[[-1.29,0,0,.549,.527],[-.9,0,0,.68,.637],[.61,0,0,.705,.61],[1.2,0,0,.467,.445]],10)
     .hull('arc',[[-.73,0,0,.757,.698],[-.569,0,0,.759,.696]],10)
     .hull('gun',[[-.584,0,0,.746,.713],[-.24,0,0,.934,.858],[.515,0,0,.846,.754],[.914,0,0,.619,.536]],12)
     .hull('azure',[[-.55,0,.2,.826,.647],[-.211,0,.22,.954,.737],[.472,0,.218,.871,.61]],10,0,true)
     .hull('brass',[[.458,0,.214,.891,.636],[.595,0,.207,.818,.59]],10,0,true)
     .hull('pewter',[[-1.612,0,1.322,.018,.021],[-.52,0,.916,.203,.238],[.353,0,.74,.246,.142]],6,0,true);
    for(const s of twins) {
      b.hull('silver',[[-1.304,s*1.048,.603,.017,.027],[-.376,s*.783,.262,.205,.296],[.374,s*.696,.179,.117,.154]],6,0,true)
       .line('electric',[s*.84,-.309,-.299],[s*.782,-.21,.367],.061,.037,5);
    }
    b.mount(g);
  }
  function dragon(g, boss) {
    const b=new Die(), jaw=new Die();
    const main=boss?'indigo':'enamel', crown=boss?'brass':'azure', edging=boss?'gold':'silver';
    const heat=boss?'ruby':'arc', lens=boss?'sun':'ice';
    b.hull(main,[[-.932,0,.205,.379,.337],[-.5,0,.134,.736,.637],[.132,0,.13,.773,.552],[.572,0,.016,.522,.316],[1.127,0,-.129,.406,.222],[1.334,0,-.164,.28,.102]],12,PI/12)
     .hull('gun',[[.335,0,.204,.323,.223],[.84,0,.144,.24,.184],[1.29,0,-.031,.322,.11]],10)
     .hull(crown,[[-.61,0,.554,.442,.279],[.03,0,.459,.628,.296],[.481,0,.382,.338,.255],[.834,0,.164,.172,.164],[1.177,0,.101,.08,.048]],8,0,true)
     .hull(edging,[[.851,0,-.054,.283,.075],[1.133,0,-.112,.434,.106],[1.321,0,-.117,.321,.094]],8,0,true)
     .hull('carbon',[[1.026,0,-.151,.341,.085],[1.285,0,-.202,.331,.089],[1.355,0,-.195,.223,.057]],8)
     .hull('wine',[[.491,0,-.273,.353,.168],[.94,0,-.274,.333,.125],[1.236,0,-.297,.32,.042]],10);
    if (boss) {
      b.horn('gold',[[0,.641,-.047,.198],[0,1.036,-.19,.167],[0,1.237,-.484,.096],[0,1.61,-.772,.004]],10)
       .line('bronze',[0,.741,-.123],[0,.852,-.145],.214,.209)
       .line('ruby',[0,.846,-.145],[0,.88,-.159],.202,.197);
    }
    for(const s of twins) {
      const m=[s,1,1];
      const ear= boss ? 1.32 : 1.06;
      if(boss){
        b.horn('gold',[[s*.46,.689,-.087,.048],[s*.744,1.032,-.434,.051],[s*1.104,1.192,-.743,.003]])
         .horn('ruby',[[s*.583,.615,-.242,.028],[s*.946,.896,-.693,.03],[s*1.22,1.081,-.996,.009]])
         .horn('brass',[[s*.67,.293,-.039,.123],[s*.932,.417,-.31,.121],[s*1.39,.455,-.687,.004]]);
      }
      b.horn(crown,[[s*.41,.452,-.147,.199],[s*.646,.739,-.284,.163],[s*.926,.887,-.63,.108],[s*ear,1.194,-1.173,.003]],10)
       .line(edging,[s*.566,.613,-.236],[s*.624,.693,-.277],.199,.195)
       .hull('gun',[[-.863,s*1.287,.37,.023,.01],[-.357,s*.771,.185,.284,.328],[.269,s*.516,-.009,.236,.37],[.663,s*.382,-.117,.159,.253]],7,0,true)
       .hull(crown,[[-1.034,s*1.401,.221,.01,.01],[-.41,s*.852,.032,.296,.257],[.13,s*.706,-.134,.194,.228],[.607,s*.422,-.211,.079,.118]],6,0,true)
       .hull(edging,[[-.9,s*1.104,-.493,.021,.01],[-.386,s*.809,-.212,.192,.184],[.073,s*.546,-.235,.193,.228],[.474,s*.417,-.283,.079,.091]],6,0,true)
       .plate('gap',[[.156,.158],[.638,.464],[.517,.083],[.239,.029]],[0,0,.553],.057,.015,[0,s*.337,0],m)
       .plate(heat,[[.191,.149],[.613,.377],[.45,.111],[.257,.087]],[0,0,.637],.03,.009,[0,s*.337,0],m)
       .plate(lens,[[.226,.14],[.535,.294],[.423,.161],[.31,.128]],[0,0,.681],.021,.006,[0,s*.337,0],m)
       .plate(edging,[[.125,.294],[.802,.574],[.602,.409],[.195,.192]],[0,0,.668],.04,.016,[0,s*.337,0],m)
       .hull(main,[[-.901,s*1.248,.056,.011,.037],[-.426,s*.918,.046,.191,.201],[.226,s*.758,-.14,.131,.138],[.526,s*.465,-.197,.046,.076]],7,0,true)
       .horn(heat,[[s*.497,-.187,.526,.026],[s*.753,-.099,.39,.026],[s*.928,.004,.004,.012]],6)
       .horn(edging,[[s*.564,-.225,.412,.054],[s*.929,-.14,.011,.036],[s*1.249,-.027,-.453,.003]],6)
       .line('gun',[s*.251,.292,.594],[s*.549,.54,.252],.038,.042)
       .ball('gap',[s*.239,-.041,1.279],[.073,.057,.076],null,8)
       .horn(edging,[[s*.298,-.177,1.133,.068],[s*.598,-.25,1.023,.044],[s*.942,-.161,.66,.03],[s*1.428,.106,-.47,.002]],6)
       .line('bone',[s*.304,-.224,1.108],[s*.32,-.613,1.041],.09,.003);
      for(let j=0;j<4;j++) {
        const z=.557+.115*j;
        b.line('bone',[s*.358,-.29,z],[s*.368,-.477,z-.041],.059,.005,6);
        jaw.line('bone',[s*.31,-.31,z-.15],[s*.313,-.175,z-.192],.056,.004,6);
      }
      glow(g,s*.374,.2,.664,.846,boss?0xff5527:0x008aff);
    }
    jaw.hull('wine',[[0,0,-.205,.371,.148],[.617,0,-.297,.362,.133],[1.039,0,-.261,.286,.079]],8)
       .hull(main,[[0,0,-.198,.454,.198],[.445,0,-.351,.413,.221],[.921,0,-.386,.391,.153],[1.174,0,-.245,.239,.08]],9,0,true)
       .hull(crown,[[.307,0,-.461,.35,.142],[.907,0,-.414,.393,.166],[1.204,0,-.283,.221,.054]],8,0,true)
       .horn(edging,[[0,-.471,.96,.121],[0,-.684,.747,.074],[0,-.792,.367,.003]],7);
    jaw.mount(g,'jaw',[0,-.145,.076]);
    b.ball(heat,[0,-.392,.679],[.199,.154,.177]);
    if (boss) {
      b.disc('carbon',[0,.52,.542],.232,.167)
       .hoop('gold',[0,.52,.638],.223,.037)
       .ball('ruby',[0,.52,.674],[.174,.174,.092])
       .ball('sun',[0,.52,.738],[.097,.097,.047]);
      for(const s of twins) {
        const shutter=new Die();
        shutter.plate('gun',[[.004,-.198],[.004,.198],[.124,.157],[.202,.032],[.171,-.079]], [0,0,0],.036,.006,undefined,[s,1,1])
         .line('ruby',[s*.032,-.103,.053],[s*.032,.103,.053],.014);
        shutter.mount(g,s>0?'guardR':'guardL',[0,.52,.785]);
      }
      glow(g,0,.52,.876,1.314,0xff602d,'core');
      glow(g,0,-.386,.941,1.05,0xff4861);
    }
    b.mount(g);
  }
  const designs={ head, walker, ray, ring, drake:g=>dragon(g,false),boss:g=>dragon(g,true),segment };
  window.makeFoe=function(kind) {
    if (!blueprints[kind]) {
      const template=new T.Group();
      template.name=kind;
      designs[kind](template);
      blueprints[kind]=template;
    }
    return blueprints[kind].clone();
  };
  window.animateFoe=function(g,kind,t,flash=0,open=false) {
    const paint=alloy[Math.max(0,Math.min(7,Math.ceil(flash*7)))];
    for(const part of g.children) {
      if (part.isMesh) part.material=paint;
      switch(part.name) {
        case 'wingR': case 'wingL':
          part.rotation.z=(part.name==='wingR'?1:-1)*(.038+.12*sin(5.7*t));
          break;
        case 'wheel': part.rotation.set(0,.313*sin(3.15*t),t*2.17,'YXZ'); break;
        case 'caliper': part.rotation.set(0,.313*sin(3.15*t),-t*3.83,'YXZ'); break;
        case 'trunk': part.rotation.z=.214*sin(t*5.18); part.rotation.x=.115*sin(t*8.2); break;
        case 'foot': {
          const p=t*8.12, s=part.userData.stride;
          part.rotation.x=.276*s*cos(p);
          part.position.y=.165*Math.max(0,s*sin(p));
          break;
        }
        case 'jaw': part.rotation.x=.051+.086*sin(t*4.67)+(kind==='boss'&&open ? .233 : 0);break;
        case 'guardR': case 'guardL':
          part.position.x=(part.name==='guardR'?1:-1)*(open ? .221 : .01);
          break;
        case 'core': part.visible=!!open;
        // falls through
        case 'glow': {
          const r = part.userData.radius*(1+.115*sin(8*t));
          part.scale.set(r,r,1);
          break;
        }
      }
    }
  };
})(window.THREE);
