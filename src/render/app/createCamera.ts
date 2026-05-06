import * as THREE from "three";
import type { PlayerState } from "../../game/types";

const BASE_CAMERA_DIRECTION = new THREE.Vector3(1, 1, 1).normalize();
const CAMERA_TARGET_OFFSET = new THREE.Vector3(0, 0.8, 0);
const MIN_ZOOM_DISTANCE = 7;
const MAX_ZOOM_DISTANCE = 20;
const MAX_ZOOM_YAW_RADIANS = 0.11;
const ZOOM_DISTANCE_SMOOTHING = 9;
const ZOOM_YAW_SMOOTHING = 7.5;

export type CameraRig = {
  zoomDistance: number;
  targetZoomDistance: number;
  yawOffset: number;
  applyZoom(delta: number): void;
};

export function createCameraRig(): CameraRig {
  return {
    zoomDistance: 13,
    targetZoomDistance: 13,
    yawOffset: calculateZoomYawOffset(13),
    applyZoom(delta) {
      this.targetZoomDistance = THREE.MathUtils.clamp(
        this.targetZoomDistance + delta * 1.2,
        MIN_ZOOM_DISTANCE,
        MAX_ZOOM_DISTANCE,
      );
    },
  };
}

export function createIsometricCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
  camera.position.copy(BASE_CAMERA_DIRECTION).multiplyScalar(13);
  camera.lookAt(0, 0, 0);
  return camera;
}

export function updateIsometricCamera(
  camera: THREE.PerspectiveCamera,
  player: PlayerState,
  rig: CameraRig,
  deltaSeconds = 0,
): void {
  const target = new THREE.Vector3(player.position.x, 0, player.position.z);
  const zoomSmoothing = 1 - Math.exp(-ZOOM_DISTANCE_SMOOTHING * deltaSeconds);
  rig.zoomDistance = deltaSeconds > 0
    ? THREE.MathUtils.lerp(rig.zoomDistance, rig.targetZoomDistance, zoomSmoothing)
    : rig.targetZoomDistance;
  const targetYawOffset = calculateZoomYawOffset(rig.zoomDistance);
  const smoothing = 1 - Math.exp(-ZOOM_YAW_SMOOTHING * deltaSeconds);
  rig.yawOffset = deltaSeconds > 0
    ? THREE.MathUtils.lerp(rig.yawOffset, targetYawOffset, smoothing)
    : targetYawOffset;

  const cameraDirection = BASE_CAMERA_DIRECTION.clone().applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    rig.yawOffset,
  );
  camera.position.copy(target).addScaledVector(cameraDirection, rig.zoomDistance);
  camera.lookAt(target.add(CAMERA_TARGET_OFFSET));
}

function calculateZoomYawOffset(zoomDistance: number): number {
  const zoomRatio = THREE.MathUtils.clamp(
    (zoomDistance - MIN_ZOOM_DISTANCE) / (MAX_ZOOM_DISTANCE - MIN_ZOOM_DISTANCE),
    0,
    1,
  );
  return THREE.MathUtils.lerp(-MAX_ZOOM_YAW_RADIANS, MAX_ZOOM_YAW_RADIANS, zoomRatio);
}
