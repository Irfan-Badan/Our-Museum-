import * as THREE from 'three';

export const strip = (n: string) => n.replace(/^mixamorig:?/, '');

/** Mixamo bone name → VRM humanoid bone name. */
export const MIXAMO_TO_VRM: Record<string, string> = {
  Hips: 'hips', Spine: 'spine', Spine1: 'chest', Spine2: 'upperChest', Neck: 'neck', Head: 'head',
  LeftShoulder: 'leftShoulder', LeftArm: 'leftUpperArm', LeftForeArm: 'leftLowerArm', LeftHand: 'leftHand',
  RightShoulder: 'rightShoulder', RightArm: 'rightUpperArm', RightForeArm: 'rightLowerArm', RightHand: 'rightHand',
  LeftUpLeg: 'leftUpperLeg', LeftLeg: 'leftLowerLeg', LeftFoot: 'leftFoot', LeftToeBase: 'leftToes',
  RightUpLeg: 'rightUpperLeg', RightLeg: 'rightLowerLeg', RightFoot: 'rightFoot', RightToeBase: 'rightToes',
  LeftHandThumb1: 'leftThumbMetacarpal', LeftHandThumb2: 'leftThumbProximal', LeftHandThumb3: 'leftThumbDistal',
  LeftHandIndex1: 'leftIndexProximal', LeftHandIndex2: 'leftIndexIntermediate', LeftHandIndex3: 'leftIndexDistal',
  LeftHandMiddle1: 'leftMiddleProximal', LeftHandMiddle2: 'leftMiddleIntermediate', LeftHandMiddle3: 'leftMiddleDistal',
  LeftHandRing1: 'leftRingProximal', LeftHandRing2: 'leftRingIntermediate', LeftHandRing3: 'leftRingDistal',
  LeftHandPinky1: 'leftLittleProximal', LeftHandPinky2: 'leftLittleIntermediate', LeftHandPinky3: 'leftLittleDistal',
  RightHandThumb1: 'rightThumbMetacarpal', RightHandThumb2: 'rightThumbProximal', RightHandThumb3: 'rightThumbDistal',
  RightHandIndex1: 'rightIndexProximal', RightHandIndex2: 'rightIndexIntermediate', RightHandIndex3: 'rightIndexDistal',
  RightHandMiddle1: 'rightMiddleProximal', RightHandMiddle2: 'rightMiddleIntermediate', RightHandMiddle3: 'rightMiddleDistal',
  RightHandRing1: 'rightRingProximal', RightHandRing2: 'rightRingIntermediate', RightHandRing3: 'rightRingDistal',
  RightHandPinky1: 'rightLittleProximal', RightHandPinky2: 'rightLittleIntermediate', RightHandPinky3: 'rightLittleDistal',
};

/** Rotation of `obj` relative to `root` (scale ignored). */
function rootQuat(obj: THREE.Object3D, root: THREE.Object3D) {
  const q = new THREE.Quaternion();
  let o: THREE.Object3D | null = obj;
  while (o && o !== root) {
    q.premultiply(o.quaternion);
    o = o.parent;
  }
  return q;
}

/**
 * Retarget Mixamo clips onto another skeleton whose bones may be oriented differently.
 * Each bone's motion is taken as a rotation delta from its rest pose in model space and
 * re-applied on top of the target bone's own rest pose. Rotations only (in-place motion).
 * `keyOf` maps a target node to its Mixamo bone name ('' = not a mapped bone).
 */
