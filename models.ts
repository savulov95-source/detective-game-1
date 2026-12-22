import * as THREE from "three";
import { beamTexture, glowTexture, iconTexture, markTexture, signTexture } from "./textures";

const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, ...extra });

export const hdr = (color: number, k = 1) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

export const additive = (color: number, opacity: number, extra: THREE.MeshBasicMaterialParameters = {}) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    ...extra,
  });

export function glowSprite(color: number, scale: number, opacity = 0.8) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.scale.setScalar(scale);
  return s;
}

export function flatRing(inner: number, outer: number, color: number, opacity: number, y = 0.05, seg = 48) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, seg, 1), additive(color, opacity));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

export function setRingProgress(m: THREE.Mesh, p: number) {
  m.geometry.setDrawRange(0, Math.floor(Math.max(0, Math.min(1, p)) * 48) * 6);
}

function blobShadow(size: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

function person(coatColor: number, emissive: number) {
  const body = new THREE.Group();
  const coat = std(coatColor, { emissive });
  const dark = std(0x1e1b28);
  const skin = std(0xe0a882, { emissive: 0x2a120a });
  const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.22);
  legGeo.translate(0, -0.28, 0);
  const legL = new THREE.Mesh(legGeo, dark);
  legL.position.set(0.13, 0.56, 0);
  const legR = legL.clone();
  legR.position.x = -0.13;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.45, 0.86, 14), coat);
  torso.position.y = 0.92;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.347, 0.07, 14), dark);
  belt.position.y = 0.94;
  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.33, 0.2, 14), coat);
  shoulders.position.y = 1.43;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 18, 14), skin);
  head.position.y = 1.66;
  const armGeo = new THREE.BoxGeometry(0.13, 0.62, 0.15);
  armGeo.translate(0, -0.3, 0);
  const armL = new THREE.Mesh(armGeo, coat);
  armL.position.set(0.36, 1.44, 0);
  armL.rotation.z = 0.12;
  const armR = new THREE.Mesh(armGeo, coat);
  armR.position.set(-0.36, 1.44, 0);
  armR.rotation.z = -0.12;
  body.add(legL, legR, torso, belt, shoulders, head, armL, armR);
  return { body, legL, legR, armL, armR, dark, coat };
}

export function createDetective() {
  const root = new THREE.Group();
  root.add(blobShadow(1.5));
  const p = person(0xb88c58, 0x33200d);
  const { body, dark } = p;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.045, 24), dark);
  brim.position.y = 1.79;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.24, 20), dark);
  crown.position.y = 1.92;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.224, 0.228, 0.065, 20), hdr(0xd0304f, 1.2));
  band.position.y = 1.84;
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.26, 8), hdr(0xfff2c4, 2.2));
  torch.rotation.x = Math.PI / 2;
  torch.position.set(-0.43, 0.9, 0.24);
  body.add(brim, crown, band, torch);
  root.add(body);

  const spot = new THREE.SpotLight(0xfff0cc, 45, 17, 0.52, 0.65, 1.3);
  spot.position.set(-0.3, 1.4, 0.2);
  spot.target.position.set(-0.3, 0, 6);
  root.add(spot, spot.target);

  const coneGeo = new THREE.ConeGeometry(1.6, 5.5, 28, 8, true);
  coneGeo.translate(0, -2.75, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const pos = coneGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const f = Math.pow(1 - Math.min(1, pos.getZ(i) / 5.5), 1.5);
    colors.set([f, f, f], i * 3);
  }
  coneGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const cone = new THREE.Mesh(coneGeo, additive(0xffe9b8, 0.11, { vertexColors: true }));
  cone.position.set(-0.43, 0.9, 0.34);
  cone.rotation.x = 0.13;
  root.add(cone);

  const ring = flatRing(0.56, 0.68, 0x57f0ff, 0.8);
  root.add(ring);
  root.scale.setScalar(1.2);
  return { root, body, legL: p.legL, legR: p.legR, armL: p.armL, armR: p.armR, ring };
}

