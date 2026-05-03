import * as THREE from "three";
import type { PlayerState } from "../../game/types";

const CAMERA_DIRECTION = new THREE.Vector3(1, 1, 1).normalize();
const CAMERA_TARGET_OFFSET = new THREE.Vector3(0, 0.8, 0);
const MIN_ZOOM_DISTANCE = 7;
const MAX_ZOOM_DISTANCE = 20;

export type CameraRig = {
  zoomDistance: number;
  applyZoom(delta: number): void;
};

export function createCameraRig(): CameraRig {
  return {
    zoomDistance: 13,
    applyZoom(delta) {
      this.zoomDistance = THREE.MathUtils.clamp(
        this.zoomDistance + delta * 1.2,
        MIN_ZOOM_DISTANCE,
        MAX_ZOOM_DISTANCE,
      );
    },
  };
}

export function createIsometricCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.copy(CAMERA_DIRECTION).multiplyScalar(13);
  camera.lookAt(0, 0, 0);
  return camera;
}

export function updateIsometricCamera(
  camera: THREE.PerspectiveCamera,
  player: PlayerState,
  rig: CameraRig,
): void {
  const target = new THREE.Vector3(player.position.x, 0, player.position.z);
  camera.position.copy(target).addScaledVector(CAMERA_DIRECTION, rig.zoomDistance);
  camera.lookAt(target.add(CAMERA_TARGET_OFFSET));
}
