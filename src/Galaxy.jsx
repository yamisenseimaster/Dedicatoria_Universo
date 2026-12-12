import { createSpiral } from './Spiral';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { flowerUrls, phrases } from './content';

function canvasTexture(draw, width = 512, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function glowTexture() {
  return canvasTexture((ctx, size) => {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(.08, 'rgba(255,255,255,.6)');
    g.addColorStop(.3, 'rgba(255,255,255,.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  });
}

function nebulaTexture() {
  // Soft irregular clouds share one texture; their layers move independently.
  return canvasTexture((ctx, size) => {
    for (let i = 0; i < 95; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * size * .29;
      const x = size / 2 + Math.cos(angle) * radius;
      const y = size / 2 + Math.sin(angle) * radius * .65;
      const spread = size * (.06 + Math.random() * .17);
      const g = ctx.createRadialGradient(x, y, 0, x, y, spread);
      g.addColorStop(0, 'rgba(255,255,255,.065)');
      g.addColorStop(.4, 'rgba(255,255,255,.028)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - spread, y - spread, spread * 2, spread * 2);
    }
  });
}

export default function Galaxy({ active, paused, resetKey, onError, onReady }) {
  const mount = useRef(null);
  const state = useRef({ paused, active }); state.current = { paused, active };
  const controlsRef = useRef(null);
  useEffect(() => { controlsRef.current?.reset(); }, [resetKey]);

  useEffect(() => {
    const host = mount.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' }); }
    catch { onError('Tu navegador no pudo iniciar la vista 3D. Prueba activar la aceleración gráfica.'); onReady(); return; }
    let needsRender = true;
    const mobile = host.clientWidth < 700;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.8));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080511, .00055);
    const camera = new THREE.PerspectiveCamera(62, 1, .1, 2200);
    camera.position.set(0, 88, mobile ? 335 : 265);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = .045;
    controls.enablePan = false; controls.minDistance = 155; controls.maxDistance = 520;
    controls.autoRotateSpeed = .18; controls.maxPolarAngle = Math.PI * .83;
    controls.minPolarAngle = Math.PI * .15;
    controls.saveState(); controlsRef.current = controls;
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .43, .38, .85);
    composer.addPass(bloom); composer.addPass(new OutputPass());
    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setSize(w, h); composer.setSize(w, h);
      needsRender = true;
    };
    const observer = new ResizeObserver(resize); observer.observe(host); resize();
    const textures = new Set();
    const glowMap = glowTexture(); textures.add(glowMap);
    const addGlow = (color, scale, position, opacity) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      sprite.scale.set(scale, scale, 1); sprite.position.copy(position); scene.add(sprite); return sprite;
    };
    addGlow(0x763ad0, 1050, new THREE.Vector3(-320, 65, -400), .4);
    addGlow(0xb93659, 950, new THREE.Vector3(340, -140, -410), .28);
    addGlow(0x254ba7, 1100, new THREE.Vector3(40, 320, -570), .3);
    const centralGlow = addGlow(0xff4f68, 290, new THREE.Vector3(), .72);
    const cloudMap = nebulaTexture(); textures.add(cloudMap);
    const cloudColors = [0x8e4a8c, 0xd35674, 0x6d4b92, 0xb83d63];
    const clouds = Array.from({ length: mobile ? 6 : 9 }, (_, i) => {
      const angle = i * 2.39996;
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudMap, color: cloudColors[i % 4], transparent: true, opacity: .28, blending: THREE.AdditiveBlending, depthWrite: false }));
      const size = 370 + (i % 3) * 100;
      cloud.position.set(Math.cos(angle) * 190, Math.sin(angle) * 95, -160 - (i % 3) * 90);
      cloud.scale.set(size, size * .72, 1);
      cloud.userData = { size, x: cloud.position.x, y: cloud.position.y, phase: angle };
      scene.add(cloud); return cloud;
    });

    // Thousands of independently twinkling stars, in a single draw call.
    const starCount = mobile ? 3500 : 6500;
    const starPositions = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const r = 500 + Math.random() * 900, a = Math.random() * Math.PI * 2, y = Math.random() * 2 - 1;
      starPositions.set([r * Math.sqrt(1 - y * y) * Math.cos(a), r * y, r * Math.sqrt(1 - y * y) * Math.sin(a)], i * 3);
      starSizes[i] = Math.random() > .97 ? 4 : 1 + Math.random() * 1.8;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const starsGeometry = new THREE.BufferGeometry();
    starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starsGeometry.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starsGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const starsMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
      vertexShader: `attribute float aSize; attribute float aPhase; varying float vLight; uniform float uTime; uniform float uPixelRatio;
        void main(){vLight=.58+.42*sin(uTime*.65+aPhase); vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*uPixelRatio;}`,
      fragmentShader: `varying float vLight; void main(){float d=length(gl_PointCoord-.5); float a=1.-smoothstep(.08,.5,d); gl_FragColor=vec4(vec3(1.,.88,.9)*vLight,a);}`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(starsGeometry, starsMaterial));

    const {group:galaxy, time:spiralTime} = createSpiral(mobile, renderer.getPixelRatio());
    scene.add(galaxy);

    const dustPositions = new Float32Array((mobile ? 240 : 480) * 3);
    for (let i = 0; i < dustPositions.length; i += 3) {
      const a = Math.random() * Math.PI * 2, r = 45 + Math.random() * 160;
      dustPositions.set([Math.cos(a) * r, (Math.random() - .5) * 65, Math.sin(a) * r], i);
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ map: glowMap, color: 0xff8b9d, size: 3.3, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
    galaxy.add(dust);
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, 8);
    heartShape.bezierCurveTo(-8, 22, -23, 13, -16, 1);
    heartShape.bezierCurveTo(-12, -6, -4, -13, 0, -18);
    heartShape.bezierCurveTo(4, -13, 12, -6, 16, 1);
    heartShape.bezierCurveTo(23, 13, 8, 22, 0, 8);
    const heartGeometry = new THREE.ExtrudeGeometry(heartShape, {
      depth: 8, bevelEnabled: true, bevelSegments: 5,
      steps: 1, bevelSize: 3.5, bevelThickness: 5, curveSegments: 24,
    });
    heartGeometry.center();
    heartGeometry.computeBoundingBox();
    const heartHeight = heartGeometry.boundingBox.max.y - heartGeometry.boundingBox.min.y;
    heartGeometry.scale(1 / heartHeight, 1 / heartHeight, 1 / heartHeight);
    const heartMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xec4269, metalness: .18, roughness: .24,
      clearcoat: 1, clearcoatRoughness: .16,
      emissive: 0x6b0c28, emissiveIntensity: .22,
    });

    scene.add(new THREE.HemisphereLight(0xffe3ed, 0x421128, 2));
    const heartKey = new THREE.DirectionalLight(0xffe8ef, 3.5);
    heartKey.position.set(-45, 65, 90); scene.add(heartKey);
    const heartRim = new THREE.DirectionalLight(0xff456a, 3);
    heartRim.position.set(50, 20, -60); scene.add(heartRim);
    const heartFill = new THREE.DirectionalLight(0xbda3ff, 1.2);
    heartFill.position.set(60, 5, 70); scene.add(heartFill);
    let disposed = false;
    const floating = [];
    const wordCount = mobile ? 12 : 20;
    const wordMaps = [];
    for (let i = 0; i < (mobile ? 10 : 16); i++) {
      const material = heartMaterial.clone();
      material.color.setHex([0xec4269, 0xf16c8d, 0xd92e56][i % 3]);
      material.transparent = true;
      const heart = new THREE.Mesh(heartGeometry, material);

      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff587d, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      scene.add(glow);
      heart.userData = {
        kind: 'heart', angle: i * 2.39996, radius: 80 + Math.random() * 160,
        height: (Math.random() - .5) * 165, phase: Math.random() * 6,
        speed: .018 + (i % 3) * .005, size: 8 + Math.random() * 8, glow, sequence: i,
      };
      scene.add(heart); floating.push(heart);
    }
    const loader = new THREE.TextureLoader();
    const imageAssets = [
      ...flowerUrls.map((url) => ({ url, kind: 'flower' })),
    ];
    const imageLoads = imageAssets.map(({ url, kind }) => new Promise((resolve) => {
      const map = loader.load(url, (loaded) => {
        if (disposed) { loaded.dispose(); resolve(); return; }
        loaded.colorSpace = THREE.SRGBColorSpace;
        renderer.initTexture(loaded);
        const aspect = loaded.image.width / loaded.image.height;
        for (let i = 0; i < (mobile ? 7 : 12); i++) {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: loaded, transparent: true, depthWrite: false, opacity: .94, toneMapped: false }));

          sprite.userData = {
            kind, angle: Math.random() * Math.PI * 2, radius: 80 + Math.random() * 160,
            height: (Math.random() - .5) * 165, phase: Math.random() * 6,
            speed: .013, size: 15 + Math.random() * 16, aspect,
          };
          scene.add(sprite); floating.push(sprite);
        }
        resolve();
      }, undefined, () => { if (!disposed) onError('No se pudo cargar una de las imágenes.'); resolve(); });
      textures.add(map);
    }));
    const addWords = async () => {
      if (disposed) return;

      for (let i = 0; i < phrases.length; i++) {
        // Upload the labels in batches while the opening scene is visible.
        if (i % 4 === 0) await new Promise((resolve) => requestAnimationFrame(resolve));
        if (disposed) return;
        const phrase = phrases[i];
        const map = canvasTexture((ctx, width, height) => {
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = "italic 48px Georgia, serif";
          ctx.fillStyle = '#ffe4e9'; ctx.shadowColor = '#e84b72'; ctx.shadowBlur = 12;
          ctx.fillText(phrase, width / 2, height / 2, width - 40);
        }, 1024, 128);
        textures.add(map); renderer.initTexture(map); wordMaps.push(map);
      }
      for (let i = 0; i < wordCount; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordMaps[i % wordMaps.length], transparent: true, depthWrite: false, opacity: .85, toneMapped: false }));

        const width = 64 + Math.random() * 14;
        sprite.scale.set(width, width / 8, 1);
        sprite.userData = {
          kind: 'word', angle: i * 2.39996, radius: 92 + (i % 6) * 26,
          height: ((i * 47) % 190) - 95, phase: i, speed: .01, slot: i,
        };
        scene.add(sprite); floating.push(sprite);
      }
    };
    const wordsLoaded = addWords();
    let shadersReady = false, warmedFrames = 0, readySignaled = false;
    Promise.all([...imageLoads, wordsLoaded]).then(async () => {
      if (disposed) return;
      await renderer.compileAsync(scene, camera);
      if (!disposed) shadersReady = true;
    }).catch(() => {
      if (!disposed) {
        onError('No se pudo preparar la galaxia. Recarga la página para reintentar.');
        onReady();
      }
    });

    const meteorCount = mobile ? 6 : 9;
    const meteors = Array.from({ length: meteorCount }, (_, i) => {
      const length = 28 + (i % 3) * 8;
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(-length, length * .35, 0)]);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: i % 3 === 0 ? 0xffd6df : 0xff8eaa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
      line.userData = { offset: i * 18 / meteorCount, startX: -230 + (i % 3) * 45, startY: 115 + (i % 4) * 35, depth: -190 - (i % 3) * 35, speed: 220 + (i % 4) * 35 };
      scene.add(line); return line;
    });
    const clock = new THREE.Clock(); let time = 0, frame;
    const render = () => {
      frame = requestAnimationFrame(render);
      const delta = Math.min(clock.getDelta(), .05);
      if (!shadersReady || (!state.current.active && readySignaled && !needsRender)) return;
      const paused = state.current.paused || !state.current.active;
      controls.enabled = state.current.active;
      if (!paused) time += delta;
      controls.autoRotate = !paused; controls.update(delta);
      starsMaterial.uniforms.uTime.value = time;
      spiralTime.value = time;
      galaxy.scale.setScalar(Math.min(1, .5 + camera.aspect*.48));
      galaxy.rotation.y = time * .018;
      galaxy.rotation.z = .225 + Math.sin(time * .09) * .025;
      centralGlow.material.opacity = .7 + Math.sin(time * .45) * .035;
      dust.rotation.y = -time * .022;
      dust.position.y = Math.sin(time * .28) * 2;
      dust.material.opacity = .46 + Math.sin(time * .6) * .07;
      clouds.forEach((cloud) => {
        const d = cloud.userData;
        const breath = 1 + Math.sin(time * .1 + d.phase) * .065;
        cloud.scale.set(d.size * breath, d.size * .72 * breath, 1);
        cloud.position.x = d.x + Math.sin(time * .045 + d.phase) * 16;
        cloud.position.y = d.y + Math.cos(time * .06 + d.phase) * 10;
        cloud.material.rotation = d.phase + Math.sin(time * .045 + d.phase) * .12;
        cloud.material.opacity = .26 + Math.sin(time * .12 + d.phase) * .035;
      });
      floating.forEach((sprite) => {
        const d = sprite.userData;
        const angle = d.angle + time * d.speed;
        sprite.position.set(Math.cos(angle) * d.radius, d.height + Math.sin(time * .35 + d.phase) * 4, Math.sin(angle) * d.radius);
        const distance = camera.position.distanceTo(sprite.position);
        const visibility = THREE.MathUtils.clamp((distance - 28) / 80, 0, 1);
        if (d.kind === 'heart') {
          sprite.rotation.set(-.15 + Math.sin(time * .3 + d.phase) * .12, time * .18 + d.phase, Math.sin(time * .25 + d.phase) * .12);
          const pulse = Math.pow(Math.max(0, Math.sin(time * 1.8 - d.sequence * .72)), 3);
          sprite.scale.setScalar(d.size * (1 + pulse * .13));
          sprite.material.emissiveIntensity = .15 + pulse * .9;
          sprite.material.opacity = visibility * (.35 + pulse * .63);
          d.glow.position.copy(sprite.position);
          d.glow.scale.setScalar(d.size * (2 + pulse * .55));
          d.glow.material.opacity = visibility * (.04 + pulse * .66);
        } else if (d.kind === 'flower') {
          sprite.material.rotation = Math.sin(time * .25 + d.phase) * .16;
          const size = d.size * (1 + Math.sin(time * .55 + d.phase) * .035);
          sprite.scale.set(size * d.aspect, size, 1);
          sprite.material.opacity = visibility * .94;
        } else {
          const cycle = (time + d.slot * .67) / 14;
          const fraction = cycle % 1;
          sprite.material.map = wordMaps[(d.slot + Math.floor(cycle) * wordCount) % wordMaps.length];
          sprite.material.opacity = visibility * .85 * THREE.MathUtils.smoothstep(Math.min(fraction, 1 - fraction), 0, .07);
        }
      });
      meteors.forEach((meteor) => {
        const d = meteor.userData;
        const phase = (time + d.offset) % 18;
        meteor.material.opacity = paused || phase > 2.4 ? 0 : Math.sin(phase / 2.4 * Math.PI) * .8;
        meteor.position.set(d.startX + phase * d.speed, d.startY - phase * 85, d.depth);
      });
      composer.render();
      needsRender = false;
      // Warm the bloom passes and GPU buffers before allowing the reveal.
      if (!readySignaled && ++warmedFrames >= 3) {
        readySignaled = true;
        onReady();
      }
    };
    render();
    const contextLost = (event) => { event.preventDefault(); onError('La vista 3D se interrumpió. Recarga la página para volver a entrar.'); };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    return () => {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); controlsRef.current = null;
      scene.traverse((object) => { object.geometry?.dispose(); object.material?.dispose(); });
      textures.forEach((map) => map.dispose()); composer.passes.forEach((pass) => pass.dispose?.()); composer.dispose();
      heartGeometry.dispose(); heartMaterial.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', contextLost); renderer.dispose(); renderer.domElement.remove();
    };
  }, [onError, onReady]);
  return <div ref={mount} className="galaxy-canvas" aria-label="Galaxia 3D: arrastra para girar y usa la rueda o dos dedos para acercarte" />;
}