let qTex: THREE.Texture | null = null;
let aTex: THREE.Texture | null = null;
export function markTextures() {
  qTex ??= markTexture("?", "#ffd23f");
  aTex ??= markTexture("!", "#ff3355");
  return { question: qTex, alarm: aTex };
}

export function createAgent() {
  const root = new THREE.Group();
  root.add(blobShadow(1.6));
  const body = new THREE.Group();
  const cloak = std(0x241640, { emissive: 0x14062a, roughness: 0.85 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.54, 1.42, 10), cloak);
  cone.position.y = 0.72;
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), cloak);
  hood.position.y = 1.45;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: 0x030106 }));
  face.position.set(0, 1.42, 0.13);
  const eyeMat = hdr(0xff2b3a, 5);
  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const e1 = new THREE.Mesh(eyeGeo, eyeMat);
  e1.position.set(0.08, 1.45, 0.32);
  const e2 = e1.clone();
  e2.position.x = -0.08;
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 20), hdr(0xff1f4f, 1.4));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.19;
  const aura = glowSprite(0xff1840, 2, 0.22);
  aura.position.y = 1.1;
  body.add(cone, hood, face, e1, e2, scarf, aura);
  body.scale.setScalar(1.12);
  root.add(body);

  const mark = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: markTextures().question, transparent: true, depthTest: false }),
  );
  mark.position.y = 2.4;
  mark.renderOrder = 10;
  mark.visible = false;
  const xray = glowSprite(0xff3048, 2.2, 0.85);
  xray.material.depthTest = false;
  xray.position.y = 1;
  xray.renderOrder = 9;
  xray.visible = false;
  root.add(mark, xray);
  return { root, body, mark, xray };
}

export function createDrone(radius: number) {
  const root = new THREE.Group();
  const craft = new THREE.Group();
  craft.position.y = 5;
  const metal = std(0x4a5070, { metalness: 0.8, roughness: 0.3, emissive: 0x0c0c1c });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 12), metal);
  hull.scale.y = 0.55;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 32), hdr(0xff2b4a, 2.4));
  band.rotation.x = Math.PI / 2;
  craft.add(hull, band);
  const rotors: THREE.Mesh[] = [];
  const armGeo = new THREE.BoxGeometry(0.62, 0.05, 0.08);
  const rotorGeo = new THREE.BoxGeometry(0.56, 0.015, 0.07);
  const rotorMat = std(0x8890b8, { metalness: 0.5 });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const arm = new THREE.Mesh(armGeo, metal);
    arm.position.set(Math.cos(a) * 0.42, 0.02, Math.sin(a) * 0.42);
    arm.rotation.y = -a;
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.set(Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72);
    rotors.push(rotor);
    craft.add(arm, rotor);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), hdr(0xff2040, 5));
  eye.position.y = -0.2;
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), hdr(0xffffff, 4));
  blink.position.y = 0.25;
  craft.add(eye, blink);
  root.add(craft);

  const cg = new THREE.ConeGeometry(radius, 5, 36, 1, true);
  cg.translate(0, -2.5, 0);
  const cone = new THREE.Mesh(cg, additive(0xff2244, 0.075));
  cone.position.y = 4.85;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), additive(0xff1e46, 0.14));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.06;
  const ring = flatRing(radius - 0.1, radius, 0xff3358, 0.75, 0.07);
  root.add(cone, disc, ring);

  const xray = glowSprite(0xff3048, 2, 0.8);
  xray.material.depthTest = false;
  xray.position.y = 5;
  xray.visible = false;
  root.add(xray);
  return { root, craft, rotors, cone, disc, ring, blink, xray };
}

