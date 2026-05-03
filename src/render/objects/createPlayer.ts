import * as THREE from "three";
import type { PlayerState } from "../../game/types";
import type { WorldMaterials } from "../materials/worldMaterials";

type PlayerParts = {
  root: THREE.Group;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  hat: THREE.Group;
  pack: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  axe: THREE.Group;
};

type PlayerAnimationState = {
  time: number;
  parts: PlayerParts;
};

type PlayerSyncOptions = {
  deltaSeconds: number;
  moving: boolean;
  sprinting: boolean;
  working: boolean;
};

export function createPlayer(_materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const root = new THREE.Group();
  const materials = createPlayerMaterials();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 18),
    new THREE.MeshBasicMaterial({
      color: "#050604",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;

  const legs = createLegs(materials);
  const leftArm = createArm(materials, -1);
  const rightArm = createArm(materials, 1);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 4, 8), materials.coat);
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 6, 18), materials.scarf);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), materials.skin);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 6), materials.skin);
  const hat = createHat(materials);
  const pack = createPack(materials);
  const axe = createAxe(materials);

  torso.position.y = 0.64;
  torso.scale.set(1.06, 1, 0.88);
  torso.castShadow = true;
  scarf.position.set(0, 0.91, 0.02);
  scarf.rotation.x = Math.PI / 2;
  scarf.castShadow = true;
  head.position.y = 1.05;
  head.scale.set(0.94, 1.05, 0.9);
  head.castShadow = true;
  nose.position.set(0, 1.05, 0.16);
  nose.rotation.x = Math.PI / 2;
  nose.castShadow = true;
  hat.position.y = 1.18;
  leftArm.position.set(-0.23, 0.84, 0.02);
  rightArm.position.set(0.23, 0.84, 0.02);
  pack.position.set(0, 0.68, -0.18);
  axe.position.set(0.04, -0.42, 0.02);
  rightArm.add(axe);

  root.add(legs.leftLeg, legs.rightLeg, torso, scarf, head, nose, hat, pack, leftArm, rightArm);
  group.add(shadow, root);
  group.userData.playerAnimation = {
    time: 0,
    parts: {
      root,
      torso,
      head,
      hat,
      pack,
      leftArm,
      rightArm,
      leftLeg: legs.leftLeg,
      rightLeg: legs.rightLeg,
      axe,
    },
  } satisfies PlayerAnimationState;
  return group;
}

export function syncPlayerMesh(mesh: THREE.Group, player: PlayerState, options?: PlayerSyncOptions): void {
  mesh.position.set(player.position.x, 0, player.position.z);
  mesh.rotation.y = player.facingRadians;
  animatePlayer(mesh, options ?? {
    deltaSeconds: 0,
    moving: false,
    sprinting: false,
    working: false,
  });
}

function animatePlayer(mesh: THREE.Group, options: PlayerSyncOptions): void {
  const animation = mesh.userData.playerAnimation as PlayerAnimationState | undefined;

  if (!animation) {
    return;
  }

  animation.time += options.deltaSeconds;
  const { parts } = animation;
  const walkSpeed = options.sprinting ? 12 : 8.5;
  const walkPhase = animation.time * walkSpeed;
  const walkAmount = options.moving ? 1 : 0;
  const workAmount = options.working ? 1 : 0;
  const idle = Math.sin(animation.time * 2.1);
  const step = Math.sin(walkPhase);
  const counterStep = Math.sin(walkPhase + Math.PI);
  const lift = Math.abs(Math.sin(walkPhase));
  const workSwing = Math.sin(animation.time * 13);

  parts.root.position.y = 0.04 + idle * 0.012 + lift * 0.035 * walkAmount;
  parts.root.rotation.z = step * 0.045 * walkAmount;
  parts.root.rotation.x = workAmount * 0.08;
  parts.head.position.y = 1.05 + idle * 0.012 + lift * 0.018 * walkAmount;
  parts.head.rotation.x = workAmount * 0.08 + step * 0.03 * walkAmount;
  parts.hat.rotation.x = parts.head.rotation.x;
  parts.pack.rotation.x = -0.08 + counterStep * 0.05 * walkAmount;

  parts.leftLeg.rotation.x = step * 0.55 * walkAmount;
  parts.rightLeg.rotation.x = counterStep * 0.55 * walkAmount;
  parts.leftArm.rotation.x = counterStep * 0.52 * walkAmount;
  parts.leftArm.rotation.z = -0.12 + step * 0.08 * walkAmount;
  parts.rightArm.rotation.z = 0.12;

  if (options.working) {
    parts.rightArm.rotation.x = -1.2 + workSwing * 0.55;
    parts.rightArm.rotation.z = 0.28 + Math.abs(workSwing) * 0.16;
    parts.axe.rotation.x = -0.74 + workSwing * 0.54;
    parts.axe.rotation.z = -0.2 + workSwing * 0.16;
  } else {
    parts.rightArm.rotation.x = step * 0.52 * walkAmount;
    parts.axe.rotation.x = -0.28 + counterStep * 0.05 * walkAmount;
    parts.axe.rotation.z = -0.2;
  }
}

