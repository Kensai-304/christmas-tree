// 移植自 yanami-sec/christmas-snow-globe（原作者 yanami-sec）

  const vertexShader=`
    attribute vec3 aTint;
    attribute float aSize;
    attribute float aAlpha;
    attribute vec2 aLeg;
    uniform float uScale;
    uniform float uBodyScale;
    uniform float uLift;
    uniform vec4 uLegOffsets[4];
    uniform float uTime;
    uniform float uOpacity;
    varying vec3 vTint;
    varying float vAlpha;
    void main(){
      vec3 modelPoint=position;
      if(aLeg.y>=0.){
        vec4 offsets=aLeg.y<.5?uLegOffsets[0]:aLeg.y<1.5?uLegOffsets[1]:
          aLeg.y<2.5?uLegOffsets[2]:uLegOffsets[3];
        float portion=aLeg.x*2.;
        modelPoint.xy+=portion<1.?offsets.xy*portion:mix(offsets.xy,offsets.zw,portion-1.);
      }
      modelPoint.y+=uLift;
      vec4 world=modelMatrix*vec4(modelPoint,1.);
      vec4 view=viewMatrix*world;
      vec4 trunk=viewMatrix*vec4(0.,world.y,0.,1.);
      float front=smoothstep(-.57,.41,view.z-trunk.z);
      float glint=.85+.15*sin(uTime*2.3+dot(position,vec3(103.,47.,83.)));
      float depth=clamp(11./max(1.,-view.z),.56,1.65);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(aSize*uScale*uBodyScale*depth,1.,22.);
      vAlpha=aAlpha*uOpacity*mix(.25,1.,front)*glint;
      vTint=aTint;
    }
  `;
  const fragmentShader=`
    varying vec3 vTint;
    varying float vAlpha;
    void main(){
      float r=length(gl_PointCoord*2.-1.);
      float core=1.-smoothstep(.09,.58,r);
      float bloom=pow(max(0.,1.-r),2.);
      float alpha=vAlpha*(core*.82+bloom*.30);
      if(alpha<.014)discard;
      gl_FragColor=vec4(mix(vTint,vec3(1.,.97,.90),core*.20),alpha);
    }
  `;

  const snowVertex=`
    attribute vec3 aTint;
    attribute float aSize;
    attribute float aAlpha;
    attribute float aSpark;
    attribute float aKind;
    uniform float uScale;
    varying vec3 vTint;
    varying float vAlpha;
    varying float vSpark;
    varying float vKind;
    void main(){
      vec4 cameraPoint=modelViewMatrix*vec4(position,1.);
      vec4 trunk=viewMatrix*vec4(0.,position.y,0.,1.);
      float front=smoothstep(-.57,.41,cameraPoint.z-trunk.z);
      float depth=clamp(11./max(1.,-cameraPoint.z),.56,1.65);
      float vivid=step(.5,aKind);
      float parcel=step(3.5,aKind);
      float gold=step(2.5,aKind)-parcel;
      gl_Position=projectionMatrix*cameraPoint;
      gl_PointSize=clamp(aSize*uScale*depth*(1.+.16*vivid+.09*gold+.09*parcel),1.,18.+21.*vivid+5.*gold);
      vTint=aTint;
      vAlpha=aAlpha*mix(.35+.17*vivid+.07*gold+.24*parcel,1.,front);
      vSpark=aSpark;
      vKind=aKind;
    }
  `;
  const snowFragment=`
    varying vec3 vTint;
    varying float vAlpha;
    varying float vSpark;
    varying float vKind;
    void main(){
      vec2 p=abs(gl_PointCoord*2.-1.);
      float r=length(p);
      float lively=step(.5,vKind);
      float parcel=step(3.5,vKind);
      float gold=step(2.5,vKind)-parcel;
      float track=step(1.5,vKind)*(1.-gold-parcel);
      float soft=pow(max(0.,1.-r),2.-lively*.52-gold*.16)*(.49+track*.17+gold*.14-.23*parcel);
      float core=(1.-smoothstep(.06,.57+.06*lively-.12*parcel,r))*(.62+.21*lively+.13*parcel);
      float rays=max(exp(-p.x*19.-p.y*2.65),exp(-p.y*19.-p.x*2.65));
      float gleam=vSpark*rays*(1.-smoothstep(.60,.99,r));
      float falling=gold*exp(-p.x*18.-p.y*2.)*(1.-smoothstep(.48,.99,r))*.54;
      float alpha=vAlpha*max(min(1.,soft+core),max(gleam,falling));
      if(alpha<.012)discard;
      vec3 shine=mix(vec3(.96,.99,1.),vec3(1.,.87,.59),gold);
      gl_FragColor=vec4(mix(vTint,shine,core*(.36+.21*lively-.45*parcel)),alpha);
    }
  `;

  function webglSnow(T,group,pointScale){
    const capacity=1792;
    const geometry=new T.BufferGeometry();
    const dynamic=(name,width)=>{
      const attribute=new T.BufferAttribute(new Float32Array(capacity*width),width);
      attribute.setUsage(T.DynamicDrawUsage);
      geometry.setAttribute(name,attribute);
      return attribute;
    };
    const position=dynamic('position',3),tint=dynamic('aTint',3);
    const size=dynamic('aSize',1),alpha=dynamic('aAlpha',1),spark=dynamic('aSpark',1),kind=dynamic('aKind',1);
    const attributes=[position,tint,size,alpha,spark,kind];
    const material=new T.ShaderMaterial({
      uniforms:{uScale:pointScale},vertexShader:snowVertex,fragmentShader:snowFragment,
      transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending
    });
    const mesh=new T.Points(geometry,material);
    mesh.name='sleigh-snow';
    mesh.frustumCulled=false;
    mesh.visible=false;
    group.add(mesh);
    return snow=>{
      const count=Math.min(snow.length,capacity);
      mesh.visible=count>0;
      if(!count)return;
      for(let i=0;i<count;i++){
        const {x,y,z,color,size:diameter,alpha:opacity,spark:crystal,kind:style=0}=snow[i];
        position.setXYZ(i,x,y,z);
        tint.setXYZ(i,(color>>16&255)/255,(color>>8&255)/255,(color&255)/255);
        size.setX(i,diameter);
        alpha.setX(i,opacity);
        spark.setX(i,crystal?1:0);
        kind.setX(i,style);
      }
      geometry.setDrawRange(0,count);
      for(const attribute of attributes){
        attribute.updateRange.count=count*attribute.itemSize;
        attribute.needsUpdate=true;
      }
    };
  }

  function webgl(T,group,models,pointScale,modelSize){
    const drawSnow=webglSnow(T,group,pointScale);
    const objects={};
    for(const [role,points] of Object.entries(models)){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>[p.x,p.y,p.z]),3));
      geometry.setAttribute('aTint',new T.Float32BufferAttribute(points.flatMap(({color})=>[
        (color>>16&255)/255,(color>>8&255)/255,(color&255)/255
      ]),3));
      geometry.setAttribute('aSize',new T.Float32BufferAttribute(points.map(p=>p.size),1));
      geometry.setAttribute('aAlpha',new T.Float32BufferAttribute(points.map(p=>p.alpha),1));
      geometry.setAttribute('aLeg',new T.Float32BufferAttribute(points.flatMap(p=>[p.swing||0,p.leg??-1]),2));
      const uniforms={
        uScale:pointScale,uBodyScale:{value:1},uLift:{value:0},uTime:{value:0},uOpacity:{value:0},
        uLegOffsets:{value:Array.from({length:4},()=>new T.Vector4())}
      };
      const material=new T.ShaderMaterial({
        uniforms,vertexShader,fragmentShader,transparent:true,
        depthTest:false,depthWrite:false,blending:T.AdditiveBlending
      });
      const mesh=new T.Points(geometry,material);
      mesh.frustumCulled=false;
      mesh.visible=false;
      mesh.name=role;
      group.add(mesh);
      objects[role]=mesh;
    }
    return (team,time,snow)=>{
      drawSnow(snow);
      for(const member of team){
        const mesh=objects[member.part];
        mesh.visible=member.opacity>.008;
        if(!mesh.visible)continue;
        const scale=member.scale*modelSize;
        mesh.position.set(member.x,member.y,member.z);
        mesh.rotation.set(0,-member.heading,member.pitch,'YXZ');
        mesh.scale.setScalar(scale);
        const uniforms=mesh.material.uniforms;
        uniforms.uBodyScale.value=Math.max(.66,scale);
        uniforms.uOpacity.value=member.opacity;
        if(member.run){
          uniforms.uLift.value=member.run.lift;
          member.run.offsets.forEach((offsets,index)=>uniforms.uLegOffsets.value[index].fromArray(offsets));
        }
        uniforms.uTime.value=time;
      }
    };
  }

  function canvas(ctx,models,getTile,modelSize){
    const view={};
    const parts=Object.fromEntries(Object.entries(models).map(([role,points])=>[
      role,points.map(point=>({...point,tile:getTile(point.color)}))
    ]));
    return (team,time,project,unit,snow)=>{
      for(const flake of snow){
        project(flake.x,flake.y,flake.z,view);
        const t=Math.max(0,Math.min(1,(view.depth+.57)/.98));
        const gold=flake.kind===3;
        const ground=flake.kind===2;
        const parcel=flake.kind===4;
        const vivid=flake.kind>0;
        const shade=parcel?.76:gold?.59:vivid?.52:.35;
        ctx.globalAlpha=flake.alpha*(shade+(1-shade)*t*t*(3-2*t));
        const size=Math.max(1,flake.size*unit*(gold||parcel?1.77:ground?1.68:vivid?1.62:1.41)*view.scale);
        ctx.drawImage(getTile(flake.color,flake.spark?1:0,parcel),view.x-size/2,view.y-size/2,size,size);
      }
      for(const {part,x,y,z,heading,pitch,scale,opacity,run} of team){
        if(opacity<=.008)continue;
        const hSin=Math.sin(heading),hCos=Math.cos(heading);
        const pSin=Math.sin(pitch),pCos=Math.cos(pitch);
        const modelScale=scale*modelSize;
        const grainScale=Math.max(.66,modelScale);
        const lift=run?.lift??0;
        for(const point of parts[part]){
          let lx=point.x,ly=point.y+lift;
          if(run&&point.leg>=0){
            const [kx,ky,fx,fy]=run.offsets[point.leg];
            const portion=point.swing*2;
            lx+=portion<1?kx*portion:kx+(fx-kx)*(portion-1);
            ly+=portion<1?ky*portion:ky+(fy-ky)*(portion-1);
          }
          const along=(lx*pCos-ly*pSin)*modelScale;
          const across=point.z*modelScale;
          project(x+along*hCos-across*hSin,y+(lx*pSin+ly*pCos)*modelScale,
            z+along*hSin+across*hCos,view);
          const t=Math.max(0,Math.min(1,(view.depth+.57)/.98));
          const front=t*t*(3-2*t);
          const glint=.85+.15*Math.sin(time*2.3+point.x*103+point.y*47+point.z*83);
          ctx.globalAlpha=point.alpha*opacity*(.25+.75*front)*glint;
          const size=Math.max(1.15,point.size*unit*1.41*view.scale*grainScale);
          ctx.drawImage(point.tile,view.x-size/2,view.y-size/2,size,size);
        }
      }
    };
  }

  export const createSleighRenderer = webgl;
