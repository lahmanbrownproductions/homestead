import * as THREE from "three";

export type WorldMaterials = ReturnType<typeof createWorldMaterials>;

export function createWorldMaterials() {
  return {
    ground: new THREE.MeshStandardMaterial({
      color: "#526b34",
      roughness: 0.95,
      vertexColors: true,
    }),
    clearing: new THREE.MeshStandardMaterial({
      color: "#6f7c43",
      roughness: 1,
    }),
    grass: new THREE.MeshStandardMaterial({
      color: "#405d2f",
      roughness: 1,
    }),
    meadow: new THREE.MeshStandardMaterial({
      color: "#65783b",
      roughness: 1,
    }),
    pineGround: new THREE.MeshStandardMaterial({
      color: "#2f4c2f",
      roughness: 1,
    }),
    shore: new THREE.MeshStandardMaterial({
      color: "#7d794c",
      roughness: 1,
    }),
    water: new THREE.MeshStandardMaterial({
      color: "#315f6b",
      roughness: 0.48,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
    }),
    forestCanopy: new THREE.MeshStandardMaterial({
      color: "#234321",
      roughness: 0.85,
    }),
    pineCanopy: new THREE.MeshStandardMaterial({
      color: "#1d3925",
      roughness: 0.88,
    }),
    forestTrunk: new THREE.MeshStandardMaterial({
      color: "#5a3f2a",
      roughness: 0.9,
    }),
    berryLeaves: new THREE.MeshStandardMaterial({
      color: "#50692f",
      roughness: 0.9,
    }),
    berries: new THREE.MeshStandardMaterial({
      color: "#9a3348",
      roughness: 0.75,
    }),
    rabbitFur: new THREE.MeshStandardMaterial({
      color: "#b8aa8e",
      roughness: 0.92,
    }),
    deerHide: new THREE.MeshStandardMaterial({
      color: "#8a5d35",
      roughness: 0.88,
    }),
    deerBelly: new THREE.MeshStandardMaterial({
      color: "#d2c1a3",
      roughness: 0.92,
    }),
    wolfFur: new THREE.MeshStandardMaterial({
      color: "#4d5553",
      roughness: 0.9,
    }),
    wolfBelly: new THREE.MeshStandardMaterial({
      color: "#9a9b8f",
      roughness: 0.92,
    }),
    wolfEye: new THREE.MeshBasicMaterial({
      color: "#ffcf5d",
    }),
    stone: new THREE.MeshStandardMaterial({
      color: "#7e8581",
      roughness: 0.92,
    }),
    pebble: new THREE.MeshStandardMaterial({
      color: "#8c928a",
      roughness: 0.95,
    }),
    dryGrass: new THREE.MeshStandardMaterial({
      color: "#9a7a3e",
      roughness: 1,
    }),
    leafLitter: new THREE.MeshStandardMaterial({
      color: "#8a5d2e",
      roughness: 1,
    }),
    farmSoil: new THREE.MeshStandardMaterial({
      color: "#4a3428",
      roughness: 1,
    }),
    farmFurrow: new THREE.MeshStandardMaterial({
      color: "#35251d",
      roughness: 1,
    }),
    stockpileWood: new THREE.MeshStandardMaterial({
      color: "#6b4a2d",
      roughness: 0.9,
    }),
    workbenchWood: new THREE.MeshStandardMaterial({
      color: "#725033",
      roughness: 0.88,
    }),
    workbenchTop: new THREE.MeshStandardMaterial({
      color: "#9a7548",
      roughness: 0.82,
    }),
    trapWood: new THREE.MeshStandardMaterial({
      color: "#5a3c24",
      roughness: 0.92,
    }),
    trapCord: new THREE.MeshStandardMaterial({
      color: "#c7b47c",
      roughness: 0.88,
    }),
    shelterWood: new THREE.MeshStandardMaterial({
      color: "#705134",
      roughness: 0.86,
    }),
    shelterWallWood: new THREE.MeshStandardMaterial({
      color: "#5c422b",
      roughness: 0.9,
    }),
    shelterWallPanel: new THREE.MeshStandardMaterial({
      color: "#9a8a69",
      roughness: 0.94,
    }),
    gateWood: new THREE.MeshStandardMaterial({
      color: "#8a5d35",
      roughness: 0.84,
    }),
    gateIron: new THREE.MeshStandardMaterial({
      color: "#2f302b",
      roughness: 0.72,
      metalness: 0.18,
    }),
    shelterHide: new THREE.MeshStandardMaterial({
      color: "#8c8064",
      roughness: 0.95,
    }),
    campfireStone: new THREE.MeshStandardMaterial({
      color: "#6f756f",
      roughness: 0.95,
    }),
    campfireCoal: new THREE.MeshStandardMaterial({
      color: "#1d1712",
      roughness: 0.9,
    }),
    fire: new THREE.MeshBasicMaterial({
      color: "#ffb144",
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    fireCore: new THREE.MeshBasicMaterial({
      color: "#fff27a",
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    ember: new THREE.MeshBasicMaterial({
      color: "#ff3c1f",
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    playerBody: new THREE.MeshStandardMaterial({
      color: "#486d86",
      roughness: 0.7,
    }),
    playerPack: new THREE.MeshStandardMaterial({
      color: "#7b5c38",
      roughness: 0.9,
    }),
    grid: new THREE.LineBasicMaterial({
      color: "#d8d6a5",
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }),
    interactionRing: new THREE.MeshBasicMaterial({
      color: "#f4d35e",
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    huntRing: new THREE.MeshBasicMaterial({
      color: "#e06455",
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    ghostValid: new THREE.MeshBasicMaterial({
      color: "#83d46b",
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
    ghostInvalid: new THREE.MeshBasicMaterial({
      color: "#d46b5b",
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  };
}