function createPlayerMaterials() {
  return {
    coat: new THREE.MeshStandardMaterial({ color: "#385f73", roughness: 0.82 }),
    coatDark: new THREE.MeshStandardMaterial({ color: "#244252", roughness: 0.88 }),
    pants: new THREE.MeshStandardMaterial({ color: "#4b5136", roughness: 0.9 }),
    boot: new THREE.MeshStandardMaterial({ color: "#2d2119", roughness: 0.92 }),
    skin: new THREE.MeshStandardMaterial({ color: "#c99b72", roughness: 0.84 }),
    hat: new THREE.MeshStandardMaterial({ color: "#6b4a2d", roughness: 0.92 }),
    scarf: new THREE.MeshStandardMaterial({ color: "#b65a3f", roughness: 0.86 }),
    pack: new THREE.MeshStandardMaterial({ color: "#79593a", roughness: 0.95 }),
    strap: new THREE.MeshStandardMaterial({ color: "#2d2119", roughness: 0.96 }),
    toolWood: new THREE.MeshStandardMaterial({ color: "#7a5631", roughness: 0.88 }),
    toolMetal: new THREE.MeshStandardMaterial({ color: "#9aa19a", roughness: 0.62, metalness: 0.18 }),
  };
}

function createLegs(materials: ReturnType<typeof createPlayerMaterials>): { leftLeg: THREE.Group; rightLeg: THREE.Group } {
  return {
    leftLeg: createLeg(materials, -1),
    rightLeg: createLeg(materials, 1),
  };
}

function createLeg(materials: ReturnType<typeof createPlayerMaterials>, side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 3, 6), materials.pants);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.075, 0.18), materials.boot);

  leg.position.y = -0.18;
  boot.position.set(0, -0.38, 0.035);
  leg.castShadow = true;
  boot.castShadow = true;
  group.add(leg, boot);
  group.position.set(side * 0.085, 0.42, 0.02);
  return group;
}

function createArm(materials: ReturnType<typeof createPlayerMaterials>, side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.35, 3, 6), materials.coatDark);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), materials.skin);

  sleeve.position.y = -0.18;
  sleeve.rotation.z = side * 0.08;
  hand.position.y = -0.41;
  sleeve.castShadow = true;
  hand.castShadow = true;
  group.add(sleeve, hand);
  return group;
}

function createHat(materials: ReturnType<typeof createPlayerMaterials>): THREE.Group {
  const group = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.035, 14), materials.hat);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.16, 10), materials.hat);

  crown.position.y = 0.08;
  brim.castShadow = true;
  crown.castShadow = true;
  group.add(brim, crown);
  return group;
}

function createPack(materials: ReturnType<typeof createPlayerMaterials>): THREE.Group {
  const group = new THREE.Group();
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.16), materials.pack);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), materials.scarf);
  const strapA = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.44, 0.035), materials.strap);
  const strapB = strapA.clone();

  roll.rotation.z = Math.PI / 2;
  roll.position.set(0, 0.25, -0.02);
  strapA.position.x = -0.11;
  strapB.position.x = 0.11;
  pack.castShadow = true;
  roll.castShadow = true;
  strapA.castShadow = true;
  strapB.castShadow = true;
  group.add(pack, roll, strapA, strapB);
  return group;
}

function createAxe(materials: ReturnType<typeof createPlayerMaterials>): THREE.Group {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.62, 6), materials.toolWood);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.045), materials.toolMetal);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 4), materials.toolMetal);

  handle.position.y = -0.18;
  head.position.y = -0.48;
  blade.position.set(0.11, -0.49, 0);
  blade.rotation.z = -Math.PI / 2;
  handle.castShadow = true;
  head.castShadow = true;
  blade.castShadow = true;
  group.add(handle, head, blade);
  return group;
}
