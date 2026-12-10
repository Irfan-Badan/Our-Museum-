'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import * as THREE from 'three';
import Scene, { type Near, type TvMode } from './Scene';
import { TvQuestion, HeartShower } from './TvQuestion';
import Joystick from './Joystick';
import Lightbox from './Lightbox';
import Letter from './Letter';
import { config, collection } from '@/lib/config';
import { game, SLOTS } from '@/lib/layout';

const STORE = 'our-museum-viewed-v1';
const TOTAL = Math.min(collection.length, SLOTS.length);
const pad = (n: number) => String(n).padStart(2, '0');

function Loader({ onEnter, leaving }: { onEnter: () => void; leaving: boolean }) {
  const { progress } = useProgress();
  const [shown, setShown] = useState(0);
  const start = useRef(0);
  useEffect(() => {
    start.current = performance.now();
    let raf = 0;
    const tick = () => {
      const timed = Math.min(100, ((performance.now() - start.current) / 2600) * 100);
      setShown((s) => Math.max(s, Math.min(timed, progress >= 100 ? 100 : progress * 0.98)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);
  // with no textures to wait for, useProgress can stay at 0; fall back to the timer
  useEffect(() => {
    const t = setTimeout(() => setShown(100), 6000);
    return () => clearTimeout(t);
  }, []);
  const ready = shown >= 99.5;

  return (
    <div className={`loader ${leaving ? 'leaving' : ''}`}>
      <div className="loader-inner">
        <h1 className="loader-title">{config.title}</h1>
        <div className="loader-names">
          <span>From</span> <em>{config.myName}</em> <i className="bar" /> <span>To</span> <em>{config.herName}</em>
        </div>
        <div className="loader-progress">
          <div className="track">
            <div className="fill" style={{ width: `${shown}%` }} />
          </div>
          <div className="loader-meta">
            <span>{ready ? 'The collection is ready' : 'Preparing the collection'}</span>
            <span>{Math.round(shown)}%</span>
          </div>
        </div>
        <button className={`enter ${ready ? 'show' : ''}`} onClick={onEnter} disabled={!ready}>
          Enter the museum
        </button>
        <p className={`loader-note ${ready ? 'show' : ''}`}>Best experienced with sound on</p>
      </div>
    </div>
  );
}

export default function Museum() {
  const [entered, setEntered] = useState(false);
  const [loaderGone, setLoaderGone] = useState(false);
  const [near, setNear] = useState<Near>(null);
  const nearRef = useRef<Near>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [letter, setLetter] = useState(false);
  const [sitting, setSitting] = useState(false);
  const [viewed, setViewed] = useState<number[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const [hint, setHint] = useState(false);
  const [music, setMusic] = useState<'none' | 'on' | 'off'>('none');
  const audio = useRef<HTMLAudioElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const unlocked = viewed.length >= TOTAL;
  const [tvMode, setTvMode] = useState<TvMode>('off');
  const [overlay, setOverlay] = useState<'none' | 'question' | 'hearts'>('none');
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [clips, setClips] = useState<string[]>([]);
  const hasVideo = clips.length > 0;
  const clipIdx = useRef(0);
  const [himUrl, setHimUrl] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  // use public/models/him.vrm when it exists, otherwise the stand-in; check whether the video exists
  useEffect(() => {
    const exists = (u: string) => fetch(u, { method: 'HEAD' }).then((r) => r.ok && !(r.headers.get('content-type') || '').includes('text/html')).catch(() => false);
    if (config.showHim) exists(config.him.model).then((ok) => setHimUrl(ok ? config.him.model : config.him.fallback));
    Promise.all(config.tv.videos.map((u) => exists(u).then((ok) => (ok ? u : null)))).then((l) =>
      setClips(l.filter((u): u is string => !!u)),
    );
  }, []);

  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem(STORE) || '[]');
      if (Array.isArray(v)) setViewed(v.filter((n) => typeof n === 'number' && n < TOTAL));
    } catch {}
  }, []);

  useEffect(() => {
    game.paused = !entered || open !== null || letter || overlay !== 'none';
  }, [entered, open, letter, overlay]);

  const say = useCallback((msg: string, ms = 4200) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  const markViewed = useCallback((i: number) => {
    setViewed((v) => {
      if (v.includes(i)) return v;
      const n = [...v, i];
      localStorage.setItem(STORE, JSON.stringify(n));
      return n;
    });
  }, []);

  const openFrame = useCallback(
    (i: number) => {
      if (game.sitting) return;
      setOpen(i);
      markViewed(i);
    },
    [markViewed],
  );

  const closeFrame = () => {
    setOpen(null);
    if (viewed.length >= TOTAL && !sessionStorage.getItem('museum-complete')) {
      sessionStorage.setItem('museum-complete', '1');
      say('The collection is complete. A letter awaits you in the glass case at the centre of the gallery.', 6500);
    }
  };

  const openLetter = useCallback(() => {
    if (game.sitting) return;
    if (viewed.length < TOTAL) {
      const left = TOTAL - viewed.length;
      say(`This letter opens once you have seen every piece. ${left} ${left === 1 ? 'piece' : 'pieces'} remaining.`);
    } else setLetter(true);
  }, [viewed, say]);


  const sit = () => {
    game.sitting = true;
    setSitting(true);
    setTvMode('idle');
    later(() => {
      if (!game.sitting) return;
      setTvMode('question');
      later(() => game.sitting && answer(), 1300); // zoom into the TV by itself
    }, 1800);
  };
  const stand = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    game.sitting = false;
    game.tvZoom = false;
    setSitting(false);
    setOverlay('none');
    setTvMode('off');
    if (video) video.pause();
    if (audio.current && music === 'on') audio.current.play().catch(() => {});
  };

  const answer = () => {
    game.tvZoom = true;
    later(() => setOverlay('question'), 950);
  };
  const closeQuestion = () => {
    setOverlay('none');
    game.tvZoom = false;
  };

  const getVideo = () => {
    if (video) return video;
    const v = document.createElement('video');
    v.src = clips[0];
    v.playsInline = true;
    v.preload = 'auto';
    v.onended = () => {
      // next video in the list, then the end card after the last one
      clipIdx.current += 1;
      if (clipIdx.current < clips.length) {
        v.src = clips[clipIdx.current];
        v.play().catch(() => {});
        return;
      }
      setTvMode('end');
      if (audio.current && music === 'on') audio.current.play().catch(() => {});
    };
    setVideo(v);
    return v;
  };
  const playVideo = (v: HTMLVideoElement) => {
    audio.current?.pause();
    if (clipIdx.current !== 0 || !v.src.endsWith(clips[0])) {
      clipIdx.current = 0;
      v.src = clips[0];
    } else v.currentTime = 0;
    v.play().catch(() => {});
    setTvMode('video');
  };

  const yes = () => {
    // start the video inside this tap so the phone allows sound, then hold it until the hearts finish
    const v = hasVideo ? getVideo() : null;
    if (v) v.play().then(() => v.pause()).catch(() => {});
    setOverlay('hearts');
    setTvMode('love');
    later(() => {
      setOverlay('none');
      setTvMode('end');
      game.tvZoom = false;
      if (v && game.sitting) later(() => playVideo(v), 900);
    }, 4200);
  };

  const watch = () => {
    if (!hasVideo) return;
    playVideo(getVideo());
  };

  const act = () => {
    if (game.sitting) {
      if (tvMode === 'question' && overlay === 'none') return answer();
      return stand();
    }
    const n = nearRef.current;
    if (!n) return;
    if (n.kind === 'frame') openFrame(n.i);
    else if (n.kind === 'bench') sit();
    else openLetter();
  };
  const actRef = useRef(act);
  actRef.current = act;

  const onNear = useCallback((n: Near) => {
    nearRef.current = n;
    setNear(n);
  }, []);

  // keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (game.paused) return;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      game.keys.add(k);
      if (k === 'e' || k === 'enter' || k === ' ') actRef.current();
    };
    const up = (e: KeyboardEvent) => game.keys.delete(e.key.toLowerCase());
    const blur = () => game.keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);

  const enter = () => {
    setEntered(true);
    setTimeout(() => setLoaderGone(true), 1400);
    setTimeout(() => setHint(true), 1200);
    setTimeout(() => setHint(false), 9000);
    if (config.song) {
      const a = new Audio(config.song);
      a.loop = true;
      a.volume = 0.45;
      a.onerror = () => setMusic('none');
      audio.current = a;
      a.play()
        .then(() => setMusic('on'))
        .catch(() => setMusic('none'));
    }
  };

  const toggleMusic = () => {
    const a = audio.current;
    if (!a) return;
    if (a.paused) a.play().then(() => setMusic('on')).catch(() => {});
    else {
      a.pause();
      setMusic('off');
    }
  };

  // drag anywhere to look around
  const onPointerDown = (e: React.PointerEvent) => {
    if (!entered || drag.current) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || game.sitting) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) game.dragging = true;
    game.yaw -= dx * 0.0065;
    game.pitch = THREE.MathUtils.clamp(game.pitch + dy * 0.004, 0.05, 0.95);
    d.x = e.clientX;
    d.y = e.clientY;
  };
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) {
      drag.current = null;
      game.dragging = false;
    }
  };

  const prompt = sitting
    ? tvMode === 'question'
      ? 'Answer'
      : 'Stand up'
    : near?.kind === 'frame'
      ? `View  ·  ${collection[near.i].title}`
      : near?.kind === 'bench'
        ? config.showHim ? 'Sit down together' : 'Sit down'
        : near?.kind === 'letter'
          ? unlocked
            ? 'Open the letter'
            : 'A sealed letter'
          : null;

  return (
    <div
      className="museum"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <Canvas
        className="canvas"
        dpr={[1, 1.5]}
        camera={{ fov: 55, near: 0.05, far: 80, position: [0, 2.6, 8] }}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.05 }}
      >
        <Scene onNear={onNear} onOpenFrame={openFrame} onOpenLetter={openLetter} unlocked={unlocked} tvMode={tvMode} video={video} himUrl={himUrl} />
      </Canvas>

      {entered && (
        <>
          <header className="hud">
            <div className="brand">
              <div className="brand-title">{config.title}</div>
              <div className="brand-sub">
                Collection <b>{pad(viewed.length)}</b> / {pad(TOTAL)}
              </div>
            </div>
            <div className="hud-actions">
              {music !== 'none' && (
                <button className="ghost-btn" onClick={toggleMusic} onPointerDown={(e) => e.stopPropagation()}>
                  {music === 'on' ? 'Sound on' : 'Sound off'}
                </button>
              )}
              <button className="ghost-btn" onClick={() => setHint((h) => !h)} onPointerDown={(e) => e.stopPropagation()}>
                Guide
              </button>
            </div>
          </header>

          {prompt && !open && !letter && overlay === 'none' && (
            <div className="prompt-row">
              <button className="prompt" onClick={act} onPointerDown={(e) => e.stopPropagation()}>
                <span>{prompt}</span>
                <kbd>E</kbd>
              </button>
              {sitting && tvMode === 'question' && (
                <button className="prompt subtle" onClick={stand} onPointerDown={(e) => e.stopPropagation()}>
                  <span>Stand up</span>
                </button>
              )}
              {sitting && tvMode === 'end' && hasVideo && (
                <button className="prompt subtle" onClick={watch} onPointerDown={(e) => e.stopPropagation()}>
                  <span>Play our videos</span>
                </button>
              )}
            </div>
          )}

          {!sitting && open === null && !letter && (
            <Joystick
              onMove={(x, y) => {
                game.joy.x = x;
                game.joy.y = y;
              }}
            />
          )}

          <div className={`guide ${hint ? 'show' : ''}`}>
            <p>
              <b>Walk</b> with the joystick, or W A S D
            </p>
            <p>
              <b>Look around</b> by dragging the screen
            </p>
            <p>
              <b>View a piece</b> by walking up to it, or tapping the frame
            </p>
            <p>
              <b>The bench</b> in front of the TV is where it all happens
            </p>
          </div>

          {toast && <div className="toast">{toast}</div>}
        </>
      )}

      {open !== null && (
        <Lightbox
          index={open}
          total={TOTAL}
          onClose={closeFrame}
          onGo={(i) => {
            setOpen(i);
            markViewed(i);
          }}
        />
      )}
      {letter && <Letter onClose={() => setLetter(false)} />}
      {overlay === 'question' && <TvQuestion onYes={yes} onClose={closeQuestion} />}
      {overlay === 'hearts' && <HeartShower message={config.tv.afterYes} />}

      {!loaderGone && <Loader onEnter={enter} leaving={entered} />}
    </div>
  );
}
