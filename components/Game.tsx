import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameStatus, HudEvent, HudSnapshot, MobileInputState, RadiationKind, RunSummary } from '../types';
import {
  ARENA_RADIUS,
  CRITICALITY_TARGET,
  GRAVITY,
  PLAYER_COLLISION_RADIUS,
  PLAYER_JUMP_VELOCITY,
  RADIATION_SPECS,
  REACTOR_CORE_RADIUS,
  STORAGE_HIGHEST_LEVEL_KEY,
  STORAGE_WINS_KEY,
  createEmptyCounts,
  getDecayStage,
  getMaxActiveRamForLevel,
  getPlayerSpeedForLevel,
  getRamTargetForLevel,
} from '../constants';
import { createTechnicianRig } from '../game/technicianModel';
import { createReactorHall } from '../game/reactorHall';
import { createRadiationField } from '../game/radiationParticles';
import { createRamBagField } from '../game/ramBags';
import { GeigerAudioEngine } from '../game/audio';
import {
  hapticDeath,
  hapticLevelClear,
  hapticRadiationHit,
  hapticRamPickup,
} from '../hooks/useAndroidFeatures';

interface GameProps {
  status: GameStatus;
  isPaused: boolean;
  level: number;
  runNonce: number;
  isMuted: boolean;
  mobileInputRef: React.MutableRefObject<MobileInputState>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunEnd: (summary: RunSummary) => void;
}

