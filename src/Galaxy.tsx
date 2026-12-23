import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createDustGeometry, createGlowGeometry, createStarGeometry, DISK_SIZE, sourceIdentity, starPoint } from './galaxyShape';
import { cloudFragment, diskFragment, diskVertex, sheetFragment, sheetVertex, dustFragment, dustVertex, finishFragment, glowFragment, glowVertex, screenVertex, starFragment, starVertex } from './shaders';
import type { Memorial } from './types';

const ignoreRaycast = () => undefined;
/** Soft clouds overlap heavily, so they are drawn on their own layer at a quarter of the resolution. */
const CLOUD_LAYER = 1;
const CLOUD_SCALE = 0.25;
/** Phones in either orientation. */
const PHONE = '(max-width: 760px), (pointer: coarse) and (max-height: 500px)';
/** How far a finger may carry the view from the heart of the galaxy. */
const REACH = 17;

function createLightMaterial(vertexShader: string, fragmentShader: string) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

/** Paints the gas filaments into a texture once, instead of recomputing the noise every frame. */
function paintGas(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) {
  const [width, height] = DISK_SIZE;
  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, 2);
  camera.position.z = 1;
  const geometry = new THREE.PlaneGeometry(width, height);
  const material = createLightMaterial(diskVertex, diskFragment);
  material.blending = THREE.NoBlending;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geometry, material));
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(target);
  gl.render(scene, camera);
  gl.setRenderTarget(previous);
  geometry.dispose();
  material.dispose();
}

/** Light and fine dust. Every star that can be approached or opened is a person and lives in StarField. */
function GalaxyLight({ compact, light }: { compact: boolean; light: boolean }) {
  const gl = useThree((state) => state.gl);
  const clouds = useMemo(() => createGlowGeometry(compact ? 40 : 56), [compact]);
  const dust = useMemo(() => createDustGeometry(compact ? 26000 : 70000), [compact]);
  const dustMaterial = useMemo(() => createLightMaterial(dustVertex, dustFragment), []);
  const cloudMaterial = useMemo(() => createLightMaterial(glowVertex, glowFragment), []);
  const gas = useMemo(() => {
    const width = compact ? 1024 : 2048;
    return new THREE.WebGLRenderTarget(width, width * 0.75, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
  }, [compact]);
  const sheetMaterial = useMemo(() => {
    const material = createLightMaterial(sheetVertex, sheetFragment);
    material.uniforms.uGas = { value: gas.texture };
    return material;
  }, [gas]);

  useEffect(() => {
    const paint = () => paintGas(gl, gas);
    paint();
    // Phones may drop the graphics context in the background; the painting has to be redone.
    gl.domElement.addEventListener('webglcontextrestored', paint);
    return () => {
      gl.domElement.removeEventListener('webglcontextrestored', paint);
      gas.dispose();
    };
  }, [gl, gas]);
  // The grains are stored in random order, so drawing fewer thins them evenly.
  useEffect(() => { dust.setDrawRange(0, light ? dust.attributes.position.count / 2 : Infinity); }, [dust, light]);
  useFrame((state) => { dustMaterial.uniforms.uPixelRatio.value = state.gl.getPixelRatio(); });

  return <>
    <mesh geometry={clouds} material={cloudMaterial} layers={CLOUD_LAYER} raycast={ignoreRaycast} frustumCulled={false} />
    <mesh material={sheetMaterial} raycast={ignoreRaycast} frustumCulled={false}>
      <planeGeometry args={DISK_SIZE} />
    </mesh>
    <points geometry={dust} material={dustMaterial} raycast={ignoreRaycast} frustumCulled={false} />
  </>;
}

/** Glow, tone and vignette. A positive frame priority hands rendering over to the composer. */
function Finish({ compact }: { compact: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const ratio = useThree((state) => state.viewport.dpr);
  const fade = useRef(0);
  const passes = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const composer = new EffectComposer(gl, target);
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), compact ? 0.26 : 0.3, 0.25, 0.1);
    const finish = new ShaderPass(new THREE.ShaderMaterial({
      vertexShader: screenVertex,
      fragmentShader: finishFragment,
      toneMapped: false,
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 0 }, uExposure: { value: 1.35 } },
    }));
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(finish);
    const clouds = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const cloudSheet = createLightMaterial(screenVertex, cloudFragment);
    cloudSheet.uniforms.tDiffuse = { value: clouds.texture };
    return { composer, bloom, finish, clouds, cloudSheet };
  }, [gl, scene, camera, compact]);

  useEffect(() => {
    passes.composer.setPixelRatio(ratio);
    passes.composer.setSize(size.width, size.height);
    // The glow is blurry by nature: computing it from half the pixels is four times cheaper.
    passes.bloom.setSize(size.width * ratio * 0.5, size.height * ratio * 0.5);
    const scale = ratio * CLOUD_SCALE;
    passes.clouds.setSize(Math.ceil(size.width * scale), Math.ceil(size.height * scale));
  }, [passes, ratio, size.width, size.height]);
  useEffect(() => () => {
    passes.bloom.dispose();
    passes.finish.dispose();
    passes.composer.dispose();
    passes.clouds.dispose();
    passes.cloudSheet.dispose();
  }, [passes]);

  useFrame((state, delta) => {
    fade.current += (1 - fade.current) * (1 - Math.exp(-delta * 1.6));
    passes.finish.uniforms.uTime.value = state.clock.elapsedTime;
    passes.finish.uniforms.uFade.value = fade.current;

    const { background } = scene;
    scene.background = null;
    camera.layers.set(CLOUD_LAYER);
    gl.setRenderTarget(passes.clouds);
    gl.setClearColor('#000000');
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    camera.layers.set(0);
    scene.background = background;

    passes.composer.render(delta);
  }, 1);
  return <mesh material={passes.cloudSheet} raycast={ignoreRaycast} frustumCulled={false}>
    <planeGeometry args={[2, 2]} />
  </mesh>;
}

