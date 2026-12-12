import * as THREE from 'three';

// All layers share a tilted orbital plane. The bright stars drift through
// denser filaments at a rate that falls off with distance from the planet.
export function createSpiral(mobile, pixelRatio) {
  const group = new THREE.Group();
  group.rotation.order = 'ZXY';
  group.rotation.z = .225;
  const count = mobile ? 58000 : 105000;
  const positions = new Float32Array(count * 3);
  const stars = new Float32Array(count * 3);
  const noise = () => Math.random()+Math.random()+Math.random()-1.5;
  for (let i=0; i<count; i++) {
    const radius = 18 + Math.pow(Math.random(), .82)*229;
    const arm = (i%3)*Math.PI*2/3;
    const loose = Math.random() < .23;
    const angle = arm + 3.2*Math.log(radius/30) + noise()*(loose ? 3 : .35);
    const spread = 1.5 + radius*.076;
    const height = noise()*(loose ? 27 : spread*.76);
    positions.set([Math.cos(angle)*radius+noise()*spread, height, Math.sin(angle)*radius+noise()*spread], i*3);
    const luminous = Math.random();
    stars.set([Math.random()*6.28, Math.pow(luminous, 42), Math.random()], i*3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setAttribute('star',new THREE.BufferAttribute(stars,3));
  const time = {value:0};
  const material = new THREE.ShaderMaterial({
    uniforms:{time, pixelRatio:{value:pixelRatio}},
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec3 star;
      uniform float time, pixelRatio;
      varying vec3 tint;
      varying float flare;
      void main(){
        float r=length(position.xz);
        float a=time*.065/(1.+r*.018);
        vec3 p=position;
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz;
        p.y+=1.4*sin(r*.077-time*.37);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        float twinkle=.72+.28*sin(star.x+time*(.65+star.z));
        float perspective=clamp(295./max(1.,-mv.z),.45,3.);
        flare=pow(star.y,5.)*twinkle;
        gl_PointSize=pixelRatio*clamp((1.92+star.y*1.8+flare*8.)*perspective,1.,38.);
        vec3 pink=mix(vec3(1.,.003,.12),vec3(1.,.027,.41),star.z);
        tint=mix(pink,vec3(1.,.44,.53),.15*exp(-r*.018)+.28*flare);
        tint*=twinkle*(.48+star.y*.74+flare*1.65)*(1.-smoothstep(152.,257.,r));
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float flare;
      void main(){
        vec2 p=abs(gl_PointCoord*2.-1.);
        float d=dot(p,p);
        float glow=exp(-d*6.)*.42+exp(-d*22.);
        float rays=exp(-min(p.x,p.y)*32.)*(1.-smoothstep(0.,1.,length(p)));
        gl_FragColor=vec4(tint,glow+flare*rays*.55);
      }`
  });
  group.add(new THREE.Points(geometry,material));
  const planet = new THREE.Mesh(new THREE.SphereGeometry(10,64,48),new THREE.ShaderMaterial({
    vertexShader:`
      varying vec3 n;
      void main(){
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      void main(){
        vec3 v=normalize(n);
        float edge=pow(1.-max(v.z,0.),2.);
        vec3 color=vec3(.024,.001,.015)+vec3(.3,.009,.066)*pow(abs(v.y),3.);
        color+=vec3(1.6,.09,.43)*edge;
        gl_FragColor=vec4(color,1.);
      }`
  }));
  group.add(planet);
  const ring = new THREE.Mesh(new THREE.RingGeometry(11,91,256),new THREE.ShaderMaterial({
    side:THREE.DoubleSide, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 pos;
      void main(){
        pos=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 pos;
      void main(){
        float r=length(pos);
        float d=abs(r-44.);
        float light=exp(-d*.18)*.49+exp(-d*2.)*6.;
        float haze=exp(-abs(r-29.)*.06)*.29;
        gl_FragColor=vec4(vec3(1.,.025,.21)*(light+haze)+vec3(1.,.39,.56)*exp(-d*1.9)*3.,1.);
      }`
  }));
  ring.rotation.x=Math.PI/2;
  group.add(ring);
  return {group,time};
}
