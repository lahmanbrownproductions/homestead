import * as THREE from "three";

export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#172115");
  scene.fog = new THREE.Fog("#172115", 22, 54);
  return scene;
}
