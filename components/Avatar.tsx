'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';
import { SEAT_TOP, type Actor } from '@/lib/layout';
import { MIXAMO_TO_VRM, SIT, aim, retarget, strip } from '@/lib/rig';

const ANIMS = '/models/animations.glb';
const WALK_REF = 1.3; // m/s the walk clip is authored at
const RUN_REF = 3.6;

export type Outfit = { top?: string; bottom?: string; shoes?: string; hideHat?: boolean };

type Loaded = {
  object: THREE.Object3D;
  hips: THREE.Object3D;
  bone: (mixamoName: string) => THREE.Object3D | undefined;
  keyOf: (o: THREE.Object3D) => string;
  update?: (dt: number) => void;
};

function tint(root: THREE.Object3D, outfit?: Outfit) {
  if (!outfit) return;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const name = m.name.toLowerCase();
      if (outfit.hideHat && /headwear|hat/.test(name)) mesh.visible = false;
      const col = /top/.test(name) ? outfit.top : /bottom/.test(name) ? outfit.bottom : /shoe|footwear/.test(name) ? outfit.shoes : undefined;
      if (!col) continue;
      const mm = m as THREE.MeshStandardMaterial & { shadeColorFactor?: THREE.Color };
      mm.color?.set(col);
      mm.shadeColorFactor?.set(col).multiplyScalar(0.55);
    }
  });
}

// ---------------------------------------------------------------- loaders
function useVrmModel(url: string, outfit?: Outfit): Loaded {
  const gltf = useLoader(GLTFLoader, url, (loader) => {
    (loader as GLTFLoader).register((parser) => new VRMLoaderPlugin(parser));
  });
  return useMemo(() => {
    const vrm = gltf.userData.vrm as VRM;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    if (vrm.meta?.metaVersion === '0') VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => (o.frustumCulled = false));
    tint(vrm.scene, outfit);
    const h = vrm.humanoid;
    const rev = new Map<THREE.Object3D, string>();
    for (const [mix, v] of Object.entries(MIXAMO_TO_VRM)) {
      const n = h.getNormalizedBoneNode(v as VRMHumanBoneName);
      if (n) rev.set(n, mix);
    }
    return {
      object: vrm.scene,
      hips: h.getNormalizedBoneNode('hips')!,
      bone: (m: string) => (MIXAMO_TO_VRM[m] ? (h.getNormalizedBoneNode(MIXAMO_TO_VRM[m] as VRMHumanBoneName) ?? undefined) : undefined),
      keyOf: (o: THREE.Object3D) => rev.get(o) ?? '',
      update: (dt: number) => vrm.update(dt),
    };
  }, [gltf, outfit]);
}

function useGlbModel(url: string, outfit?: Outfit): Loaded {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    let hips: THREE.Object3D | undefined;
    scene.traverse((o) => {
      if (!hips && /Hips$/.test(o.name)) hips = o;
      o.frustumCulled = false;
    });
    tint(scene, outfit);
    const prefix = hips ? hips.name.replace(/Hips$/, '') : '';
    return {
      object: scene,
      hips: hips!,
      bone: (m: string) => scene.getObjectByName(prefix + m),
      keyOf: (o: THREE.Object3D) => ((o as THREE.Bone).isBone ? strip(o.name) : ''),
    };
  }, [scene, outfit]);
}