export function retarget(
  clips: THREE.AnimationClip[],
  srcRoot: THREE.Object3D,
  tgtRoot: THREE.Object3D,
  tgtHips: THREE.Object3D,
  keyOf: (o: THREE.Object3D) => string,
) {
  const src = new Map<string, THREE.Object3D>();
  srcRoot.traverse((o) => {
    if ((o as THREE.Bone).isBone) src.set(strip(o.name), o);
  });
  const srcRestW = new Map<string, THREE.Quaternion>();
  src.forEach((o, n) => srcRestW.set(n, rootQuat(o, srcRoot)));

  // target nodes in parent-before-child order
  const tgt: { obj: THREE.Object3D; key: string; parentIdx: number; restL: THREE.Quaternion; restW: THREE.Quaternion }[] = [];
  const index = new Map<THREE.Object3D, number>();
  tgtHips.traverse((o) => {
    index.set(o, tgt.length);
    tgt.push({ obj: o, key: keyOf(o), parentIdx: o.parent ? (index.get(o.parent) ?? -1) : -1, restL: o.quaternion.clone(), restW: rootQuat(o, tgtRoot) });
  });
  const tgtBaseW = rootQuat(tgtHips.parent!, tgtRoot);
  const srcHips = src.get('Hips');
  const srcBaseW = srcHips?.parent ? rootQuat(srcHips.parent, srcRoot) : new THREE.Quaternion();

  return clips.map((clip) => {
    const interps = new Map<string, THREE.Interpolant>();
    let times: ArrayLike<number> = [0];
    for (const t of clip.tracks) {
      if (!t.name.endsWith('.quaternion')) continue;
      const bone = strip(t.name.slice(0, -'.quaternion'.length));
      interps.set(bone, (t as unknown as { createInterpolant(): THREE.Interpolant }).createInterpolant());
      if (t.times.length > times.length) times = t.times;
    }
    const srcW = new Map<string, THREE.Quaternion>();
    const out = tgt.map(() => [] as number[]);
    const tgtW = tgt.map(() => new THREE.Quaternion());
    const q = new THREE.Quaternion();
    const d = new THREE.Quaternion();

    for (let f = 0; f < times.length; f++) {
      const time = times[f];
      srcW.clear();
      srcHips?.traverse((o) => {
        const n = strip(o.name);
        const it = interps.get(n);
        if (it) {
          const v = it.evaluate(time);
          q.set(v[0], v[1], v[2], v[3]).normalize();
        } else q.copy(o.quaternion);
        const parentW = o === srcHips ? srcBaseW : (srcW.get(strip(o.parent!.name)) ?? srcBaseW);
        srcW.set(n, parentW.clone().multiply(q));
      });
      tgt.forEach((b, i) => {
        const parentW = b.parentIdx >= 0 ? tgtW[b.parentIdx] : tgtBaseW;
        const sw = srcW.get(b.key);
        const srest = srcRestW.get(b.key);
        if (b.key && sw && srest && interps.has(b.key)) {
          d.copy(sw).multiply(srest.clone().invert()); // model-space delta from rest
          tgtW[i].copy(d).multiply(b.restW);
        } else tgtW[i].copy(parentW).multiply(b.restL);
        q.copy(parentW).invert().multiply(tgtW[i]);
        out[i].push(q.x, q.y, q.z, q.w);
      });
    }
    const tracks = tgt
      .map((b, i) => (b.key && interps.has(b.key) ? new THREE.QuaternionKeyframeTrack(`${b.obj.name}.quaternion`, Array.from(times), out[i]) : null))
      .filter((t): t is THREE.QuaternionKeyframeTrack => !!t);
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _w = new THREE.Quaternion();
const _p = new THREE.Quaternion();

/** Rotate `bone` (in world space) so the direction bone→child points along `dir`, blended by t. */
export function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, t: number) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, dir);
  bone.getWorldQuaternion(_w);
  _q.multiply(_w);
  bone.parent!.getWorldQuaternion(_p).invert();
  _p.multiply(_q);
  bone.quaternion.slerp(_p, t);
  bone.updateMatrixWorld(true);
}

/** Seated pose, in the character's own space (+z forward, +x = the character's left). */
export const SIT: [string, string, [number, number, number]][] = [
  ['LeftUpLeg', 'LeftLeg', [0.12, -0.08, 1]],
  ['LeftLeg', 'LeftFoot', [0.03, -1, 0.1]],
  ['RightUpLeg', 'RightLeg', [-0.12, -0.08, 1]],
  ['RightLeg', 'RightFoot', [-0.03, -1, 0.1]],
  ['LeftArm', 'LeftForeArm', [0.16, -0.94, 0.28]],
  ['LeftForeArm', 'LeftHand', [-0.2, -0.42, 1]],
  ['RightArm', 'RightForeArm', [-0.16, -0.94, 0.28]],
  ['RightForeArm', 'RightHand', [0.2, -0.42, 1]],
];
