import * as THREE from 'three';
import type { RadiationKind } from '../types';
import {
  ARENA_RADIUS,
  HAZARD_HIT_RADIUS,
  PARTICLE_POOL_QUOTA,
  RADIATION_ORDER,
  RADIATION_SPECS,
  REACTOR_CORE_RADIUS,
} from '../constants';
import type { PillarObstacle, PlatformBox } from './reactorHall';

interface ActiveParticle {
  id: number;
  kind: RadiationKind;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  baseY: number;
  phase: number;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  vx: number;
  vz: number;
}

interface BurstRing {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

export interface RadiationFieldHandle {
  group: THREE.Group;
  reset: (level?: number) => void;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    canCollect: boolean,
    onCollect: (kind: RadiationKind, x: number, y: number, z: number) => void
  ) => { cpm: number; nearestKind: RadiationKind | null };
  dispose: () => void;
}

export function createRadiationField(
  pillars: PillarObstacle[],
  platforms: PlatformBox[]
): RadiationFieldHandle {
  const group = new THREE.Group();
  group.name = 'RadiationParticleField';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared Geometries for crisp multi-part 3D radiation silhouettes
  const nucleonGeo = trackGeo(new THREE.SphereGeometry(0.19, 14, 12));
  const alphaHaloGeo = trackGeo(new THREE.TorusGeometry(0.54, 0.032, 8, 28));

  const betaCoreGeo = trackGeo(new THREE.SphereGeometry(0.18, 12, 10));
  const betaRingGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.024, 8, 24));

  const gammaCoreGeo = trackGeo(new THREE.OctahedronGeometry(0.18, 0));
  // Sine-wave photon packet ribbon for Gamma Ray!
  const gammaPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = (t - 0.5) * 1.1;
    const y = Math.sin(t * Math.PI * 4) * 0.22;
    gammaPoints.push(new THREE.Vector3(x, y, 0));
  }
  const gammaWaveGeo = trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gammaPoints), 30, 0.036, 8, false)
  );

  const fastNeutronCoreGeo = trackGeo(new THREE.IcosahedronGeometry(0.26, 1));
  const fastNeutronRingGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.034, 8, 24));

  const thermalNeutronCoreGeo = trackGeo(new THREE.SphereGeometry(0.24, 14, 12));
  const thermalShellGeo = trackGeo(new THREE.SphereGeometry(0.42, 14, 12));
  const thermalRingGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.022, 8, 24));

  const groundMarkerGeo = trackGeo(new THREE.RingGeometry(0.28, 0.44, 24));
  const burstRingGeo = trackGeo(new THREE.RingGeometry(0.35, 0.52, 24));

  // Shared Materials
  const protonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.15,
    })
  );
  const neutronWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xfda4af,
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.4,
    })
  );
  const alphaHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.85,
    })
  );

  const betaCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  const betaRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.8,
    })
  );

  const gammaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8b4fe,
      emissive: 0xa855f7,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    })
  );

  const fastNeutronCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 1.45,
      roughness: 0.24,
      metalness: 0.35,
    })
  );
  const fastNeutronRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.88,
    })
  );

  const thermalCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    })
  );
  const thermalShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    })
  );

  const markerMaterials: Record<RadiationKind, THREE.MeshBasicMaterial> = {
    alpha: trackMat(
      new THREE.MeshBasicMaterial({
        color: RADIATION_SPECS.alpha.threeColor,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    fast_neutron: trackMat(
      new THREE.MeshBasicMaterial({
        color: RADIATION_SPECS.fast_neutron.threeColor,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    thermal_neutron: trackMat(
      new THREE.MeshBasicMaterial({
        color: RADIATION_SPECS.thermal_neutron.threeColor,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    beta: trackMat(
      new THREE.MeshBasicMaterial({
        color: RADIATION_SPECS.beta.threeColor,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    gamma: trackMat(
      new THREE.MeshBasicMaterial({
        color: RADIATION_SPECS.gamma.threeColor,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
  };

  function buildParticleVisual(kind: RadiationKind): THREE.Group {
    const root = new THREE.Group();
    const spinNode = new THREE.Group();
    spinNode.name = 'spinNode';
    root.add(spinNode);

    if (kind === 'alpha') {
      // Tetrahedral Helium-4 nucleus: 2 red protons + 2 silver-white neutrons + outer halo
      const offsets: [number, number, number, boolean][] = [
        [0.14, 0.14, 0.14, true],
        [-0.14, -0.14, 0.14, true],
        [-0.14, 0.14, -0.14, false],
        [0.14, -0.14, -0.14, false],
      ];
      offsets.forEach(([ox, oy, oz, isProton]) => {
        const sphere = new THREE.Mesh(nucleonGeo, isProton ? protonMat : neutronWhiteMat);
        sphere.position.set(ox, oy, oz);
        spinNode.add(sphere);
      });
      const halo = new THREE.Mesh(alphaHaloGeo, alphaHaloMat);
      halo.rotation.x = Math.PI / 3;
      spinNode.add(halo);
    } else if (kind === 'beta') {
      const core = new THREE.Mesh(betaCoreGeo, betaCoreMat);
      const r1 = new THREE.Mesh(betaRingGeo, betaRingMat);
      r1.rotation.x = Math.PI / 3;
      const r2 = new THREE.Mesh(betaRingGeo, betaRingMat);
      r2.rotation.y = Math.PI / 3;
      r2.rotation.x = -Math.PI / 4;
      spinNode.add(core, r1, r2);
    } else if (kind === 'gamma') {
      const core = new THREE.Mesh(gammaCoreGeo, gammaMat);
      const wave1 = new THREE.Mesh(gammaWaveGeo, gammaMat);
      const wave2 = new THREE.Mesh(gammaWaveGeo, gammaMat);
      wave2.rotation.x = Math.PI / 2;
      spinNode.add(core, wave1, wave2);
    } else if (kind === 'fast_neutron') {
      const core = new THREE.Mesh(fastNeutronCoreGeo, fastNeutronCoreMat);
      const r1 = new THREE.Mesh(fastNeutronRingGeo, fastNeutronRingMat);
      r1.rotation.x = Math.PI / 2;
      const r2 = new THREE.Mesh(fastNeutronRingGeo, fastNeutronRingMat);
      r2.rotation.y = Math.PI / 2;
      r2.scale.setScalar(0.82);
      spinNode.add(core, r1, r2);
    } else {
      // thermal_neutron
      const core = new THREE.Mesh(thermalNeutronCoreGeo, thermalCoreMat);
      const shell = new THREE.Mesh(thermalShellGeo, thermalShellMat);
      const ring = new THREE.Mesh(thermalRingGeo, markerMaterials.thermal_neutron);
      ring.rotation.x = Math.PI / 2;
      spinNode.add(core, shell, ring);
    }

    // Subtle ground ring directly below particle for crisp 3D spatial depth cues
    const groundMarker = new THREE.Mesh(groundMarkerGeo, markerMaterials[kind]);
    groundMarker.name = 'groundMarker';
    groundMarker.rotation.x = -Math.PI / 2;
    root.add(groundMarker);

    return root;
  }

  let nextId = 1;
  let currentLevel = 1;
  const particles: ActiveParticle[] = [];
  const bursts: BurstRing[] = [];

  function findSafeSpawnPoint(kind: RadiationKind, avoidX: number, avoidZ: number): { x: number; z: number; baseY: number } {
    for (let attempt = 0; attempt < 30; attempt++) {
      // Thermal neutrons prefer orbiting closer to the central moderator pool
      const minR = kind === 'thermal_neutron' ? REACTOR_CORE_RADIUS + 2.0 : REACTOR_CORE_RADIUS + 2.4;
      const maxR = kind === 'thermal_neutron' ? 12.5 : ARENA_RADIUS - 2.6;
      const r = minR + Math.random() * (maxR - minR);
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;

      // Avoid spawning right on top of player
      if (Math.hypot(x - avoidX, z - avoidZ) < 6.8) continue;

      // Avoid structural pillars
      let blocked = false;
      for (const p of pillars) {
        if (Math.hypot(x - p.x, z - p.z) < p.radius + 1.2) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Check if sitting above one of the jumpable platforms
      let baseY = 1.12;
      for (const plat of platforms) {
        if (Math.abs(x - plat.x) <= plat.halfW + 0.3 && Math.abs(z - plat.z) <= plat.halfD + 0.3) {
          baseY = plat.topY + 1.1;
          break;
        }
      }
      return { x, z, baseY };
    }
    return { x: 8, z: 8, baseY: 1.12 };
  }

  function spawnParticle(kind: RadiationKind, avoidX = 0, avoidZ = 10) {
    const pos = findSafeSpawnPoint(kind, avoidX, avoidZ);
    const mesh = buildParticleVisual(kind);
    mesh.position.set(pos.x, pos.baseY, pos.z);
    group.add(mesh);

    const orbitRadius = Math.hypot(pos.x, pos.z);
    const orbitAngle = Math.atan2(pos.z, pos.x);
    const heading = Math.random() * Math.PI * 2;
    const particleSpeedMult = 1 + Math.min(1.4, (currentLevel - 1) * 0.14);
    const fastNeutronMult = 1 + Math.min(0.85, (currentLevel - 1) * 0.1);
    const fastSpeed = kind === 'fast_neutron' ? (5.8 + Math.random() * 1.6) * fastNeutronMult : 0;

    particles.push({
      id: nextId++,
      kind,
      mesh,
      x: pos.x,
      y: pos.baseY,
      z: pos.z,
      baseY: pos.baseY,
      phase: Math.random() * Math.PI * 2,
      orbitAngle,
      orbitRadius,
      orbitSpeed:
        kind === 'thermal_neutron'
          ? (Math.random() < 0.5 ? 1 : -1) * (0.11 + Math.random() * 0.07) * particleSpeedMult
          : kind === 'beta'
            ? (Math.random() < 0.5 ? 1 : -1) * (0.09 + Math.random() * 0.06) * particleSpeedMult
            : kind === 'gamma'
              ? (Math.random() < 0.5 ? 1 : -1) * (0.08 + Math.random() * 0.05) * particleSpeedMult
              : kind === 'alpha'
                ? (Math.random() < 0.5 ? 1 : -1) * (0.045 + Math.random() * 0.03) * particleSpeedMult
                : 0,
      vx: Math.cos(heading) * fastSpeed,
      vz: Math.sin(heading) * fastSpeed,
    });
  }

  function spawnPickupBurst(kind: RadiationKind, x: number, y: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: RADIATION_SPECS[kind].threeColor,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(burstRingGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, Math.max(0.15, y - 0.4), z);
    group.add(ring);
    bursts.push({ mesh: ring, material: mat, age: 0, maxAge: 0.42 });
  }

  function reset(level = 1) {
    currentLevel = Math.max(1, Math.floor(level));
    while (particles.length > 0) {
      const p = particles.pop()!;
      group.remove(p.mesh);
    }
    while (bursts.length > 0) {
      const b = bursts.pop()!;
      group.remove(b.mesh);
      b.material.dispose();
    }
    const extraLevel = currentLevel - 1;
    for (const kind of RADIATION_ORDER) {
      let quota = PARTICLE_POOL_QUOTA[kind];
      if (kind === 'fast_neutron') quota += Math.min(3, Math.floor(extraLevel / 2));
      if (kind === 'alpha') quota += Math.min(2, Math.floor(extraLevel / 3));
      if (kind === 'beta' || kind === 'gamma') quota += Math.min(3, Math.floor(extraLevel / 2));
      for (let i = 0; i < quota; i++) {
        spawnParticle(kind, 0, 12);
      }
    }
  }

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    canCollect: boolean,
    onCollect: (kind: RadiationKind, x: number, y: number, z: number) => void
  ): { cpm: number; nearestKind: RadiationKind | null } => {
    let radiationProximity = 0;
    let nearestDist = Infinity;
    let nearestKind: RadiationKind | null = null;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      // Distinct physics movement per radiation type
      if (p.kind === 'fast_neutron') {
        // High-speed kinetic bounce around the containment hall!
        p.x += p.vx * dt;
        p.z += p.vz * dt;

        const r = Math.hypot(p.x, p.z);
        if (r > ARENA_RADIUS - 1.8) {
          const nx = p.x / r;
          const nz = p.z / r;
          const dot = p.vx * nx + p.vz * nz;
          if (dot > 0) {
            p.vx -= 2 * dot * nx;
            p.vz -= 2 * dot * nz;
          }
          p.x = nx * (ARENA_RADIUS - 1.85);
          p.z = nz * (ARENA_RADIUS - 1.85);
        } else if (r < REACTOR_CORE_RADIUS + 1.4 && r > 0.001) {
          const nx = p.x / r;
          const nz = p.z / r;
          const dot = p.vx * nx + p.vz * nz;
          if (dot < 0) {
            p.vx -= 2 * dot * nx;
            p.vz -= 2 * dot * nz;
          }
          p.x = nx * (REACTOR_CORE_RADIUS + 1.45);
          p.z = nz * (REACTOR_CORE_RADIUS + 1.45);
        }

        // Bounce off pillars
        for (const col of pillars) {
          const dx = p.x - col.x;
          const dz = p.z - col.z;
          const d = Math.hypot(dx, dz);
          const minD = col.radius + 0.7;
          if (d < minD && d > 0.001) {
            const nx = dx / d;
            const nz = dz / d;
            const dot = p.vx * nx + p.vz * nz;
            if (dot < 0) {
              p.vx -= 2 * dot * nx;
              p.vz -= 2 * dot * nz;
            }
            p.x = col.x + nx * minD;
            p.z = col.z + nz * minD;
          }
        }
        p.baseY = 1.15;
      } else if (p.orbitSpeed !== 0) {
        // Smooth orbital drift around reactor hall
        p.orbitAngle += p.orbitSpeed * dt;
        const targetX = Math.cos(p.orbitAngle) * p.orbitRadius;
        const targetZ = Math.sin(p.orbitAngle) * p.orbitRadius;
        p.x = targetX;
        p.z = targetZ;
      }

      const bobAmp = p.kind === 'alpha' ? 0.14 : p.kind === 'gamma' ? 0.24 : 0.18;
      const bobSpeed = p.kind === 'beta' ? 4.4 : p.kind === 'gamma' ? 5.0 : 2.5;
      p.y = p.baseY + Math.sin(elapsed * bobSpeed + p.phase) * bobAmp;

      p.mesh.position.set(p.x, p.y, p.z);

      // Keep ground marker sitting flush on the floor beneath the hovering particle
      const groundMarker = p.mesh.getObjectByName('groundMarker');
      if (groundMarker) {
        groundMarker.position.y = -p.y + 0.04;
      }

      const spinNode = p.mesh.getObjectByName('spinNode');
      if (spinNode) {
        if (p.kind === 'alpha') {
          spinNode.rotation.y += dt * 1.1;
          spinNode.rotation.x += dt * 0.65;
        } else if (p.kind === 'fast_neutron') {
          spinNode.rotation.y += dt * 5.2;
          spinNode.rotation.z += dt * 3.1;
        } else if (p.kind === 'gamma') {
          spinNode.rotation.y += dt * 3.8;
          spinNode.rotation.x = Math.sin(elapsed * 3 + p.phase) * 0.35;
        } else {
          spinNode.rotation.y += dt * 2.4;
          spinNode.rotation.x += dt * 1.4;
        }
      }

      // Measure 3D distance to player for Geiger CPM and pickup
      const dx = p.x - playerX;
      const dz = p.z - playerZ;
      const dy = p.y - (playerY + 1.0);
      const distSq = dx * dx + dz * dz + dy * dy * 0.45;
      const dist = Math.sqrt(distSq);

      if (dist < nearestDist) {
        nearestDist = dist;
        nearestKind = p.kind;
      }

      const specWeight = RADIATION_SPECS[p.kind].points >= 10 ? 2.2 : 1.0;
      radiationProximity += (specWeight * 165) / (1 + distSq * 0.28);

      if (canCollect && dist <= HAZARD_HIT_RADIUS) {
        const hitKind = p.kind;
        const cx = p.x;
        const cy = p.y;
        const cz = p.z;

        group.remove(p.mesh);
        particles.splice(i, 1);

        spawnPickupBurst(hitKind, cx, cy, cz);
        onCollect(hitKind, cx, cy, cz);

        // Respawn a fresh particle of the same kind safely away from the player
        spawnParticle(hitKind, playerX, playerZ);
      }
    }

    // Update pickup burst rings
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      const t = b.age / b.maxAge;
      if (t >= 1) {
        group.remove(b.mesh);
        b.material.dispose();
        bursts.splice(i, 1);
      } else {
        const scale = 1 + t * 3.2;
        b.mesh.scale.set(scale, scale, 1);
        b.material.opacity = (1 - t) * 0.85;
      }
    }

    const cpm = Math.round(45 + radiationProximity * 3.6);
    return { cpm, nearestKind: nearestDist < 12 ? nearestKind : null };
  };

  const dispose = () => {
    while (particles.length > 0) {
      const p = particles.pop()!;
      group.remove(p.mesh);
    }
    while (bursts.length > 0) {
      const b = bursts.pop()!;
      group.remove(b.mesh);
      b.material.dispose();
    }
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  reset();

  return {
    group,
    reset,
    update,
    dispose,
  };
}
