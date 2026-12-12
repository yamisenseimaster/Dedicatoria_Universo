import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei/core/Texture.js';
import Clouds from './Clouds';

const vertex = `
  uniform int kind;
  varying vec3 direction; varying vec2 vUv;
  varying vec3 normalView;
  void main(){
    vUv=uv; direction=position;
    normalView=normalMatrix*normal;
    vec4 center=modelViewMatrix[3];
    vec4 view=modelViewMatrix*vec4(position,1.);
    if(kind>=3) view.xy+=center.xy*(view.z-center.z)/min(-.1,center.z);
    gl_Position=projectionMatrix*view;
  }`;

const surface = `
  varying vec3 direction; varying vec2 vUv;
  varying vec3 normalView;
  uniform sampler2D atlas;
  uniform float aspect;
  uniform int kind;
  uniform float t;
  void main(){
    vec2 p=vUv-.5;
    if(kind==0){
            vec3 ray=normalize(direction);
      // Blend three projections by direction to keep the poles and horizon continuous.
      vec3 weights=pow(abs(ray),vec3(5.));
      weights/=dot(weights,vec3(1.));
      vec2 drift=vec2(.018*sin(t*.038),.017*cos(t*.05));
      vec2 uv=.5+ray.xy*vec2(.58,.81)+drift;
      vec3 dust=texture2D(atlas,clamp(uv,.001,.999)).rgb*weights.z;
      dust+=texture2D(atlas,.5+ray.zy*.56-drift).rgb*weights.x;
      dust+=texture2D(atlas,.5+ray.xz*.56+drift).rgb*weights.y;
      vec2 wisps=.5+vec2(ray.y*.45,ray.x*.39+ray.z*.17);
      dust+=texture2D(atlas,wisps+drift).rgb*.38;
      float haze=exp(-abs(ray.y+.285)*14.);
      float distanceMoon=length(ray-normalize(vec3(0.,.115,-1.)));
      float halo=exp(-max(0.,distanceMoon-.14)*14.)*.7+.38*exp(-distanceMoon*4.);
      vec3 atmosphere=dust*.87+vec3(.018,.012,.05)+haze*vec3(.24,.085,.235);
      atmosphere+=halo*vec3(.57,.135,.22);
      gl_FragColor=vec4(atmosphere,1.);
    } else if(kind==1){
      vec2 coord=vec2(.758,.767)+p*.49;
      vec3 spiral=texture2D(atlas,coord).rgb;
      float r=length(p);
      float glow=exp(-r*12.);
      gl_FragColor=vec4(spiral*.85+glow*vec3(.7,.23,.12),1.-smoothstep(.36,.49,r));
    } else {
      vec3 n=normalize(normalView);
      float soil=texture2D(atlas,vec2(.505,.005)+.49*vec2(abs(2.*vUv.x-1.),vUv.y)).r;
      float rim=pow(1.-max(0.,n.z),2.);
      float light=max(0.,dot(n,normalize(vec3(kind==3?1.:-1.,-.35,.12))));
      vec3 color=vec3(.025,.02,.105)+soil*vec3(.12,.08,.26);
      color+=pow(light,1.6)*vec3(1.05,.42,1.13)*soil+rim*vec3(.48,.26,.7);
      if(kind==4) color+=vec3(.31,.096,.14)*light*(.65+.35*sin(n.y*27.+n.x*6.+soil*1.4));
            if(kind==5){
        float terrain=texture2D(atlas,vUv).r;
        float relief=smoothstep(.12,.73,terrain);
        float shade=.76+.24*dot(n,normalize(vec3(-.25,.65,.8)));
        color=mix(vec3(.76,.15,.34),vec3(1.28,.85,.89),relief)*shade;
        color+=rim*vec3(.42,.22,.3);
      }
      gl_FragColor=vec4(color,1.);
    }
  }`;

function Body({ atlas, kind, x, y, distance, size, speed, phase=0 }) {
  const mesh=useRef();
  const uniforms=useMemo(()=>({atlas:{value:atlas},aspect:{value:1},kind:{value:kind},t:{value:0}}),[atlas,kind]);
  useFrame(({camera,clock})=>{
    const object=mesh.current;
    const t=clock.elapsedTime;
    const height=distance*1.1547;
    const width=height*camera.aspect;
    const unit=Math.min(height,width*1.32);
    object.position.set(x*width,y*height,-distance);
    object.material.uniforms.t.value=t;
    object.material.uniforms.aspect.value=camera.aspect;
    if(kind===0) {
      object.position.set(0,0,0); object.scale.setScalar(32);
    } else if(kind===1) {
      object.scale.setScalar(size);
      object.rotation.z=t*speed;
    } else {
      object.scale.setScalar(unit*size);
      object.rotation.y=t*speed+phase;
      object.position.y+=Math.sin(t*.22+phase)*height*.006;
      
    }
  });
  return <mesh ref={mesh} renderOrder={kind===1?2:0}>
    {kind===0 || kind>=3 ? <sphereGeometry args={[1,72,48]}/> : <planeGeometry/>}
    <shaderMaterial side={kind===0 ? THREE.BackSide : THREE.FrontSide} vertexShader={vertex} fragmentShader={surface} uniforms={uniforms}
      transparent={kind===1} depthWrite={kind!==1}
      blending={kind===1?THREE.AdditiveBlending:THREE.NormalBlending}/>
  </mesh>;
}

