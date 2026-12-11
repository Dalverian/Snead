import * as THREE from 'three';
import { ARENA_RADIUS, REACTOR_CORE_RADIUS } from '../constants';
import {
  createFloorTexture,
  createHazardStripeTexture,
  createTrefoilSignTexture,
  createWallTexture,
} from './textures';

export interface PillarObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface PlatformBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  topY: number;
}

export interface ReactorHallHandle {
  group: THREE.Group;
  pillars: PillarObstacle[];
  platforms: PlatformBox[];
  update: (dt: number, elapsed: number, criticalityRatio: number, isCritical: boolean) => void;
  dispose: () => void;
}

export function createReactorHall(maxAnisotropy: number, isSoftwareGl: boolean): ReactorHallHandle {
  const group = new THREE.Group();
  group.name = 'ReactorContainmentHall';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const floorTex = createFloorTexture(maxAnisotropy);
  const wallTex = createWallTexture(maxAnisotropy);
  const hazardTex = createHazardStripeTexture(maxAnisotropy, '#FFE100', '#C8008F', 18);
  const blackYellowTex = createHazardStripeTexture(maxAnisotropy, '#FFE100', '#181C24', 12);
  const signTex = createTrefoilSignTexture(maxAnisotropy);
  textures.push(floorTex, wallTex, hazardTex, blackYellowTex, signTex);

  // --- Floor ---
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.14,
    })
  );
  const floor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(ARENA_RADIUS + 2.5, ARENA_RADIUS + 2.5, 0.4, 48)),
    floorMat
  );
  floor.position.y = -0.2;
  floor.receiveShadow = true;
  group.add(floor);

  // Concentric painted safety ring on floor (offset on Y + polygonOffset to prevent z-fighting)
  const safetyRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.65,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const innerSafetyRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(REACTOR_CORE_RADIUS + 0.25, REACTOR_CORE_RADIUS + 1.05, 48)),
    safetyRingMat
  );
  innerSafetyRing.rotation.x = -Math.PI / 2;
  innerSafetyRing.position.y = 0.025;
  innerSafetyRing.receiveShadow = true;
  group.add(innerSafetyRing);

  const outerRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: blackYellowTex,
      roughness: 0.65,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const outerTrackRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(15.2, 15.85, 64)),
    outerRingMat
  );
  outerTrackRing.rotation.x = -Math.PI / 2;
  outerTrackRing.position.y = 0.025;
  outerTrackRing.receiveShadow = true;
  group.add(outerTrackRing);

  // --- Cylindrical Containment Wall ---
  const wallHeight = 14.5;
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.84,
      metalness: 0.08,
      side: THREE.BackSide,
    })
  );
  const containmentWall = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(ARENA_RADIUS + 1.6, ARENA_RADIUS + 1.6, wallHeight, 48, 1, true)),
    wallMat
  );
  containmentWall.position.y = wallHeight / 2;
  containmentWall.receiveShadow = true;
  group.add(containmentWall);

  // Vaulted Industrial Ceiling Dome + Overhead Steel Gantry Ring
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161d27,
      roughness: 0.9,
      metalness: 0.2,
      side: THREE.BackSide,
    })
  );
  const ceiling = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(ARENA_RADIUS + 2, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.45)),
    ceilingMat
  );
  ceiling.scale.set(1, 0.35, 1);
  ceiling.position.y = wallHeight - 1.2;
  group.add(ceiling);

  const steelDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.82,
    })
  );
  const steelLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.28,
      metalness: 0.88,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.82,
      metalness: 0.06,
    })
  );

  // Overhead circular crane rail
  const craneRail = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(ARENA_RADIUS + 0.5, 0.35, 10, 48)),
    steelDarkMat
  );
  craneRail.rotation.x = Math.PI / 2;
  craneRail.position.y = wallHeight - 1.6;
  group.add(craneRail);

  // Overhead gantry bridge spanning the containment hall above the reactor
  const gantryBeamGeo = trackGeo(new THREE.BoxGeometry(ARENA_RADIUS * 2.05, 0.9, 1.3));
  const gantryBeam1 = new THREE.Mesh(gantryBeamGeo, steelDarkMat);
  gantryBeam1.position.set(0, 12.2, -1.6);
  const gantryBeam2 = new THREE.Mesh(gantryBeamGeo, steelDarkMat);
  gantryBeam2.position.set(0, 12.2, 1.6);
  group.add(gantryBeam1, gantryBeam2);

  // --- Central Nuclear Reactor Core Vessel ---
  const reactorGroup = new THREE.Group();
  group.add(reactorGroup);

  // Outer biological shield concrete/steel plinth
  const shieldBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(REACTOR_CORE_RADIUS, REACTOR_CORE_RADIUS + 0.45, 1.35, 32)),
    concreteMat
  );
  shieldBase.position.y = 0.675;
  shieldBase.castShadow = true;
  shieldBase.receiveShadow = true;
  reactorGroup.add(shieldBase);

  // Brushed stainless flange collar rim around the reactor pool
  const flangeRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(REACTOR_CORE_RADIUS - 0.15, 0.24, 14, 36)),
    steelLightMat
  );
  flangeRim.rotation.x = Math.PI / 2;
  flangeRim.position.y = 1.38;
  flangeRim.castShadow = true;
  reactorGroup.add(flangeRim);

  // Bolt ring around flange (InstancedMesh > 20 bolts)
  const boltCount = 24;
  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 8));
  const boltInstanced = new THREE.InstancedMesh(boltGeo, steelDarkMat, boltCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * (REACTOR_CORE_RADIUS - 0.15), 1.56, Math.sin(a) * (REACTOR_CORE_RADIUS - 0.15));
    dummy.rotation.set(0, a, 0);
    dummy.updateMatrix();
    boltInstanced.setMatrixAt(i, dummy.matrix);
  }
  boltInstanced.instanceMatrix.needsUpdate = true;
  boltInstanced.computeBoundingSphere();
  reactorGroup.add(boltInstanced);

  // Glowing Cherenkov moderator pool inside vessel
  const cherenkovMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.15,
      metalness: 0.1,
    })
  );
  const poolSurface = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(REACTOR_CORE_RADIUS - 0.52, REACTOR_CORE_RADIUS - 0.52, 0.16, 32)),
    cherenkovMat
  );
  poolSurface.position.y = 1.18;
  reactorGroup.add(poolSurface);

  // Fuel assembly lattice inside the pool (InstancedMesh of glowing uranium fuel pins)
  const fuelPinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.65,
    })
  );
  const fuelPositions: [number, number][] = [];
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (gx * gx + gz * gz <= 5) {
        fuelPositions.push([gx * 0.92, gz * 0.92]);
      }
    }
  }
  const fuelPinGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 10));
  const fuelLattice = new THREE.InstancedMesh(fuelPinGeo, fuelPinMat, fuelPositions.length);
  fuelPositions.forEach(([fx, fz], idx) => {
    dummy.position.set(fx, 1.32, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fuelLattice.setMatrixAt(idx, dummy.matrix);
  });
  fuelLattice.instanceMatrix.needsUpdate = true;
  fuelLattice.computeBoundingSphere();
  reactorGroup.add(fuelLattice);

  // Control Rod Drive Mechanisms (7 vertical rods that withdraw upward as score -> 100!)
  const controlRodGroup = new THREE.Group();
  reactorGroup.add(controlRodGroup);

  const rodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.25,
      metalness: 0.88,
    })
  );
  const rodTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8008f,
      emissive: 0xc8008f,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.4,
    })
  );
  const rodOffsets: [number, number][] = [
    [0, 0],
    [1.45, 0],
    [-1.45, 0],
    [0.72, 1.25],
    [-0.72, 1.25],
    [0.72, -1.25],
    [-0.72, -1.25],
  ];
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 5.2, 12));
  const rodCapGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.18, 0.32, 12));
  rodOffsets.forEach(([rx, rz]) => {
    const rod = new THREE.Mesh(rodGeo, rodMat);
    rod.position.set(rx, 3.85, rz);
    rod.castShadow = true;
    controlRodGroup.add(rod);

    const cap = new THREE.Mesh(rodCapGeo, rodTipMat);
    cap.position.set(rx, 6.45, rz);
    controlRodGroup.add(cap);
  });

  // Upper reactor pressure head shroud suspended from gantry
  const upperHead = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.6, 3.1, 1.2, 24)),
    steelDarkMat
  );
  upperHead.position.y = 9.4;
  reactorGroup.add(upperHead);

  // 4 Primary Coolant Pipes curving from reactor core into the floor/walls
  const pipeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.32,
      metalness: 0.78,
    })
  );
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cos * (REACTOR_CORE_RADIUS - 0.2), 0.75, sin * (REACTOR_CORE_RADIUS - 0.2)),
      new THREE.Vector3(cos * (REACTOR_CORE_RADIUS + 2.0), 0.75, sin * (REACTOR_CORE_RADIUS + 2.0)),
      new THREE.Vector3(cos * (REACTOR_CORE_RADIUS + 2.8), 0.05, sin * (REACTOR_CORE_RADIUS + 2.8)),
    ]);
    const pipe = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(pipeCurve, 14, 0.34, 12, false)),
      pipeMat
    );
    pipe.castShadow = true;
    pipe.receiveShadow = true;
    reactorGroup.add(pipe);
  }

  // Dynamic Cherenkov Reactor PointLight
  const coreLight = new THREE.PointLight(0x38bdf8, 6, 26, 1.5);
  coreLight.position.set(0, 3.4, 0);
  reactorGroup.add(coreLight);

  // --- Criticality Energy Beam & Expanding Shockwave Ring (visible near & at 100 pts) ---
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const criticalityBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.8, 3.6, 13.5, 28, 1, true)),
    beamMat
  );
  criticalityBeam.position.y = 7.9;
  criticalityBeam.renderOrder = 4;
  reactorGroup.add(criticalityBeam);

  const coreInnerBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const coreInnerBeam = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.2, 1.5, 13.5, 20, 1, true)),
    coreInnerBeamMat
  );
  coreInnerBeam.position.y = 7.9;
  coreInnerBeam.renderOrder = 5;
  reactorGroup.add(coreInnerBeam);

  const shockwaveMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const shockwaveRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.85, 1.0, 48)),
    shockwaveMat
  );
  shockwaveRing.rotation.x = -Math.PI / 2;
  shockwaveRing.position.y = 0.08;
  shockwaveRing.renderOrder = 5;
  reactorGroup.add(shockwaveRing);

  // --- 4 Structural Containment Columns with Radiation Trefoil Signs ---
  const pillars: PillarObstacle[] = [];
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.42,
      metalness: 0.1,
    })
  );
  const columnStatusMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe100,
      emissive: 0xffe100,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    })
  );

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const dist = 16.5;
    const px = Math.cos(angle) * dist;
    const pz = Math.sin(angle) * dist;

    pillars.push({ x: px, z: pz, radius: 1.35 });

    const colGroup = new THREE.Group();
    colGroup.position.set(px, 0, pz);
    group.add(colGroup);

    const colBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.32, 1.48, 0.9, 12)),
      steelDarkMat
    );
    colBase.position.y = 0.45;
    colBase.castShadow = true;
    colBase.receiveShadow = true;
    colGroup.add(colBase);

    const colShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.05, 1.15, wallHeight - 1.2, 12)),
      concreteMat
    );
    colShaft.position.y = (wallHeight - 1.2) / 2 + 0.5;
    colShaft.castShadow = true;
    colShaft.receiveShadow = true;
    colGroup.add(colShaft);

    // Status beacon collar around each column
    const beaconRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.16, 0.08, 10, 24)),
      columnStatusMat
    );
    beaconRing.rotation.x = Math.PI / 2;
    beaconRing.position.y = 3.8;
    colGroup.add(beaconRing);

    // Radiation Area Trefoil Sign facing the reactor core
    const signBoard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.5, 1.5)), signMat);
    const toCenterAngle = Math.atan2(-px, -pz);
    signBoard.position.set(Math.sin(toCenterAngle) * 1.16, 2.55, Math.cos(toCenterAngle) * 1.16);
    signBoard.rotation.y = toCenterAngle;
    colGroup.add(signBoard);
  }

  // --- 4 Jumpable Equipment Decks / Moderator Consoles ---
  const platforms: PlatformBox[] = [];
  const deckPositions: [number, number][] = [
    [11.2, 11.2],
    [-11.2, 11.2],
    [-11.2, -11.2],
    [11.2, -11.2],
  ];
  const deckTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: blackYellowTex,
      roughness: 0.55,
      metalness: 0.2,
    })
  );
  deckPositions.forEach(([dx, dz]) => {
    const halfW = 2.1;
    const halfD = 2.1;
    const height = 0.95;
    platforms.push({ x: dx, z: dz, halfW, halfD, topY: height });

    const deck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(halfW * 2, height, halfD * 2)),
      steelDarkMat
    );
    deck.position.set(dx, height / 2, dz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const trim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(halfW * 2 + 0.08, 0.18, halfD * 2 + 0.08)),
      deckTrimMat
    );
    trim.position.set(dx, height - 0.1, dz);
    group.add(trim);
  });

  // Perimeter Wall Radiation Placards (8 spaced evenly)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const r = ARENA_RADIUS + 1.42;
    const sign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.6, 2.6)), signMat);
    sign.position.set(Math.cos(a) * r, 4.4, Math.sin(a) * r);
    sign.lookAt(0, 4.4, 0);
    group.add(sign);
  }

  // Overhead industrial luminaire strips (non-shadowing accent glow)
  const fixtureMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fix = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.22, 0.65)), fixtureMat);
    fix.position.set(Math.cos(a) * 14, 13.3, Math.sin(a) * 14);
    fix.rotation.y = -a;
    group.add(fix);
  }

  let currentRodLift = 0;
  let shockwaveTimer = 0;

  const update = (dt: number, elapsed: number, criticalityRatio: number, isCritical: boolean) => {
    const ratio = THREE.MathUtils.clamp(criticalityRatio, 0, 1);

    // Smoothly withdraw control rods upward as points rise 0 -> 100
    const targetRodLift = ratio * 3.1 + (isCritical ? 0.55 : 0);
    currentRodLift = THREE.MathUtils.damp(currentRodLift, targetRodLift, 3.5, dt);
    controlRodGroup.position.y = currentRodLift;

    // Cherenkov pool glow intensifies with reactivity
    const pulse = Math.sin(elapsed * (3.0 + ratio * 6.0)) * 0.15;
    cherenkovMat.emissiveIntensity = 0.6 + ratio * 2.2 + (isCritical ? 1.4 + pulse * 2.5 : pulse);
    fuelPinMat.emissiveIntensity = 0.7 + ratio * 2.5 + (isCritical ? 1.8 : 0);

    coreLight.intensity = (isSoftwareGl ? 6 : 8) + ratio * 18 + (isCritical ? 16 + Math.sin(elapsed * 8) * 5 : 0);
    if (isCritical) {
      coreLight.color.setHex(0x7dd3fc);
      columnStatusMat.color.setHex(0x38bdf8);
      columnStatusMat.emissive.setHex(0x38bdf8);
      columnStatusMat.emissiveIntensity = 1.6 + Math.sin(elapsed * 6) * 0.5;
    } else {
      coreLight.color.setHex(0x0ea5e9);
      columnStatusMat.color.setHex(0xffe100);
      columnStatusMat.emissive.setHex(0xffe100);
      columnStatusMat.emissiveIntensity = 0.45 + ratio * 0.7;
    }

    // Criticality Cherenkov Energy Beam & repeating shockwave ring
    const targetBeamOpacity = isCritical ? 0.52 + Math.sin(elapsed * 7) * 0.12 : ratio > 0.7 ? (ratio - 0.7) * 0.45 : 0;
    beamMat.opacity = THREE.MathUtils.damp(beamMat.opacity, targetBeamOpacity, 4, dt);
    coreInnerBeamMat.opacity = THREE.MathUtils.damp(
      coreInnerBeamMat.opacity,
      isCritical ? 0.65 : 0,
      4,
      dt
    );
    criticalityBeam.rotation.y += dt * (isCritical ? 1.4 : 0.35);

    if (isCritical) {
      shockwaveTimer = (shockwaveTimer + dt * 0.55) % 1;
      const waveScale = REACTOR_CORE_RADIUS + shockwaveTimer * (ARENA_RADIUS - REACTOR_CORE_RADIUS);
      shockwaveRing.scale.set(waveScale, waveScale, 1);
      shockwaveMat.opacity = (1 - shockwaveTimer) * 0.65;
    } else {
      shockwaveMat.opacity = THREE.MathUtils.damp(shockwaveMat.opacity, 0, 6, dt);
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    pillars,
    platforms,
    update,
    dispose,
  };
}
