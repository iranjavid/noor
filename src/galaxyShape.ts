import * as THREE from 'three';
import { hasDedicatedStar } from './dedicated';
import type { Memorial } from './types';

/** The galaxy keeps its original plane (XY, facing the camera) and its original oval proportion. */
const GALAXY_RADIUS = 15.6;
const FLATTEN = 0.74;
const ARM_WINDING = 4.5;
/** Width and height of the gas sheet. */
export const DISK_SIZE: [number, number] = [38, 38 * FLATTEN];

type Random = () => number;
const white = new THREE.Color('#ffffff');

function hashText(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** Small deterministic generator, so every visit shows the same sky. */
function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(random: Random) {
  return Math.sqrt(-2 * Math.log(1 - random() * 0.9999)) * Math.cos(random() * Math.PI * 2);
}

const colorStops: [number, THREE.Color][] = [
  [0, new THREE.Color('#ffe9bf')],
  [1.7, new THREE.Color('#ffc06a')],
  [3.7, new THREE.Color('#ff6bab')],
  [6.4, new THREE.Color('#b45cf2')],
  [9.4, new THREE.Color('#6668f7')],
  [12, new THREE.Color('#3582ff')],
  [17, new THREE.Color('#2467dd')],
];

/** Gold at the heart, then rose, violet and finally blue at the rim. */
export function galaxyColor(radius: number, target = new THREE.Color()) {
  for (let i = 1; i < colorStops.length; i++) {
    const [end, endColor] = colorStops[i];
    if (radius <= end) {
      const [start, startColor] = colorStops[i - 1];
      return target.copy(startColor).lerp(endColor, (radius - start) / (end - start));
    }
  }
  return target.copy(colorStops[colorStops.length - 1][1]);
}

function armAngle(radius: number, arm: number) {
  return ARM_WINDING * Math.log(Math.max(radius, 0.35)) + arm * Math.PI;
}

export function sourceIdentity(person: Memorial) {
  return String(person.source_id ?? person.id);
}

/** A stable position derived only from the record's source ID. */
export function starPoint(person: Memorial): [number, number, number] {
  const random = createRandom(hashText(sourceIdentity(person)));
  const arm = random() < 0.5 ? 0 : 1;
  const radius = 1.1 + (1 - Math.pow(1 - random(), 0.7)) * (GALAXY_RADIUS - 1.1);
  const angle = armAngle(radius, arm);
  const scattered = radius * (1 + THREE.MathUtils.clamp(gaussian(random), -2.6, 2.6) * 0.115);
  const depth = gaussian(random) * (0.12 + 0.34 * Math.exp(-radius * 0.45) + radius * 0.02);
  return [Math.cos(angle) * scattered, Math.sin(angle) * scattered * FLATTEN, depth];
}

/** Exactly one star per person: the vertex count equals the number of records. */
export function createStarGeometry(people: Memorial[]) {
  const positions = new Float32Array(people.length * 3);
  const colors = new Float32Array(people.length * 3);
  const sizes = new Float32Array(people.length);
  const phases = new Float32Array(people.length);
  const indices = new Float32Array(people.length);
  const color = new THREE.Color();
  people.forEach((person, index) => {
    const point = starPoint(person);
    const random = createRandom(hashText(`${sourceIdentity(person)}:look`));
    positions.set(point, index * 3);
    galaxyColor(Math.hypot(point[0], point[1] / FLATTEN), color);
    const dedicated = hasDedicatedStar(sourceIdentity(person));
    if (dedicated) color.set('#ffb84d');
    colors.set([color.r, color.g, color.b], index * 3);
    sizes[index] = dedicated ? 0.58 : 0.19 + Math.pow(random(), 2.4) * 0.24;
    phases[index] = random();
    indices[index] = index;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aIndex', new THREE.BufferAttribute(indices, 1));
  return geometry;
}

/**
 * Unresolved starlight that makes the sky feel countless from afar. The grains are finer than any
 * named star, cannot be selected, and dissolve as the camera approaches, leaving only real people.
 */
export function createDustGeometry(count: number) {
  const random = createRandom(20260108);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const kind = random();
    const turn = random() * Math.PI * 2;
    let x: number;
    let y: number;
    let z: number;
    let power = 0.3 + Math.pow(random(), 2) * 0.9;
    if (kind < 0.07) {
      // Wide, faint halo around the disk.
      const lift = random() * 2 - 1;
      const reach = 14 + random() * 30;
      const flat = Math.sqrt(1 - lift * lift) * reach;
      [x, y, z] = [Math.cos(turn) * flat, Math.sin(turn) * flat, lift * reach];
      power *= 0.8;
    } else if (kind < 0.19) {
      const radius = Math.abs(gaussian(random)) * 1.7;
      [x, y, z] = [Math.cos(turn) * radius, Math.sin(turn) * radius * FLATTEN, gaussian(random) * 0.5 * Math.exp(-radius * 0.3)];
    } else if (kind < 0.36) {
      // Between the arms.
      const radius = Math.sqrt(random()) * GALAXY_RADIUS * 1.12;
      [x, y, z] = [Math.cos(turn) * radius, Math.sin(turn) * radius * FLATTEN, gaussian(random) * 0.4];
      power *= 0.7;
    } else {
      const radius = 0.7 + (1 - Math.pow(1 - random(), 0.72)) * (GALAXY_RADIUS + 1.4);
      const angle = armAngle(radius, random() < 0.5 ? 0 : 1);
      const scattered = radius * (1 + gaussian(random) * (0.07 + random() * 0.09));
      [x, y, z] = [Math.cos(angle) * scattered, Math.sin(angle) * scattered * FLATTEN, gaussian(random) * (0.12 + radius * 0.022)];
    }
    positions.set([x, y, z], i * 3);
    galaxyColor(Math.hypot(x, y / FLATTEN), color).lerp(white, 0.3);
    colors.set([color.r * power, color.g * power, color.b * power], i * 3);
    sizes[i] = 1.3 + Math.pow(random(), 5) * 1.3;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geometry;
}

/** Overlapping soft clouds along the arms; they give the disk volume from every angle. */
export function createGlowGeometry(perArm: number) {
  const random = createRandom(57);
  const centers: number[] = [];
  const colors: number[] = [];
  const radii: number[] = [];
  const color = new THREE.Color();
  const add = (x: number, y: number, z: number, radius: number, power: number) => {
    galaxyColor(Math.hypot(x, y / FLATTEN), color);
    centers.push(x, y, z);
    colors.push(color.r * power, color.g * power, color.b * power);
    radii.push(radius);
  };
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < perArm; i++) {
      const t = (i + random()) / perArm;
      const radius = 0.7 + Math.pow(t, 0.85) * (GALAXY_RADIUS - 0.7);
      const angle = armAngle(radius, arm);
      const scattered = radius * (1 + gaussian(random) * 0.055);
      const fade = 1 - THREE.MathUtils.smoothstep(t, 0.55, 1);
      add(Math.cos(angle) * scattered, Math.sin(angle) * scattered * FLATTEN, gaussian(random) * 0.12,
        0.75 + radius * 0.2, (0.55 + random() * 0.75) * fade * 90 / perArm);
    }
  }
  add(0, 0, 0, 3.8, 7);
  add(0, 0, 0, 1.9, 42);

  const quad = new THREE.PlaneGeometry(2, 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(centers), 3));
  geometry.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('aRadius', new THREE.InstancedBufferAttribute(new Float32Array(radii), 1));
  geometry.instanceCount = radii.length;
  return geometry;
}