export function createClueMesh(icon: string) {
  const root = new THREE.Group();
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26), hdr(0xffc94a, 2.6));
  crystal.position.y = 0.9;
  const shell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.46)),
    new THREE.LineBasicMaterial({ color: 0xffe29a, transparent: true, opacity: 0.7 }),
  );
  shell.position.y = 0.9;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 5, 16, 1, true),
    additive(0xffc94a, 0.28, { map: beamTexture() }),
  );
  beam.position.y = 2.5;
  const ring = flatRing(0.72, 0.84, 0xffc94a, 0.75);
  const progress = flatRing(0.98, 1.2, 0xffffff, 0.95, 0.09);
  setRingProgress(progress, 0);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: iconTexture(icon), transparent: true, depthWrite: false }),
  );
  sprite.position.y = 1.9;
  sprite.scale.setScalar(0.9);
  sprite.renderOrder = 8;
  const halo = glowSprite(0xffb53a, 2.6, 0.4);
  halo.position.y = 0.9;
  root.add(crystal, shell, beam, ring, progress, sprite, halo);
  return { root, crystal, shell, beam, ring, progress, sprite, halo };
}

export function createCoffee() {
  const root = new THREE.Group();
  const cup = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.38, 16), std(0xf4efe6, { emissive: 0x554a40 }));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.175, 0.14, 16), std(0x9b6b43, { emissive: 0x30180a }));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16), std(0x2b1d17));
  lid.position.y = 0.22;
  cup.add(body, sleeve, lid);
  cup.position.y = 0.75;
  const halo = glowSprite(0x6ff7c8, 1.6, 0.35);
  halo.position.y = 0.75;
  const ring = flatRing(0.45, 0.53, 0x6ff7c8, 0.6);
  root.add(cup, halo, ring);
  return { root, cup };
}

export function createBooth() {
  const root = new THREE.Group();
  const paint = std(0xb0243a, { emissive: 0x2a050c, roughness: 0.4 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 1.3), paint);
  base.position.y = 0.06;
  root.add(base);
  const postGeo = new THREE.BoxGeometry(0.11, 2.3, 0.11);
  for (const [x, z] of [
    [-0.57, -0.57],
    [0.57, -0.57],
    [-0.57, 0.57],
    [0.57, 0.57],
  ]) {
    const post = new THREE.Mesh(postGeo, paint);
    post.position.set(x, 1.22, z);
    root.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 1.38), paint);
  roof.position.y = 2.52;
  const glass = std(0x9fd8ff, { transparent: true, opacity: 0.16, metalness: 0.6, roughness: 0.1, depthWrite: false });
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.03), glass);
  back.position.set(0, 1.2, -0.57);
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.1, 1.1), glass);
  left.position.set(-0.57, 1.2, 0);
  const right = left.clone();
  right.position.x = 0.57;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 0.31),
    new THREE.MeshBasicMaterial({ map: signTexture("ТЕЛЕФОН", 0xfff0b0), transparent: true }),
  );
  sign.position.set(0, 2.52, 0.7);
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.14), std(0x15131c, { metalness: 0.5 }));
  phone.position.set(0, 1.3, -0.45);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.6), hdr(0x8a7760, 1));
  lamp.position.y = 2.33;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 9, 24, 1, true),
    additive(0x3dff8b, 0.3, { map: beamTexture() }),
  );
  beam.position.y = 4.5;
  beam.visible = false;
  const ring = flatRing(1.25, 1.42, 0x8899aa, 0.35);
  const halo = glowSprite(0x3dff8b, 4, 0.45);
  halo.position.y = 1.4;
  halo.visible = false;
  root.add(roof, back, left, right, sign, phone, lamp, beam, ring, halo);
  return { root, lamp, beam, ring, halo };
}

export type Booth = ReturnType<typeof createBooth>;

export function setBoothOpen(b: Booth, open: boolean) {
  b.beam.visible = open;
  b.halo.visible = open;
  const ringMat = b.ring.material as THREE.MeshBasicMaterial;
  ringMat.color.set(open ? 0x3dff8b : 0x8899aa);
  ringMat.opacity = open ? 0.9 : 0.35;
  (b.lamp.material as THREE.MeshBasicMaterial).color.set(open ? 0x3dff8b : 0x8a7760).multiplyScalar(open ? 3 : 1);
}

