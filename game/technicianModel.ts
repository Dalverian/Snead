import * as THREE from 'three';
import {
  createContactShadowTexture,
  createGeigerDialTexture,
  createSuitPatchTexture,
  createVisorCrackTexture,
} from './textures';

export interface TechnicianRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  probeLedMat: THREE.MeshStandardMaterial;
  probeTipWorldAnchor: THREE.Object3D;
  contactShadow: THREE.Mesh;
  updateAnimation: (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    outcome: 'none' | 'win' | 'death',
    doseRatio: number,
    cpm: number
  ) => void;
  dispose: () => void;
}

// Reusable colors outside tick (zero GC)
const _cleanSuitColor = new THREE.Color(0xf7c910);
const _midDecaySuitColor = new THREE.Color(0x9a8f28);
const _severeDecaySuitColor = new THREE.Color(0x3f4324);

const _cleanGloveColor = new THREE.Color(0xff6500);
const _decayGloveColor = new THREE.Color(0x7c3a16);

const _cleanSkinColor = new THREE.Color(0xdca583);
const _decaySkinColor = new THREE.Color(0x7e9472);

const _decayEmissive = new THREE.Color(0x4d7c0f);
const _blackColor = new THREE.Color(0x000000);

export function createTechnicianRig(maxAnisotropy: number): TechnicianRig {
  const root = new THREE.Group();
  root.name = 'RadConTechnician';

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

  // --- Calibrated PBR Materials (dynamically degraded as radiation dose increases) ---
  const yellowSuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7c910,
      roughness: 0.56,
      metalness: 0.04,
      emissive: 0x000000,
      emissiveIntensity: 0,
    })
  );
  const yellowTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a600,
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  const orangeGloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6500,
      roughness: 0.3,
      metalness: 0.05,
    })
  );
  const darkRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca583,
      roughness: 0.72,
      metalness: 0.0,
    })
  );
  const visorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x1f2d3d,
      roughness: 0.1,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.66,
    })
  );

  // Radiation scorch / tattered suit tear & sickly contamination glow materials
  const scorchMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1917,
      roughness: 0.96,
      metalness: 0.02,
      emissive: 0x3f6212,
      emissiveIntensity: 0.25,
    })
  );
  const contaminationBlobMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x65a30d,
      emissiveIntensity: 1.15,
      roughness: 0.45,
      transparent: true,
      opacity: 0,
    })
  );
  const crackTex = createVisorCrackTexture();
  textures.push(crackTex);
  const visorCrackMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: crackTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );

  const geigerBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a914,
      roughness: 0.34,
      metalness: 0.42,
    })
  );
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  const probeMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.45,
      metalness: 0.75,
    })
  );

  const dialTex = createGeigerDialTexture(maxAnisotropy);
  textures.push(dialTex);
  const geigerDialMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.25,
      metalness: 0.1,
    })
  );

  const patchTex = createSuitPatchTexture(maxAnisotropy);
  textures.push(patchTex);
  const patchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: patchTex,
      roughness: 0.5,
      metalness: 0.05,
    })
  );

  const probeLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    })
  );

  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );

  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.45, 1.45)),
    contactShadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const enableShadow = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // --- Torso & Pelvis (Jumpsuit) ---
  const pelvis = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.2, 0.26)), yellowSuitMat)
  );
  pelvis.position.set(0, 0.9, 0);
  bodyGroup.add(pelvis);

  const chest = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.21, 0.34, 8, 16)), yellowSuitMat)
  );
  chest.scale.set(1.08, 1.0, 0.72);
  chest.position.set(0, 1.24, 0);
  bodyGroup.add(chest);

  const belt = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.065, 0.29)), darkRubberMat)
  );
  belt.position.set(0, 0.98, 0);
  bodyGroup.add(belt);

  const dosimeter = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.11, 0.05)), darkRubberMat)
  );
  dosimeter.position.set(-0.22, 0.99, 0.08);
  bodyGroup.add(dosimeter);

  const zipperFlap = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.46, 0.02)), yellowTrimMat)
  );
  zipperFlap.position.set(0, 1.24, 0.165);
  bodyGroup.add(zipperFlap);

  const backPatch = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.22, 0.22)), patchMat)
  );
  backPatch.position.set(0, 1.29, -0.175);
  backPatch.rotation.y = Math.PI;
  bodyGroup.add(backPatch);

  const frontPatch = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.095, 0.095)), patchMat)
  );
  frontPatch.position.set(0.11, 1.34, 0.17);
  bodyGroup.add(frontPatch);

  const collar = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.21, 0.11, 14)), yellowSuitMat)
  );
  collar.position.set(0, 1.52, 0);
  bodyGroup.add(collar);

  // --- Progressive Radiation Damage & Decay Patches on Suit (clearly visible in 3rd person!) ---
  const decayPatches: { mesh: THREE.Mesh; threshold: number; baseScale: number }[] = [];
  const scorchGeo = trackGeo(new THREE.DodecahedronGeometry(0.085, 0));
  const tearSpots: [number, number, number, number, number, boolean][] = [
    // [x, y, z, threshold, scale, isGlowingContamination]
    [-0.14, 1.38, -0.14, 0.18, 0.95, false], // Upper left back burn
    [0.15, 1.16, -0.14, 0.28, 1.1, false], // Lower right back tear
    [0.0, 1.44, -0.16, 0.42, 0.9, true], // Glowing spine contamination patch
    [-0.18, 1.12, -0.11, 0.55, 1.15, false], // Left flank scorch
    [0.16, 1.37, 0.12, 0.35, 0.85, false], // Front shoulder burn
    [-0.11, 1.21, 0.15, 0.62, 0.9, true], // Front torso decay blotch
    [0.09, 1.07, -0.15, 0.72, 1.2, true], // Heavy lower back decay lesion
  ];

  for (const [tx, ty, tz, threshold, baseScale, isGlow] of tearSpots) {
    const patch = new THREE.Mesh(scorchGeo, isGlow ? contaminationBlobMat : scorchMat);
    patch.position.set(tx, ty, tz);
    patch.scale.set(0.001, 0.001, 0.001);
    patch.visible = false;
    bodyGroup.add(patch);
    decayPatches.push({ mesh: patch, threshold, baseScale });
  }

  // --- Head with Full Yellow Hood, Clear Visor, Cracks & Respirator ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  bodyGroup.add(headGroup);

  const hoodCrown = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 18, 16)), yellowSuitMat)
  );
  hoodCrown.scale.set(0.95, 1.08, 1.02);
  hoodCrown.position.set(0, 0.18, -0.01);
  headGroup.add(hoodCrown);

  const hoodDrape = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.22, 0.18, 14)), yellowSuitMat)
  );
  hoodDrape.position.set(0, 0.03, -0.01);
  headGroup.add(hoodDrape);

  const hoodRidge = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.185, 0.016, 8, 20)), yellowTrimMat)
  );
  hoodRidge.rotation.y = Math.PI / 2;
  hoodRidge.position.set(0, 0.19, -0.01);
  headGroup.add(hoodRidge);

  // Back-of-hood radiation scorch patch (appears at high dose)
  const hoodScorch = new THREE.Mesh(scorchGeo, scorchMat);
  hoodScorch.position.set(0.08, 0.23, -0.17);
  hoodScorch.visible = false;
  headGroup.add(hoodScorch);
  decayPatches.push({ mesh: hoodScorch, threshold: 0.48, baseScale: 0.85 });

  const faceInner = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.145, 14, 12)), skinMat);
  faceInner.position.set(0, 0.17, 0.05);
  headGroup.add(faceInner);

  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.018, 8, 8));
  const leftEye = new THREE.Mesh(eyeGeo, darkRubberMat);
  leftEye.position.set(-0.048, 0.2, 0.18);
  const rightEye = new THREE.Mesh(eyeGeo, darkRubberMat);
  rightEye.position.set(0.048, 0.2, 0.18);
  headGroup.add(leftEye, rightEye);

  const visorGasket = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.135, 0.022, 10, 22)), darkRubberMat)
  );
  visorGasket.scale.set(1.0, 0.92, 0.65);
  visorGasket.position.set(0, 0.18, 0.145);
  headGroup.add(visorGasket);

  const visor = new THREE.Mesh(
    trackGeo(
      new THREE.SphereGeometry(
        0.148,
        16,
        14,
        -Math.PI * 0.36,
        Math.PI * 0.72,
        Math.PI * 0.25,
        Math.PI * 0.48
      )
    ),
    visorMat
  );
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0, 0.18, 0.07);
  visor.renderOrder = 3;
  headGroup.add(visor);

  // Cracked visor decal layer (fades in above 35% radiation dose)
  const visorCrack = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.24, 0.22)),
    visorCrackMat
  );
  visorCrack.position.set(0, 0.18, 0.222);
  visorCrack.renderOrder = 4;
  headGroup.add(visorCrack);

  const respirator = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.064, 0.08, 12)), darkRubberMat)
  );
  respirator.rotation.x = Math.PI / 2.2;
  respirator.position.set(0, 0.09, 0.185);
  headGroup.add(respirator);

  const filterGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.045, 12));
  const leftFilter = enableShadow(new THREE.Mesh(filterGeo, darkRubberMat));
  leftFilter.rotation.z = Math.PI / 2.4;
  leftFilter.position.set(-0.09, 0.09, 0.16);
  const rightFilter = enableShadow(new THREE.Mesh(filterGeo, darkRubberMat));
  rightFilter.rotation.z = -Math.PI / 2.4;
  rightFilter.position.set(0.09, 0.09, 0.16);
  headGroup.add(leftFilter, rightFilter);

  // --- Articulated Legs ---
  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.125, 0.84, 0);
    bodyGroup.add(hipPivot);

    const thigh = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.26, 6, 12)), yellowSuitMat)
    );
    thigh.position.set(0, -0.2, 0);
    hipPivot.add(thigh);

    // Leg radiation scorch patch
    const legBurn = new THREE.Mesh(scorchGeo, scorchMat);
    legBurn.position.set(side * 0.04, -0.22, -0.075);
    legBurn.visible = false;
    hipPivot.add(legBurn);
    decayPatches.push({ mesh: legBurn, threshold: side < 0 ? 0.32 : 0.68, baseScale: 0.72 });

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0);
    hipPivot.add(kneePivot);

    const shin = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.078, 0.24, 6, 12)), yellowSuitMat)
    );
    shin.position.set(0, -0.18, 0);
    kneePivot.add(shin);

    const ankleTape = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.084, 0.088, 0.045, 12)), yellowTrimMat)
    );
    ankleTape.position.set(0, -0.32, 0);
    kneePivot.add(ankleTape);

    const bootUpper = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.145, 0.11, 0.26)), darkRubberMat)
    );
    bootUpper.position.set(0, -0.385, 0.04);
    kneePivot.add(bootUpper);

    return { hipPivot, kneePivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --- Articulated Arms + Orange Gloves ---
  const buildArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.275, 1.41, 0);
    bodyGroup.add(shoulderPivot);

    const upperArm = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.072, 0.2, 6, 12)), yellowSuitMat)
    );
    upperArm.position.set(0, -0.14, 0);
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.28, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.064, 0.16, 6, 12)), yellowSuitMat)
    );
    forearm.position.set(0, -0.11, 0);
    elbowPivot.add(forearm);

    const gloveCuff = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.076, 0.068, 0.11, 12)), orangeGloveMat)
    );
    gloveCuff.position.set(0, -0.21, 0);
    elbowPivot.add(gloveCuff);

    const glovePalm = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.105, 0.115)), orangeGloveMat)
    );
    glovePalm.position.set(0, -0.29, 0.015);
    elbowPivot.add(glovePalm);

    const gloveFingers = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.085, 0.07, 0.075)), orangeGloveMat)
    );
    gloveFingers.position.set(0, -0.35, 0.035);
    elbowPivot.add(gloveFingers);

    const gloveThumb = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.024, 0.045, 4, 8)), orangeGloveMat)
    );
    gloveThumb.rotation.z = side * 0.55;
    gloveThumb.rotation.x = 0.4;
    gloveThumb.position.set(-side * 0.052, -0.295, 0.055);
    elbowPivot.add(gloveThumb);

    return { shoulderPivot, elbowPivot };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // --- Geiger Counter & GM Detector Wand ---
  const geigerGroup = new THREE.Group();
  geigerGroup.position.set(-0.02, -0.32, 0.07);
  geigerGroup.rotation.set(0.32, -0.12, 0);
  rightArm.elbowPivot.add(geigerGroup);

  const meterBody = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.28)), geigerBodyMat)
  );
  meterBody.position.set(0, -0.07, 0.06);
  geigerGroup.add(meterBody);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.01, -0.04),
    new THREE.Vector3(0, 0.065, -0.02),
    new THREE.Vector3(0, 0.065, 0.14),
    new THREE.Vector3(0, -0.01, 0.16),
  ]);
  const handleMesh = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(handleCurve, 16, 0.014, 8, false)), steelMat)
  );
  geigerGroup.add(handleMesh);

  const dialFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.125, 0.115)), geigerDialMat);
  dialFace.rotation.x = -Math.PI / 2 + 0.12;
  dialFace.position.set(0, -0.004, 0.11);
  geigerGroup.add(dialFace);

  const knob = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.028, 10)), darkRubberMat)
  );
  knob.position.set(0.035, -0.002, -0.025);
  geigerGroup.add(knob);

  const probeGroup = new THREE.Group();
  probeGroup.position.set(0.02, -0.32, 0.04);
  probeGroup.rotation.set(0.25, 0.14, 0);
  leftArm.elbowPivot.add(probeGroup);

  const probeGrip = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.2, 10)), darkRubberMat)
  );
  probeGrip.rotation.x = Math.PI / 2;
  probeGrip.position.set(0, 0, 0.04);
  probeGroup.add(probeGrip);

  const probeShaft = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 10)), steelMat)
  );
  probeShaft.rotation.x = Math.PI / 2;
  probeShaft.position.set(0, 0, 0.34);
  probeGroup.add(probeShaft);

  const probeHead = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.034, 18)), probeMeshMat)
  );
  probeHead.position.set(0, -0.015, 0.56);
  probeGroup.add(probeHead);

  const probeRim = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.074, 0.01, 8, 20)), steelMat)
  );
  probeRim.rotation.x = Math.PI / 2;
  probeRim.position.set(0, -0.015, 0.56);
  probeGroup.add(probeRim);

  const probeLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 10, 10)), probeLedMat);
  probeLed.position.set(0, 0.015, 0.54);
  probeGroup.add(probeLed);

  const probeTipWorldAnchor = new THREE.Object3D();
  probeTipWorldAnchor.position.set(0, 0, 0.56);
  probeGroup.add(probeTipWorldAnchor);

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 1.02, 0.24),
    new THREE.Vector3(0.14, 0.89, 0.28),
    new THREE.Vector3(0.0, 0.86, 0.29),
    new THREE.Vector3(-0.14, 0.89, 0.28),
    new THREE.Vector3(-0.24, 1.03, 0.24),
  ]);
  const cableMesh = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cableCurve, 20, 0.012, 8, false)), darkRubberMat)
  );
  bodyGroup.add(cableMesh);

  // --- Rising Radioactive Decay Motes drifting off damaged technician ---
  const decayMoteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xa3e635,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const decayMoteGeo = trackGeo(new THREE.IcosahedronGeometry(0.032, 0));
  const decayMotes: { mesh: THREE.Mesh; angle: number; speed: number; offset: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const mote = new THREE.Mesh(decayMoteGeo, decayMoteMat);
    mote.visible = false;
    root.add(mote);
    decayMotes.push({
      mesh: mote,
      angle: (i / 10) * Math.PI * 2,
      speed: 0.7 + (i % 3) * 0.28,
      offset: i * 0.37,
    });
  }

  let stridePhase = 0;
  let idleTime = 0;

  const updateDamageVisuals = (doseRatio: number) => {
    const d = THREE.MathUtils.clamp(doseRatio, 0, 1);

    // 1. Progressive suit degradation: bright yellow -> sickly olive-ochre -> charred decay
    if (d < 0.5) {
      yellowSuitMat.color.lerpColors(_cleanSuitColor, _midDecaySuitColor, d * 2);
    } else {
      yellowSuitMat.color.lerpColors(_midDecaySuitColor, _severeDecaySuitColor, (d - 0.5) * 2);
    }
    yellowSuitMat.roughness = 0.56 + d * 0.4;
    if (d > 0.45) {
      const glow = (d - 0.45) / 0.55;
      yellowSuitMat.emissive.lerpColors(_blackColor, _decayEmissive, glow);
      yellowSuitMat.emissiveIntensity = glow * 0.45;
    } else {
      yellowSuitMat.emissive.copy(_blackColor);
      yellowSuitMat.emissiveIntensity = 0;
    }

    // 2. Scorched orange gloves & ashen/sickly inner face skin
    orangeGloveMat.color.lerpColors(_cleanGloveColor, _decayGloveColor, d * 0.85);
    orangeGloveMat.roughness = 0.3 + d * 0.58;
    skinMat.color.lerpColors(_cleanSkinColor, _decaySkinColor, d);

    // 3. Cracked polycarbonate visor
    visorCrackMat.opacity = d > 0.3 ? Math.min(0.95, (d - 0.3) * 1.45) : 0;

    // 4. Reveal & grow charred burns and glowing radioactive contamination patches
    contaminationBlobMat.opacity = d > 0.35 ? Math.min(0.9, (d - 0.35) * 1.35) : 0;
    for (const p of decayPatches) {
      if (d >= p.threshold) {
        p.mesh.visible = true;
        const growth = Math.min(1, (d - p.threshold) / 0.25);
        const s = p.baseScale * (0.35 + growth * 0.8);
        p.mesh.scale.set(s, s * 0.72, s * 0.45);
      } else {
        p.mesh.visible = false;
      }
    }

    // 5. Drifting radioactive decay ash/spores rising off the technician above 30% dose
    const showMotes = d > 0.3;
    decayMoteMat.opacity = showMotes ? Math.min(0.85, (d - 0.3) * 1.2) : 0;
    for (const m of decayMotes) {
      m.mesh.visible = showMotes;
      if (showMotes) {
        const cycle = (idleTime * m.speed + m.offset) % 1;
        const radius = 0.26 + cycle * 0.34;
        const ang = m.angle + idleTime * 0.9;
        m.mesh.position.set(
          Math.cos(ang) * radius,
          0.5 + cycle * 1.45,
          Math.sin(ang) * radius
        );
        const ms = Math.sin(cycle * Math.PI) * (0.65 + d * 0.75);
        m.mesh.scale.setScalar(Math.max(0.01, ms));
      }
    }
  };

  const updateAnimation = (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    outcome: 'none' | 'win' | 'death',
    doseRatio: number,
    cpm: number
  ) => {
    idleTime += dt;
    const clampedSpeed = THREE.MathUtils.clamp(speedRatio, 0, 1);
    const decay = THREE.MathUtils.clamp(doseRatio, 0, 1);

    updateDamageVisuals(decay);

    // Probe LED intensity reflects live Geiger CPM
    const pulse = 0.5 + 0.5 * Math.sin(idleTime * (6 + Math.min(28, cpm * 0.035)));
    probeLedMat.emissiveIntensity = 0.4 + pulse * (0.6 + Math.min(2.2, cpm / 220));
    if (cpm > 450 || decay > 0.65) {
      probeLedMat.color.setHex(0xffe100);
      probeLedMat.emissive.setHex(0xffe100);
    } else {
      probeLedMat.color.setHex(0xef4444);
      probeLedMat.emissive.setHex(0xef4444);
    }

    if (outcome === 'death') {
      // Collapse onto the containment hall floor from radiation poisoning!
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.68, 4.5, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, Math.PI * 0.46, 4.2, dt);
      bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, 0.28, 4.0, dt);

      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, -0.35, 5, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0.2, 5, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0.8, 5, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0.5, 5, dt);

      leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(leftArm.shoulderPivot.rotation.x, -1.25, 4, dt);
      leftArm.shoulderPivot.rotation.z = THREE.MathUtils.damp(leftArm.shoulderPivot.rotation.z, -0.4, 4, dt);
      rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.x, -0.95, 4, dt);
      rightArm.shoulderPivot.rotation.z = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.z, 0.45, 4, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, 0.35, 4, dt);
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, 0.25, 4, dt);
      return;
    }

    // Reset lateral/death tilts smoothly when alive
    bodyGroup.rotation.z = THREE.MathUtils.damp(
      bodyGroup.rotation.z,
      decay > 0.4 ? Math.sin(stridePhase) * 0.08 * decay : 0,
      8,
      dt
    );
    leftArm.shoulderPivot.rotation.z = THREE.MathUtils.damp(leftArm.shoulderPivot.rotation.z, 0, 8, dt);
    rightArm.shoulderPivot.rotation.z = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.z, 0, 8, dt);

    if (outcome === 'win') {
      // Celebratory all-RAM-secured victory stance
      const wave = Math.sin(idleTime * 5.2);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, Math.abs(wave) * 0.06, 10, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, -0.04, 8, dt);

      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, 0, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0, 10, dt);

      leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
        leftArm.shoulderPivot.rotation.x,
        -2.1 + wave * 0.2,
        8,
        dt
      );
      leftArm.elbowPivot.rotation.x = THREE.MathUtils.damp(leftArm.elbowPivot.rotation.x, -0.4, 8, dt);
      rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.x, -0.85, 8, dt);
      rightArm.elbowPivot.rotation.x = THREE.MathUtils.damp(rightArm.elbowPivot.rotation.x, -0.95, 8, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, 0, 8, dt);
      headGroup.rotation.y = Math.sin(idleTime * 1.4) * 0.15;
      return;
    }

    // Progressive hunched posture & radiation sickness tremor!
    const hunchAngle = decay * 0.26;
    const tremor = decay > 0.45 ? Math.sin(idleTime * 28) * 0.045 * (decay - 0.45) : 0;

    if (clampedSpeed > 0.05 && !isAirborne) {
      stridePhase += dt * (7.5 + clampedSpeed * 5.5);
    }

    const s = Math.sin(stridePhase);
    const c = Math.cos(stridePhase);

    if (isAirborne) {
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, 0.04, 10, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.12 + hunchAngle, 8, dt);
      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, -0.45, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0.75, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0.35, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0.55, 10, dt);
    } else if (clampedSpeed > 0.05) {
      // As radiation damage increases, right leg drags/limps noticeably
      const amp = 0.72 * clampedSpeed;
      const limpFactor = 1 - decay * 0.38;
      leftLeg.hipPivot.rotation.x = s * amp;
      rightLeg.hipPivot.rotation.x = -s * amp * limpFactor;
      leftLeg.kneePivot.rotation.x = Math.max(0, -c * 0.85 * clampedSpeed);
      rightLeg.kneePivot.rotation.x = Math.max(0, c * 0.85 * clampedSpeed * limpFactor) + decay * 0.18;

      const limpDrop = decay > 0.35 ? Math.max(0, -s) * 0.09 * decay : 0;
      bodyGroup.position.y = Math.abs(c) * 0.065 * clampedSpeed - limpDrop;
      bodyGroup.rotation.x = THREE.MathUtils.damp(
        bodyGroup.rotation.x,
        0.11 * clampedSpeed + hunchAngle,
        10,
        dt
      );
    } else {
      const breath = Math.sin(idleTime * (2.4 + decay * 3.0)) * (0.015 + decay * 0.02);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, breath - decay * 0.06, 8, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, hunchAngle, 8, dt);
      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, 0, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, decay * 0.15, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, decay * 0.15, 10, dt);
    }

    const sweepAngle = Math.sin(idleTime * 2.8) * 0.24;
    const armBob = clampedSpeed > 0.05 ? s * 0.14 * clampedSpeed : 0;

    rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
      rightArm.shoulderPivot.rotation.x,
      -0.38 - armBob + tremor,
      10,
      dt
    );
    rightArm.elbowPivot.rotation.x = THREE.MathUtils.damp(
      rightArm.elbowPivot.rotation.x,
      -0.92,
      10,
      dt
    );

    leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
      leftArm.shoulderPivot.rotation.x,
      -0.58 + armBob - tremor,
      10,
      dt
    );
    leftArm.shoulderPivot.rotation.y = THREE.MathUtils.damp(
      leftArm.shoulderPivot.rotation.y,
      sweepAngle,
      8,
      dt
    );
    leftArm.elbowPivot.rotation.x = THREE.MathUtils.damp(
      leftArm.elbowPivot.rotation.x,
      -0.68,
      10,
      dt
    );

    headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, decay * 0.22, 8, dt);
    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, sweepAngle * 0.35 + tremor, 8, dt);
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftLegPivot: leftLeg.hipPivot,
    rightLegPivot: rightLeg.hipPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    leftArmPivot: leftArm.shoulderPivot,
    rightArmPivot: rightArm.shoulderPivot,
    leftForearmPivot: leftArm.elbowPivot,
    rightForearmPivot: rightArm.elbowPivot,
    probeLedMat,
    probeTipWorldAnchor,
    contactShadow,
    updateAnimation,
    dispose,
  };
}