// Pre-allocated math helpers outside render loop (zero GC in per-frame tick)
const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLookSmooth = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function Game({
  status,
  isPaused,
  level,
  runNonce,
  isMuted,
  mobileInputRef,
  onHudUpdate,
  onRunEnd,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const statusRef = useRef<GameStatus>(status);
  const pausedRef = useRef<boolean>(isPaused);
  const levelRef = useRef<number>(level);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onRunEndRef = useRef(onRunEnd);
  const audioRef = useRef<GeigerAudioEngine | null>(null);
  const resetHandlerRef = useRef<((targetLevel: number) => void) | null>(null);

  statusRef.current = status;
  pausedRef.current = isPaused;
  levelRef.current = level;
  onHudUpdateRef.current = onHudUpdate;
  onRunEndRef.current = onRunEnd;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.setMuted(isMuted || isPaused);
    }
  }, [isMuted, isPaused]);

  useEffect(() => {
    if (runNonce > 0 && resetHandlerRef.current) {
      resetHandlerRef.current(level);
    }
  }, [runNonce, level]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    // Scene & horizon-matched industrial containment fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d1420);
    scene.fog = new THREE.FogExp2(0x0d1420, 0.0105);

    // Studio IBL environment map via RoomEnvironment on EVERY device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera (Wide third-person perspective)
    const camera = new THREE.PerspectiveCamera(
      66,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      140
    );

    // Balanced 3-Point Industrial Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xbcd8ff, 0x262b35, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(16, 22, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 64;
    const shadowBound = 24;
    keyLight.shadow.camera.left = -shadowBound;
    keyLight.shadow.camera.right = shadowBound;
    keyLight.shadow.camera.top = shadowBound;
    keyLight.shadow.camera.bottom = -shadowBound;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    rimLight.position.set(-14, 12, -16);
    scene.add(rimLight);

    // Build 3D World Modules
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const hall = createReactorHall(maxAnisotropy, isSoftwareGl);
    scene.add(hall.group);

    const technician = createTechnicianRig(maxAnisotropy);
    scene.add(technician.root);

    const radiationField = createRadiationField(hall.pillars, hall.platforms);
    scene.add(radiationField.group);

    const ramField = createRamBagField(hall.pillars, hall.platforms, maxAnisotropy);
    scene.add(ramField.group);

    const audio = new GeigerAudioEngine();
    audio.setMuted(isMuted);
    audioRef.current = audio;

    // Mutable gameplay state inside loop
    const player = {
      x: 0,
      y: 0,
      z: 11.5,
      vy: 0,
      facingYaw: Math.PI,
      onGround: true,
    };

    let cameraYaw = 0;
    let cameraPitch = 0.42;
    let cameraDistance = 10.4;
    let targetCameraDistance = 10.4;
    let menuOrbitAngle = 0.45;

    let activeLevel = Math.max(1, levelRef.current);
    let activeRamTarget = getRamTargetForLevel(activeLevel);
    let ramCollected = 0;
    let dose = 0;
    let counts = createEmptyCounts();
    let elapsedRunSeconds = 0;
    let runOutcome: 'none' | 'win' | 'death' = 'none';
    let eventCounter = 0;
    let damageFlashId = 0;
    let lastEvent: HudEvent | null = null;
    let hudEmitTimer = 0;
    let contextLost = false;

    const resetRunState = (targetLevel: number) => {
      activeLevel = Math.max(1, Math.floor(targetLevel));
      activeRamTarget = getRamTargetForLevel(activeLevel);
      const maxActiveRam = getMaxActiveRamForLevel(activeLevel);

      player.x = 0;
      player.y = 0;
      player.z = 11.5;
      player.vy = 0;
      player.facingYaw = Math.PI;
      player.onGround = true;
      cameraYaw = 0;
      cameraPitch = 0.42;
      targetCameraDistance = 10.4;
      ramCollected = 0;
      dose = 0;
      counts = createEmptyCounts();
      elapsedRunSeconds = 0;
      runOutcome = 'none';
      lastEvent = null;
      radiationField.reset(activeLevel);
      ramField.reset(activeRamTarget, maxActiveRam);
      technician.root.position.set(player.x, player.y, player.z);
      technician.root.rotation.y = player.facingYaw;
      audio.unlock();
      onHudUpdateRef.current({
        level: activeLevel,
        ramCollected: 0,
        ramTarget: activeRamTarget,
        dose: 0,
        maxDose: CRITICALITY_TARGET,
        decayStage: 'Nominal',
        counts: { ...counts },
        cpm: 60,
        kEff: 0.65,
        elapsedSeconds: 0,
        damageFlashId,
        lastEvent: null,
      });
    };

    resetHandlerRef.current = resetRunState;

    // Position camera nicely on frame 0
    technician.root.position.set(player.x, player.y, player.z);
    technician.root.rotation.y = player.facingYaw;
    _camLookSmooth.set(player.x, player.y + 1.4, player.z);
    camera.position.set(player.x + 3.2, 2.9, player.z + 4.8);
    camera.lookAt(_camLookSmooth);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Input Handling ---
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }
      keys.add(code);
      audio.unlock();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onWindowBlur = () => {
      keys.clear();
    };

    // Multi-touch pointer tracking for simultaneous thumbstick + camera orbit + pinch-to-zoom
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist: number | null = null;

    const getPinchDistance = (): number | null => {
      if (activePointers.size < 2) return null;
      const iter = activePointers.values();
      const p1 = iter.next().value;
      const p2 = iter.next().value;
      if (!p1 || !p2) return null;
      return Math.hypot(p1.x - p2.x, p1.y - p2.y);
    };

    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      if (e.button === 0 || e.pointerType === 'touch' || e.pointerType === 'pen') {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size >= 2) {
          lastPinchDist = getPinchDistance();
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const prev = activePointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (statusRef.current !== 'playing' || pausedRef.current) return;

      if (activePointers.size === 1) {
        const sensitivity = e.pointerType === 'touch' ? 0.0075 : 0.006;
        cameraYaw -= dx * sensitivity;
        cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.0045, 0.14, 0.72);
      } else if (activePointers.size >= 2) {
        const currentDist = getPinchDistance();
        if (currentDist !== null && lastPinchDist !== null) {
          const delta = currentDist - lastPinchDist;
          targetCameraDistance = THREE.MathUtils.clamp(
            targetCameraDistance - delta * 0.025,
            6.5,
            16.0
          );
        }
        lastPinchDist = currentDist;
      }
    };
    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = null;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (statusRef.current !== 'playing' || pausedRef.current) return;
      e.preventDefault();
      targetCameraDistance = THREE.MathUtils.clamp(
        targetCameraDistance + e.deltaY * 0.008,
        6.5,
        16.0
      );
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };

    let orientationTimer = 0;
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const onOrientationChange = () => {
      onResize();
      window.clearTimeout(orientationTimer);
      orientationTimer = window.setTimeout(onResize, 180);
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const getSupportHeightAt = (x: number, z: number, currentY: number): number => {
      let support = 0;
      for (const plat of hall.platforms) {
        if (
          Math.abs(x - plat.x) <= plat.halfW + PLAYER_COLLISION_RADIUS * 0.5 &&
          Math.abs(z - plat.z) <= plat.halfD + PLAYER_COLLISION_RADIUS * 0.5
        ) {
          if (currentY >= plat.topY - 0.35) {
            support = Math.max(support, plat.topY);
          }
        }
      }
      return support;
    };

    const resolveHorizontalCollisions = () => {
      const distFromOrigin = Math.hypot(player.x, player.z);
      const maxR = ARENA_RADIUS - PLAYER_COLLISION_RADIUS;
      if (distFromOrigin > maxR && distFromOrigin > 0.0001) {
        const s = maxR / distFromOrigin;
        player.x *= s;
        player.z *= s;
      }

      const minCoreR = REACTOR_CORE_RADIUS + PLAYER_COLLISION_RADIUS + 0.15;
      if (distFromOrigin < minCoreR) {
        const nx = distFromOrigin > 0.0001 ? player.x / distFromOrigin : 0;
        const nz = distFromOrigin > 0.0001 ? player.z / distFromOrigin : 1;
        player.x = nx * minCoreR;
        player.z = nz * minCoreR;
      }

      for (const p of hall.pillars) {
        const dx = player.x - p.x;
        const dz = player.z - p.z;
        const d = Math.hypot(dx, dz);
        const minD = p.radius + PLAYER_COLLISION_RADIUS;
        if (d < minD && d > 0.0001) {
          const nx = dx / d;
          const nz = dz / d;
          player.x = p.x + nx * minD;
          player.z = p.z + nz * minD;
        }
      }

      for (const plat of hall.platforms) {
        if (player.y < plat.topY - 0.25) {
          const dx = player.x - plat.x;
          const dz = player.z - plat.z;
          const overlapX = plat.halfW + PLAYER_COLLISION_RADIUS - Math.abs(dx);
          const overlapZ = plat.halfD + PLAYER_COLLISION_RADIUS - Math.abs(dz);
          if (overlapX > 0 && overlapZ > 0) {
            if (overlapX < overlapZ) {
              player.x += dx >= 0 ? overlapX : -overlapX;
            } else {
              player.z += dz >= 0 ? overlapZ : -overlapZ;
            }
          }
        }
      }
    };

    const finishRun = (outcome: 'win' | 'death') => {
      if (runOutcome !== 'none') return;
      runOutcome = outcome;

      let isNewBestLevel = false;
      if (outcome === 'win') {
        audio.playVictory();
        hapticLevelClear();
        try {
          const prevHighest = Number(window.localStorage.getItem(STORAGE_HIGHEST_LEVEL_KEY) || '0');
          if (activeLevel > prevHighest) {
            window.localStorage.setItem(STORAGE_HIGHEST_LEVEL_KEY, String(activeLevel));
            isNewBestLevel = true;
          }
          const prevWins = Number(window.localStorage.getItem(STORAGE_WINS_KEY) || '0');
          window.localStorage.setItem(STORAGE_WINS_KEY, String(prevWins + 1));
        } catch {
          // ignore storage errors
        }
      } else {
        audio.playCriticalityDeath();
        hapticDeath();
      }

      const totalExposures = Object.values(counts).reduce((a, b) => a + b, 0);
      onRunEndRef.current({
        outcome,
        level: activeLevel,
        ramCollected,
        ramTarget: activeRamTarget,
        dose,
        elapsedSeconds: elapsedRunSeconds,
        counts: { ...counts },
        totalExposures,
        isNewBestLevel,
        zeroRamFailure: outcome === 'death' && ramCollected === 0,
      });
    };

    // --- Main Loop with Software-WebGL afterDraw Pacing ---
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const rawDt = clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      const elapsed = clock.elapsedTime;
      const mode = statusRef.current;

      // Freeze simulation cleanly when paused (e.g., Android backgrounding or Back button)
      if (mode === 'playing' && pausedRef.current) {
        keys.clear();
        activePointers.clear();
        lastPinchDist = null;
        if (!contextLost) {
          renderer.render(scene, camera);
        }
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = window.requestAnimationFrame(tick);
        }
        return;
      }

      let speedRatio = 0;
      const doseRatio = Math.min(1, dose / CRITICALITY_TARGET);

      if (mode === 'playing') {
        elapsedRunSeconds += dt;

        if (keys.has('KeyQ')) cameraYaw += 1.9 * dt;
        if (keys.has('KeyE')) cameraYaw -= 1.9 * dt;

        const touch = mobileInputRef.current;
        if (touch.recenterCamera) {
          touch.recenterCamera = false;
          cameraYaw = player.facingYaw + Math.PI;
          cameraPitch = 0.42;
        }

        let inputX = 0;
        let inputZ = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;

        if (Math.abs(touch.moveX) > 0.08 || Math.abs(touch.moveZ) > 0.08) {
          inputX += touch.moveX;
          inputZ += touch.moveZ;
        }

        _forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
        _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
        _moveDir.set(0, 0, 0).addScaledVector(_forward, -inputZ).addScaledVector(_right, inputX);

        const moveLen = _moveDir.length();
        if (moveLen > 0.01) {
          _moveDir.divideScalar(Math.max(1, moveLen));
          speedRatio = Math.min(1, moveLen);
          // Base speed increases gradually with level; slight sluggishness as radiation decay sets in
          const effectiveSpeed = getPlayerSpeedForLevel(activeLevel) * (1 - doseRatio * 0.18);
          player.x += _moveDir.x * effectiveSpeed * dt;
          player.z += _moveDir.z * effectiveSpeed * dt;

          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let deltaYaw = targetYaw - player.facingYaw;
          while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
          while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
          player.facingYaw += deltaYaw * (1 - Math.exp(-13 * dt));

          if (activePointers.size === 0 && Math.abs(inputX) > 0.1 && Math.abs(inputZ) <= 0.1) {
            cameraYaw -= inputX * 0.45 * dt;
          }
        }

        if ((keys.has('Space') || touch.jump) && player.onGround) {
          player.vy = PLAYER_JUMP_VELOCITY;
          player.onGround = false;
        }

        const supportY = getSupportHeightAt(player.x, player.z, player.y);
        player.vy -= GRAVITY * dt;
        player.y += player.vy * dt;
        if (player.y <= supportY) {
          player.y = supportY;
          player.vy = 0;
          player.onGround = true;
        } else {
          player.onGround = false;
        }

        resolveHorizontalCollisions();
      } else if (mode === 'menu') {
        player.x = 0;
        player.y = 0;
        player.z = 11.2;
        player.facingYaw = 0.25;
      } else {
        // Settle onto floor after win or death
        const supportY = getSupportHeightAt(player.x, player.z, player.y);
        if (player.y > supportY) {
          player.vy -= GRAVITY * dt;
          player.y = Math.max(supportY, player.y + player.vy * dt);
        }
        if (mode === 'win') {
          const toCoreYaw = Math.atan2(-player.x, -player.z);
          let dYaw = toCoreYaw - player.facingYaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          player.facingYaw += dYaw * (1 - Math.exp(-5 * dt));
        }
      }

      // Sync technician transform & contact shadow
      technician.root.position.set(player.x, player.y, player.z);
      technician.root.rotation.y = player.facingYaw;
      const shadowScale = Math.max(0.55, 1 - player.y * 0.12);
      technician.contactShadow.scale.set(shadowScale, shadowScale, 1);
      technician.contactShadow.position.y = Math.max(0.02, -player.y + 0.02);

      const isActivePlay = mode === 'playing' && runOutcome === 'none';
      let eventHappenedThisFrame = false;
      let hitHazardThisFrame = false;

      // 1. Update Yellow Polyurethane RAM Bags (Primary Goal!)
      ramField.update(
        dt,
        elapsed,
        player.x,
        player.y,
        player.z,
        isActivePlay,
        (collectedCount, totalTarget) => {
          ramCollected = collectedCount;
          eventCounter += 1;
          lastEvent = {
            id: eventCounter,
            type: 'ram',
            label: 'RAM Bag Secured',
            detail: `${collectedCount} / ${totalTarget}`,
            hexColor: '#FDE047',
          };
          eventHappenedThisFrame = true;
          audio.playRamCollect();
          hapticRamPickup();

          if (ramCollected >= totalTarget) {
            finishRun('win');
          }
        }
      );

      // 2. Update Floating Radiation Particles (Hazards to Avoid!)
      const { cpm } = radiationField.update(
        dt,
        elapsed,
        player.x,
        player.y,
        player.z,
        mode === 'playing' && runOutcome === 'none',
        (kind: RadiationKind) => {
          const spec = RADIATION_SPECS[kind];
          dose += spec.points;
          counts[kind] += 1;
          eventCounter += 1;
          damageFlashId += 1;
          lastEvent = {
            id: eventCounter,
            type: 'radiation',
            label: `${spec.shortLabel} Exposure`,
            detail: `+${spec.points} pts (${spec.symbol})`,
            hexColor: spec.hexColor,
          };
          eventHappenedThisFrame = true;
          hitHazardThisFrame = true;
          audio.playRadiationHit(kind);
          hapticRadiationHit(spec.points >= 10);

          if (dose >= CRITICALITY_TARGET) {
            finishRun('death');
          }
        }
      );

      const updatedDoseRatio = Math.min(1, dose / CRITICALITY_TARGET);
      const effectiveOutcome: 'none' | 'win' | 'death' =
        mode === 'death' || runOutcome === 'death'
          ? 'death'
          : mode === 'win' || runOutcome === 'win'
            ? 'win'
            : 'none';
      const isCriticalDeath = effectiveOutcome === 'death';

      if (eventHappenedThisFrame) {
        hudEmitTimer = 0;
        onHudUpdateRef.current({
          level: activeLevel,
          ramCollected,
          ramTarget: activeRamTarget,
          dose,
          maxDose: CRITICALITY_TARGET,
          decayStage: getDecayStage(dose),
          counts: { ...counts },
          cpm: isCriticalDeath ? 9999 : Math.min(9999, cpm + (hitHazardThisFrame ? 550 : 0)),
          kEff: isCriticalDeath ? 1.0 : 0.65 + updatedDoseRatio * 0.35,
          elapsedSeconds: elapsedRunSeconds,
          damageFlashId,
          lastEvent,
        });
      }

      // Update technician animation + progressive radiation damage & decay
      technician.updateAnimation(
        dt,
        speedRatio,
        !player.onGround,
        effectiveOutcome,
        updatedDoseRatio,
        cpm
      );

      // Reactor reactivity scales with absorbed radiation dose and surges critically on death
      hall.update(dt, elapsed, updatedDoseRatio, isCriticalDeath);
      audio.update(dt, cpm, updatedDoseRatio, mode === 'playing');

      // --- Smooth Third-Person Camera Choreography ---
      if (mode === 'menu') {
        menuOrbitAngle += dt * 0.28;
        const r = 6.0;
        _camDesired.set(
          player.x + Math.sin(menuOrbitAngle) * r,
          2.75 + Math.sin(menuOrbitAngle * 0.7) * 0.25,
          player.z + Math.cos(menuOrbitAngle) * r
        );
        _camTarget.set(player.x, 1.45, player.z - 0.8);
        camera.position.lerp(_camDesired, 1 - Math.exp(-4 * dt));
        _camLookSmooth.lerp(_camTarget, 1 - Math.exp(-5 * dt));
        camera.lookAt(_camLookSmooth);
      } else if (mode === 'playing') {
        cameraDistance = THREE.MathUtils.damp(cameraDistance, targetCameraDistance, 8, dt);
        const horizDist = Math.cos(cameraPitch) * cameraDistance;
        const vertHeight = 1.75 + Math.sin(cameraPitch) * cameraDistance;

        _camDesired.set(
          player.x + Math.sin(cameraYaw) * horizDist,
          player.y + vertHeight,
          player.z + Math.cos(cameraYaw) * horizDist
        );

        const camR = Math.hypot(_camDesired.x, _camDesired.z);
        if (camR > ARENA_RADIUS + 0.5) {
          const clampScale = (ARENA_RADIUS + 0.5) / camR;
          _camDesired.x *= clampScale;
          _camDesired.z *= clampScale;
        }

        _camTarget.set(
          player.x - Math.sin(cameraYaw) * 2.2,
          player.y + 1.55,
          player.z - Math.cos(cameraYaw) * 2.2
        );

        const dampAlpha = 1 - Math.exp(-9.5 * dt);
        camera.position.lerp(_camDesired, dampAlpha);
        _camLookSmooth.lerp(_camTarget, 1 - Math.exp(-12 * dt));
        camera.lookAt(_camLookSmooth);
      } else if (mode === 'death') {
        // Dramatic close-medium orbit around collapsed technician with critical reactor glowing behind
        const sweepAngle = elapsed * 0.42;
        const dist = 6.8;
        _camDesired.set(
          player.x + Math.sin(sweepAngle) * dist,
          player.y + 3.4,
          player.z + Math.cos(sweepAngle) * dist
        );
        const camR = Math.hypot(_camDesired.x, _camDesired.z);
        if (camR > ARENA_RADIUS + 0.4) {
          const clampScale = (ARENA_RADIUS + 0.4) / camR;
          _camDesired.x *= clampScale;
          _camDesired.z *= clampScale;
        }
        _camTarget.set(player.x, player.y + 0.75, player.z);
        camera.position.lerp(_camDesired, 1 - Math.exp(-3.0 * dt));
        _camLookSmooth.lerp(_camTarget, 1 - Math.exp(-4.0 * dt));
        camera.lookAt(_camLookSmooth);
      } else {
        // Victory orbit framing celebrating technician and stabilized hall
        const sweepAngle = elapsed * 0.36;
        const dist = 8.2;
        _camDesired.set(
          player.x + Math.sin(sweepAngle) * dist,
          player.y + 3.8,
          player.z + Math.cos(sweepAngle) * dist
        );
        _camTarget.set(player.x, player.y + 1.4, player.z);
        camera.position.lerp(_camDesired, 1 - Math.exp(-3.0 * dt));
        _camLookSmooth.lerp(_camTarget, 1 - Math.exp(-4.0 * dt));
        camera.lookAt(_camLookSmooth);
      }

      // Throttled HUD updates (~10Hz)
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.1) {
        hudEmitTimer = 0;
        onHudUpdateRef.current({
          level: activeLevel,
          ramCollected,
          ramTarget: activeRamTarget,
          dose,
          maxDose: CRITICALITY_TARGET,
          decayStage: getDecayStage(dose),
          counts: { ...counts },
          cpm: isCriticalDeath ? 9999 : cpm,
          kEff: isCriticalDeath ? 1.0 : 0.65 + updatedDoseRatio * 0.35,
          elapsedSeconds: elapsedRunSeconds,
          damageFlashId,
          lastEvent,
        });
      }

      if (!contextLost) {
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.clearTimeout(orientationTimer);

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      audio.dispose();
      technician.dispose();
      hall.dispose();
      radiationField.dispose();
      ramField.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [mobileInputRef]);

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0B1018] text-slate-200 p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-[#FFE100] mb-2">WebGL Unavailable</h2>
        <p className="text-sm text-slate-400 max-w-md">
          This 3D reactor simulation requires WebGL graphics support. Please enable hardware acceleration or try a modern browser.
        </p>
      </div>
    );
  }

  return <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />;
}