function StarField({ people, selected, onSelect, controls, galaxyRotation, travel }: {
  travel: RefObject<boolean> & { current: boolean };
  people: Memorial[];
  selected: Memorial | null;
  onSelect: (person: Memorial) => void;
  controls: RefObject<any>;
  galaxyRotation: RefObject<THREE.Group>;
}) {
  const { camera } = useThree();
  const selectedIdentity = selected ? sourceIdentity(selected) : null;
  useEffect(() => { travel.current = true; }, [selectedIdentity, travel]);

  const geometry = useMemo(() => createStarGeometry(people), [people]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: starVertex,
    fragmentShader: starFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSelected: { value: -1 }, uTime: { value: 0 }, uPixelRatio: { value: 1 }, uFocal: { value: 1000 },
    },
    toneMapped: false,
  }), []);
  const selectedIndex = selectedIdentity === null
    ? -1
    : people.findIndex((person) => sourceIdentity(person) === selectedIdentity);

  useFrame((state, delta) => {
    material.uniforms.uSelected.value = selectedIndex;
    const ratio = state.gl.getPixelRatio();
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uPixelRatio.value = ratio;
    material.uniforms.uFocal.value = state.size.height * ratio * 0.5
      / Math.tan(THREE.MathUtils.degToRad((state.camera as THREE.PerspectiveCamera).fov / 2));
    if (!travel.current) return;

    const target = new THREE.Vector3(0, 0, 0);
    const destination = new THREE.Vector3(0, -10, 28);
    if (selected && selectedIndex >= 0) {
      const position = new THREE.Vector3(...starPoint(selected));
      position.applyAxisAngle(new THREE.Vector3(0, 0, 1), galaxyRotation.current?.rotation.z ?? 0);
      target.copy(position);
      destination.set(position.x + 0.08, position.y - 1.1, position.z + 3.4);
    }
    const easing = 1 - Math.exp(-delta * (selected ? 1.25 : 0.8));
    camera.position.lerp(destination, easing);
    if (controls.current) {
      controls.current.target.lerp(target, easing);
      controls.current.update();
    } else camera.lookAt(target);
    if (camera.position.distanceTo(destination) < 0.035 &&
      (!controls.current || controls.current.target.distanceTo(target) < 0.025)) travel.current = false;
  });

  const clickStar = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    // Open the star nearest to the pointer, not merely the one nearest to the camera.
    let index = event.index;
    let nearest = Infinity;
    for (const hit of event.intersections) {
      if (hit.object !== event.eventObject || hit.index === undefined) continue;
      const offset = (hit.distanceToRay ?? 0) / Math.max(0.1, hit.distance);
      if (offset < nearest) { nearest = offset; index = hit.index; }
    }
    if (index !== undefined && people[index]) onSelect(people[index]);
  };

  return <points geometry={geometry} material={material} frustumCulled={false}
    onClick={clickStar}
    onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
    onPointerOut={() => { document.body.style.cursor = ''; }} />;
}

