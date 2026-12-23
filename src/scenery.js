/* The Helix Road. All lengths are in world units. Every prop is built in
   local space, baked per surface, then shared along both sides of the run. */
(()=>{
  'use strict';
  const T=window.THREE, tau=Math.PI*2, {sin,cos}=Math;
  const paint=(hex,k=1)=>new T.Color(hex).multiplyScalar(k);
  const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const stone=0, alloy=1, light=2, shadow=3;
  const sand=[0xd7b68b,0xbe8956,0x675c86,0x38344f];
  const pale=[0xffe3ae,0xffcd83,0xb0a0be,0x857791];
  const ochre=[0x957151,0x7c4c3a,0x46375b,0x191828];
  const dark=[0x3a4645,0x462c2e,0x292741,0x161523];
  const trim=[0x208a87,0x287084,0x8578d4,0x974467];
  const glow=[0x89fff3,0x68eefc,0x9eefff,0xff416a];

  // Periodic mineral grain and fissures. Mipmaps filter the receding stone.
  function limestone(){
    const n=256, bytes=new Uint8Array(n*n*4), r=rand(1023);
    const fields=[4,8,16,32,64,128].map(k=>{
      const f=Float32Array.from({length:k*k},r);
      return (x,y)=>{
        x*=k; y*=k;
        const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,
          at=(x,y)=>f[(x & k-1)+k*(y & k-1)];
        return ((1-u)*at(i,j)+u*at(i+1,j))*(1-v)+((1-u)*at(i,j+1)+u*at(i+1,j+1))*v;
      };
    });
    for(let i=0;i<n*n;i++){
      const x=(i%n)/n,y=Math.floor(i/n)/n;
      let f=0;
      for(let j=0;j<fields.length;j++) f+=(fields[j](x,y)-.5)/(1+j*.45);
      const line=Math.abs(f-.14);
      let v=225+f*42 + (r()-.5)*22 - (line<.018?29:0) - (r()<.014?62:0);
      bytes.fill(Math.max(30,Math.min(255,v)),4*i,4*i+3); bytes[4*i+3]=255;
    }
    const tex=new T.DataTexture(bytes,n,n,T.RGBAFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.generateMipmaps=true; tex.magFilter=T.LinearFilter;
    tex.minFilter=T.LinearMipMapLinearFilter; tex.needsUpdate=true;
    return tex;
  }

  class Kit {
    constructor(seed){
      this.r=rand(seed); this.m=new T.Matrix4(); this.bins=new Map();
    }
    // Nested local transforms let us bake whole object assemblies at once.
    at(x,y,z,rx,ry,rz,sx,sy,sz,fn){
      const parent=this.m;
      const mat=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
      mat.scale(new T.Vector3(sx,sy,sz)).setPosition(x,y,z);
      this.m=parent.clone().multiply(mat); fn(); this.m=parent;
    }
    face(mat,color,...points){
      if(!this.bins.has(mat)) this.bins.set(mat,{p:[],c:[]});
      const {p,c}=this.bins.get(mat), colors=Array.isArray(color)?color:null;
      const flat=colors?null:color.isColor?color:paint(color);
      const v=new T.Vector3();
      for(let i=1;i<points.length-1;i++){
        for(const j of [0,i,i+1]){
          v.fromArray(points[j]).applyMatrix4(this.m); p.push(v.x,v.y,v.z);
          if(mat===shadow){c.push(.021,.016,.035,colors[j]); continue;}
          const k=colors?colors[j]:flat;
          c.push(k.r,k.g,k.b);
        }
      }
    }
    // Each profile sample is [height, radius, colour, optional z-radius].
    // The colour belongs to the course starting at that sample.
    lathe(mat,n,profile,noise=0,phase=Math.PI/n,offset=0){
      const wob=Array.from({length:n},()=>1+(this.r()-.5)*noise);
      const rings=profile.map(([y,r,c,rz=r],k)=>wob.map((w,i)=>{
        const a=phase+i*tau/n;
        return [r*w*sin(a), y+((k>0&&k<profile.length-1)?noise*(this.r()-.5)*.25:0),
          rz*w*cos(a)+offset*y];
      }));
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        for(let k=0;k<rings.length-1;k++){
          const a=rings[k],b=rings[k+1];
          const c=paint(profile[k][2],1-(.06+noise)*this.r());
          this.face(mat,c,a[i],a[j],b[j],b[i]);
        }
        const last=profile.length-1;
        this.face(mat,profile[last][2],[0,profile[last][0],offset*profile[last][0]],rings[last][i],rings[last][j]);
        if(profile[0][0]>.15)
          this.face(mat,paint(profile[0][2],.6),[0,profile[0][0],offset*profile[0][0]],rings[0][j],rings[0][i]);
      }
    }
    box(x,y,z,w,h,d,c,m=stone,b=.065){
      const min=y-h/2,max=y+h/2,r=w/Math.SQRT2,rz=d/Math.SQRT2;
      b=Math.min(b,h*.4,w*.25,d*.25);
      const profile=b?[[min,r-b,c,rz-b],[min+b,r,c,rz],[max-b,r,c,rz],[max,r-b,c,rz-b]]
                     :[[min,r,c,rz],[max,r,c,rz]];
      this.at(x,0,z,0,0,0,1,1,1,()=>this.lathe(m,4,profile));
    }
    shade(x,z,w,d,opacity=.52,angle=0,height=.093){
      const n=10;
      const pt=(i,r)=>[x+r*(w*cos(angle)*sin(tau*i/n)-d*sin(angle)*cos(tau*i/n)),height,
        z+r*(w*sin(angle)*sin(tau*i/n)+d*cos(angle)*cos(tau*i/n))];
      for(let i=0;i<n;i++){
        this.face(shadow,[opacity,opacity*.68,opacity*.68],pt(0,0),pt(i,.56),pt(i+1,.56));
        this.face(shadow,[opacity*.68,0,0,opacity*.68],pt(i,.56),pt(i,1),pt(i+1,1),pt(i+1,.56));
      }
    }
    bake(materials){
      const parts=[];
      for(const [m,{p,c}] of this.bins){
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(p,3));
        g.setAttribute('color',new T.Float32BufferAttribute(c,m===shadow?4:3));
        g.computeVertexNormals();
        if(m===stone){
          const uv=[],norm=g.attributes.normal.array;
          for(let i=0;i<p.length;i+=3){
            let x=p[i], y=p[i+1], z=p[i+2];
            if(Math.abs(norm[i+1])>.65) uv.push(x*.39,z*.39);
            else uv.push((Math.abs(norm[i])>.65?z:x)*.39,y*.39);
          }
          g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        }
        g.computeBoundingSphere();
        parts.push([g,materials[m]]);
      }
      this.bins.clear();
      return parts;
    }
  }

  // Windblown blades shade into their roots, with the seed heads facing out.
  function tuft(k,x,y,z,s,a,b,n=14){
    const base=paint(a), tip=paint(b);
    for(let i=0;i<n;i++){
      const u=k.r()*tau,l=s*(.44+k.r()*.69);
      const tx=x+cos(u)*s*.29,tz=z+sin(u)*s*.29,w=.095*s;
      k.face(stone,[base,base,tip],[tx-w*sin(u),y,tz+w*cos(u)],
        [tx+w*sin(u),y,tz-w*cos(u)],[tx+l*cos(u)*.6,y+l*(.55+k.r()*.5),tz+l*sin(u)*.6]);
    }
  }

  function boulder(k,x,z,s,c,h=1,y=.056){
    k.at(x,y,z,k.r()*.28,k.r()*tau,k.r()*.11,s,s*h,s,()=>{
      k.lathe(stone,5,[[-.07,.85,c],[.4,.79,c],[.71,.45,c]],.48);
    });
  }

  function shelf(i,seed){
    const k=new Kit(seed);
    k.box(23,-.55,0,46,1.24,12.01,sand[i],stone,0);
    for(let j=0;j<6;j++) {
      const z=-5+j*2;
      const c=k.r()<.2?ochre[i]:pale[i];
      k.box(.38,.088,z,.76,.23,1.982,c,stone,.048);
      if(i>=2 || j===0)k.box(.37,.205,z,.13,.015,1.73,i>1?glow[i]:trim[i],i>1?light:alloy,0);
    }
    k.box(1.03,.076,0,.27,.03,12,ochre[i],stone,0);
    for(let j=0;j<8;j++){
      const z=k.r()*12-6, x=1.5+k.r()*4.6,s=.11+k.r()*.45;
      boulder(k,x,z,s,j%3?sand[i]:ochre[i]);
      if(j<4){
        k.shade(x,z,s*1.8,s*1.34,.3);
        if(i<=1)tuft(k,x+.23,.06,z+.1,s+.19,0x67562f,i?0xfac264:0xbed36a);
      }
    }
    return k;
  }

  // Eroded plateaux: share a perimeter from stratum to stratum so beds align.
  function mesa(i,seed,far){
    const k=new Kit(seed);
    const c=i?0xba6140:0xac7758, base=i?0x81403c:0x855b4a;
    const ledge=i?0xe99454:0xe2af75;
    k.lathe(stone,10,[
      [-.7,9,base],[1.9,8.1,c],[3.2,7.6,c],[3.65,7.55,base],[3.9,7.28,ledge],
      [4.2,7.21,c],[6.7,6.7,ledge],[7.1,6.25,base],[7.35,6.05,c],[11.4,5.78,ledge],
      [11.9,5.6,i?0xb06c3d:0x929251],[12.05,5.41,ledge]
    ],.37,.13);
    if(!far){
      for(let j=0;j<3;j++){
        const h=4+k.r()*6.8;
        k.at(k.r()*5-2.5,0,6+j*.91,.03,k.r()*1.3,-.03,1,1,1,()=>{
          k.lathe(stone,6,[[-1,3.1,c],[h*.48,2.74,base],[h*.52,2.48,c],[h*.93,2.16,ledge],[h,1.83,ledge]],.28);
        });
      }
      for(let j=0;j<6;j++){
        const x=k.r()*7-3.5,z=9+k.r()*1.2;
        boulder(k,x,z,.8+k.r()*1.7,ledge,1+k.r());
        tuft(k,x,11.98,z*.26,.72,0x5c4829,i?0xb77f37:0x9eaa5d,7);
      }
      k.shade(0,7,8,5,.36);
    }
    return k;
  }

  function column(i,broken){
    const k=new Kit(819+i+(broken?31:0)), c=sand[i], d=ochre[i], p=pale[i];
    k.shade(0,0,2.75,2.52,.72);
    k.box(0,.31,0,3.31,.63,3.31,d,stone,.14);
    k.box(0,.76,0,2.96,.42,2.96,c,stone,.1);
    k.lathe(stone,12,[[.91,1.45,d],[1.13,1.44,p],[1.22,1.24,d],[1.4,1.16,c],
      [1.52,1.21,p],[1.64,1.13,c],[1.72,1.05,c]],.02);
    const courses=broken?2:4;
    for(let j=0;j<courses;j++){
      const r=1.06-j*.044;
      k.at((k.r()-.5)*.07,1.7+j*1.49,(k.r()-.5)*.07,0,.018*j,0,1,1,1,()=>{
        k.lathe(stone,12,[[0,r-.047,d],[.066,r,c],[1.42,r-.032,p],[1.49,r-.069,c]],.073);
      });
    }
    if(!broken){
      k.lathe(stone,12,[[7.64,.91,d],[7.76,1,p],[7.86,1,d],[7.91,.97,c],
        [8.13,.97,p],[8.23,1.07,c],[8.45,1.29,c]]);
      k.lathe(alloy,12,[[7.93,.99,trim[i]],[8.09,.99,0xffc475],[8.12,1,0xffc475]]);
      k.box(0,8.5,0,2.54,.29,2.54,d);
      k.box(0,8.91,0,2.87,.61,2.87,c);
      k.box(0,9.31,0,3.14,.26,3.14,p);
      for(let j=0;j<4;j++)k.at(0,8.93,0,0,j*tau/4,0,1,1,1,()=>{
        for(let q=-2;q<=2;q++){
          // Chiselled diamond bosses set into the frieze.
          const x=q*.51;
          k.face(stone,d,[x-.25,0,1.44],[x,-.21,1.44],[x+.25,0,1.44],[x,.21,1.44]);
          k.face(stone,p,[x-.18,0,1.45],[x,-.17,1.45],[x+.18,0,1.45],[x,.17,1.45]);
        }
      });
    }else{
      k.at(0,4.62,0,.19,.41,.07,1,1,1,()=>{
        k.lathe(stone,9,[[-.26,.93,c],[.33,.87,d],[.57,.76,c]],.28);
      });
      for(let j=0;j<5;j++)boulder(k,k.r()*2-1,1.27+k.r(),.24+k.r()*.52,c);
    }
    return k;
  }

  function lintel(i){
    const k=new Kit(227+i);
    k.box(0,9.77,0,2.24,.72,15.12,sand[i]);
    k.box(0,10.24,0,2.58,.29,15.38,pale[i]);
    for(let j=-3;j<=3;j++){
      k.box(0,9.83,j*2,2.33,.54,1.96,ochre[i]);
      k.box(0,9.84,j*2,2.38,.36,1.72,sand[i]);
    }
    return k;
  }

  function crystal(k,x,z,w,h,lean,rx=0,ice=false){
    k.at(x,0,z,rx,k.r()*tau,lean,w,h,w,()=>{
      const bright=paint(ice?0xfbe3ff:0xbaffff,1.2), core=paint(ice?0xa583ff:0x39ffe5);
      const apex=[.13,1,.1], base=paint(ice?0x352365:0x063752);
      const mid=paint(ice?0x6449c3:0x00afa6);
      for(let j=0;j<6;j++){
        const a=j*tau/6,b=(j+1)*tau/6;
        const u=[sin(a),.74,cos(a)],v=[sin(b),.74,cos(b)];
        const foot=t=>[sin(t)*.59,0,cos(t)*.59];
        const tint=j%3===0?core:mid;
        k.face(alloy,[base,base,tint,core],foot(a),foot(b),v,u);
        k.face(alloy,[mid,tint,bright],u,v,apex);
        if(j%2)k.face(light,[mid,core,bright],[sin(a)*1.02,.74,cos(a)*1.02],
          [sin(a+.072)*1.02,.74,cos(a+.072)*1.02],apex);
      }
    });
  }

  function mushroom(k,x,z,s,lean){
    k.at(x,.087,z,-.11,k.r()*.6,lean,s,s,s,()=>{
      k.lathe(alloy,9,[[0,.63,0x087575],[.83,.46,0x47bfba],[2.57,.34,0x73e6d6],
        [2.77,.54,0x0d8890],[2.91,.39,0x109787],[3.51,.54,0x85ddda]],.08);
      const shade=paint(0x016776),sea=paint(0x0ab7b5),mint=paint(0x7ffff5),frost=paint(0xc2fff5);
      const point=(a,r,y)=>[r*sin(a),y+.06*r*sin(a*3),r*cos(a)];
      for(let j=0;j<16;j++){
        const a=j*tau/16,b=(j+1)*tau/16;
        k.face(light,[mint,sea,shade,sea],point(a,.37,3.27),point(b,.37,3.27),point(b,1.98,3.42),point(a,1.98,3.42));
        k.face(light,[frost,mint,sea],point(a,.43,3.26),point(a+.09,.43,3.26),point(a,1.93,3.39));
        k.face(light,[sea,mint,frost,mint],point(a,1.98,3.42),point(b,1.98,3.42),point(b,2.04,3.53),point(a,2.04,3.53));
        k.face(alloy,[sea,mint,sea,shade],point(a,2.04,3.53),point(b,2.04,3.53),point(b,1.82,3.92),point(a,1.82,3.92));
        k.face(alloy,[shade,sea,mint,sea],point(a,1.82,3.92),point(b,1.82,3.92),point(b,1.16,4.46),point(a,1.16,4.46));
        k.face(alloy,[sea,mint,frost],point(a,1.16,4.46),point(b,1.16,4.46),[0,4.71,0]);
        if(!(j%3))k.face(light,mint,point(a,1.76,4),point(a+.12,1.76,4),point(a+.15,1.43,4.28),point(a+.05,1.43,4.27));
      }
    });
  }

  function bloom(i,onlyShards){
    const k=new Kit(123+i);
    k.shade(0,0,3.65,2.03,.59);
    if(!onlyShards){
      mushroom(k,.42,-.19,1.26,-.091);
      mushroom(k,-1.4,.39,.63,.22);
    }
    for(let j=0;j<8;j++){
      const s=(j-4)*.55;
      crystal(k,s,1.13+k.r()*.35,.22+k.r()*.41,(.72+k.r()*2.3)*(onlyShards?1.75:1),-s*.24,.12+k.r()*.16,i>=2);
      boulder(k,s,1.72,.2+k.r()*.49,j%3===1?ochre[i]:sand[i]);
    }
    if(i<=1)for(let j=0;j<4;j++)tuft(k,-1.8+j*1.3,.1,1.9,.68,0x576740,0xc8dd83);
    return k;
  }

  function spike(i){
    const k=new Kit(193+i), c=i===0?0x31333e:dark[i];
    k.lathe(alloy,6,[[-5.28,.034,0x695248],[-3.46,1.45,c],[1.08,1.46,0x9a774d],
      [1.16,1.46,c],[3.37,1.48,0x534351],[3.61,1.41,c],[5.51,.15,c]],.015);
    for(let j=0;j<3;j++) k.at(0,0,0,0,j*tau/3,0,1,1,1,()=>{
      k.box(0,.22,1.283,.13,4.43,.05,i===3?0x9c3360:0xbd985d,alloy,0);
      k.face(light,glow[i],[0,.18,1.322],[.22,1.1,1.322],[0,2,1.322],[-.22,1.1,1.322]);
    });
    for(let j=0;j<6;j++){
      const u=j*tau/6;
      k.at(1.94*cos(u),k.r()*4-4,1.94*sin(u),.23,u,.12,.19,.66,.21,()=>{
        k.lathe(stone,4,[[-1,.2,c],[.32,1,c],[1,.36,c]],.2);
      });
    }
    return k;
  }

  function helix(i){
    const k=new Kit(354);
    for(let l=0;l<2;l++)for(let j=0;j<13;j++){
      const a=j*.51+l*Math.PI;
      k.at(sin(a)*2.14,j*1.49,cos(a)*2.14,0,a,-.59,1,1,1,()=>{
        k.box(0,0,0,1.51,1.81,1.52,j%3?ochre[i]:sand[i],stone,.19);
        k.box(0,-.87,0,1.46,.042,1.47,glow[i],light,.012);
      });
    }
    for(let j=0;j<16;j++){
      const r=k.r()*tau;
      boulder(k,4.21*sin(r),4.21*cos(r),.33+k.r()*.76,dark[i],1.37,k.r()*19);
    }
    return k;
  }

  function debris(i){
    const k=new Kit(931+i);
    k.at(0,0,0,.39,.16,-.32,1,1,1,()=>{
      if(i===2){
        k.box(0,0,0,6.2,1.47,1.34,ochre[i]);
        k.box(-2.32,2.9,0,1.61,4.57,1.34,sand[i]);
        k.box(-2.32,5.18,0,2.35,.68,1.98,pale[i]);
        k.box(-2.32,4.71,0,1.77,.22,1.61,trim[i],alloy);
        k.box(.21,.01,0,4.83,.27,1.39,pale[i],stone,0);
      }else{
        // Twisted hull spine and the surviving half of a solar wing.
        k.box(0,.12,0,6.81,.61,.51,0x718797,alloy);
        k.box(-1.6,0,0,1.04,4.58,.37,0x4e485e,alloy);
        k.box(-1.6,.6,.21,.2,2.77,.09,0xf26049,light,0);
        for(let c=0;c<3;c++)for(let j=0;j<3;j++){
          if(c>0 && j===2)continue;
          k.box(c*1.23-.37,j*.84+.85,0,1.21,.8,.16,0x295289,alloy,.05);
        }
        k.box(.7,-.66,.03,2.97,.53,.36,0xcab5a3,alloy);
      }
      for(let j=0;j<9;j++){
        k.at(-4+k.r()*8,-.77-k.r()*3,k.r()*3,k.r(),k.r(),k.r(),1,1,1,()=>{
          k.box(0,0,0,.22+k.r(),k.r()*1.47+.23,.36,sand[i],i===2?stone:alloy);
        });
      }
    });
    return k;
  }

  function halo(){
    const k=new Kit(5927);
    for(let j=0;j<38;j++){
      if([2,3,11,20,28,32].includes(j)) continue;
      const a=j*tau/38,r=39+k.r()*2;
      k.at(cos(a)*r,sin(a)*r,k.r()*3,k.r()*.26,k.r()*.24,a,1,1,1,()=>{
        k.box(0,0,0,6,5.98,5.18,0x423645,stone,.66);
        k.box(-2.8,0,0,1.15,5.87,5.36,0x915760,alloy,.31);
        k.box(-3.31,0,0,.21,5.58,5.1,0xff4672,light,0);
        k.box(.14,0,2.58,2.64,4.21,.18,0x16151e,alloy);
        k.box(.14,0,2.72,.47,3.66,.03,0xff4579,light,0);
        if(j%2===0)k.box(5.63,0,0,5.96,1.82,2.86,0x342834,stone,.31);
      });
    }
    return k;
  }

  function hazard(i){
    const k=new Kit(44913);
    k.shade(0,0,1.61,1.54,.71,0,.03);
    k.shade(1.54,.83,2.61,1.1,.41,.47,.029);
    k.lathe(stone,8,[[0,1.02,ochre[i]],[.22,1.02,pale[i]],[.39,.89,sand[i]],[.72,.88,ochre[i]],
      [.85,.78,sand[i]],[3.91,.78,pale[i]],[4.01,.88,sand[i]],[4.43,.9,pale[i]],[4.58,.98,sand[i]],[4.7,.92,ochre[i]]]);
    k.lathe(alloy,8,[[.69,.92,0x30292d],[.92,.88,0x896330],[1.03,.83,0x241f25],
      [3.78,.83,0xb28245],[3.9,.87,0x30282c],[4.05,.93,0x654655]]);
    for(const y of [.4,.81,3.91,4.22])k.lathe(light,8,[[y,.931,0xff962b],[y+.111,.93,0xffdb60]]);
    // Safety glyphs on every other face stay readable when turning.
    for(let j=0;j<4;j++) k.at(0,0,0,0,j*tau/4,0,1,1,1,()=>{
      k.box(0,2.41,.78,.87,2.76,.17,0x413540,alloy);
      k.box(0,2.41,.87,.8,2.6,.06,0x130d16,alloy,0);
      for(let q=0;q<3;q++){
        const y=1.46+q*.7, z=.914;
        for(const s of [-1,1]){
          k.face(light,[paint(0xff5723),paint(0xffb600),paint(0xfff1ac),paint(0xffd53f)],
            [s*.36,y,z],[0,y+.25,z],[0,y+.53,z],[s*.36,y+.28,z]);
        }
      }
    });
    return k;
  }

  window.makeScenery=function(scene){
    const opaque={vertexColors:true,side:T.DoubleSide};
    const mats=[
      new T.MeshStandardMaterial({...opaque,map:limestone(),roughness:.91,metalness:.035}),
      new T.MeshStandardMaterial({...opaque,roughness:.31,metalness:.36}),
      new T.MeshBasicMaterial({...opaque,toneMapped:false}),
      new T.MeshBasicMaterial({...opaque,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}),
    ];
    mats[shadow].forceSinglePass=true;
    const road=new T.Group(), cache=[], danger=[];
    road.name='The Helix Road';
    scene.add(road);
    let current;
    const cycle=192;
    const dummy=new T.Object3D();
    function build(i){
      const group=new T.Group(), assets=[],r=rand(8414+i*195);
      function kit(shape){
        const items=[];
        assets.push({shape,items});
        return (x,y,z,width=1,height=width,yaw=0,motion=0)=>{
          items.push({x,y,z,width,height,yaw,motion,seed:r()*tau});
        };
      }
      const base=kit(shelf(i,13)), pillar=kit(column(i,false)), ruin=kit(column(i,true));
      const top=kit(lintel(i)), obsidian=kit(spike(i));
      const crystals=kit(bloom(i,true)), flora=i<2&&kit(bloom(i,false));
      const cliff=i<2&&kit(mesa(i,984,false)), mountain=i<2&&kit(mesa(i,234,true));
      const vortex=i>=2&&kit(helix(i)), shard=i>=2&&kit(debris(i));
      const sunCast=new Kit(937);
      sunCast.shade(3.24,1.8,5.34,1.45,.42,.505,.101);
      const cast=kit(sunCast);
      const portal=i===3&&kit(halo());
      if(portal)portal(0,7,-109,1,1,0,3);
      for(const side of [-1,1]){
        // 16 sections share boundaries. Every repeat enters behind dense fog.
        for(let j=0;j<16;j++){
          const z=-j*12-(side<0?10.8:13.8),x=side*13.19;
          base(side*11,0,z,1,1,side<0?Math.PI:0);
          if(i<=1){
            const part=j%8, arch=part<2 || (i===1&&part>=4&&part<=5);
            const full=arch||part===3||part===6||i===1;
            const h=arch?1.08:full?.77+r()*.32:.43+r()*.75;
            const w=arch?1:.8+r()*.21;
            const x0=arch?x:x+side*r()*1.8;
            (full?pillar:ruin)(x0,0,z,w,h,arch?0:r()*.38);
            cast(x0,0,z,h*(full?1:.54),1);
            if(arch&&part%2===0)top(x,0,z-6,1,h);
            if(i===0&&j%3===0)flora(side*(13.4+r()),0,z-6.1,1,1,side*.29);
            else if(j%2===0 || j===1)crystals(side*(12.9+r()),0,z-5.6,.9,.72+r()*.48,side*.7);
            if(j%2===0)cliff(side*(28.4+r()*3.31),0,z,1.09+r()*.36,.51+r()*(i===0?.65:1.36),-side*1.55);
            if(j%2===1)mountain(side*(45+r()*8.4),0,z,2.33+r()*.61,.87+r()*(i===0?.88:1.81),r()*tau);
          }else{
            if(j%3===0){
              vortex(x*1.22,.22+r(),z,.82+r()*.42,.72+r()*.6,r()*tau,2);
              cast(x*1.22,0,z,1.67,1);
            }else if(j%3===1){
              ruin(x,0,z,.98,.47+r()*.68,r());
              if(i===2)crystals(side*13.63,0,z-6,.93,.92+r()*.36,r()*.41);
            }
            if(j%2===1)shard(side*(15+r()*11),5+r()*9,z,1.04+r(),1+r()*.42,r()*1.5,1);
            if(i===2&&j%4===2)pillar(x,0,z,1,1.18,0);
          }
          if(j%4===2||i===3&&j%4===0){
            const h=.76+r()*.43;
            obsidian(side*(14.13+r()*4),10.72+r()*4,z,h,h,r()*.4,1);
          }
        }
      }
      for(const batch of assets){
        const {shape,items}=batch;
        batch.meshes=items.length?shape.bake(mats).map(([geo,mat])=>{
          const mesh=new T.InstancedMesh(geo,mat,items.length);
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          mesh.frustumCulled=false;
          if(mat===mats[shadow])mesh.renderOrder=1;
          group.add(mesh);
          return mesh;
        }):[];
        batch.shape=null;
      }
      road.add(group);
      return {group,assets};
    }
    function update(zone,distance,t){
      const i=zone-1;
      if(!current||current!==cache[i]){
        if(current)current.group.visible=false;
        current=cache[i]||(cache[i]=build(i));
        current.group.visible=true;
      }
      for(const batch of current.assets){
        const {items,meshes}=batch;
        let n=0;
        for(const obj of items){
          const {x,y,z,width,height,yaw,motion,seed}=obj;
          const phase=seed+t*.73;
          const dz=motion===3?z:16-((16-z-distance)%cycle+cycle)%cycle;
          if(dz>10&&Math.abs(x)<20)continue;
          dummy.position.set(x,y+(motion?sin(phase)*.71:0),dz);
          dummy.scale.set(width,height,width);
          dummy.rotation.set(motion===1?.087*sin(phase):0,yaw+(motion===1?t*.13:motion===2?t*.26:0),
            motion===3?t*.045:motion===1?.089*cos(phase):0);
          dummy.updateMatrix();
          for(const mesh of meshes)mesh.setMatrixAt(n,dummy.matrix);
          n++;
        }
        for(const mesh of meshes){
          mesh.count=n; mesh.instanceMatrix.needsUpdate=true;
        }
      }
    }
    function obstacle(zone){
      const i=zone-1;
      if(!danger[i]){
        const root=new T.Group();
        root.name='Hazard pylon';
        for(const [geo,mat] of hazard(i).bake(mats))root.add(new T.Mesh(geo,mat));
        danger[i]=root;
      }
      return danger[i].clone();
    }
    return {update,obstacle};
  };
})();
