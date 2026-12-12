import { Component, Suspense,  useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei/core/Texture.js';
import { Sky } from './Sky';
import { useFBO } from '@react-three/drei/core/Fbo.js';
import * as THREE from 'three';

class SkyFallback extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const waterVertex = `
  uniform float t;
  varying vec3 world;
  varying vec4 clip;
  varying float crest;
  vec3 swell(vec2 p,vec2 direction,float wavelength,float steepness){
    float k=6.283185/wavelength;
    vec2 d=normalize(direction);
    float phase=k*dot(d,p)-sqrt(9.81*k)*t*.49;
    float a=steepness/k;
    return a*vec3(d.x*cos(phase),sin(phase),d.y*cos(phase));
  }
  void main(){
    vec3 p=(modelMatrix*vec4(position,1.)).xyz;
    vec3 wave=swell(p.xz,vec2(.23,1.),2.35,.17)
             +swell(p.xz,vec2(-.47,1.),1.47,.14)
             +swell(p.xz,vec2(.65,1.),.84,.12)
             +swell(p.xz,vec2(-.18,1.),.44,.095)
             +swell(p.xz,vec2(-.8,1.),.33,.08);
    
    crest=wave.y;
    world=p+wave*(1.-smoothstep(5.,10.,abs(position.y)));
    clip=projectionMatrix*viewMatrix*vec4(world,1.);
    gl_Position=clip;
  }`;

const waterFragment = `
  varying vec3 world;
  varying vec4 clip;
  varying float crest;
  uniform float t;
  uniform sampler2D reflection, ripples;
  uniform float horizon, moonX, moonStrength;
  void main(){
    vec2 uv=clip.xy/clip.w*.5+.5;
    vec2 a=texture2D(ripples,world.xz*.28+vec2(.022,-.035)*t).xz-.5;
    vec2 b=texture2D(ripples,world.zx*.59+vec2(-.044,.018)*t).zx-.5;
    vec3 n=normalize(cross(dFdx(world),dFdy(world)));
    vec2 slope=n.xz+(a+b*.45)*.39;
    float depth=max(0.,horizon-uv.y);
    vec2 mirror=vec2(uv.x,2.*horizon-uv.y)+slope*vec2(.24,.59)*smoothstep(0.,.048,depth);
    vec3 sky=texture2D(reflection,clamp(mirror,vec2(.003,clamp(horizon,0.,.99)),vec2(.997))).rgb;
    float shine=exp(-abs(mirror.x-moonX)*17.);
    float glitter=pow(max(0.,1.-abs(slope.y+.04)),12.);
    float path=exp(-abs(uv.x-moonX+slope.x*.22)/( .028+depth*.23));
    vec3 sea=mix(vec3(.032,.052,.155),sky,(.39+.12*n.y)*(1.-smoothstep(.48,.98,horizon)));
    sea+=moonStrength*vec3(1.,.38,.52)*(shine*.32+path)*(.14+glitter*1.42);
    sea+=vec3(.095,.125,.24)*smoothstep(.065,.14,crest);
    gl_FragColor=vec4(sea,1.);
  }`;

function Voyage({ flying, view, moonButton }) {
  const [ripples, nebula]=useTexture(['/imagenes/waternormals.jpg','/imagenes/nebula.webp']);
  ripples.wrapS=ripples.wrapT=THREE.RepeatWrapping;
  const mirror=useFBO(640,384);
  const water = useRef();
  const skyGroup = useRef();
  const veil = useRef();
  const trails = useRef();
  const elapsed = useRef(0);
  const uniforms = useMemo(() => ({
    horizon:{value:.24},moonX:{value:.5},moonStrength:{value:1},t:{value:0}, reflection:{value:mirror.texture}, ripples:{value:ripples}
  }), [mirror,ripples]);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const stars = useMemo(() => {
    const data = new Float32Array(1500 * 6);
    const colors = new Float32Array(data.length);
    for (let i=0; i<data.length; i+=6) {
      const angle = Math.random()*Math.PI*2;
      const radius = .22 + Math.random()*6;
      const x = Math.cos(angle)*radius, y = Math.sin(angle)*radius;
      const z = -Math.random()*19;
      data.set([x,y,z,x,y,z], i);
      const light = .15 + Math.random()*.85;
      colors.set([light*.85,light*.8,light,.015,.01,.065],i);
    }
    return {data,colors};
  }, []);
  useFrame(({ camera, clock, gl, scene }, dt) => {
    const look = view.current;
    const ease = 1-Math.exp(-dt*14);
    const turn = THREE.MathUtils.euclideanModulo(look.targetYaw-look.yaw+Math.PI,2*Math.PI)-Math.PI;
    look.yaw += turn*ease;
    look.pitch += (look.targetPitch-look.pitch)*ease;
    camera.rotation.set(look.pitch,look.yaw,0,'YXZ');
    camera.updateMatrixWorld();
    projected.set(0,1.074,-9.3).project(camera);
    const button=moonButton.current;
    if(button && !flying){
      button.style.left=(50+projected.x*50)+'%';
      button.style.top=(50-projected.y*50)+'%';
      button.hidden=projected.z>1 || projected.z<0 || Math.abs(projected.x)>1.4 || Math.abs(projected.y)>1.4;
    }
    // Orient the distant edge along the horizon. Wave phases remain in world space.
    water.current.parent.rotation.y=look.yaw;
    const sea=water.current.material.uniforms;
    sea.horizon.value=.5-Math.tan(.29146+THREE.MathUtils.clamp(look.pitch,-1.4,1.1))/1.1547;
    sea.moonX.value=.5+.5*projected.x;
    sea.moonStrength.value=Math.max(0,Math.cos(look.yaw));
    const time = clock.elapsedTime;
    water.current.material.uniforms.t.value=time;



    if (flying) elapsed.current += dt;
    const seconds=elapsed.current;
    const lift=THREE.MathUtils.smoothstep(seconds,0,1.9);
    const speed=THREE.MathUtils.smoothstep(seconds,.5,2.25);
    camera.position.set(0,1.2*lift,-9.65*THREE.MathUtils.smoothstep(seconds,0,3.25));
    skyGroup.current.visible=seconds<3.15;
    veil.current.uniforms.travel.value=seconds;
    water.current.visible=false;
    if(seconds<1.65 && look.pitch<.3){
      // Capture the moving sky before drawing the waves, avoiding reflection feedback.
      const target=gl.getRenderTarget();
      gl.setRenderTarget(mirror);
      gl.render(scene,camera);
      gl.setRenderTarget(target);
      water.current.visible=true;
    }
    const positions=trails.current.geometry.attributes.position;
    for(let i=0;i<stars.data.length;i+=6){
      let z=stars.data[i+2]+Math.min(dt,.08)*(.04+speed*19);
      if(z>camera.position.z) z-=19;
      stars.data[i+2]=z;
      stars.data[i+5]=z-.012-speed*(.45+(i%17)*.075);
    }
    positions.needsUpdate=true;
    trails.current.position.y=camera.position.y;
    trails.current.material.opacity=speed*.68*(1.-THREE.MathUtils.smoothstep(seconds,3.7,5.1));
  });
  return <>
    <group ref={skyGroup}>
      <Sky/>
    </group>
    <group>
    <mesh ref={water} position={[0,-3.0,0]} rotation={[-Math.PI/2,0,0]} renderOrder={5}>
      <planeGeometry args={[36,20,384,260]}/>
      <shaderMaterial uniforms={uniforms} vertexShader={waterVertex} fragmentShader={waterFragment} transparent/>
    </mesh>
    </group>
    <mesh renderOrder={6} frustumCulled={false}>
      <planeGeometry args={[2,2]}/>
      <shaderMaterial ref={veil} transparent uniforms={{travel:{value:0}, nebula:{value:nebula}}} depthTest={false} depthWrite={false}
        vertexShader={`varying vec2 coords; void main(){ coords=uv; gl_Position=vec4(position.xy,0.,1.); }`}
        fragmentShader={`varying vec2 coords;
        uniform float travel;
        uniform sampler2D nebula;
        void main(){
          if(travel<1.6) discard;
          vec2 p=coords-.5;
          float angle=atan(p.y,p.x)*.159155+.5;
          float r=length(p);
          float phase=.5+.5*sin(2.4*travel+1.75/(r+.17));
          vec2 uv=vec2(.5+.47*cos(angle*6.283),.5+.45*sin(angle*6.283));
          vec3 mist=texture2D(nebula,uv*(1.-phase*.36)+phase*.18).rgb;
          vec3 light=vec3(.65,.17,.4)*exp(-r*7.);
          gl_FragColor=vec4(mist*.6+light+vec3(.035,.012,.08),smoothstep(1.6,3.,travel));
        }`}/>
    </mesh>
    <lineSegments ref={trails} frustumCulled={false} renderOrder={7}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[stars.data,3]}/>
        <bufferAttribute attach="attributes-color" args={[stars.colors,3]}/>
      </bufferGeometry>
      <lineBasicMaterial transparent vertexColors blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false}/>
    </lineSegments>
  </>;
}

export default function Ocean({ flying, view, moonButton }) {
  return <SkyFallback>
    <Canvas camera={{position:[0,0,0], fov:60, near:.05, far:50}} dpr={[1,1.5]} gl={{antialias:false,alpha:false}} fallback={null}>
      <color attach="background" args={["#070418"]}/>
      <Suspense fallback={null}>
        <Voyage flying={flying} view={view} moonButton={moonButton}/>
      </Suspense>
    </Canvas>
  </SkyFallback>;
}