function Scene({ people, selected, onSelect, onZoomChange, resetSignal, light, compact }: {
  compact: boolean;
  light: boolean;
  people: Memorial[];
  selected: Memorial | null;
  onSelect: (person: Memorial) => void;
  onZoomChange: (zoomed: boolean) => void;
  resetSignal: number;
}) {
  const clock = useThree((state) => state.clock);
  const controls = useRef<any>(null);
  const galaxyRotation = useRef<THREE.Group>(null!);
  const rotationEpoch = useRef(0);
  const zoomed = useRef(false);
  const travel = useRef(false);

  useFrame((state) => {
    if (compact && controls.current) {
      // Two fingers can move the view, but never so far that the galaxy is lost.
      const { target: centre } = controls.current as { target: THREE.Vector3 };
      const length = centre.length();
      if (length > REACH) {
        const back = centre.clone().multiplyScalar(REACH / length - 1);
        centre.add(back);
        state.camera.position.add(back);
      }
    }
    if (galaxyRotation.current) galaxyRotation.current.rotation.z = (state.clock.elapsedTime - rotationEpoch.current) * 0.0038;
    const target = controls.current?.target;
    const distance = target ? state.camera.position.distanceTo(target) : state.camera.position.length();
    const nextZoomed = zoomed.current ? distance < 24 : distance < 20.5;
    if (nextZoomed !== zoomed.current) {
      zoomed.current = nextZoomed;
      onZoomChange(nextZoomed);
    }
  });
  useEffect(() => () => { if (zoomed.current) onZoomChange(false); }, [onZoomChange]);
  useEffect(() => {
    if (resetSignal > 0) {
      rotationEpoch.current = clock.elapsedTime;
      if (galaxyRotation.current) galaxyRotation.current.rotation.z = 0;
      controls.current?.reset();
    }
  }, [clock, resetSignal]);

  return <>
    <color attach="background" args={['#010106']} />
    <group ref={galaxyRotation}>
      <GalaxyLight compact={compact} light={light} />
      {people.length > 0 && <StarField people={people} selected={selected} onSelect={onSelect} controls={controls} galaxyRotation={galaxyRotation} travel={travel} />}
    </group>
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={compact ? 0.1 : 0.075}
      rotateSpeed={compact ? 0.8 : 0.32} zoomSpeed={compact ? 1.35 : 0.92} minDistance={1.35} maxDistance={68}
      enablePan={compact}
      // On phones a touch takes over at once instead of wrestling with the automatic flight.
      onStart={() => { if (compact) travel.current = false; }} />
    <Finish compact={compact} />
  </>;
}

function useCompactViewport() {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return compact;
}

export default function Galaxy({ people, selected, onSelect, onZoomChange, resetSignal }: {
  people: Memorial[];
  selected: Memorial | null;
  onSelect: (person: Memorial) => void;
  onZoomChange: (zoomed: boolean) => void;
  resetSignal: number;
}) {
  const compact = useCompactViewport();
  // Phones that report little memory start one step lower, so the first seconds are smooth too.
  const [quality, setQuality] = useState(() => (compact && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ? 0.8 : 1));
  const floor = compact ? 0.4 : 0.6;
  const capped = useRef<{ fps: number; quality: number } | 'yes' | null>(null);
  const lowerQuality = (fps: number) => {
    if (capped.current === 'yes') return;
    const before = capped.current;
    // Battery-saving modes hold phones at 30 frames; a softer picture would not make them faster.
    if (compact && before && fps > 27 && fps < 32 && Math.abs(fps - before.fps) < 2) {
      capped.current = 'yes';
      setQuality(before.quality);
      return;
    }
    capped.current = { fps, quality };
    setQuality(Math.max(floor, quality - 0.2));
  };
  const sharpest = Math.min(window.devicePixelRatio || 1, 1.5);
  return <Canvas className="galaxy-canvas" flat dpr={Math.max(compact ? 0.6 : 0.75, sharpest * quality)}
    camera={{ position: [0, -10, 28], fov: 46, near: 0.1, far: 125 }}
    gl={{ antialias: false, alpha: false, stencil: false, powerPreference: compact ? 'low-power' : 'high-performance' }}
    onCreated={({ gl, raycaster }) => {
      gl.setClearColor('#010106');
      raycaster.params.Points = { threshold: 0.16 };
    }}>
    {/* Slow graphics cards trade a little sharpness for smooth movement. */}
    <PerformanceMonitor bounds={() => [48, 200]} onDecline={({ fps }) => lowerQuality(fps)} />
    <Suspense fallback={null}><Scene people={people} selected={selected} onSelect={onSelect} onZoomChange={onZoomChange} resetSignal={resetSignal} light={quality < 0.7} compact={compact} /></Suspense>
  </Canvas>;
}
