'use client';

import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { MeshReflectorMaterial, PerformanceMonitor, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import Avatar from './Avatar';
import { CAT_URL } from './Cat';
import { config, collection, type Piece } from '@/lib/config';
import {
  ROOM, HX, HZ, SLOTS, PARTITIONS, FEATURE, PLINTH, BENCH, PEDESTAL, SKYLIGHT, PLANTS, OTTOMANS, SEATS, TV,
  game, moveWithCollision, type Slot,
} from '@/lib/layout';

export type Near = { kind: 'frame'; i: number } | { kind: 'bench' } | { kind: 'letter' } | null;

const H = ROOM.h;
const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const pad = (n: number) => String(n).padStart(2, '0');
const HER_SPEED = 1.65;

// ---------------------------------------------------------------- procedural textures
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function makeOak() {
  const r = rand(11);
  const t = canvasTex(1024, 1024, (g) => {
    const pw = 128; // plank width
    for (let col = 0; col < 8; col++) {
      let y = -r() * 600;
      while (y < 1024) {
        const len = 380 + r() * 420;
        const l = 50 + r() * 10;
        const hue = 30 + r() * 6;
        g.fillStyle = `hsl(${hue}, 34%, ${l}%)`;
        g.fillRect(col * pw, y, pw, len);
        // grain
        for (let k = 0; k < 22; k++) {
          g.strokeStyle = `hsla(${hue - 4}, 40%, ${l - 14 - r() * 10}%, ${0.08 + r() * 0.12})`;
          g.lineWidth = 0.6 + r() * 1.6;
          const x0 = col * pw + r() * pw;
          g.beginPath();
          g.moveTo(x0, y);
          g.bezierCurveTo(x0 + (r() - 0.5) * 18, y + len * 0.33, x0 + (r() - 0.5) * 18, y + len * 0.66, x0 + (r() - 0.5) * 10, y + len);
          g.stroke();
        }
        g.fillStyle = 'rgba(60,40,25,0.55)';
        g.fillRect(col * pw, y, pw, 2);
        y += len;
      }
      g.fillStyle = 'rgba(60,40,25,0.45)';
      g.fillRect(col * pw, 0, 2, 1024);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(ROOM.w / 1.5, ROOM.d / 1.5);
  return t;
}

function makeMarble() {
  const r = rand(5);
  return canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#f1efea';
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2200; i++) {
      g.fillStyle = `rgba(${200 + r() * 40},${200 + r() * 40},${200 + r() * 40},0.25)`;
      g.fillRect(r() * 1024, r() * 1024, 3 + r() * 10, 3 + r() * 10);
    }
    g.filter = 'blur(1.4px)';
    for (let v = 0; v < 26; v++) {
      g.strokeStyle = `rgba(120,118,115,${0.12 + r() * 0.3})`;
      g.lineWidth = 0.8 + r() * 3.5;
      let x = r() * 1024,
        y = r() * 1024;
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        const nx = x + (r() - 0.3) * 320,
          ny = y + (r() - 0.5) * 320;
        g.quadraticCurveTo(x + (r() - 0.5) * 200, y + (r() - 0.5) * 200, nx, ny);
        x = nx;
        y = ny;
      }
      g.stroke();
    }
    g.filter = 'none';
  });
}

function makeWash() {
  return canvasTex(256, 512, (g) => {
    g.save();
    g.translate(128, -30);
    g.scale(0.5, 1);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 540);
    grad.addColorStop(0, 'rgba(255,240,215,0.95)');
    grad.addColorStop(0.45, 'rgba(255,238,212,0.35)');
    grad.addColorStop(1, 'rgba(255,238,212,0)');
    g.fillStyle = grad;
    g.fillRect(-300, 0, 600, 600);
    g.restore();
  });
}

function makeFade(top: string) {
  return canvasTex(8, 256, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 8, 256);
  });
}

function useTextures() {
  return useMemo(
    () => ({ oak: makeOak(), marble: makeMarble(), wash: makeWash(), shaft: makeFade('rgba(255,252,245,1)'), cove: makeFade('rgba(255,236,205,0.9)') }),
    [],
  );
}

/** A canvas texture with text, repainted once the web fonts are ready. */
function useTextTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, f: { serif: string; sans: string }) => void, waitFor?: Promise<unknown>) {
  const tex = useMemo(() => canvasTex(w, h, () => {}), [w, h]);
  useEffect(() => {
    let live = true;
    const paint = () => {
      const cs = getComputedStyle(document.documentElement);
      const f = { serif: cs.getPropertyValue('--serif').trim() || 'Georgia, serif', sans: cs.getPropertyValue('--sans').trim() || 'sans-serif' };
      const c = tex.image as HTMLCanvasElement;
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, w, h);
      draw(g, f);
      tex.needsUpdate = true;
    };
    paint();
    document.fonts?.ready.then(() => live && paint());
    waitFor?.then(() => live && paint());
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tex]);
  return tex;
}

function spaced(g: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const chars = [...text];
  const width = chars.reduce((s, c) => s + g.measureText(c).width + spacing, -spacing);
  let cx = x - width / 2;
  for (const c of chars) {
    g.fillText(c, cx, y);
    cx += g.measureText(c).width + spacing;
  }
}

