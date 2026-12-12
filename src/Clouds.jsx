import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// Trilinear sampling gives the wind field continuity in all three dimensions.
function noiseVolume() {
  const side = 64;
  const data = new Uint8Array(side ** 3);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 256;
  const texture = new THREE.Data3DTexture(data, side, side, side);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const clouds = `
  uniform highp sampler3D volume;
  uniform float time, aspect;
  varying vec3 entry;
  float density(vec3 p) {
    float height = p.y + .305 * length(p.xz);
    float side = smoothstep(.14,.54,abs(p.x)/length(p.xz));
    float envelope = abs(height-.075)/(.26+.52*side);
    vec3 q = p*vec3(.029,.065,.035);
    q.x -= time*.0038;
    float base = texture(volume,q).r;
    float detail = texture(volume,q*2.24+vec3(.07,time*.004,0.)).r;
    float wisps = texture(volume,q*5.15-time*.002).r;
    float billow = 1.08*base+.52*detail+.24*wisps;
    return max(0.,billow-.69-.56*envelope);
  }
  void main() {
    vec3 ray=normalize(entry-cameraPosition);
    float stepSize=.12/max(.25,length(ray.xz));
    float jitter=.5;
    vec3 p=entry+ray*stepSize*jitter;
    vec4 result=vec4(0.);
    for(int i=0;i<30;i++){
      float d=density(p);
      if(d>.002){
        vec3 lightDir=normalize(vec3(-p.x,.68,-.8));
        float sunlight=clamp(.48+2.7*(d-density(p+lightDir*.18)),0.,1.);
        float nearMoon=exp(-abs(p.x/(length(p.xz)*aspect))*3.);
        vec3 shadow=vec3(.08,.05,.21);
        vec3 lit=mix(vec3(.56,.31,.69),vec3(1.,.44,.61),nearMoon);
        vec3 color=mix(shadow,lit,sunlight*sunlight);
        float alpha=1.-exp(-d*stepSize*4.3);
        result+=vec4(color,1.)*alpha*(1.-result.a);
      }
      if(result.a>.98) break;
      p+=ray*stepSize;
    }
    gl_FragColor=vec4(result.rgb/max(.001,result.a),result.a);
  }`;

export default function Clouds() {
  const mesh = useRef();
  const volume = useMemo(noiseVolume, []);
  useEffect(() => () => volume.dispose(), [volume]);
  useFrame(({clock,camera}) => {
    const layer = mesh.current;
    layer.visible = camera.position.z > -3;

    layer.material.uniforms.time.value = clock.elapsedTime;
    layer.material.uniforms.aspect.value = camera.aspect;
  });
  return <mesh ref={mesh} position={[0,-1.46,0]} renderOrder={4}>
    <cylinderGeometry args={[5,5,1.85,128,1,true]}/>
    <shaderMaterial side={THREE.BackSide} transparent depthWrite={false}
      uniforms={{volume:{value:volume},time:{value:0},aspect:{value:1}}}
      vertexShader={`
        varying vec3 entry;
        void main(){
          entry=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(entry,1.);
        }`}
      fragmentShader={clouds}/>
  </mesh>;
}
