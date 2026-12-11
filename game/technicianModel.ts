import * as THREE from 'three';
import {
  createContactShadowTexture,
  createGeigerDialTexture,
  createSuitPatchTexture,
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
    isCritical: boolean,
    cpm: number
  ) => void;
  dispose: () => void;
}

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

  // --- Calibrated PBR Materials (varied roughness/metalness per part) ---
  // Full yellow hazmat jumpsuit & hood
  const yellowSuitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7c910,
      roughness: 0.56,
      metalness: 0.04,
    })
  );
  // Subtle darker yellow seam/hood trim for silhouette readability
  const yellowTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd9a600,
      roughness: 0.68,
      metalness: 0.06,
    })
  );
  // Safety-orange rubber gloves (distinct glossy nitrile finish)
  const orangeGloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6500,
      roughness: 0.3,
      metalness: 0.05,
    })
  );
  // Charcoal rubber boots, belt, respirator gasket
  const darkRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d232b,
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  // Human skin visible gently behind hood visor
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdca583,
      roughness: 0.72,
      metalness: 0.0,
    })
  );
  // Polycarbonate face shield visor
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
  // Geiger counter industrial yellow-metallic body
  const geigerBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a914,
      roughness: 0.34,
      metalness: 0.42,
    })
  );
  // Brushed stainless steel for Geiger handle & probe wand
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
    })
  );
  // Probe sensor screen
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
  // Pelvis sits around y = 0.90; legs span 0.90 down to 0.00 (flush on ground)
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

  // Suit utility belt & clip-on electronic dosimeter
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

  // Vertical taped zipper storm-flap on front of jumpsuit
  const zipperFlap = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.46, 0.02)), yellowTrimMat)
  );
  zipperFlap.position.set(0, 1.24, 0.165);
  bodyGroup.add(zipperFlap);

  // Back radiation trefoil patch (clearly visible in third-person view!)
  const backPatch = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.22, 0.22)), patchMat)
  );
  backPatch.position.set(0, 1.29, -0.175);
  backPatch.rotation.y = Math.PI;
  bodyGroup.add(backPatch);

  // Chest micro patch
  const frontPatch = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.095, 0.095)), patchMat)
  );
  frontPatch.position.set(0.11, 1.34, 0.17);
  bodyGroup.add(frontPatch);

  // Shoulder seam collars
  const collar = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.21, 0.11, 14)), yellowSuitMat)
  );
  collar.position.set(0, 1.52, 0);
  bodyGroup.add(collar);

  // --- Head with Full Yellow Hood, Clear Visor & Respirator ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  bodyGroup.add(headGroup);

  // Yellow hood outer dome enclosing entire head
  const hoodCrown = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 18, 16)), yellowSuitMat)
  );
  hoodCrown.scale.set(0.95, 1.08, 1.02);
  hoodCrown.position.set(0, 0.18, -0.01);
  headGroup.add(hoodCrown);

  // Yellow hood neck shroud draping over shoulders
  const hoodDrape = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.22, 0.18, 14)), yellowSuitMat)
  );
  hoodDrape.position.set(0, 0.03, -0.01);
  headGroup.add(hoodDrape);

  // Hood forehead seam ridge
  const hoodRidge = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.185, 0.016, 8, 20)), yellowTrimMat)
  );
  hoodRidge.rotation.y = Math.PI / 2;
  hoodRidge.position.set(0, 0.19, -0.01);
  headGroup.add(hoodRidge);

  // Inner human face visible behind the clear visor
  const faceInner = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.145, 14, 12)),
    skinMat
  );
  faceInner.position.set(0, 0.17, 0.05);
  headGroup.add(faceInner);

  // Eyes behind visor
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.018, 8, 8));
  const leftEye = new THREE.Mesh(eyeGeo, darkRubberMat);
  leftEye.position.set(-0.048, 0.2, 0.18);
  const rightEye = new THREE.Mesh(eyeGeo, darkRubberMat);
  rightEye.position.set(0.048, 0.2, 0.18);
  headGroup.add(leftEye, rightEye);

  // Dark rubber facepiece gasket around visor opening
  const visorGasket = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.135, 0.022, 10, 22)), darkRubberMat)
  );
  visorGasket.scale.set(1.0, 0.92, 0.65);
  visorGasket.position.set(0, 0.18, 0.145);
  headGroup.add(visorGasket);

  // Curved polycarbonate visor shield
  const visor = new THREE.Mesh(
    trackGeo(
      new THREE.SphereGeometry(0.148, 16, 14, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.25, Math.PI * 0.48)
    ),
    visorMat
  );
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0, 0.18, 0.07);
  visor.renderOrder = 3;
  headGroup.add(visor);

  // Lower respirator snout + twin filter cartridges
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

  // --- Articulated Legs (Yellow Jumpsuit + Dark Protective Overshoes) ---
  const buildLeg = (side: -1 | 1) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.125, 0.84, 0);
    bodyGroup.add(hipPivot);

    const thigh = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.088, 0.26, 6, 12)), yellowSuitMat)
    );
    thigh.position.set(0, -0.2, 0);
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0);
    hipPivot.add(kneePivot);

    const shin = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.078, 0.24, 6, 12)), yellowSuitMat)
    );
    shin.position.set(0, -0.18, 0);
    kneePivot.add(shin);

    // Boot cuff tape
    const ankleTape = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.084, 0.088, 0.045, 12)), yellowTrimMat)
    );
    ankleTape.position.set(0, -0.32, 0);
    kneePivot.add(ankleTape);

    // Protective dark rubber boot (bottom sits at y = -0.44 => world y = 0.84 - 0.40 - 0.44 = 0.00!)
    const bootUpper = enableShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.145, 0.11, 0.26)), darkRubberMat)
    );
    bootUpper.position.set(0, -0.385, 0.04);
    kneePivot.add(bootUpper);

    return { hipPivot, kneePivot };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // --- Articulated Arms (Yellow Jumpsuit Sleeves + Prominent Orange Gloves) ---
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

    // Prominent Safety-Orange Gauntlet Glove Cuff + Hand + Thumb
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

  // --- Geiger Counter Assembly ---
  // Right hand carries the survey meter body (Ludlum/Bicron style)
  const geigerGroup = new THREE.Group();
  geigerGroup.position.set(-0.02, -0.32, 0.07);
  geigerGroup.rotation.set(0.32, -0.12, 0);
  rightArm.elbowPivot.add(geigerGroup);

  // Main aluminum housing
  const meterBody = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.28)), geigerBodyMat)
  );
  meterBody.position.set(0, -0.07, 0.06);
  geigerGroup.add(meterBody);

  // Top carry handle (bent stainless tube)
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

  // Analog meter dial angled slightly upward on top of housing
  const dialFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.125, 0.115)),
    geigerDialMat
  );
  dialFace.rotation.x = -Math.PI / 2 + 0.12;
  dialFace.position.set(0, -0.004, 0.11);
  geigerGroup.add(dialFace);

  // Range selector rotary knob
  const knob = enableShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.028, 0.028, 10)), darkRubberMat)
  );
  knob.position.set(0.035, -0.002, -0.025);
  geigerGroup.add(knob);

  // Left hand holds the handheld GM Geiger detector wand/probe sweeping ahead!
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

  // Pancake GM radiation detector sensor head at tip of wand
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

  // Active status LED on top of the detector head
  const probeLed = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.018, 10, 10)),
    probeLedMat
  );
  probeLed.position.set(0, 0.015, 0.54);
  probeGroup.add(probeLed);

  const probeTipWorldAnchor = new THREE.Object3D();
  probeTipWorldAnchor.position.set(0, 0, 0.56);
  probeGroup.add(probeTipWorldAnchor);

  // Connecting coiled cable from belt/Geiger counter side across waist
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

  // --- Animation State ---
  let stridePhase = 0;
  let idleTime = 0;

  const updateAnimation = (
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    isCritical: boolean,
    cpm: number
  ) => {
    idleTime += dt;
    const clampedSpeed = THREE.MathUtils.clamp(speedRatio, 0, 1);

    // Probe LED intensity reflects live Geiger CPM
    const pulse = 0.5 + 0.5 * Math.sin(idleTime * (6 + Math.min(28, cpm * 0.035)));
    probeLedMat.emissiveIntensity = 0.4 + pulse * (0.6 + Math.min(2.2, cpm / 220));
    if (cpm > 450) {
      probeLedMat.color.setHex(0xffe100);
      probeLedMat.emissive.setHex(0xffe100);
    } else {
      probeLedMat.color.setHex(0xef4444);
      probeLedMat.emissive.setHex(0xef4444);
    }

    if (isCritical) {
      // Celebratory stance watching the critical reactor!
      const wave = Math.sin(idleTime * 5.2);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, Math.abs(wave) * 0.06, 10, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, -0.04, 8, dt);

      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, 0, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0, 10, dt);

      // Raise left probe arm triumphantly, right holds Geiger meter high
      leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(leftArm.shoulderPivot.rotation.x, -2.1 + wave * 0.2, 8, dt);
      leftArm.elbowPivot.rotation.x = THREE.MathUtils.damp(leftArm.elbowPivot.rotation.x, -0.4, 8, dt);
      rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.x, -0.85, 8, dt);
      rightArm.elbowPivot.rotation.x = THREE.MathUtils.damp(rightArm.elbowPivot.rotation.x, -0.95, 8, dt);
      headGroup.rotation.y = Math.sin(idleTime * 1.4) * 0.15;
      return;
    }

    if (clampedSpeed > 0.05 && !isAirborne) {
      stridePhase += dt * (7.5 + clampedSpeed * 5.5);
    }

    const s = Math.sin(stridePhase);
    const c = Math.cos(stridePhase);

    if (isAirborne) {
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, 0.04, 10, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.12, 8, dt);
      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, -0.45, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0.75, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0.35, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0.55, 10, dt);
    } else if (clampedSpeed > 0.05) {
      const amp = 0.72 * clampedSpeed;
      leftLeg.hipPivot.rotation.x = s * amp;
      rightLeg.hipPivot.rotation.x = -s * amp;
      leftLeg.kneePivot.rotation.x = Math.max(0, -c * 0.85 * clampedSpeed);
      rightLeg.kneePivot.rotation.x = Math.max(0, c * 0.85 * clampedSpeed);

      bodyGroup.position.y = Math.abs(c) * 0.065 * clampedSpeed;
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.11 * clampedSpeed, 10, dt);
    } else {
      // Subtle breathing idle
      const breath = Math.sin(idleTime * 2.4) * 0.015;
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, breath, 8, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0, 8, dt);
      leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, 0, 10, dt);
      rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, 0, 10, dt);
      leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, 0, 10, dt);
      rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, 0, 10, dt);
    }

    // Arms: right arm holds the Geiger counter steady at hip/waist height;
    // left arm sweeps the GM probe gently side-to-side ahead of the technician!
    const sweepAngle = Math.sin(idleTime * 2.8) * 0.24;
    const armBob = clampedSpeed > 0.05 ? s * 0.14 * clampedSpeed : 0;

    rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(
      rightArm.shoulderPivot.rotation.x,
      -0.38 - armBob,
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
      -0.58 + armBob,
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

    headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, sweepAngle * 0.35, 8, dt);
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