export function createNode() {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.5), std(0x303448, { metalness: 0.7, roughness: 0.35 }));
  base.position.y = 0.12;
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.85), std(0x1c2034, { metalness: 0.6, roughness: 0.3 }));
  tower.position.y = 1.2;
  const lightMat = hdr(0xff2448, 2.8);
  const slatGeo = new THREE.BoxGeometry(0.9, 0.06, 0.9);
  for (let k = 0; k < 5; k++) {
    const slat = new THREE.Mesh(slatGeo, lightMat);
    slat.position.y = 0.55 + k * 0.32;
    root.add(slat);
  }
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 8, 40), lightMat);
  torus.position.y = 2.45;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 10, 20, 1, true),
    additive(0xff2448, 0.35, { map: beamTexture() }),
  );
  beam.position.y = 7;
  const floor = flatRing(1.6, 1.75, 0xff2448, 0.6);
  const progress = flatRing(1.85, 2.15, 0xffffff, 0.95, 0.09);
  setRingProgress(progress, 0);
  const halo = glowSprite(0xff2448, 3.5, 0.45);
  halo.position.y = 1.4;
  root.add(base, tower, torus, beam, floor, progress, halo);
  return { root, torus, beam, floor, progress, halo, lightMat };
}

export type NodeMesh = ReturnType<typeof createNode>;

export function disableNodeMesh(n: NodeMesh) {
  n.lightMat.color.set(0x38e8ff).multiplyScalar(1.4);
  (n.beam.material as THREE.MeshBasicMaterial).color.set(0x38e8ff);
  (n.beam.material as THREE.MeshBasicMaterial).opacity = 0.1;
  (n.floor.material as THREE.MeshBasicMaterial).color.set(0x38e8ff);
  n.halo.material.color.set(0x38e8ff);
  n.progress.visible = false;
}

export function createVillain() {
  const root = new THREE.Group();
  root.add(blobShadow(1.6));
  const p = person(0x7b8194, 0x1d2030);
  const { body } = p;
  const turtleneck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 12), std(0x22222c));
  turtleneck.position.y = 1.52;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    std(0x3b2416, { emissive: 0x100804 }),
  );
  hair.position.set(0, 1.69, -0.02);
  hair.rotation.x = -0.25;
  const rimMat = hdr(0xdfefff, 1.6);
  const rimGeo = new THREE.TorusGeometry(0.065, 0.012, 6, 16);
  const g1 = new THREE.Mesh(rimGeo, rimMat);
  g1.position.set(0.082, 1.68, 0.195);
  const g2 = g1.clone();
  g2.position.x = -0.082;
  const knightMat = std(0x14101a, { emissive: 0x3a0812, metalness: 0.5 });
  const knight = new THREE.Group();
  const k1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.05, 10), knightMat);
  const k2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), knightMat);
  k2.position.y = 0.11;
  const k3 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.17), knightMat);
  k3.position.set(0, 0.22, 0.04);
  knight.add(k1, k2, k3);
  knight.position.set(0.44, 0.83, 0.12);
  body.add(turtleneck, hair, g1, g2, knight);
  root.add(body);
  const shield = new THREE.Group();
  shield.add(
    new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), additive(0xff2048, 0.08)),
    new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.72, 1)),
      new THREE.LineBasicMaterial({ color: new THREE.Color(0xff3060).multiplyScalar(1.6), transparent: true, opacity: 0.6 }),
    ),
  );
  shield.position.y = 1;
  const ring = flatRing(1.9, 2.05, 0xff2048, 0.7);
  root.add(shield, ring);
  return { root, body, shield, ring };
}

export function createArrow() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.45);
  s.lineTo(0.34, 0);
  s.lineTo(0.2, -0.08);
  s.lineTo(0, 0.19);
  s.lineTo(-0.2, -0.08);
  s.lineTo(-0.34, 0);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s);
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, additive(0xffc94a, 0.9));
  mesh.position.set(0, 0.12, 1.35);
  const root = new THREE.Group();
  root.add(mesh);
  return { root, mesh };
}
