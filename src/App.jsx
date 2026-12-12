import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Heart, MousePointer2, Music2, VolumeX, Pause, Play, RotateCcw } from 'lucide-react';
import Ocean from './Ocean';
import Galaxy from './Galaxy';
import { messages, musicTitle, musicUrl, phrases } from './content';

export default function App() {
  const [entryRequested, setEntryRequested] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [preloadScene, setPreloadScene] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const started = arrived && (sceneReady || timedOut);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [sceneError, setSceneError] = useState('');
  const moonButton = useRef(null);
  const view = useRef({yaw:0,pitch:0,targetYaw:0,targetPitch:0});
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const [exploring,setExploring] = useState(false);
  const audio = useRef(null);
  const wantsMusic = useRef(true);
  const reducedMotion = useReducedMotion();
  const reportError = useCallback((message) => setSceneError(message), []);
  const reportReady = useCallback(() => setSceneReady(true), []);
  useEffect(() => {
    // Let the opaque welcome screen paint before preparing WebGL underneath it.
    let secondFrame;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setPreloadScene(true));
    });
    return () => { cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); };
  }, []);
  useEffect(() => {
    if (!entryRequested) return;
    const timer = setTimeout(() => setArrived(true), reducedMotion ? 0 : 4600);
    const limit = setTimeout(() => setTimedOut(true), reducedMotion ? 1200 : 6500);
    return () => { clearTimeout(timer); clearTimeout(limit); };
  }, [entryRequested, reducedMotion]);
  const playMusic = useCallback(() => {
    if (!audio.current || !wantsMusic.current) return;
    audio.current.play().then(() => setBlocked(false)).catch((error) => {
      if (error.name === 'NotAllowedError') setBlocked(true);
      else if (error.name !== 'AbortError') setAudioError(true);
    });
  }, []);
  useEffect(() => {
    audio.current.volume = .6;
  }, []);
  const recenter = () => {
    view.current.targetYaw = 0;
    view.current.targetPitch = 0;
    setExploring(false);
  };
  const pan = (dx,dy) => {
    const look=view.current;
    look.targetYaw += dx;
    look.targetPitch = Math.max(-Math.PI/2,Math.min(Math.PI/2,look.targetPitch+dy));
    setExploring(true);
  };
  const beginDrag = event => {
    if (entryRequested || reducedMotion || !event.isPrimary || event.button!==0) return;
    suppressClick.current=false;
    gesture.current={x:event.clientX,y:event.clientY,moved:false};
    event.target.setPointerCapture(event.pointerId);
  };
  const drag = event => {
    const start=gesture.current;
    if (!start || !event.isPrimary || !event.currentTarget.contains(event.target)) return;
    const dx=event.clientX-start.x, dy=event.clientY-start.y;
    if (!start.moved && Math.hypot(dx,dy)<6) return;
    start.moved=true;
    suppressClick.current=true;
    const scale=1.8/Math.min(window.innerHeight,window.innerWidth);
    pan(dx*scale,dy*scale);
    start.x=event.clientX;
    start.y=event.clientY;
  };
  const startExperience = () => {
    recenter();
    if (entryRequested) return;
    wantsMusic.current = true;
    playMusic();
    setEntryRequested(true);
  };
  const toggleMusic = () => {
    if (playing) { wantsMusic.current = false; audio.current.pause(); setBlocked(false); }
    else { wantsMusic.current = true; setAudioError(false); playMusic(); }
  };
  const changeMessage = (direction) => setIndex((current) => (current + direction + messages.length) % messages.length);
  const motionProps = reducedMotion ? {} : { initial: { opacity: 0, y: -14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 1.2 } };
  return (
    <main className={`experience ${started ? 'is-started' : 'is-welcome'}`}>
      <audio ref={audio} src={musicUrl} loop preload="auto" onPlay={() => { setPlaying(true); setBlocked(false); }} onPause={() => setPlaying(false)} onError={() => { setAudioError(true); setPlaying(false); }} />
      <motion.div className="galaxy-layer" aria-hidden={!started} inert={!started} initial={{ opacity: 0 }} animate={{ opacity: started ? 1 : 0 }} transition={{ duration: reducedMotion ? 0 : 1.1, ease: 'easeInOut' }}>
        {preloadScene && <Galaxy active={started} paused={paused || !!reducedMotion} resetKey={resetKey} onError={reportError} onReady={reportReady} />}
      </motion.div>
      {started && <>
      <div className="scene-vignette" aria-hidden="true" />
      <motion.header className="topbar" {...motionProps}>
        <div className="brand"><Heart className="brand-heart" size={27} strokeWidth={1.7} fill="currentColor" aria-hidden="true" /><span className="brand-copy"><span className="brand-kicker">PARA TI</span><strong className="brand-name">Alexis Elias Barrientos</strong><span className="brand-dedication">con todo mi amor</span></span></div>
        <div className="toolbar">
          <button className="tool-button" onClick={() => setResetKey((v) => v + 1)} aria-label="Restablecer cámara" title="Restablecer cámara"><RotateCcw size={16} /></button>
          <button className="tool-button" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Reanudar animación' : 'Pausar animación'} aria-pressed={paused} disabled={!!reducedMotion} title={reducedMotion ? 'Movimiento reducido según tu dispositivo' : 'Pausar movimiento'}>{paused || reducedMotion ? <Play size={16} /> : <Pause size={16} />}</button>
          <button data-audio-control className={`sound-button ${playing ? 'playing' : ''}`} onClick={toggleMusic} aria-label={playing ? 'Pausar música' : `Reproducir ${musicTitle}`} aria-pressed={playing}>
            {playing ? <Music2 size={17} /> : <VolumeX size={17} />}<span>{playing ? musicTitle : 'Activar música'}</span>
            {playing && <span className="equalizer" aria-hidden="true"><i /><i /><i /></span>}
          </button>
        </div>
      </motion.header>
      <motion.div className="title-group" {...motionProps}>
        <div className="eyebrow"><span className="eyebrow-line" />NUESTRO PRIMER MES DE NOVIOS<span className="eyebrow-line" /></div>
        <h1>Un mes a tu lado, <em>y te elegiría mil veces más</em></h1>
      </motion.div>
      <aside className="side-note" aria-hidden="true">TODAS LAS ESTRELLAS ME LLEVAN A TI <span>✦</span></aside>
      <motion.section className="message-area" aria-label="Dedicatoria" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .7, duration: 1.5 }}>
        <span className="quote-mark" aria-hidden="true">“</span>
        <div className="message-window" aria-live="polite">
          <AnimatePresence mode="wait"><motion.p key={index} className="message" initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }} transition={{ duration: .35 }}>{messages[index]}</motion.p></AnimatePresence>
        </div>
        <div className="message-controls"><button onClick={() => changeMessage(-1)} aria-label="Frase anterior"><ArrowLeft size={18} /></button><span className="counter">{String(index + 1).padStart(2, '0')} <i>/</i> {String(messages.length).padStart(2, '0')}</span><button onClick={() => changeMessage(1)} aria-label="Frase siguiente"><ArrowRight size={18} /></button></div>
      </motion.section>
      <div className="interaction-hint"><MousePointer2 size={15} /><span>Arrastra para explorar · Rueda o dos dedos para acercar</span></div>
      <AnimatePresence>{(blocked || audioError || sceneError) && <motion.div className="experience-notice" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{sceneError || (audioError ? 'No se pudo reproducir la música. Toca el botón para reintentar.' : 'Toca el botón de música para escuchar la canción ♫')}</motion.div>}</AnimatePresence>
      <div className="sr-only"><h2>Palabras de esta galaxia</h2><ul>{phrases.map((phrase) => <li key={phrase}>{phrase}</li>)}</ul></div>
      </>}
      <AnimatePresence>
        {!started && <motion.div key="welcome" className={entryRequested ? 'journey flying' : 'journey'}
          exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 1.15 }}>
          <div className="look-around" onPointerDown={beginDrag} onPointerMove={drag}
            onPointerUp={() => {gesture.current=null;}} onPointerCancel={() => {gesture.current=null;}}
            onClickCapture={event => {
              if(event.detail && suppressClick.current) event.stopPropagation();
            }}
            onKeyDown={event => {
              if(reducedMotion || entryRequested) return;
              const directions={ArrowLeft:[.18,0],ArrowRight:[-.18,0],ArrowUp:[0,.13],ArrowDown:[0,-.13]};
              if(event.key==='Home') recenter();
              if(directions[event.key]) {event.preventDefault(); pan(...directions[event.key]);}
            }} tabIndex={entryRequested || reducedMotion ? -1 : 0} aria-label="Explorar el cielo con las flechas. Inicio para volver a la luna.">
          <div className="ocean-view" aria-hidden="true">
            {!reducedMotion && <Ocean flying={entryRequested} view={view} moonButton={moonButton}/>}
          </div>
          <button ref={moonButton} className="moon-start" onClick={startExperience} disabled={entryRequested}
            aria-label="Toca la luna para comenzar">
          </button>
          </div>
          {!entryRequested && <button className="invitation" onClick={exploring ? recenter : startExperience}>
            {exploring ? 'Volver a la luna' : 'Toca la luna para comenzar'}
            {!exploring && !reducedMotion && <small>Arrastra para explorar el cielo</small>}
          </button>}
        </motion.div>}
      </AnimatePresence>
    </main>
  );
}