function Stars() {
  const points=useRef();
  const data=useMemo(()=>{
    const coords=[], seeds=[];
    for(let i=0;i<17000;i++){
      const depth=10.5+Math.random()*2.3;
            const y = Math.random()*1.42-.42;
      const angle = Math.random()*Math.PI*2;
      const radius = Math.sqrt(1-y*y);
      coords.push(Math.cos(angle)*radius*depth,y*depth,Math.sin(angle)*radius*depth);
      seeds.push(Math.random()*20);
    }
    return {positions:new Float32Array(coords),seeds:new Float32Array(seeds)};
  },[]);
  useFrame(({clock})=>{points.current.material.uniforms.t.value=clock.elapsedTime;});
  return <points ref={points} renderOrder={1}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[data.positions,3]}/>
      <bufferAttribute attach="attributes-seed" args={[data.seeds,1]}/>
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending}
      uniforms={{t:{value:0}}} vertexShader={`
        attribute float seed; uniform float t; varying float light;
        void main(){
          light=.5+.5*sin(seed*8.+t*(.65+fract(seed)*1.9));
          gl_PointSize=1.5+pow(fract(seed),9.)*light*9.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`} fragmentShader={`
        varying float light;
        void main(){
          vec2 d=abs(gl_PointCoord-.5);
          float flare=exp(-length(d)*10.)+exp(-min(d.x,d.y)*46.)*(1.-smoothstep(.0,.5,length(d)));
          gl_FragColor=vec4(.85,.76,1.,flare*light);
        }`}/>
  </points>;
}

function MeteorShower() {
  const material = useRef();
  const samples = useMemo(() => {
    const vertices = [];
    for (let stream = 0; stream < 7; stream++) {
      for (let point = 0; point < 220; point++) {
        vertices.push(stream, point / 219, 0);
      }
    }
    return new Float32Array(vertices);
  }, []);
  useFrame(({clock, camera, gl}) => {
    const u = material.current.uniforms;
    u.time.value = clock.elapsedTime;
    u.aspect.value = camera.aspect;
    u.pixelRatio.value = gl.getPixelRatio();
  });
  return <points frustumCulled={false} renderOrder={3}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[samples,3]}/>
    </bufferGeometry>
    <shaderMaterial ref={material} transparent blending={THREE.AdditiveBlending} depthWrite={false}
      uniforms={{time:{value:0},aspect:{value:1},pixelRatio:{value:1}}}
      vertexShader={`
        uniform float time,aspect,pixelRatio;
        varying float brightness, head;
        float hash(float x){return fract(sin(x*71.47+3.9)*4375.54);}
        void main(){
          float stream=position.x;
          float age=position.y;
          float clockTime=time+stream*.86+.45;
          float seed=stream+floor(clockTime/6.02)*11.;
          float duration=1.15+.68*hash(seed+4.);
          // Each particle stays on the trajectory at its own earlier emission time.
          float phase=(mod(clockTime,6.02)-age*.91)/duration;
          float u=clamp(phase,0.,1.);
          float depth=5.3+hash(seed+2.)*1.4-u*1.15;
          vec2 start=vec2(-.26+.91*hash(seed),.26+.24*hash(seed+17.));
          vec2 screen=start-vec2(.24+.19*hash(seed+8.),.24+.12*hash(seed+5.))*(u+.18*u*u);
          screen.y-=u*u*.035;
          vec3 p=vec3(screen*vec2(aspect,1.)*1.1547*depth,-depth);
          head=1.-step(.001,age);
          brightness=smoothstep(0.,.14,phase)*(1.-smoothstep(.72,1.,phase));
          brightness*=mix(.48*pow(1.-age,1.8),1.,head);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          gl_PointSize=pixelRatio*mix(4.+age*4.,19.,head);
        }`}
      fragmentShader={`
        varying float brightness,head;
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          float light=exp(-r*r*10.)+.22*exp(-r*r*3.);
          vec3 color=mix(vec3(.58,.61,1.),vec3(1.,.87,.76),head);
          gl_FragColor=vec4(color,light*brightness);
        }`}/>
  </points>;
}

const galaxies = [
  [-.32,.235,2.65,.42], [.245,.32,1.72,-.48],
  [.33,-.045,2.12,.34], [-.235,-.092,1.3,-.25],
];

export function Sky() {
  const [atlas,nebula,moon]=useTexture(['/imagenes/cosmos.png','/imagenes/nebula.webp','/imagenes/luna.jpg']);
  const aspect=useThree(s=>s.size.width/s.size.height);
  return <>
    <Body atlas={nebula} kind={0} x={0} y={0} distance={14}/>
    <Stars/>
    {galaxies.map(([x,y,size,angle],index)=>(
      <group key={x} position={[x*aspect*14.43,y*14.43,-12.5]} rotation={[1.07,0,angle]} rotation-order="ZXY">
        <Body atlas={atlas} kind={1} x={0} y={0} distance={0}
          size={size*Math.min(1.2,aspect*1.32)} speed={.027+index*.006}/>
      </group>
    ))}
    <Body atlas={atlas} kind={3} distance={8} x={-.16} y={.375} size={.026} speed={.045}/>
    <Body atlas={atlas} kind={4} distance={8.6} x={.434} y={.314} size={.054} speed={-.059}/>
    <Body atlas={moon} kind={5} distance={9.3} x={0} y={.1} size={.171} speed={.015}/>
    {[1.38,2.21,3.14,4.12,4.95].map((yaw,i)=>(
      <group key={yaw} rotation-y={yaw}>
        <group position={[0,2.5+Math.sin(i*4)*3,-13]} rotation={[1,0,.7-i*.34]} rotation-order="ZXY">
          <Body atlas={atlas} kind={1} x={0} y={0} distance={0} size={2+i*.52} speed={.03}/>
        </group>
      </group>
    ))}
    <Clouds/>
    <MeteorShower/>
  </>;
}