// ---------------------------------------------------------------- materials
function useMaterials(t: ReturnType<typeof useTextures>) {
  return useMemo(
    () => ({
      wall: new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.95 }),
      feature: new THREE.MeshStandardMaterial({ color: '#202328', roughness: 0.85 }),
      ceiling: new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 1 }),
      beam: new THREE.MeshStandardMaterial({ color: '#25282d', roughness: 0.9 }),
      skirt: new THREE.MeshStandardMaterial({ color: '#2a2a2b', roughness: 0.6 }),
      brass: new THREE.MeshStandardMaterial({ color: '#b8935a', roughness: 0.28, metalness: 1 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#fff6e6', emissive: '#ffefd2', emissiveIntensity: 2.4 }),
      plinth: new THREE.MeshStandardMaterial({ color: '#f5f3ef', roughness: 0.5 }),
      marble: new THREE.MeshStandardMaterial({ map: t.marble, roughness: 0.12, metalness: 0 }),
      walnut: new THREE.MeshStandardMaterial({ color: '#5b3b26', roughness: 0.42 }),
      leather: new THREE.MeshStandardMaterial({ color: '#3a2c25', roughness: 0.55 }),
      black: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.45, metalness: 0.2 }),
      frame: new THREE.MeshStandardMaterial({ color: '#0f0f0f', roughness: 0.32, metalness: 0.25 }),
      mat: new THREE.MeshStandardMaterial({ color: '#f8f6f1', roughness: 0.9 }),
    }),
    [t],
  );
}
type Mats = ReturnType<typeof useMaterials>;

// ---------------------------------------------------------------- environment + lights
function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = tex;
    scene.environmentIntensity = 0.4;
    scene.background = new THREE.Color('#15171b');
    return () => {
      tex.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Spot({ pos, to, intensity, angle, color = '#fff1dc' }: { pos: [number, number, number]; to: [number, number, number]; intensity: number; angle: number; color?: string }) {
  const light = useMemo(() => {
    const s = new THREE.SpotLight(color, intensity, 14, angle, 0.75, 1.3);
    s.position.set(...pos);
    s.target.position.set(...to);
    return s;
  }, [pos, to, intensity, angle, color]);
  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
    </>
  );
}

// ---------------------------------------------------------------- architecture
const HOLE = { x0: SKYLIGHT.x - SKYLIGHT.w / 2, x1: SKYLIGHT.x + SKYLIGHT.w / 2, z0: SKYLIGHT.z - SKYLIGHT.d / 2, z1: SKYLIGHT.z + SKYLIGHT.d / 2 };

