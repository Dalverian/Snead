import * as THREE from 'three';
import {
  ARENA_RADIUS,
  RAM_PICKUP_RADIUS,
  REACTOR_CORE_RADIUS,
  getMaxActiveRamForLevel,
  getRamTargetForLevel,
} from '../constants';
import type { PillarObstacle, PlatformBox } from './reactorHall';
import { createContactShadowTexture, createRamLabelTexture } from './textures';

interface ActiveRamBag {
  id: number;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  phase: number;
  beaconRing: THREE.Mesh;
}

interface CollectBurst {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
}

export interface RamBagFieldHandle {
  group: THREE.Group;
  reset: (targetCount?: number, maxActive?: number) => void;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    canCollect: boolean,
    onCollect: (collectedCount: number, totalTarget: number) => void
  ) => void;
  dispose: () => void;
}

export function createRamBagField(
  pillars: PillarObstacle[],
  platforms: PlatformBox[],
  maxAnisotropy: number
): RamBagFieldHandle {
  const group = new THREE.Group();
  group.name = 'RamPolyBags';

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

  // --- Sculpted Yellow Polyurethane Bag Geometry (LatheGeometry with organic gathered profile) ---
  // Bottom sits flush at y = 0, bulges out like a filled poly rad-waste bag, pinches tightly at the twisted neck (y = 0.86..1.05), then flares out into ruffled excess poly at the top (y = 1.05..1.28)
  const bagProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.01),
    new THREE.Vector2(0.49, 0.14),
    new THREE.Vector2(0.52, 0.34),
    new THREE.Vector2(0.47, 0.56),
    new THREE.Vector2(0.31, 0.75),
    new THREE.Vector2(0.11, 0.88), // Tight twisted neck base
    new THREE.Vector2(0.095, 0.98), // Pinched center under red duct tape
    new THREE.Vector2(0.115, 1.08), // Top of red tape wrap
    new THREE.Vector2(0.24, 1.24), // Flared crinkled poly top
    new THREE.Vector2(0.18, 1.29),
    new THREE.Vector2(0.03, 1.25),
  ];
  const bagLatheGeo = trackGeo(new THREE.LatheGeometry(bagProfile, 18));

  // Add subtle organic plastic crinkle/pleat perturbation to the bag vertices so it looks like real thick polyurethane sheeting!
  const posAttr = bagLatheGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const r = Math.hypot(vx, vz);
    if (r > 0.02) {
      const angle = Math.atan2(vz, vx);
      // Twisted helical pleats near the neck & ruffled top; soft sack folds on the belly
      const twistFactor = vy > 0.72 ? 5.5 : 1.5;
      const pleatFreq = vy > 1.06 ? 7 : 6;
      const pleatAmp = vy > 1.06 ? 0.16 : vy > 0.76 ? 0.08 : 0.045;
      const crinkle = 1 + Math.sin(angle * pleatFreq + vy * twistFactor) * pleatAmp;
      posAttr.setX(i, vx * crinkle);
      posAttr.setZ(i, vz * crinkle);
    }
  }
  bagLatheGeo.computeVertexNormals();

  // Twisted gooseneck spiral folds around neck
  const twistNeckGeo = trackGeo(new THREE.CylinderGeometry(0.105, 0.125, 0.24, 12, 3));
  // Red duct tape tightly wrapped around the twisted neck (main wrap + 2 overlapping tape edges)
  const redTapeMainGeo = trackGeo(new THREE.CylinderGeometry(0.132, 0.138, 0.155, 16));
  const redTapeBandGeo = trackGeo(new THREE.TorusGeometry(0.134, 0.014, 8, 18));
  // Folded-over "gooseneck" pigtail tip tucked into the red tape (authentic rad-con bag closure!)
  const pigtailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.02, 0),
    new THREE.Vector3(0.05, 1.18, 0.03),
    new THREE.Vector3(0.12, 1.15, 0.06),
    new THREE.Vector3(0.14, 1.01, 0.04),
  ]);
  const pigtailGeo = trackGeo(new THREE.TubeGeometry(pigtailCurve, 12, 0.048, 8, false));

  // Front/Back RAM trefoil decal patch
  const labelGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.32));
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.35, 1.35));
  const beaconRingGeo = trackGeo(new THREE.RingGeometry(0.62, 0.76, 32));
  const burstGeo = trackGeo(new THREE.RingGeometry(0.45, 0.68, 28));

  // --- Calibrated Materials ---
  // Glossy yellow polyurethane plastic sheeting
  const yellowPolyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      emissive: 0x854d0e,
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    })
  );

  // Vibrant red duct tape tightly sealing the neck
  const redTapeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.08,
    })
  );

  const labelTex = createRamLabelTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  textures.push(labelTex, shadowTex);

  const labelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: labelTex,
      roughness: 0.38,
      metalness: 0.04,
    })
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );

  const beaconMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  function buildRamBagMesh(): { root: THREE.Group; beaconRing: THREE.Mesh } {
    const root = new THREE.Group();

    const body = new THREE.Mesh(bagLatheGeo, yellowPolyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);

    const neck = new THREE.Mesh(twistNeckGeo, yellowPolyMat);
    neck.position.y = 0.96;
    neck.castShadow = true;
    root.add(neck);

    // Gooseneck folded poly loop tucked down alongside the tape
    const pigtail = new THREE.Mesh(pigtailGeo, yellowPolyMat);
    pigtail.castShadow = true;
    root.add(pigtail);

    // Tightly wrapped Red Duct Tape collar + overlapping edge bands
    const tapeMain = new THREE.Mesh(redTapeMainGeo, redTapeMat);
    tapeMain.position.y = 0.99;
    tapeMain.castShadow = true;
    root.add(tapeMain);

    const tapeTop = new THREE.Mesh(redTapeBandGeo, redTapeMat);
    tapeTop.rotation.x = Math.PI / 2;
    tapeTop.position.y = 1.055;
    root.add(tapeTop);

    const tapeBottom = new THREE.Mesh(redTapeBandGeo, redTapeMat);
    tapeBottom.rotation.x = Math.PI / 2;
    tapeBottom.position.y = 0.925;
    root.add(tapeBottom);

    // Second diagonal red duct tape wrap binding the folded gooseneck securely
    const tapeCross = new THREE.Mesh(redTapeBandGeo, redTapeMat);
    tapeCross.rotation.set(Math.PI / 2 + 0.22, 0.35, 0);
    tapeCross.position.set(0.03, 0.995, 0.01);
    tapeCross.scale.set(1.18, 1.18, 1.18);
    root.add(tapeCross);

    // Printed RAM trefoil stickers on front and back of the yellow poly bag
    const labelFront = new THREE.Mesh(labelGeo, labelMat);
    labelFront.position.set(0, 0.41, 0.505);
    labelFront.rotation.x = -0.06;
    root.add(labelFront);

    const labelBack = new THREE.Mesh(labelGeo, labelMat);
    labelBack.position.set(0, 0.41, -0.505);
    labelBack.rotation.y = Math.PI;
    labelBack.rotation.x = -0.06;
    root.add(labelBack);

    // Contact shadow + subtle floor objective highlight ring
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);

    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.035;
    root.add(beaconRing);

    return { root, beaconRing };
  }

  let nextId = 1;
  let totalCollected = 0;
  let totalSpawned = 0;
  let currentTarget = getRamTargetForLevel(1);
  let currentMaxActive = getMaxActiveRamForLevel(1);
  const bags: ActiveRamBag[] = [];
  const bursts: CollectBurst[] = [];

  function findRandomBagSpot(avoidX: number, avoidZ: number): { x: number; y: number; z: number } {
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = REACTOR_CORE_RADIUS + 2.8 + Math.random() * (ARENA_RADIUS - REACTOR_CORE_RADIUS - 5.2);
      const angle = Math.random() * Math.PI * 2;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;

      if (Math.hypot(x - avoidX, z - avoidZ) < 6.0) continue;

      let blocked = false;
      for (const col of pillars) {
        if (Math.hypot(x - col.x, z - col.z) < col.radius + 1.5) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Avoid stacking right on another active RAM bag
      for (const b of bags) {
        if (Math.hypot(x - b.x, z - b.z) < 5.5) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      let y = 0;
      for (const plat of platforms) {
        if (Math.abs(x - plat.x) <= plat.halfW - 0.35 && Math.abs(z - plat.z) <= plat.halfD - 0.35) {
          y = plat.topY;
          break;
        }
      }
      return { x, y, z };
    }
    return { x: -9.5, y: 0, z: -9.5 };
  }

  function spawnBag(avoidX = 0, avoidZ = 11.5) {
    if (totalSpawned >= currentTarget) return;
    const spot = findRandomBagSpot(avoidX, avoidZ);
    const { root, beaconRing } = buildRamBagMesh();
    root.position.set(spot.x, spot.y, spot.z);
    root.rotation.y = Math.random() * Math.PI * 2;
    group.add(root);

    totalSpawned += 1;
    bags.push({
      id: nextId++,
      mesh: root,
      x: spot.x,
      y: spot.y,
      z: spot.z,
      phase: Math.random() * Math.PI * 2,
      beaconRing,
    });
  }

  function spawnCollectBurst(x: number, y: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(burstGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.12, z);
    group.add(ring);
    bursts.push({ mesh: ring, material: mat, age: 0, maxAge: 0.45 });
  }

  function reset(targetCount = getRamTargetForLevel(1), maxActive = getMaxActiveRamForLevel(1)) {
    while (bags.length > 0) {
      const b = bags.pop()!;
      group.remove(b.mesh);
    }
    while (bursts.length > 0) {
      const burst = bursts.pop()!;
      group.remove(burst.mesh);
      burst.material.dispose();
    }
    currentTarget = targetCount;
    currentMaxActive = maxActive;
    totalCollected = 0;
    totalSpawned = 0;

    // Spawn initial batch of random yellow poly RAM bags around the containment hall
    const initialCount = Math.min(currentMaxActive, currentTarget);
    for (let i = 0; i < initialCount; i++) {
      spawnBag(0, 11.5);
    }
  }

  const update = (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    canCollect: boolean,
    onCollect: (collectedCount: number, totalTarget: number) => void
  ) => {
    for (let i = bags.length - 1; i >= 0; i--) {
      const b = bags[i];
      // Subtle beacon pulse on floor so yellow poly RAM bags stand out from afar
      const pulse = 1 + Math.sin(elapsed * 3.6 + b.phase) * 0.14;
      b.beaconRing.scale.set(pulse, pulse, 1);

      if (canCollect) {
        const dx = b.x - playerX;
        const dz = b.z - playerZ;
        const dy = b.y + 0.5 - (playerY + 0.8);
        const dist = Math.hypot(dx, dz, dy * 0.5);
        if (dist <= RAM_PICKUP_RADIUS) {
          group.remove(b.mesh);
          bags.splice(i, 1);
          spawnCollectBurst(b.x, b.y, b.z);

          totalCollected += 1;
          // Spawn another random RAM bag if more remain to reach currentTarget
          if (totalSpawned < currentTarget && bags.length < currentMaxActive) {
            spawnBag(playerX, playerZ);
          }
          onCollect(totalCollected, currentTarget);
        }
      }
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const burst = bursts[i];
      burst.age += dt;
      const t = burst.age / burst.maxAge;
      if (t >= 1) {
        group.remove(burst.mesh);
        burst.material.dispose();
        bursts.splice(i, 1);
      } else {
        const s = 1 + t * 3.4;
        burst.mesh.scale.set(s, s, 1);
        burst.material.opacity = (1 - t) * 0.9;
      }
    }
  };

  const dispose = () => {
    while (bags.length > 0) {
      group.remove(bags.pop()!.mesh);
    }
    while (bursts.length > 0) {
      const burst = bursts.pop()!;
      group.remove(burst.mesh);
      burst.material.dispose();
    }
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  reset();

  return {
    group,
    reset,
    update,
    dispose,
  };
}
