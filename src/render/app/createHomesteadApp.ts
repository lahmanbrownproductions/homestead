import * as THREE from "three";
import type { HomesteadGame } from "../../game/createGame";
import { createInputController } from "../../game/input/actions";
import type { Hud } from "../../ui/hud/createHud";
import { createWorldLights } from "../lights/createWorldLights";
import { createWorldMaterials } from "../materials/worldMaterials";
import { createPlayer, syncPlayerMesh } from "../objects/createPlayer";
import { createWorld } from "../objects/createWorld";
import { createCameraRig, createIsometricCamera, updateIsometricCamera } from "./createCamera";
import { createRenderer } from "./createRenderer";
import { createScene } from "./createScene";

type HomesteadAppOptions = {
  game: HomesteadGame;
  hud: Hud;
  onGameOver?: () => void;
};

export function createHomesteadApp({ game, hud, onGameOver }: HomesteadAppOptions) {
  const renderer = createRenderer();
  const scene = createScene();
  const camera = createIsometricCamera();
  const cameraRig = createCameraRig();
  const clock = new THREE.Clock();
  const input = createInputController();
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerHit = new THREE.Vector3();
  const materials = createWorldMaterials();
  const playerMesh = createPlayer(materials);
  const worldView = createWorld(game.state.world, game.state.structures, materials);
  const worldLights = createWorldLights();
  let gameOverShown = false;
  let farmDragStart: { x: number; z: number } | null = null;

  scene.add(worldLights.group);
  scene.add(worldView.group);
  scene.add(playerMesh);

  const resize = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };

  const tick = () => {
    const deltaSeconds = Math.min(clock.getDelta(), 0.05);
    const movement = toCameraRelativeMovement(input.actions.moveX, input.actions.moveZ);
    const moving = Math.hypot(movement.x, movement.z) > 0;

    cameraRig.applyZoom(input.actions.zoomDelta);
    if (input.actions.inventoryTogglePressed) {
      hud.toggleBackpack();
    }

    const groundPoint = getGroundPoint(renderer.domElement, camera, raycaster, groundPlane, pointerHit, input.actions.pointer);
    const hoveredTile = groundPoint
      ? {
        x: Math.round(groundPoint.x),
        z: Math.round(groundPoint.z),
      }
      : null;
    const buildingId = game.state.buildMode.selectedBuildingId;
    const draggingFarm = buildingId === "farm-plot";

    if (draggingFarm) {
      if (input.actions.primaryPressed && hoveredTile) {
        farmDragStart = hoveredTile;
      }

      if (farmDragStart && input.actions.primaryDown && hoveredTile) {
        game.updateBuildGhostTiles(createTileRectangle(farmDragStart, hoveredTile));
      } else if (!farmDragStart) {
        game.updateBuildGhost(hoveredTile);
      }
    } else {
      farmDragStart = null;
      game.updateBuildGhost(hoveredTile);
    }

    if (input.actions.cancelPressed) {
      game.cancelBuild();
    }

    if (draggingFarm && input.actions.primaryReleased && farmDragStart) {
      game.confirmBuildPlacement();
      farmDragStart = null;
    } else if (!draggingFarm && input.actions.primaryPressed) {
      const selectedAnimal = !buildingId && game.selectAnimalAt(groundPoint);

      if (!selectedAnimal) {
        game.confirmBuildPlacement();
      }
    }

    game.update(deltaSeconds, {
      movement: {
        x: movement.x,
        z: movement.z,
      },
      actionPressed: input.actions.actionPressed,
      sprinting: input.actions.sprintHeld,
    });

    if (game.state.status === "dead" && !gameOverShown) {
      gameOverShown = true;
      onGameOver?.();
    }

    syncPlayerMesh(playerMesh, game.state.player, {
      deltaSeconds,
      moving,
      sprinting: input.actions.sprintHeld,
      working: game.state.activeWork !== null,
    });
    worldView.sync(
      game.state.world,
      game.state.structures,
      game.state.buildMode,
      game.state.activeInteraction,
      game.state.time,
      game.state.player,
    );
    worldLights.sync(scene, game.state.time);
    updateIsometricCamera(camera, game.state.player, cameraRig);
    hud.update();
    renderer.render(scene, camera);
    input.endFrame();
  };

  const renderStill = () => {
    syncPlayerMesh(playerMesh, game.state.player, {
      deltaSeconds: 0,
      moving: false,
      sprinting: false,
      working: false,
    });
    worldView.sync(
      game.state.world,
      game.state.structures,
      game.state.buildMode,
      game.state.activeInteraction,
      game.state.time,
      game.state.player,
    );
    worldLights.sync(scene, game.state.time);
    updateIsometricCamera(camera, game.state.player, cameraRig);
    hud.update();
    renderer.render(scene, camera);
  };

  window.addEventListener("resize", resize);
  resize();

  return {
    canvas: renderer.domElement,
    start() {
      renderer.setAnimationLoop(tick);
    },
    stop() {
      renderer.setAnimationLoop(null);
    },
    renderStill,
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", resize);
      input.dispose();
      renderer.dispose();
    },
  };
}

function createTileRectangle(
  start: { x: number; z: number },
  end: { x: number; z: number },
): Array<{ x: number; z: number }> {
  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minZ = Math.min(start.z, end.z);
  const maxZ = Math.max(start.z, end.z);
  const tiles: Array<{ x: number; z: number }> = [];

  for (let z = minZ; z <= maxZ; z += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      tiles.push({ x, z });
    }
  }

  return tiles;
}

function getGroundPoint(
  canvas: HTMLCanvasElement,
  camera: THREE.PerspectiveCamera,
  raycaster: THREE.Raycaster,
  groundPlane: THREE.Plane,
  target: THREE.Vector3,
  pointer: { x: number; y: number },
): { x: number; z: number } | null {
  const rect = canvas.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((pointer.x - rect.left) / rect.width) * 2 - 1,
    -(((pointer.y - rect.top) / rect.height) * 2 - 1),
  );

  raycaster.setFromCamera(mouse, camera);

  if (!raycaster.ray.intersectPlane(groundPlane, target)) {
    return null;
  }

  return {
    x: target.x,
    z: target.z,
  };
}

function toCameraRelativeMovement(moveX: number, moveZ: number): { x: number; z: number } {
  const screenRight = { x: 1, z: -1 };
  const screenUp = { x: -1, z: -1 };
  const upAmount = -moveZ;

  return {
    x: screenRight.x * moveX + screenUp.x * upAmount,
    z: screenRight.z * moveX + screenUp.z * upAmount,
  };
}
