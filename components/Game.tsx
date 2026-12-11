import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameStatus, HudSnapshot, MobileInputState, RadiationKind, RunSummary } from '../types';
import {
  ARENA_RADIUS,
  CRITICALITY_TARGET,
  GRAVITY,
  PLAYER_COLLISION_RADIUS,
  PLAYER_JUMP_VELOCITY,
  PLAYER_RUN_SPEED,
  RADIATION_SPECS,
  REACTOR_CORE_RADIUS,
  STORAGE_BEST_TIME_KEY,
  STORAGE_RUNS_COMPLETED_KEY,
  createEmptyCounts,
} from '../constants';
import { createTechnicianRig } from '../game/technicianModel';
import { createReactorHall } from '../game/reactorHall';
import { createRadiationField } from '../game/radiationParticles';
import { GeigerAudioEngine } from '../game/audio';

interface GameProps {
  status: GameStatus;
  runNonce: number;
  isMuted: boolean;
  mobileInputRef: React.MutableRefObject<MobileInputState>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCriticality: (summary: RunSummary) => void;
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
  runNonce,
  isMuted,
  mobileInputRef,
  onHudUpdate,
  onCriticality,
}: GameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Store live React props in refs so the WebGL canvas mounts ONCE and never resets on HUD updates
  const statusRef = useRef<GameStatus>(status);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onCriticalityRef = useRef(onCriticality);
  const audioRef = useRef<GeigerAudioEngine | null>(null);
  const resetHandlerRef = useRef<(() => void) | null>(null);

  statusRef.current = status;
  onHudUpdateRef.current = onHudUpdate;
  onCriticalityRef.current = onCriticality;

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.setMuted(isMuted);
    }
  }, [isMuted]);

  useEffect(() => {
    if (runNonce > 0 && resetHandlerRef.current) {
      resetHandlerRef.current();
    }
  }, [runNonce]);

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

    // Balanced 3-Point Industrial Studio Lighting (Warm key + Cool Hemisphere fill + Rim light)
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

    // Procedural Web Audio Engine
    const audio = new GeigerAudioEngine();
    audio.setMuted(isMuted);
    audioRef.current = audio;

    // Mutable gameplay state inside loop (zero React re-render pressure)
    const player = {
      x: 0,
      y: 0,
      z: 11.2,
      vy: 0,
      facingYaw: Math.PI, // Facing toward the central reactor core initially
      onGround: true,
    };

    // Camera orbit angles (third-person behind technician)
    let cameraYaw = 0; // Camera positioned at +Z looking toward -Z (reactor core ahead!)
    let cameraPitch = 0.42;
    let cameraDistance = 10.4;
    let targetCameraDistance = 10.4;
    let menuOrbitAngle = 0.45;

    let score = 0;
    let counts = createEmptyCounts();
    let elapsedRunSeconds = 0;
    let criticalityTriggered = false;
    let pickupCounter = 0;
    let lastPickup: HudSnapshot['lastPickup'] = null;
    let hudEmitTimer = 0;
    let contextLost = false;

    const resetRunState = () => {
      player.x = 0;
      player.y = 0;
      player.z = 11.5;
      player.vy = 0;
      player.facingYaw = Math.PI;
      player.onGround = true;
      cameraYaw = 0;
      cameraPitch = 0.42;
      targetCameraDistance = 10.4;
      score = 0;
      counts = createEmptyCounts();
      elapsedRunSeconds = 0;
      criticalityTriggered = false;
      lastPickup = null;
      radiationField.reset();
      technician.root.position.set(player.x, player.y, player.z);
      technician.root.rotation.y = player.facingYaw;
      audio.unlock();
      onHudUpdateRef.current({
        score: 0,
        targetScore: CRITICALITY_TARGET,
        counts: { ...counts },
        cpm: 60,
        kEff: 0.65,
        elapsedSeconds: 0,
        nearestKind: null,
        lastPickup: null,
      });
    };

    resetHandlerRef.current = resetRunState;

    // Position camera nicely on frame 0
    technician.root.position.set(player.x, player.y, player.z);
    technician.root.rotation.y = player.facingYaw;
    _camLookSmooth.set(player.x, player.y + 1.4, player.z);
    camera.position.set(player.x + 3.2, 2.9, player.z + 4.8);
    camera.lookAt(_camLookSmooth);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- Input Handling (Keyboard + Pointer Drag Camera Orbit) ---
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

    let isDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      if (e.button === 0 || e.pointerType === 'touch') {
        isDragging = true;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      if (statusRef.current === 'playing') {
        cameraYaw -= dx * 0.006;
        cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.004, 0.14, 0.72);
      }
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (statusRef.current !== 'playing') return;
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

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    // --- Collision & Ground Support Helpers ---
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
      // Keep inside cylindrical containment wall
      const distFromOrigin = Math.hypot(player.x, player.z);
      const maxR = ARENA_RADIUS - PLAYER_COLLISION_RADIUS;
      if (distFromOrigin > maxR && distFromOrigin > 0.0001) {
        const s = maxR / distFromOrigin;
        player.x *= s;
        player.z *= s;
      }

      // Keep outside central reactor biological shield
      const minCoreR = REACTOR_CORE_RADIUS + PLAYER_COLLISION_RADIUS + 0.15;
      if (distFromOrigin < minCoreR) {
        const nx = distFromOrigin > 0.0001 ? player.x / distFromOrigin : 0;
        const nz = distFromOrigin > 0.0001 ? player.z / distFromOrigin : 1;
        player.x = nx * minCoreR;
        player.z = nz * minCoreR;
      }

      // Push out of 4 structural pillars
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

      // Side collisions with jumpable decks when player is below their top surface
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

      let speedRatio = 0;

      if (mode === 'playing') {
        elapsedRunSeconds += dt;

        // Keyboard camera yaw orbit (Q / E)
        if (keys.has('KeyQ')) cameraYaw += 1.9 * dt;
        if (keys.has('KeyE')) cameraYaw -= 1.9 * dt;

        // Movement input (WASD + Arrows + Touch Joystick)
        let inputX = 0;
        let inputZ = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) inputZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) inputZ += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) inputX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) inputX += 1;

        const touch = mobileInputRef.current;
        if (Math.abs(touch.moveX) > 0.08 || Math.abs(touch.moveZ) > 0.08) {
          inputX += touch.moveX;
          inputZ += touch.moveZ;
        }

        // Compute world movement vector relative to third-person camera yaw
        _forward.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
        _right.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
        _moveDir.set(0, 0, 0).addScaledVector(_forward, -inputZ).addScaledVector(_right, inputX);

        const moveLen = _moveDir.length();
        if (moveLen > 0.01) {
          _moveDir.divideScalar(Math.max(1, moveLen));
          speedRatio = Math.min(1, moveLen);
          player.x += _moveDir.x * PLAYER_RUN_SPEED * dt;
          player.z += _moveDir.z * PLAYER_RUN_SPEED * dt;

          // Smoothly rotate technician toward movement direction
          const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
          let deltaYaw = targetYaw - player.facingYaw;
          while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
          while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
          player.facingYaw += deltaYaw * (1 - Math.exp(-13 * dt));

          // Gentle auto-follow behind character when running sideways with arrow/WASD keys
          if (!isDragging && Math.abs(inputX) > 0.1 && Math.abs(inputZ) <= 0.1) {
            cameraYaw -= inputX * 0.45 * dt;
          }
        }

        // Jump
        if ((keys.has('Space') || touch.jump) && player.onGround) {
          player.vy = PLAYER_JUMP_VELOCITY;
          player.onGround = false;
        }

        // Gravity & platform landing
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
        // Showcase pose facing front-3/4 toward the orbital camera so yellow suit, hood, orange gloves & Geiger counter shine!
        player.x = 0;
        player.y = 0;
        player.z = 11.2;
        player.facingYaw = 0.25;
      } else if (mode === 'criticality') {
        // Turn technician to admire the blazing critical reactor core
        const toCoreYaw = Math.atan2(-player.x, -player.z);
        let dYaw = toCoreYaw - player.facingYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        player.facingYaw += dYaw * (1 - Math.exp(-5 * dt));

        // Gently settle onto floor if airborne when criticality hit
        const supportY = getSupportHeightAt(player.x, player.z, player.y);
        if (player.y > supportY) {
          player.vy -= GRAVITY * dt;
          player.y = Math.max(supportY, player.y + player.vy * dt);
        }
      }

      // Sync technician transform & contact shadow
      technician.root.position.set(player.x, player.y, player.z);
      technician.root.rotation.y = player.facingYaw;
      const shadowScale = Math.max(0.55, 1 - player.y * 0.12);
      technician.contactShadow.scale.set(shadowScale, shadowScale, 1);
      technician.contactShadow.position.y = Math.max(0.02, -player.y + 0.02);

      // Update radiation particles & check pickups
      let collectedThisFrame = false;
      const { cpm, nearestKind } = radiationField.update(
        dt,
        elapsed,
        player.x,
        player.y,
        player.z,
        mode === 'playing' && !criticalityTriggered,
        (kind: RadiationKind) => {
          const spec = RADIATION_SPECS[kind];
          score += spec.points;
          counts[kind] += 1;
          pickupCounter += 1;
          lastPickup = {
            id: pickupCounter,
            kind,
            points: spec.points,
            label: spec.shortLabel,
            symbol: spec.symbol,
            hexColor: spec.hexColor,
          };
          collectedThisFrame = true;
          audio.playPickup(kind);

          // Check Reactor Criticality threshold (100 points!)
          if (score >= CRITICALITY_TARGET && !criticalityTriggered) {
            criticalityTriggered = true;
            audio.playCriticalityReached();

            let isNewBestTime = false;
            try {
              const prevBestRaw = window.localStorage.getItem(STORAGE_BEST_TIME_KEY);
              const prevBest = prevBestRaw ? Number(prevBestRaw) : Infinity;
              if (elapsedRunSeconds < prevBest) {
                window.localStorage.setItem(STORAGE_BEST_TIME_KEY, elapsedRunSeconds.toFixed(2));
                isNewBestTime = true;
              }
              const prevRuns = Number(window.localStorage.getItem(STORAGE_RUNS_COMPLETED_KEY) || '0');
              window.localStorage.setItem(STORAGE_RUNS_COMPLETED_KEY, String(prevRuns + 1));
            } catch {
              // ignore storage errors
            }

            const totalCollected = Object.values(counts).reduce((a, b) => a + b, 0);
            onCriticalityRef.current({
              score,
              elapsedSeconds: elapsedRunSeconds,
              counts: { ...counts },
              totalCollected,
              isNewBestTime,
            });
          }
        }
      );

      if (collectedThisFrame) {
        hudEmitTimer = 0;
        onHudUpdateRef.current({
          score,
          targetScore: CRITICALITY_TARGET,
          counts: { ...counts },
          cpm: criticalityTriggered ? 9999 : Math.min(9999, cpm + 450),
          kEff: Math.min(1.0, 0.65 + (score / CRITICALITY_TARGET) * 0.35),
          elapsedSeconds: elapsedRunSeconds,
          nearestKind,
          lastPickup,
        });
      }

      const criticalityRatio = Math.min(1, score / CRITICALITY_TARGET);
      const isCritical = mode === 'criticality' || criticalityTriggered;

      // Update technician gait, Geiger LED, reactor control rods, Cherenkov glow & audio
      technician.updateAnimation(dt, speedRatio, !player.onGround, isCritical, cpm);
      hall.update(dt, elapsed, criticalityRatio, isCritical);
      audio.update(dt, cpm, criticalityRatio, mode === 'playing');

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
        // Wide third-person chase camera behind & above technician
        cameraDistance = THREE.MathUtils.damp(cameraDistance, targetCameraDistance, 8, dt);
        const horizDist = Math.cos(cameraPitch) * cameraDistance;
        const vertHeight = 1.75 + Math.sin(cameraPitch) * cameraDistance;

        _camDesired.set(
          player.x + Math.sin(cameraYaw) * horizDist,
          player.y + vertHeight,
          player.z + Math.cos(cameraYaw) * horizDist
        );

        // Keep camera safely inside containment hall wall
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
      } else {
        // Criticality cinematic sweep framing both technician and glowing critical core!
        const sweepAngle = elapsed * 0.35;
        const dist = 17.5;
        _camDesired.set(Math.sin(sweepAngle) * dist, 7.4, Math.cos(sweepAngle) * dist);
        _camTarget.set(0, 3.0, 0);
        camera.position.lerp(_camDesired, 1 - Math.exp(-2.8 * dt));
        _camLookSmooth.lerp(_camTarget, 1 - Math.exp(-3.5 * dt));
        camera.lookAt(_camLookSmooth);
      }

      // Throttled HUD updates (~10Hz) for live CPM and timer without React churn
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.1) {
        hudEmitTimer = 0;
        onHudUpdateRef.current({
          score,
          targetScore: CRITICALITY_TARGET,
          counts: { ...counts },
          cpm: isCritical ? 9999 : cpm,
          kEff: isCritical ? 1.0 : 0.65 + criticalityRatio * 0.35,
          elapsedSeconds: elapsedRunSeconds,
          nearestKind,
          lastPickup,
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

      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      audio.dispose();
      technician.dispose();
      hall.dispose();
      radiationField.dispose();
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

  return <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />;
}