// ---------------------------------------------------------------- animated, sittable character
function Rigged({ data, actor, height }: { data: Loaded; actor: Actor; height: number }) {
  const { animations, scene: animScene } = useGLTF(ANIMS);
  const root = useRef<THREE.Group>(null!);
  const hipRest = useRef(0.9);
  const smooth = useRef(0);
  const _d = useMemo(() => new THREE.Vector3(), []);
  const _r = useMemo(() => new THREE.Quaternion(), []);

  const rig = useMemo(() => {
    const obj = data.object;
    obj.position.set(0, 0, 0);
    obj.scale.setScalar(1);
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const s = height / Math.max(0.01, box.max.y - box.min.y);
    const mixer = new THREE.AnimationMixer(obj);
    const clips = retarget(animations, animScene, obj, data.hips, data.keyOf);
    const action = (n: string) => {
      const c = clips.find((x) => x.name.toLowerCase() === n);
      return c ? mixer.clipAction(c) : null;
    };
    const idle = action('idle'),
      walk = action('walk'),
      run = action('run');
    [idle, walk, run].forEach((a) => a?.play());
    walk?.setEffectiveWeight(0);
    run?.setEffectiveWeight(0);
    const sit = SIT.map(([b, c, d]) => ({ b: data.bone(b), c: data.bone(c), d: new THREE.Vector3(...d).normalize() })).filter(
      (x): x is { b: THREE.Object3D; c: THREE.Object3D; d: THREE.Vector3 } => !!x.b && !!x.c,
    );
    return { mixer, idle, walk, run, scale: s, minY: box.min.y * s, sit };
  }, [data, animations, animScene, height]);

  useLayoutEffect(() => {
    root.current.updateMatrixWorld(true);
    hipRest.current = data.hips.getWorldPosition(new THREE.Vector3()).y - root.current.position.y;
  }, [rig, data]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const a = actor;
    smooth.current += (a.speed - smooth.current) * (1 - Math.exp(-8 * dt));
    const sp = smooth.current;
    const moving = a.walk * (1 - a.sit);
    const runW = THREE.MathUtils.clamp((sp - 2.1) / 0.9, 0, 1) * moving;
    rig.idle?.setEffectiveWeight(1 - moving);
    rig.walk?.setEffectiveWeight(moving - runW);
    rig.run?.setEffectiveWeight(runW);
    if (rig.walk) rig.walk.timeScale = sp > 0.05 ? THREE.MathUtils.clamp(sp / WALK_REF, 0.6, 1.8) : 1;
    if (rig.run) rig.run.timeScale = sp > 0.05 ? THREE.MathUtils.clamp(sp / RUN_REF, 0.7, 1.3) : 1;
    rig.mixer.update(dt);

    root.current.position.set(a.x, 0, a.z);
    root.current.rotation.y = a.rot;
    root.current.updateMatrixWorld(true);
    if (a.sit > 0.001) {
      root.current.position.y = (SEAT_TOP + 0.07 - hipRest.current) * a.sit;
      root.current.updateMatrixWorld(true);
      root.current.getWorldQuaternion(_r);
      for (const j of rig.sit) aim(j.b, j.c, _d.copy(j.d).applyQuaternion(_r), a.sit);
    }
    data.update?.(dt);
  });

  return (
    <group ref={root}>
      <group scale={rig.scale} position={[0, -rig.minY, 0]}>
        <primitive object={data.object} />
      </group>
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[1.0, 1.0]} />
        <meshBasicMaterial map={shadowTexture()} transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}

function VrmCharacter(p: { url: string; actor: Actor; height: number; outfit?: Outfit }) {
  const data = useVrmModel(p.url, p.outfit);
  return <Rigged data={data} actor={p.actor} height={p.height} />;
}
function GlbCharacter(p: { url: string; actor: Actor; height: number; outfit?: Outfit }) {
  const data = useGlbModel(p.url, p.outfit);
  return <Rigged data={data} actor={p.actor} height={p.height} />;
}

/** A walking, idling, sitting character from a .vrm (VRoid) or .glb (Mixamo-style) file. */
export default function Avatar(p: { url: string; actor: Actor; height: number; outfit?: Outfit }) {
  return p.url.toLowerCase().endsWith('.vrm') ? <VrmCharacter {...p} /> : <GlbCharacter {...p} />;
}

let shadowTex: THREE.Texture | null = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.6)');
  grad.addColorStop(0.4, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

useGLTF.preload(ANIMS);
