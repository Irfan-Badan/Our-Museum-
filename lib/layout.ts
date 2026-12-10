import { config } from './config';
// Room geometry, wall slots for the frames, colliders and the shared game state.

export const ROOM = { w: 26, d: 18, h: 5 }; // x: -13..13, z: -9..9
export const HX = ROOM.w / 2;
export const HZ = ROOM.d / 2;

export type Slot = { x: number; y: number; z: number; rotY: number; w: number; h: number };

const OFF = 0.06; // frames hang this far off a wall surface
const P = 6.5; // partition walls at x = ±P
export const PARTITIONS = [
  { x: -P, z: 3.9, w: 0.3, d: 5.2, h: 3.7 },
  { x: P, z: 3.9, w: 0.3, d: 5.2, h: 3.7 },
];
export const FEATURE = { w: 9, z: -8.9, depth: 0.2 }; // dark feature wall, front face at z = -8.8
const FRONT = FEATURE.z + FEATURE.depth / 2;

export const SLOTS: Slot[] = [
  // the two hero pieces on the dark feature wall
  { x: -3.45, y: 2.4, z: FRONT + OFF, rotY: 0, w: 1.45, h: 1.85 },
  { x: 3.45, y: 2.4, z: FRONT + OFF, rotY: 0, w: 1.45, h: 1.85 },
  // west + east walls
  ...[-6, -2.4, 1.4, 5.5].map((z) => ({ x: -HX + OFF, y: 2.05, z, rotY: Math.PI / 2, w: 1.3, h: 1.7 })),
  ...[-6, -2.4, 1.4, 5.5].map((z) => ({ x: HX - OFF, y: 2.05, z, rotY: -Math.PI / 2, w: 1.3, h: 1.7 })),
  // partitions, inner faces
  { x: -P + 0.15 + OFF, y: 2.0, z: 3.9, rotY: Math.PI / 2, w: 1.45, h: 1.45 },
  { x: P - 0.15 - OFF, y: 2.0, z: 3.9, rotY: -Math.PI / 2, w: 1.45, h: 1.45 },
  // north wall beside the feature wall
  ...[-9.4, 9.4].map((x) => ({ x, y: 2.1, z: -HZ + OFF, rotY: 0, w: 1.6, h: 2.0 })),
  // south wall (either side of the title lettering)
  ...[-10, -5.6, 5.6, 10].map((x) => ({ x, y: 2.05, z: HZ - OFF, rotY: Math.PI, w: 1.3, h: 1.7 })),
  // partitions, outer faces
  { x: -P - 0.15 - OFF, y: 2.0, z: 3.9, rotY: -Math.PI / 2, w: 1.1, h: 1.45 },
  { x: P + 0.15 + OFF, y: 2.0, z: 3.9, rotY: Math.PI / 2, w: 1.1, h: 1.45 },
];

export const TV = { x: 0, y: 2.35, z: FRONT + 0.05, w: 3.6, h: 2.025 };
export const PLINTH = { w: FEATURE.w, d: 0.85, h: 0.42, z: FRONT + 0.425 };
export const BENCH = { x: 0, z: -6.4, w: 2.4, d: 0.5, seatY: 0.42 };
export const PEDESTAL = { x: 0, z: 0.4, r: 0.4, h: 1.0 };
export const SKYLIGHT = { x: 0, z: 0.4, w: 5.2, d: 5.2 };
export const PLANTS = [
  { x: -11.9, z: -7.9 },
  { x: 11.9, z: -7.9 },
  { x: -11.9, z: 7.9 },
  { x: 11.9, z: 7.9 },
];
export const OTTOMANS = [
  { x: -10.4, z: -0.5, w: 0.7, d: 1.8 },
  { x: 10.4, z: -0.5, w: 0.7, d: 1.8 },
];

export const SEATS = {
  her: { x: config.showHim ? -0.4 : 0, z: BENCH.z + 0.08 },
  him: { x: 0.4, z: BENCH.z + 0.08 },
};
export const SEAT_TOP = BENCH.seatY + 0.035;

type Box = { x0: number; x1: number; z0: number; z1: number };
const box = (cx: number, cz: number, w: number, d: number): Box => ({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
export const COLLIDERS: Box[] = [
  ...PARTITIONS.map((p) => box(p.x, p.z, p.w, p.d)),
  box(0, PLINTH.z, PLINTH.w, PLINTH.d),
  box(BENCH.x, BENCH.z, BENCH.w, BENCH.d),
  box(PEDESTAL.x, PEDESTAL.z, PEDESTAL.r * 2, PEDESTAL.r * 2),
  ...PLANTS.map((p) => box(p.x, p.z, 0.9, 0.9)),
  ...OTTOMANS.map((o) => box(o.x, o.z, o.w, o.d)),
];

const R = 0.26; // body radius
const hit = (x: number, z: number) =>
  x < -HX + R || x > HX - R || z < -HZ + R || z > HZ - R ||
  COLLIDERS.some((b) => x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R);

/** Move with wall sliding. Returns the new position. */
export function moveWithCollision(x: number, z: number, dx: number, dz: number) {
  if (hit(x, z)) return { x: x + dx, z: z + dz }; // already overlapping: let it slide out
  let nx = x + dx,
    nz = z;
  if (hit(nx, nz)) nx = x;
  nz = z + dz;
  if (hit(nx, nz)) nz = z;
  return { x: nx, z: nz };
}

export type Actor = { x: number; z: number; rot: number; walk: number; speed: number; sit: number; phase: number };

// Mutable state shared between the DOM UI and the 3D loop (no re-renders needed).
export const game = {
  keys: new Set<string>(),
  joy: { x: 0, y: 0 },
  yaw: 0, // camera orbit angle around her
  pitch: 0.2,
  paused: true,
  sitting: false,
  dragging: false,
  tvZoom: false,
  her: { x: 0, z: 5.4, rot: Math.PI, walk: 0, speed: 0, sit: 0, phase: 0 } as Actor,
  him: { x: 1.0, z: 5.8, rot: Math.PI, walk: 0, speed: 0, sit: 0, phase: 0 } as Actor,
};

// handy for debugging in the browser console: window.__museum
if (typeof window !== 'undefined') (window as unknown as { __museum: typeof game }).__museum = game;