function Floor({ t, hq, m }: { t: ReturnType<typeof useTextures>; hq: boolean; m: Mats }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[ROOM.w, ROOM.d]} />
        {hq ? (
          <MeshReflectorMaterial
            map={t.oak}
            color="#c9b59c"
            roughness={0.55}
            metalness={0}
            resolution={512}
            blur={[400, 120]}
            mixBlur={1}
            mixStrength={0.85}
            mixContrast={1}
            depthScale={0.6}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.2}
            mirror={0}
          />
        ) : (
          <meshStandardMaterial map={t.oak} color="#c9b59c" roughness={0.35} />
        )}
      </mesh>
      {/* marble rotunda inlay under the skylight, with a brass ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[PEDESTAL.x, 0.004, PEDESTAL.z]} material={m.marble}>
        <circleGeometry args={[2.35, 64]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[PEDESTAL.x, 0.006, PEDESTAL.z]} material={m.brass}>
        <ringGeometry args={[2.35, 2.43, 96]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[PEDESTAL.x, 0.006, PEDESTAL.z]} material={m.brass}>
        <ringGeometry args={[1.25, 1.28, 96]} />
      </mesh>
    </group>
  );
}

function Ceiling({ m, t }: { m: Mats; t: ReturnType<typeof useTextures> }) {
  const strips = [
    { x: 0, z: (-HZ + HOLE.z0) / 2, w: ROOM.w, d: HOLE.z0 + HZ },
    { x: 0, z: (HZ + HOLE.z1) / 2, w: ROOM.w, d: HZ - HOLE.z1 },
    { x: (-HX + HOLE.x0) / 2, z: SKYLIGHT.z, w: HOLE.x0 + HX, d: SKYLIGHT.d },
    { x: (HX + HOLE.x1) / 2, z: SKYLIGHT.z, w: HX - HOLE.x1, d: SKYLIGHT.d },
  ];
  const beams = useMemo(() => {
    const out: { p: [number, number, number]; s: [number, number, number] }[] = [];
    const inHoleX = (x: number) => x > HOLE.x0 - 0.1 && x < HOLE.x1 + 0.1;
    const inHoleZ = (z: number) => z > HOLE.z0 - 0.1 && z < HOLE.z1 + 0.1;
    for (let x = -HX + 2.6; x < HX - 0.1; x += 2.6) {
      if (inHoleX(x)) {
        out.push({ p: [x, H - 0.14, (-HZ + HOLE.z0) / 2], s: [0.2, 0.28, HOLE.z0 + HZ] });
        out.push({ p: [x, H - 0.14, (HZ + HOLE.z1) / 2], s: [0.2, 0.28, HZ - HOLE.z1] });
      } else out.push({ p: [x, H - 0.14, 0], s: [0.2, 0.28, ROOM.d] });
    }
    for (let z = -HZ + 2.25; z < HZ - 0.1; z += 2.25) {
      if (inHoleZ(z)) {
        out.push({ p: [(-HX + HOLE.x0) / 2, H - 0.14, z], s: [HOLE.x0 + HX, 0.28, 0.2] });
        out.push({ p: [(HX + HOLE.x1) / 2, H - 0.14, z], s: [HX - HOLE.x1, 0.28, 0.2] });
      } else out.push({ p: [0, H - 0.14, z], s: [ROOM.w, 0.28, 0.2] });
    }
    return out;
  }, []);
  const lights = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let x = -HX + 1.3; x < HX; x += 2.6)
      for (let z = -HZ + 1.125; z < HZ; z += 2.25) {
        if (x > HOLE.x0 - 0.5 && x < HOLE.x1 + 0.5 && z > HOLE.z0 - 0.5 && z < HOLE.z1 + 0.5) continue;
        out.push([x, H - 0.005, z]);
      }
    return out;
  }, []);
  const wellH = 1.1;
  const mullions = [-1.3, 0, 1.3];

  return (
    <group>
      {strips.map((s, i) => (
        <mesh key={i} position={[s.x, H, s.z]} rotation={[Math.PI / 2, 0, 0]} material={m.ceiling}>
          <planeGeometry args={[s.w, s.d]} />
        </mesh>
      ))}
      {beams.map((b, i) => (
        <mesh key={i} position={b.p} material={m.beam}>
          <boxGeometry args={b.s} />
        </mesh>
      ))}
      {lights.map((p, i) => (
        <mesh key={i} position={p} rotation={[Math.PI / 2, 0, 0]} material={m.lamp}>
          <circleGeometry args={[0.07, 20]} />
        </mesh>
      ))}

      {/* skylight well + glass */}
      <group position={[SKYLIGHT.x, H, SKYLIGHT.z]}>
        {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((r, i) => (
          <mesh key={i} rotation={[0, r, 0]} position={[Math.sin(r) * -SKYLIGHT.w / 2, wellH / 2, Math.cos(r) * -SKYLIGHT.d / 2]}>
            <planeGeometry args={[SKYLIGHT.w, wellH]} />
            <meshStandardMaterial color="#e9e7e2" roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0, wellH, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[SKYLIGHT.w, SKYLIGHT.d]} />
          <meshBasicMaterial color="#f4f8ff" toneMapped={false} />
        </mesh>
        {mullions.map((o) => (
          <group key={o}>
            <mesh position={[o, wellH - 0.04, 0]} material={m.black}>
              <boxGeometry args={[0.06, 0.06, SKYLIGHT.d]} />
            </mesh>
            <mesh position={[0, wellH - 0.04, o]} material={m.black}>
              <boxGeometry args={[SKYLIGHT.w, 0.06, 0.06]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* soft daylight shaft */}
      <mesh position={[SKYLIGHT.x, H / 2, SKYLIGHT.z]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[SKYLIGHT.w * 0.7, SKYLIGHT.w * 0.62, H, 4, 1, true]} />
        <meshBasicMaterial map={t.shaft} transparent opacity={0.07} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Walls({ m, t }: { m: Mats; t: ReturnType<typeof useTextures> }) {
  const walls = [
    { p: [0, H / 2, -HZ], r: 0, w: ROOM.w },
    { p: [0, H / 2, HZ], r: Math.PI, w: ROOM.w },
    { p: [-HX, H / 2, 0], r: Math.PI / 2, w: ROOM.d },
    { p: [HX, H / 2, 0], r: -Math.PI / 2, w: ROOM.d },
  ];
  return (
    <group>
      {walls.map((w, i) => (
        <group key={i} position={w.p as [number, number, number]} rotation={[0, w.r, 0]}>
          <mesh material={m.wall}>
            <planeGeometry args={[w.w, H]} />
          </mesh>
          {/* skirting, brass picture rail, warm cove light */}
          <mesh position={[0, -H / 2 + 0.07, 0.012]} material={m.skirt}>
            <boxGeometry args={[w.w, 0.14, 0.024]} />
          </mesh>
          <mesh position={[0, 3.95 - H / 2, 0.012]} material={m.brass}>
            <boxGeometry args={[w.w, 0.025, 0.02]} />
          </mesh>
          <mesh position={[0, H / 2 - 0.36, 0.03]} material={m.lamp}>
            <boxGeometry args={[w.w, 0.025, 0.04]} />
          </mesh>
          <mesh position={[0, H / 2 - 0.36 - 0.6, 0.006]}>
            <planeGeometry args={[w.w, 1.2]} />
            <meshBasicMaterial map={t.cove} transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* dark feature wall + long white plinth */}
      <mesh position={[0, H / 2, FEATURE.z]} material={m.feature}>
        <boxGeometry args={[FEATURE.w, H, FEATURE.depth]} />
      </mesh>
      <mesh position={[0, PLINTH.h / 2, PLINTH.z]} material={m.plinth}>
        <boxGeometry args={[PLINTH.w, PLINTH.h, PLINTH.d]} />
      </mesh>
      <mesh position={[0, PLINTH.h + 0.004, PLINTH.z + PLINTH.d / 2 - 0.02]} material={m.brass}>
        <boxGeometry args={[PLINTH.w, 0.008, 0.02]} />
      </mesh>

      {PARTITIONS.map((p, i) => (
        <group key={i}>
          <mesh position={[p.x, p.h / 2, p.z]} material={m.wall}>
            <boxGeometry args={[p.w, p.h, p.d]} />
          </mesh>
          <mesh position={[p.x, 0.07, p.z]} material={m.skirt}>
            <boxGeometry args={[p.w + 0.02, 0.14, p.d + 0.02]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Lettering() {
  const title = useTextTexture(2048, 900, (g, f) => {
    g.fillStyle = '#26262a';
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = `300 300px ${f.serif}`;
    spaced(g, config.title, 1024, 380, 0);
    g.font = `500 54px ${f.sans}`;
    spaced(g, `FROM ${config.myName.toUpperCase()}   ·   TO ${config.herName.toUpperCase()}`, 1024, 540, 18);
    g.font = `italic 300 64px ${f.serif}`;
    spaced(g, 'A private collection, built for one visitor', 1024, 690, 0);
  });
  const feature = useTextTexture(2048, 256, (g, f) => {
    g.fillStyle = '#c9a86a';
    g.textAlign = 'left';
    g.font = `italic 300 120px ${f.serif}`;
    spaced(g, `${config.herName} & ${config.myName}`, 1024, 150, 4);
  });
  return (
    <>
      <mesh position={[0, 2.55, HZ - 0.012]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[6.4, 2.81]} />
        <meshBasicMaterial map={title} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, 4.35, FEATURE.z + FEATURE.depth / 2 + 0.01]}>
        <planeGeometry args={[5.2, 0.65]} />
        <meshBasicMaterial map={feature} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

// ---------------------------------------------------------------- furniture
function Bench({ m }: { m: Mats }) {
  return (
    <group position={[BENCH.x, 0, BENCH.z]}>
      <mesh position={[0, BENCH.seatY, 0]} material={m.walnut}>
        <boxGeometry args={[BENCH.w, 0.07, BENCH.d]} />
      </mesh>
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (BENCH.w / 2 - 0.2), 0, 0]}>
          {[-1, 1].map((sz) => (
            <mesh key={sz} position={[0, BENCH.seatY / 2, sz * (BENCH.d / 2 - 0.06)]} material={m.brass}>
              <cylinderGeometry args={[0.018, 0.018, BENCH.seatY, 12]} />
            </mesh>
          ))}
          <mesh position={[0, 0.12, 0]} material={m.brass}>
            <boxGeometry args={[0.025, 0.025, BENCH.d - 0.1]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Ottomans({ m }: { m: Mats }) {
  return (
    <>
      {OTTOMANS.map((o, i) => (
        <group key={i} position={[o.x, 0, o.z]}>
          <mesh position={[0, 0.25, 0]} material={m.leather}>
            <boxGeometry args={[o.w, 0.36, o.d]} />
          </mesh>
          <mesh position={[0, 0.035, 0]} material={m.brass}>
            <boxGeometry args={[o.w - 0.06, 0.07, o.d - 0.06]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function OliveTree({ x, z, seed, m }: { x: number; z: number; seed: number; m: Mats }) {
  const leaves = useRef<THREE.InstancedMesh>(null!);
  const N = 900;
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.022, 0.06, 0, 0.13);
    s.quadraticCurveTo(-0.022, 0.06, 0, 0);
    return new THREE.ShapeGeometry(s, 4);
  }, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75, side: THREE.DoubleSide }), []);
  const branches = useMemo(() => {
    const r = rand(seed);
    return [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + r();
      return { a, tilt: 0.35 + r() * 0.25, len: 0.7 + r() * 0.3, cx: Math.sin(a) * 0.38, cz: Math.cos(a) * 0.38, cy: 2.35 + r() * 0.35 };
    });
  }, [seed]);

  useLayoutEffect(() => {
    const r = rand(seed + 7);
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const b = branches[i % 3];
      const u = r() * Math.PI * 2,
        v = Math.acos(2 * r() - 1),
        rad = 0.42 * Math.cbrt(r());
      o.position.set(b.cx + rad * Math.sin(v) * Math.cos(u) * 1.15, b.cy + rad * Math.cos(v) * 0.8, b.cz + rad * Math.sin(v) * Math.sin(u) * 1.15);
      o.rotation.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
      o.scale.setScalar(0.8 + r() * 0.5);
      o.updateMatrix();
      leaves.current.setMatrixAt(i, o.matrix);
      c.setHSL(0.24 + r() * 0.04, 0.18 + r() * 0.12, 0.3 + r() * 0.16);
      leaves.current.setColorAt(i, c);
    }
    leaves.current.instanceMatrix.needsUpdate = true;
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true;
  }, [branches, seed]);

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.45, 0]} material={m.black}>
        <cylinderGeometry args={[0.4, 0.31, 0.9, 40]} />
      </mesh>
      <mesh position={[0, 0.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.37, 32]} />
        <meshStandardMaterial color="#2a2018" roughness={1} />
      </mesh>
      <mesh position={[0, 1.45, 0]}>
        <cylinderGeometry args={[0.035, 0.06, 1.2, 10]} />
        <meshStandardMaterial color="#6b5a48" roughness={0.9} />
      </mesh>
      {branches.map((b, i) => (
        <mesh key={i} position={[b.cx / 2, 2.05 + (b.cy - 2.35) / 2, b.cz / 2]} rotation={[Math.cos(b.a) * b.tilt, 0, -Math.sin(b.a) * b.tilt]}>
          <cylinderGeometry args={[0.018, 0.032, b.len, 8]} />
          <meshStandardMaterial color="#6b5a48" roughness={0.9} />
        </mesh>
      ))}
      <instancedMesh ref={leaves} args={[geo, mat, N]} />
    </group>
  );
}

function Pedestal({ unlocked, onOpen, m }: { unlocked: boolean; onOpen: () => void; m: Mats }) {
  const env = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    env.current.emissiveIntensity = unlocked ? 0.35 + Math.sin(clock.elapsedTime * 2.2) * 0.25 : 0.04;
  });
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta < 8) onOpen();
  };
  return (
    <group position={[PEDESTAL.x, 0, PEDESTAL.z]}>
      <mesh position={[0, PEDESTAL.h / 2, 0]} material={m.marble}>
        <cylinderGeometry args={[PEDESTAL.r, PEDESTAL.r + 0.02, PEDESTAL.h, 48]} />
      </mesh>
      <mesh position={[0, PEDESTAL.h, 0]} material={m.brass}>
        <cylinderGeometry args={[PEDESTAL.r + 0.012, PEDESTAL.r + 0.012, 0.025, 48]} />
      </mesh>
      <mesh position={[0, PEDESTAL.h + 0.012, 0]} onClick={click}>
        <sphereGeometry args={[0.33, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#eef6f8" transparent opacity={0.16} roughness={0} metalness={0.2} envMapIntensity={2} depthWrite={false} />
      </mesh>
      <group position={[0, PEDESTAL.h + 0.03, 0]} rotation={[0, 0.35, 0]}>
        <mesh onClick={click}>
          <boxGeometry args={[0.3, 0.012, 0.2]} />
          <meshStandardMaterial ref={env} color="#f3ead8" emissive="#ffdca8" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.008, 0]}>
          <cylinderGeometry args={[0.026, 0.026, 0.008, 24]} />
          <meshStandardMaterial color="#8c1626" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------- artwork
function Plaque({ index, piece, w }: { index: number; piece: Piece; w: number }) {
  const tex = useTextTexture(512, 300, (g, f) => {
    g.fillStyle = '#fbfaf7';
    g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#9a7b45';
    g.font = `600 30px ${f.sans}`;
    g.fillText(`NO. ${pad(index + 1)}`, 40, 70);
    g.fillStyle = '#1f1f22';
    g.font = `500 54px ${f.serif}`;
    const words = piece.title.split(' ');
    let line = '',
      y = 140;
    for (const wd of words) {
      if (g.measureText(line + wd).width > 430 && line) {
        g.fillText(line.trim(), 40, y);
        line = '';
        y += 56;
      }
      line += wd + ' ';
    }
    g.fillText(line.trim(), 40, y);
    if (piece.date) {
      g.fillStyle = '#77736c';
      g.font = `italic 34px ${f.serif}`;
      g.fillText(piece.date, 40, Math.min(y + 60, 280));
    }
  });
  return (
    <mesh position={[w / 2 + 0.33, -0.25, 0.004]}>
      <boxGeometry args={[0.3, 0.176, 0.008]} />
      <meshStandardMaterial map={tex} roughness={0.85} />
    </mesh>
  );
}

function Frame({ slot, piece, index, t, m, onOpen }: { slot: Slot; piece: Piece; index: number; t: ReturnType<typeof useTextures>; m: Mats; onOpen: (i: number) => void }) {
  const base = useTexture(piece.photo);
  const matW = Math.min(slot.w, slot.h) * 0.1;
  const iw = slot.w - matW * 2,
    ih = slot.h - matW * 2;
  const tex = useMemo(() => {
    const tx = base.clone();
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    const img = tx.image as { width: number; height: number };
    const target = iw / ih;
    const a = img.width / img.height || target;
    if (a > target) {
      tx.repeat.set(target / a, 1);
      tx.offset.set((1 - target / a) / 2, 0);
    } else {
      tx.repeat.set(1, a / target);
      tx.offset.set(0, (1 - a / target) / 2);
    }
    tx.needsUpdate = true;
    return tx;
  }, [base, iw, ih]);

  const hero = index < 2;
  const washH = slot.h + 2.4;
  const barW = Math.min(0.75, slot.w * 0.55);

  return (
    <group position={[slot.x, slot.y, slot.z]} rotation={[0, slot.rotY, 0]}>
      <mesh position={[0, slot.h / 2 + 1.2 - washH / 2, -0.04]}>
        <planeGeometry args={[slot.w * 2.3, washH]} />
        <meshBasicMaterial map={t.wash} transparent opacity={hero ? 0.55 : 0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh material={m.frame}>
        <boxGeometry args={[slot.w + 0.07, slot.h + 0.07, 0.05]} />
      </mesh>
      <mesh position={[0, 0, 0.026]} material={m.mat}>
        <planeGeometry args={[slot.w, slot.h]} />
      </mesh>
      <mesh
        position={[0, 0, 0.028]}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta < 8) onOpen(index);
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <planeGeometry args={[iw, ih]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      {/* brass picture light */}
      <group position={[0, slot.h / 2 + 0.16, 0.06]}>
        <mesh position={[0, 0, -0.03]} rotation={[Math.PI / 2, 0, 0]} material={m.brass}>
          <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
        </mesh>
        <mesh position={[0, 0, 0.04]} rotation={[0, 0, Math.PI / 2]} material={m.brass}>
          <cylinderGeometry args={[0.028, 0.028, barW, 16]} />
        </mesh>
        <mesh position={[0, -0.024, 0.045]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[barW * 0.92, 0.02]} />
          <meshBasicMaterial color="#fff4dc" side={THREE.DoubleSide} />
        </mesh>
      </group>
      <Plaque index={index} piece={piece} w={slot.w} />
    </group>
  );
}

// ---------------------------------------------------------------- the TV
export type TvMode = 'off' | 'idle' | 'question' | 'love' | 'video' | 'end';

let catImg: Promise<HTMLImageElement> | null = null;
function loadCat() {
  if (!catImg)
    catImg = new Promise((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.src = CAT_URL;
    });
  return catImg;
}

function pill(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, stroke?: string) {
  g.beginPath();
  g.roundRect(x, y, w, h, h / 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 3;
    g.stroke();
  }
}

function Tv({ mode, video }: { mode: TvMode; video: HTMLVideoElement | null }) {
  const cat = useMemo(() => loadCat(), []);
  const idle = useTextTexture(1280, 720, (g, f) => {
    const gr = g.createRadialGradient(640, 360, 40, 640, 360, 760);
    gr.addColorStop(0, '#24262c');
    gr.addColorStop(1, '#0b0c0e');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1280, 720);
    g.textAlign = 'center';
    g.fillStyle = '#d9a3ad';
    g.font = `300 70px ${f.serif}`;
    g.fillText('♡', 640, 320);
    g.fillStyle = '#efe6d8';
    g.font = `italic 300 76px ${f.serif}`;
    g.fillText(`For ${config.herName}`, 640, 420);
  });
  const question = useTextTexture(
    1280,
    720,
    (g, f) => {
      const gr = g.createRadialGradient(640, 330, 60, 640, 360, 820);
      gr.addColorStop(0, '#fdf9f3');
      gr.addColorStop(1, '#ecdcc6');
      g.fillStyle = gr;
      g.fillRect(0, 0, 1280, 720);
      const img = (cat as unknown as { done?: HTMLImageElement }).done;
      if (img) g.drawImage(img, 640 - 95, 40, 190, 190);
      g.textAlign = 'center';
      g.fillStyle = '#2a2220';
      g.font = `500 112px ${f.serif}`;
      g.fillText(config.tv.question, 640, 345);
      pill(g, 455, 470, 180, 72, '#cf5c70');
      pill(g, 665, 470, 160, 72, '#ffffff', '#e3d6c6');
      g.font = `600 34px ${f.sans}`;
      g.fillStyle = '#ffffff';
      g.fillText(config.tv.yes, 545, 518);
      g.fillStyle = '#2a2220';
      g.fillText(config.tv.no, 745, 518);
    },
    cat.then((i) => ((cat as unknown as { done?: HTMLImageElement }).done = i)),
  );
  const love = useTextTexture(
    1280,
    720,
    (g) => {
      const gr = g.createRadialGradient(640, 330, 60, 640, 360, 820);
      gr.addColorStop(0, '#fdf9f3');
      gr.addColorStop(1, '#ecdcc6');
      g.fillStyle = gr;
      g.fillRect(0, 0, 1280, 720);
      const img = (cat as unknown as { done?: HTMLImageElement }).done;
      if (img) g.drawImage(img, 640 - 120, 40, 240, 240);
    },
    cat,
  );
  const end = useTextTexture(1280, 720, (g, f) => {
    const gr = g.createRadialGradient(640, 360, 40, 640, 360, 760);
    gr.addColorStop(0, '#2a1e22');
    gr.addColorStop(1, '#0d0b0c');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1280, 720);
    g.textAlign = 'center';
    g.fillStyle = '#f2e7d8';
    g.font = `italic 300 96px ${f.serif}`;
    g.fillText(config.tv.endCard, 640, 360);
    g.fillStyle = '#c9a86a';
    g.font = `500 30px ${f.sans}`;
    spaced(g, `— ${config.myName.toUpperCase()}`, 640, 450, 10);
  });
  const videoTex = useMemo(() => {
    if (!video) return null;
    const t = new THREE.VideoTexture(video);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [video]);
  const glow = useMemo(
    () =>
      canvasTex(256, 256, (g) => {
        const gr = g.createRadialGradient(128, 128, 30, 128, 128, 128);
        gr.addColorStop(0, 'rgba(255,236,220,0.9)');
        gr.addColorStop(1, 'rgba(255,236,220,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 256, 256);
      }),
    [],
  );

  const [vAspect, setVAspect] = useState(9 / 16);
  useEffect(() => {
    if (!video) return;
    const upd = () => video.videoWidth && setVAspect(video.videoWidth / video.videoHeight);
    upd();
    video.addEventListener('loadedmetadata', upd);
    return () => video.removeEventListener('loadedmetadata', upd);
  }, [video]);
  const map = mode === 'video' && videoTex ? videoTex : mode === 'question' ? question : mode === 'love' ? love : mode === 'end' ? end : mode === 'idle' ? idle : null;
  return (
    <group position={[TV.x, TV.y, TV.z]}>
      {map && (
        <mesh position={[0, 0, -0.035]}>
          <planeGeometry args={[TV.w * 1.9, TV.h * 2.1]} />
          <meshBasicMaterial map={glow} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      <mesh>
        <boxGeometry args={[TV.w + 0.09, TV.h + 0.09, 0.06]} />
        <meshStandardMaterial color="#0a0a0b" roughness={0.25} metalness={0.4} />
      </mesh>
      {mode === 'video' && videoTex && video && (
        <mesh position={[0, 0, 0.034]}>
          <planeGeometry args={[Math.min(TV.w, TV.h * vAspect), Math.min(TV.h, TV.w / vAspect)]} />
          <meshBasicMaterial map={videoTex} toneMapped={false} />
        </mesh>
      )}
      <mesh position={[0, 0, 0.031]}>
        <planeGeometry args={[TV.w, TV.h]} />
        {mode === 'video' && videoTex ? (
          <meshBasicMaterial key="vbg" map={videoTex} color="#2a2a2a" toneMapped={false} />
        ) : map ? (
          <meshBasicMaterial key={mode} map={map} toneMapped={false} />
        ) : (
          <meshStandardMaterial key="off" color="#060708" roughness={0.12} metalness={0.5} />
        )}
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- movement, companion, camera
function Controller({ onNear }: { onNear: (n: Near) => void }) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.4, 0));
  const lastNear = useRef('');
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    camera.position.set(game.her.x, 2.4, game.her.z + 3.2);
  }, [camera]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const her = game.her,
      him = game.him;

    // ----- her -----
    let speed = 0;
    if (game.sitting || her.sit > 0.001) {
      const seat = SEATS.her;
      const goal = game.sitting ? seat : { x: seat.x, z: BENCH.z + 0.62 };
      her.x += (goal.x - her.x) * damp(6, dt);
      her.z += (goal.z - her.z) * damp(6, dt);
      her.rot += angleTo(her.rot, Math.PI) * damp(8, dt);
      her.sit += ((game.sitting ? 1 : 0) - her.sit) * damp(4, dt);
      if (!game.sitting && her.sit < 0.01) her.sit = 0;
    } else if (!game.paused) {
      const k = game.keys;
      let ix = game.joy.x,
        iz = -game.joy.y;
      if (k.has('arrowleft') || k.has('a')) ix -= 1;
      if (k.has('arrowright') || k.has('d')) ix += 1;
      if (k.has('arrowup') || k.has('w')) iz += 1;
      if (k.has('arrowdown') || k.has('s')) iz -= 1;
      let len = Math.hypot(ix, iz);
      if (len > 1) {
        ix /= len;
        iz /= len;
        len = 1;
      }
      if (len > 0.08) {
        const fx = -Math.sin(game.yaw),
          fz = -Math.cos(game.yaw);
        const rx = Math.cos(game.yaw),
          rz = -Math.sin(game.yaw);
        const mx = fx * iz + rx * ix,
          mz = fz * iz + rz * ix;
        speed = HER_SPEED * Math.max(0.45, len);
        const p = moveWithCollision(her.x, her.z, mx * speed * dt, mz * speed * dt);
        her.x = p.x;
        her.z = p.z;
        her.rot += angleTo(her.rot, Math.atan2(mx, mz)) * damp(9, dt);
        if (!game.dragging) game.yaw += angleTo(game.yaw, her.rot + Math.PI) * damp(0.9 * len, dt);
      }
    }
    her.speed = speed;
    her.walk += ((speed > 0 ? 1 : 0) - her.walk) * damp(9, dt);

    // ----- him: walks beside her, sits next to her -----
    let hs = 0;
    if (game.sitting || him.sit > 0.001) {
      const seat = SEATS.him;
      const goal = game.sitting ? seat : { x: seat.x, z: BENCH.z + 0.62 };
      const d = Math.hypot(goal.x - him.x, goal.z - him.z);
      if (game.sitting && d > 0.3 && him.sit < 0.02) {
        hs = Math.min(1.8, 0.6 + d);
        const sx = ((goal.x - him.x) / d) * Math.min(hs * dt, d),
          sz = ((goal.z - him.z) / d) * Math.min(hs * dt, d);
        him.x += sx;
        him.z += sz;
        him.rot += angleTo(him.rot, Math.atan2(sx, sz)) * damp(10, dt);
      } else {
        him.x += (goal.x - him.x) * damp(6, dt);
        him.z += (goal.z - him.z) * damp(6, dt);
        him.rot += angleTo(him.rot, Math.PI) * damp(8, dt);
        him.sit += ((game.sitting ? 1 : 0) - him.sit) * damp(4, dt);
        if (!game.sitting && him.sit < 0.01) him.sit = 0;
      }
    } else if (!game.paused) {
      const sx = Math.sin(her.rot),
        sz = Math.cos(her.rot);
      const gx = her.x - sz * 0.9 - sx * 0.3,
        gz = her.z + sx * 0.9 - sz * 0.3;
      const dx = gx - him.x,
        dz = gz - him.z;
      const d = Math.hypot(dx, dz);
      const busy = him.walk > 0.1;
      if (d > (busy ? 0.2 : 0.75)) {
        hs = Math.min(3.6, 0.8 + d * 1.3);
        if (her.speed > 0 && d < 1.2) hs = Math.max(0.6, Math.min(hs, her.speed * 1.15));
        const step = Math.min(hs * dt, d);
        const p = moveWithCollision(him.x, him.z, (dx / d) * step, (dz / d) * step);
        const moved = Math.hypot(p.x - him.x, p.z - him.z);
        if (moved < step * 0.2 && Math.hypot(her.x - him.x, her.z - him.z) > 5) {
          const q = moveWithCollision(her.x - sx * 1.3, her.z - sz * 1.3, 0, 0);
          him.x = q.x;
          him.z = q.z;
        } else {
          him.x = p.x;
          him.z = p.z;
        }
        const face = d > 0.6 ? Math.atan2(dx, dz) : her.rot;
        him.rot += angleTo(him.rot, face) * damp(8, dt);
      } else {
        him.rot += angleTo(him.rot, her.rot) * damp(2.5, dt);
      }
    }
    him.speed = hs;
    him.walk += ((hs > 0 ? 1 : 0) - him.walk) * damp(9, dt);

    // ----- camera -----
    if (game.sitting && game.tvZoom) {
      // fill the view with the TV (further back on narrow portrait screens)
      const aspect = size.width / size.height;
      const fit = Math.max(TV.h * 1.25, (TV.w * 1.15) / aspect) / (2 * Math.tan(THREE.MathUtils.degToRad(27.5)));
      tmp.set(TV.x, TV.y, TV.z + fit);
      camera.position.lerp(tmp, damp(3, dt));
      look.current.lerp(tmp.set(TV.x, TV.y, TV.z), damp(3, dt));
    } else if (game.sitting) {
      // behind the bench, looking past them at the TV
      const aspect = size.width / size.height;
      const back = aspect < 1 ? 2.9 + (1 - aspect) * 4.5 : 2.9;
      tmp.set(0, 1.8, BENCH.z + back);
      camera.position.lerp(tmp, damp(2.2, dt));
      look.current.lerp(tmp.set(0, TV.y - 0.55, TV.z), damp(2.2, dt));
    } else {
      const d = 3.2,
        p = game.pitch;
      tmp.set(her.x + Math.sin(game.yaw) * Math.cos(p) * d, 1.4 + Math.sin(p) * d, her.z + Math.cos(game.yaw) * Math.cos(p) * d);
      tmp.x = THREE.MathUtils.clamp(tmp.x, -HX + 0.35, HX - 0.35);
      tmp.z = THREE.MathUtils.clamp(tmp.z, -HZ + 0.35, HZ - 0.35);
      tmp.y = THREE.MathUtils.clamp(tmp.y, 0.6, H - 0.45);
      camera.position.lerp(tmp, damp(7, dt));
      look.current.lerp(tmp.set(her.x, 1.35, her.z), damp(10, dt));
    }
    camera.lookAt(look.current);

    // ----- what is she near? -----
    let near: Near = null;
    if (!game.sitting && her.sit === 0) {
      let best = Infinity;
      SLOTS.slice(0, collection.length).forEach((s, i) => {
        const nx = Math.sin(s.rotY),
          nz = Math.cos(s.rotY);
        const vx = her.x - s.x,
          vz = her.z - s.z;
        const along = vx * nx + vz * nz;
        const lateral = Math.abs(vx * nz - vz * nx);
        if (along > 0.2 && along < 3.3 && lateral < Math.max(0.9, s.w * 0.75) && along < best) {
          best = along;
          near = { kind: 'frame', i };
        }
      });
      if (Math.hypot(her.x - BENCH.x, her.z - (BENCH.z + 0.3)) < 1.5) near = { kind: 'bench' };
      if (Math.hypot(her.x - PEDESTAL.x, her.z - PEDESTAL.z) < 1.5) near = { kind: 'letter' };
    }
    const n = near as Near;
    const key = n ? n.kind + (n.kind === 'frame' ? n.i : '') : '';
    if (key !== lastNear.current) {
      lastNear.current = key;
      onNear(n);
    }
  });
  return null;
}

// ---------------------------------------------------------------- scene
export default function Scene({ onNear, onOpenFrame, onOpenLetter, unlocked, tvMode, video, himUrl }: {
  tvMode: TvMode;
  video: HTMLVideoElement | null;
  himUrl: string | null;
  onNear: (n: Near) => void;
  onOpenFrame: (i: number) => void;
  onOpenLetter: () => void;
  unlocked: boolean;
}) {
  const t = useTextures();
  const m = useMaterials(t);
  const [hq, setHq] = useState(true);

  return (
    <>
      <PerformanceMonitor onDecline={() => setHq(false)} />
      <Env />
      <ambientLight intensity={0.32} />
      <hemisphereLight args={['#fffaf2', '#b9a68e', 0.6]} />
      <directionalLight position={[5, 10, 4]} intensity={0.55} />
      <Spot pos={[0, H + 0.9, SKYLIGHT.z]} to={[0, 0, SKYLIGHT.z]} intensity={70} angle={0.62} color="#f3f7ff" />
      <Spot pos={[-3.45, H - 0.3, -6.4]} to={[-3.45, 2.4, FEATURE.z]} intensity={26} angle={0.36} />
      <Spot pos={[3.45, H - 0.3, -6.4]} to={[3.45, 2.4, FEATURE.z]} intensity={26} angle={0.36} />
      <Tv mode={tvMode} video={video} />

      <Floor t={t} hq={hq} m={m} />
      <Ceiling m={m} t={t} />
      <Walls m={m} t={t} />
      <Lettering />
      <Bench m={m} />
      <Ottomans m={m} />
      {PLANTS.map((p, i) => (
        <OliveTree key={i} x={p.x} z={p.z} seed={i * 13 + 3} m={m} />
      ))}
      <Pedestal unlocked={unlocked} onOpen={onOpenLetter} m={m} />
      <Suspense fallback={null}>
        {collection.slice(0, SLOTS.length).map((p, i) => (
          <Frame key={i} slot={SLOTS[i]} piece={p} index={i} t={t} m={m} onOpen={onOpenFrame} />
        ))}
      </Suspense>

      <Suspense fallback={null}>
        <Avatar url={config.her.model} actor={game.her} height={config.her.height} outfit={config.her.outfit} />
      </Suspense>
      <Suspense fallback={null}>
        {himUrl && <Avatar url={himUrl} actor={game.him} height={config.him.height} outfit={config.him.outfit} />}
      </Suspense>
      <Controller onNear={onNear} />
    </>
  );
}
