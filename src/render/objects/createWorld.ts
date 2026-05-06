import * as THREE from "three";
import type { ActiveInteraction, AnimalEntity, BerryBushEntity, CampfireStructure, FarmPlotStructure, PlayerState, RabbitTrapStructure, StockpileStructure, StoneEntity, Structure, TimeState, TreeEntity, WallEdgePlacement, WallSegmentStructure, WorkbenchStructure, WorldState } from "../../game/types";
import type { WorldMaterials } from "../materials/worldMaterials";

export type WorldView = {
  group: THREE.Group;
  sync(
    world: WorldState,
    structures: Structure[],
    buildMode: {
      ghostTile: { x: number; z: number } | null;
      ghostTiles: Array<{ x: number; z: number }>;
      ghostWallEdge: WallEdgePlacement | null;
      ghostWallEdges: WallEdgePlacement[];
      canPlace: boolean;
    },
    interaction: ActiveInteraction,
    time: TimeState,
    player: PlayerState,
  ): void;
};

export function createWorld(world: WorldState, structures: Structure[], materials: WorldMaterials): WorldView {
  const group = new THREE.Group();
  const treeMeshes = new Map<string, THREE.Group>();
  const berryBushMeshes = new Map<string, THREE.Group>();
  const stoneMeshes = new Map<string, THREE.Group>();
  const animalMeshes = new Map<string, THREE.Group>();
  const structureGroups = new Map<string, THREE.Group>();
  const campfireViews = new Map<string, CampfireView>();
  const farmPlotViews = new Map<string, FarmPlotView>();
  const rabbitTrapViews = new Map<string, RabbitTrapView>();
  const interactionMarker = createInteractionMarker(materials);
  const buildGhost = createBuildGhost(materials);
  const tileGrid = createTileGrid(world, materials);
  const snowCover = createSnowCover(world);
  const weatherView = createWeatherView();

  group.add(createGround(world, materials));
  group.add(createWater(world, materials));
  group.add(snowCover);
  group.add(tileGrid);

  for (const tree of world.trees) {
    const treeMesh = createTree(tree, materials);
    treeMeshes.set(tree.id, treeMesh);
    group.add(treeMesh);
  }

  for (const berryBush of world.berryBushes) {
    const berryBushMesh = createBerryBush(berryBush, materials);
    berryBushMeshes.set(berryBush.id, berryBushMesh);
    group.add(berryBushMesh);
  }

  for (const stone of world.stones) {
    const stoneMesh = createStone(stone, materials);
    stoneMeshes.set(stone.id, stoneMesh);
    group.add(stoneMesh);
  }

  for (const animal of world.animals) {
    const animalMesh = createAnimal(animal, materials);
    animalMeshes.set(animal.id, animalMesh);
    group.add(animalMesh);
  }

  for (const structure of structures) {
    addStructureView(group, structureGroups, campfireViews, farmPlotViews, rabbitTrapViews, structure, materials);
  }

  group.add(buildGhost.group);
  group.add(interactionMarker.group);
  group.add(weatherView.group);

  return {
    group,
    sync(nextWorld, nextStructures, buildMode, interaction, time, player) {
      syncSeasonMaterials(materials, time);
      syncSnowCover(snowCover, time);
      syncWeatherView(weatherView, time, player);

      for (const tree of nextWorld.trees) {
        const treeMesh = treeMeshes.get(tree.id);

        if (treeMesh) {
          treeMesh.visible = !tree.harvested;
        }
      }

      for (const berryBush of nextWorld.berryBushes) {
        const berryBushMesh = berryBushMeshes.get(berryBush.id);

        if (berryBushMesh) {
          berryBushMesh.visible = !berryBush.harvested;
        }
      }

      for (const stone of nextWorld.stones) {
        const stoneMesh = stoneMeshes.get(stone.id);

        if (stoneMesh) {
          stoneMesh.visible = !stone.harvested;
        }
      }

      for (const animal of nextWorld.animals) {
        let animalMesh = animalMeshes.get(animal.id);

        if (!animalMesh) {
          animalMesh = createAnimal(animal, materials);
          animalMeshes.set(animal.id, animalMesh);
          group.add(animalMesh);
        }

        animalMesh.visible = !animal.harvested;
        animalMesh.position.set(animal.position.x, 0, animal.position.z);
        animalMesh.rotation.y = animal.facingRadians;
      }

      for (const structure of nextStructures) {
        if (!structureGroups.has(structure.id)) {
          addStructureView(group, structureGroups, campfireViews, farmPlotViews, rabbitTrapViews, structure, materials);
        }

        if (structure.kind === "campfire") {
          const campfireView = campfireViews.get(structure.id);

          if (campfireView) {
            syncCampfire(campfireView, structure);
          }
        }

        if (structure.kind === "farmPlot") {
          const farmPlotView = farmPlotViews.get(structure.id);

          if (farmPlotView) {
            syncFarmPlot(farmPlotView, structure);
          }
        }

        if (structure.kind === "rabbitTrap") {
          const rabbitTrapView = rabbitTrapViews.get(structure.id);

          if (rabbitTrapView) {
            syncRabbitTrap(rabbitTrapView, structure);
          }
        }

        if (structure.kind === "wallSegment") {
          const wallSegment = structureGroups.get(structure.id);

          if (wallSegment) {
            syncWallSegment(wallSegment, structure);
          }
        }
      }

      for (const [structureId, structureGroup] of structureGroups) {
        if (nextStructures.some((structure) => structure.id === structureId)) {
          continue;
        }

        group.remove(structureGroup);
        structureGroups.delete(structureId);
        campfireViews.delete(structureId);
        farmPlotViews.delete(structureId);
        rabbitTrapViews.delete(structureId);
      }

      tileGrid.visible = Boolean(buildMode.ghostTile);
      syncBuildGhost(buildGhost, buildMode, materials);
      syncInteractionMarker(interactionMarker, interaction, materials);
    },
  };
}

type WeatherView = {
  group: THREE.Group;
  rain: THREE.Points;
  snow: THREE.Points;
  rainMaterial: THREE.PointsMaterial;
  snowMaterial: THREE.PointsMaterial;
};

const seasonPalettes = {
  "late-summer": {
    ground: "#64763e",
    forestCanopy: "#2f5429",
    pineCanopy: "#1f3e27",
    berryLeaves: "#5b7837",
    dryGrass: "#a1813f",
    leafLitter: "#8a5d2e",
    water: "#315f6b",
  },
  autumn: {
    ground: "#74683c",
    forestCanopy: "#a65327",
    pineCanopy: "#27442d",
    berryLeaves: "#7c6b31",
    dryGrass: "#b17738",
    leafLitter: "#a74824",
    water: "#2f5360",
  },
  winter: {
    ground: "#aeb8a4",
    forestCanopy: "#9aa18d",
    pineCanopy: "#647a6e",
    berryLeaves: "#8b9282",
    dryGrass: "#c7c0a6",
    leafLitter: "#8f806f",
    water: "#496e78",
  },
  spring: {
    ground: "#617842",
    forestCanopy: "#3f6c35",
    pineCanopy: "#24482d",
    berryLeaves: "#668941",
    dryGrass: "#a99346",
    leafLitter: "#7d6037",
    water: "#356b73",
  },
} satisfies Record<TimeState["season"], Record<string, string>>;

function syncSeasonMaterials(materials: WorldMaterials, time: TimeState): void {
  const palette = seasonPalettes[time.season];
  const stormDarken = time.weather.kind === "clear" ? 0 : time.weather.intensity * 0.16;
  const snowBrighten = time.weather.kind === "snow" ? time.weather.intensity * 0.1 : 0;

  setTint(materials.ground, palette.ground, stormDarken, snowBrighten);
  setTint(materials.forestCanopy, palette.forestCanopy, stormDarken, snowBrighten);
  setTint(materials.pineCanopy, palette.pineCanopy, stormDarken * 0.75, snowBrighten);
  setTint(materials.berryLeaves, palette.berryLeaves, stormDarken, snowBrighten);
  setTint(materials.dryGrass, palette.dryGrass, stormDarken, snowBrighten);
  setTint(materials.leafLitter, palette.leafLitter, stormDarken, snowBrighten);
  setTint(materials.water, palette.water, stormDarken * 0.6, 0);
}

function setTint(material: THREE.Material, color: string, darken: number, brighten: number): void {
  if (!("color" in material) || !(material.color instanceof THREE.Color)) {
    return;
  }

  const tint = new THREE.Color(color);
  if (darken > 0) {
    tint.lerp(new THREE.Color("#151a16"), darken);
  }

  if (brighten > 0) {
    tint.lerp(new THREE.Color("#edf4f2"), brighten);
  }

  material.color.copy(tint);
}

function createSnowCover(world: WorldState): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(world.width, world.depth, 1, 1);
  const material = new THREE.MeshBasicMaterial({
    color: "#edf4f2",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(world.width / 2 - 0.5, 0.021, world.depth / 2 - 0.5);
  mesh.renderOrder = 1;
  return mesh;
}

function syncSnowCover(mesh: THREE.Mesh, time: TimeState): void {
  const material = mesh.material instanceof THREE.MeshBasicMaterial ? mesh.material : null;
  if (!material) {
    return;
  }

  const seasonSnow = time.season === "winter" ? 0.32 : time.season === "spring" ? 0.06 : 0;
  const fallingSnow = time.weather.kind === "snow" ? time.weather.intensity * 0.2 : 0;
  material.opacity = THREE.MathUtils.clamp(seasonSnow + fallingSnow, 0, 0.48);
  mesh.visible = material.opacity > 0.01;
}

function createWeatherView(): WeatherView {
  const group = new THREE.Group();
  const rainMaterial = new THREE.PointsMaterial({
    color: "#9fc2d9",
    size: 0.035,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const snowMaterial = new THREE.PointsMaterial({
    color: "#eef7ff",
    size: 0.09,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const rain = new THREE.Points(createWeatherGeometry(520, 13, 9), rainMaterial);
  const snow = new THREE.Points(createWeatherGeometry(380, 12, 7), snowMaterial);

  rain.renderOrder = 3;
  snow.renderOrder = 3;
  group.add(rain, snow);
  return {
    group,
    rain,
    snow,
    rainMaterial,
    snowMaterial,
  };
}

function createWeatherGeometry(count: number, radius: number, height: number): THREE.BufferGeometry {
  const positions: number[] = [];

  for (let index = 0; index < count; index += 1) {
    const angle = hash01(index + 1.3, index * 2.1) * Math.PI * 2;
    const distance = Math.sqrt(hash01(index * 4.7, index + 8.3)) * radius;
    positions.push(
      Math.cos(angle) * distance,
      1.2 + hash01(index + 2.2, index - 6.4) * height,
      Math.sin(angle) * distance,
    );
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function syncWeatherView(view: WeatherView, time: TimeState, player: PlayerState): void {
  view.group.position.set(player.position.x, 0, player.position.z);

  const rainActive = time.weather.kind === "rain";
  const snowActive = time.weather.kind === "snow";
  view.rain.visible = rainActive;
  view.snow.visible = snowActive;
  view.rainMaterial.opacity = rainActive ? 0.22 + time.weather.intensity * 0.42 : 0;
  view.snowMaterial.opacity = snowActive ? 0.28 + time.weather.intensity * 0.48 : 0;

  const now = performance.now() * 0.001;
  view.rain.position.y = -((now * (5.8 + time.weather.intensity * 4.2)) % 7);
  view.rain.position.x = -time.weather.intensity * 1.2;
  view.snow.position.y = -((now * (0.9 + time.weather.intensity * 1.2)) % 5);
  view.snow.position.x = Math.sin(now * 0.8) * (0.5 + time.weather.intensity);
  view.snow.rotation.y = Math.sin(now * 0.32) * 0.12;
}

function addStructureView(
  parent: THREE.Group,
  structureGroups: Map<string, THREE.Group>,
  campfireViews: Map<string, CampfireView>,
  farmPlotViews: Map<string, FarmPlotView>,
  rabbitTrapViews: Map<string, RabbitTrapView>,
  structure: Structure,
  materials: WorldMaterials,
): void {
  if (structure.kind === "stockpile") {
    const stockpile = createStockpile(structure, materials);
    structureGroups.set(structure.id, stockpile);
    parent.add(stockpile);
  }

  if (structure.kind === "campfire") {
    const campfireView = createCampfire(structure, materials);
    structureGroups.set(structure.id, campfireView.group);
    campfireViews.set(structure.id, campfireView);
    parent.add(campfireView.group);
  }

  if (structure.kind === "workbench") {
    const workbench = createWorkbench(structure, materials);
    structureGroups.set(structure.id, workbench);
    parent.add(workbench);
  }

  if (structure.kind === "wallSegment") {
    const wallSegment = createWallSegment(structure, materials);
    structureGroups.set(structure.id, wallSegment);
    parent.add(wallSegment);
  }

  if (structure.kind === "farmPlot") {
    const farmPlotView = createFarmPlot(structure, materials);
    structureGroups.set(structure.id, farmPlotView.group);
    farmPlotViews.set(structure.id, farmPlotView);
    parent.add(farmPlotView.group);
  }

  if (structure.kind === "rabbitTrap") {
    const rabbitTrapView = createRabbitTrap(structure, materials);
    structureGroups.set(structure.id, rabbitTrapView.group);
    rabbitTrapViews.set(structure.id, rabbitTrapView);
    parent.add(rabbitTrapView.group);
  }
}

function createGround(world: WorldState, materials: WorldMaterials): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(world.width, world.depth, world.width, world.depth);
  const positions = geometry.getAttribute("position");
  const colors: number[] = [];

  for (let index = 0; index < positions.count; index += 1) {
    const localX = positions.getX(index);
    const localZ = positions.getY(index);
    const worldX = localX + world.width / 2 - 0.5;
    const worldZ = localZ + world.depth / 2 - 0.5;
    const color = getGroundColorAt(world, worldX, worldZ);
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, materials.ground);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(world.width / 2 - 0.5, -0.01, world.depth / 2 - 0.5);
  mesh.receiveShadow = true;
  return mesh;
}

function createTileGrid(world: WorldState, materials: WorldMaterials): THREE.LineSegments {
  const points: THREE.Vector3[] = [];
  const maxX = world.width;
  const maxZ = world.depth;

  for (let x = 0; x <= maxX; x += 1) {
    points.push(new THREE.Vector3(x - 0.5, 0.012, -0.5));
    points.push(new THREE.Vector3(x - 0.5, 0.012, maxZ - 0.5));
  }

  for (let z = 0; z <= maxZ; z += 1) {
    points.push(new THREE.Vector3(-0.5, 0.012, z - 0.5));
    points.push(new THREE.Vector3(maxX - 0.5, 0.012, z - 0.5));
  }

  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const grid = new THREE.LineSegments(geometry, materials.grid);
  grid.visible = false;
  return grid;
}

function createWater(world: WorldState, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(1.04, 1.04, 1, 1);

  for (const tile of world.tiles) {
    if (tile.terrain !== "water") {
      continue;
    }

    const mesh = new THREE.Mesh(geometry, materials.water);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(tile.x, 0.018 + terrainHeightOffset(tile.x, tile.z), tile.z);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return group;
}

function createGroundDetails(world: WorldState, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();

  for (const tile of world.tiles) {
    if (tile.terrain === "water") {
      continue;
    }

    const detailRoll = hash01(tile.x * 17.13, tile.z * 9.71);
    const isForestFloor = tile.terrain === "forest" || tile.terrain === "pine";
    const isOpenGround = tile.terrain === "grass" || tile.terrain === "meadow" || tile.terrain === "clearing";
    const isShore = tile.terrain === "shore";
    const touchesWater = isShore || hasNeighborTerrain(world, tile.x, tile.z, "water");

    if (isForestFloor && detailRoll < 0.2) {
      group.add(createLeafLitter(tile.x, tile.z, materials, detailRoll));
    }

    if (isOpenGround && detailRoll > 0.78) {
      group.add(createGrassTuft(tile.x, tile.z, materials, detailRoll));
    }

    if ((touchesWater && detailRoll < 0.52) || (tile.terrain === "clearing" && detailRoll < 0.06)) {
      group.add(createPebbleScatter(tile.x, tile.z, materials, detailRoll));
    }

    if (touchesWater && detailRoll > 0.46) {
      group.add(createShoreGrass(tile.x, tile.z, materials, detailRoll));
    }
  }

  return group;
}

function terrainHeightOffset(x: number, z: number): number {
  return (Math.sin(x * 1.71 + z * 0.83) + Math.cos(z * 2.17)) * 0.002;
}

function getGroundColorAt(world: WorldState, worldX: number, worldZ: number): THREE.Color {
  const tile = getTileAt(world, Math.round(worldX), Math.round(worldZ));
  const terrain = tile?.terrain ?? "grass";
  const color = new THREE.Color(getTerrainBaseColor(terrain));
  const broadNoise = hash01(Math.floor(worldX / 3) * 3.81, Math.floor(worldZ / 3) * 7.17);
  const fineNoise = hash01(worldX * 12.37, worldZ * 5.91);
  const brightness = 0.88 + broadNoise * 0.16 + fineNoise * 0.07;
  const warmPatch = hash01(Math.floor(worldX / 5) * 4.2, Math.floor(worldZ / 5) * 2.9);

  color.multiplyScalar(brightness);

  if (warmPatch > 0.78 && terrain !== "water" && terrain !== "pine") {
    color.lerp(new THREE.Color("#7b6b38"), 0.16);
  }

  if (terrain === "shore") {
    color.lerp(new THREE.Color("#9b874e"), 0.22);
  }

  return color;
}

function getTileAt(world: WorldState, x: number, z: number): WorldState["tiles"][number] | undefined {
  if (x < 0 || z < 0 || x >= world.width || z >= world.depth) {
    return undefined;
  }

  return world.tiles[z * world.width + x];
}

function hasNeighborTerrain(world: WorldState, x: number, z: number, terrain: WorldState["tiles"][number]["terrain"]): boolean {
  return getTileAt(world, x + 1, z)?.terrain === terrain
    || getTileAt(world, x - 1, z)?.terrain === terrain
    || getTileAt(world, x, z + 1)?.terrain === terrain
    || getTileAt(world, x, z - 1)?.terrain === terrain;
}

function getTerrainBaseColor(terrain: WorldState["tiles"][number]["terrain"]): string {
  if (terrain === "clearing") {
    return "#827647";
  }

  if (terrain === "meadow") {
    return "#7f934d";
  }

  if (terrain === "pine") {
    return "#3f613f";
  }

  if (terrain === "shore") {
    return "#9a8e58";
  }

  if (terrain === "forest") {
    return "#4f713d";
  }

  if (terrain === "water") {
    return "#2a5963";
  }

  return "#728542";
}

function createLeafLitter(x: number, z: number, materials: WorldMaterials, seed: number): THREE.Group {
  const group = new THREE.Group();
  const count = 2 + Math.floor(seed * 4);

  for (let index = 0; index < count; index += 1) {
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.08 + hash01(x + index, z - index) * 0.07, 6), materials.leafLitter);
    leaf.rotation.x = -Math.PI / 2;
    leaf.rotation.z = hash01(x * (index + 1), z * 2.7) * Math.PI;
    leaf.position.set(
      (hash01(x + index * 3.1, z) - 0.5) * 0.72,
      0.022,
      (hash01(x, z + index * 4.3) - 0.5) * 0.72,
    );
    group.add(leaf);
  }

  group.position.set(x, 0, z);
  return group;
}

function createGrassTuft(x: number, z: number, materials: WorldMaterials, seed: number): THREE.Group {
  const group = new THREE.Group();
  const count = 3 + Math.floor(seed * 3);

  for (let index = 0; index < count; index += 1) {
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18 + hash01(x - index, z + index) * 0.12, 4), materials.dryGrass);
    blade.position.set(
      (hash01(x + index, z * 1.7) - 0.5) * 0.58,
      0.09,
      (hash01(x * 2.1, z + index) - 0.5) * 0.58,
    );
    blade.rotation.y = hash01(x * index + 1, z + 3.2) * Math.PI;
    blade.rotation.z = (hash01(x + 4.3, z + index) - 0.5) * 0.32;
    group.add(blade);
  }

  group.position.set(x, 0, z);
  return group;
}

function createShoreGrass(x: number, z: number, materials: WorldMaterials, seed: number): THREE.Group {
  const group = createGrassTuft(x, z, materials, seed);
  group.scale.setScalar(0.78);
  group.rotation.y = hash01(x + 9.4, z - 2.1) * Math.PI * 2;
  return group;
}

function createPebbleScatter(x: number, z: number, materials: WorldMaterials, seed: number): THREE.Group {
  const group = new THREE.Group();
  const count = 2 + Math.floor(seed * 3);

  for (let index = 0; index < count; index += 1) {
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045 + hash01(x + index, z) * 0.035, 0), materials.pebble);
    pebble.scale.y = 0.42;
    pebble.position.set(
      (hash01(x + index * 1.9, z + 0.4) - 0.5) * 0.72,
      0.045,
      (hash01(x + 0.8, z + index * 2.3) - 0.5) * 0.72,
    );
    pebble.rotation.set(hash01(x, z + index) * 0.8, hash01(x + index, z) * Math.PI, 0);
    pebble.castShadow = true;
    group.add(pebble);
  }

  group.position.set(x, 0, z);
  return group;
}

function hash01(x: number, z: number): number {
  return fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453123);
}

function fract(value: number): number {
  return value - Math.floor(value);
}

function createTree(tree: TreeEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const treeSeed = hash01(tree.tileX, tree.tileZ);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.78, 6), materials.forestTrunk);
  const isPine = tree.tileX < 17 || hash01(tree.tileX * 2.1, tree.tileZ) > 0.72;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(isPine ? 0.42 : 0.46, isPine ? 1.35 : 1.2, 7),
    isPine ? materials.pineCanopy : materials.forestCanopy,
  );
  const upperCanopy = isPine
    ? new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.92, 7), materials.pineCanopy)
    : null;

  trunk.position.set(0, 0.39, 0);
  canopy.position.set(0, 1.32, 0);
  trunk.castShadow = true;
  canopy.castShadow = true;

  group.add(trunk, canopy);
  if (upperCanopy) {
    upperCanopy.position.set(0, 1.88, 0);
    upperCanopy.castShadow = true;
    group.add(upperCanopy);
  }

  group.position.set(tree.position.x, 0, tree.position.z);
  group.rotation.y = treeSeed * Math.PI * 2;
  group.scale.setScalar(0.86 + treeSeed * 0.34);
  return group;
}

function createBerryBush(berryBush: BerryBushEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), materials.berryLeaves);
  const berryOne = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), materials.berries);
  const berryTwo = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), materials.berries);
  const berryThree = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), materials.berries);

  leaves.scale.set(1.25, 0.72, 1.1);
  leaves.position.y = 0.32;
  leaves.castShadow = true;
  berryOne.position.set(0.09, 0.46, -0.18);
  berryTwo.position.set(-0.16, 0.38, -0.07);
  berryThree.position.set(0.02, 0.31, 0.19);
  berryOne.castShadow = true;
  berryTwo.castShadow = true;
  berryThree.castShadow = true;

  group.add(leaves, berryOne, berryTwo, berryThree);
  group.position.set(berryBush.position.x, 0, berryBush.position.z);
  return group;
}

function createStone(stone: StoneEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const rockOne = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), materials.stone);
  const rockTwo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), materials.stone);
  const rockThree = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), materials.stone);

  rockOne.scale.set(1.25, 0.55, 0.9);
  rockTwo.scale.set(0.9, 0.5, 1.1);
  rockThree.scale.set(0.8, 0.45, 0.8);
  rockOne.position.set(0, 0.16, 0);
  rockTwo.position.set(0.24, 0.11, -0.08);
  rockThree.position.set(-0.2, 0.08, 0.13);
  rockOne.rotation.set(0.2, 0.4, -0.1);
  rockTwo.rotation.set(-0.1, 0.8, 0.2);
  rockThree.rotation.set(0.2, -0.6, 0.1);
  rockOne.castShadow = true;
  rockTwo.castShadow = true;
  rockThree.castShadow = true;

  group.add(rockOne, rockTwo, rockThree);
  group.position.set(stone.position.x, 0, stone.position.z);
  return group;
}

function createAnimal(animal: AnimalEntity, materials: WorldMaterials): THREE.Group {
  if (animal.kind === "rabbit") {
    return createRabbit(animal, materials);
  }

  if (animal.kind === "deer") {
    return createDeer(animal, materials);
  }

  return createWolf(animal, materials);
}

function createRabbit(rabbit: AnimalEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 7), materials.rabbitFur);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), materials.rabbitFur);
  const earA = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 5), materials.rabbitFur);
  const earB = earA.clone();

  body.scale.set(1.35, 0.72, 0.9);
  body.position.set(0, 0.18, 0);
  head.position.set(0, 0.24, 0.19);
  earA.position.set(-0.05, 0.4, 0.18);
  earB.position.set(0.05, 0.4, 0.18);
  earA.rotation.x = -0.24;
  earB.rotation.x = -0.24;
  body.castShadow = true;
  head.castShadow = true;
  earA.castShadow = true;
  earB.castShadow = true;
  group.add(body, head, earA, earB);
  group.position.set(rabbit.position.x, 0, rabbit.position.z);
  group.rotation.y = rabbit.facingRadians;
  return group;
}

function createDeer(deer: AnimalEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.72), materials.deerHide);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.52), materials.deerBelly);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.38, 6), materials.deerHide);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.24), materials.deerHide);

  body.position.set(0, 0.52, 0);
  belly.position.set(0, 0.39, 0.02);
  neck.position.set(0, 0.72, 0.33);
  neck.rotation.x = -0.42;
  head.position.set(0, 0.84, 0.51);
  group.add(body, belly, neck, head);

  for (const x of [-0.12, 0.12]) {
    for (const z of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.48, 5), materials.deerHide);
      leg.position.set(x, 0.24, z);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  for (const x of [-0.06, 0.06]) {
    const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.24, 5), materials.trapCord);
    antler.position.set(x, 0.98, 0.56);
    antler.rotation.z = x < 0 ? -0.28 : 0.28;
    antler.castShadow = true;
    group.add(antler);
  }

  for (const child of group.children) {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
    }
  }

  group.position.set(deer.position.x, 0, deer.position.z);
  group.rotation.y = deer.facingRadians;
  return group;
}

function createWolf(wolf: AnimalEntity, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.74), materials.wolfFur);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), materials.wolfBelly);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 6), materials.wolfFur);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.18, 0.28), materials.wolfFur);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.2), materials.wolfBelly);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.44, 6), materials.wolfFur);

  body.position.set(0, 0.42, 0);
  chest.position.set(0, 0.38, 0.22);
  neck.position.set(0, 0.55, 0.34);
  neck.rotation.x = -0.7;
  head.position.set(0, 0.62, 0.52);
  muzzle.position.set(0, 0.59, 0.7);
  tail.position.set(0, 0.48, -0.46);
  tail.rotation.x = 1.08;
  group.add(body, chest, neck, head, muzzle, tail);

  for (const x of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 4), materials.wolfFur);
    ear.position.set(x, 0.78, 0.5);
    ear.rotation.x = -0.18;
    group.add(ear);
  }

  for (const x of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), materials.wolfEye);
    eye.position.set(x, 0.64, 0.665);
    group.add(eye);
  }

  for (const x of [-0.13, 0.13]) {
    for (const z of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.42, 5), materials.wolfFur);
      leg.position.set(x, 0.21, z);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  for (const child of group.children) {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
    }
  }

  group.position.set(wolf.position.x, 0, wolf.position.z);
  group.rotation.y = wolf.facingRadians;
  return group;
}

function createStockpile(stockpile: StockpileStructure, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1), materials.stockpileWood);
  base.position.y = 0.06;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  for (let index = 0; index < 6; index += 1) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.15, 7), materials.stockpileWood);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = index % 2 === 0 ? 0.08 : -0.08;
    log.position.set(0, 0.2 + Math.floor(index / 3) * 0.16, -0.24 + (index % 3) * 0.24);
    log.castShadow = true;
    group.add(log);
  }

  group.position.set(stockpile.position.x, 0, stockpile.position.z);
  return group;
}

function createWorkbench(workbench: WorkbenchStructure, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.16, 0.72), materials.workbenchTop);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.52), materials.workbenchWood);

  top.position.y = 0.62;
  shelf.position.y = 0.34;
  top.castShadow = true;
  top.receiveShadow = true;
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  group.add(top, shelf);

  for (const x of [-0.52, 0.52]) {
    for (const z of [-0.25, 0.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 0.12), materials.workbenchWood);
      leg.position.set(x, 0.29, z);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  const tool = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.08), materials.gateIron);
  const hide = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.26), materials.shelterHide);
  tool.position.set(-0.24, 0.73, -0.12);
  tool.rotation.y = 0.45;
  hide.position.set(0.26, 0.73, 0.08);
  hide.rotation.y = -0.25;
  tool.castShadow = true;
  hide.castShadow = true;
  group.add(tool, hide);

  group.position.set(workbench.position.x, 0, workbench.position.z);
  group.rotation.y = Math.PI / 2;
  return group;
}

type CampfireView = {
  group: THREE.Group;
  flames: THREE.Mesh[];
  embers: THREE.Mesh[];
  light: THREE.PointLight;
};

type FarmPlotView = {
  group: THREE.Group;
  sprouts: THREE.Group;
  crops: THREE.Group;
  ripeFood: THREE.Group;
  harvestedStubble: THREE.Group;
};

type RabbitTrapView = {
  group: THREE.Group;
  sprungMarker: THREE.Group;
};

function createCampfire(campfire: CampfireStructure, materials: WorldMaterials): CampfireView {
  const group = new THREE.Group();
  const stoneRing = new THREE.Group();

  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), materials.campfireStone);
    rock.position.set(Math.cos(angle) * 0.34, 0.08, Math.sin(angle) * 0.34);
    rock.scale.set(1.2, 0.55, 0.8);
    rock.castShadow = true;
    stoneRing.add(rock);
  }

  const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.08, 10), materials.campfireCoal);
  const flames = createFlames(materials);
  const embers = createEmbers(materials);
  const light = new THREE.PointLight("#ff9f45", 0, 6, 1.8);

  coal.position.y = 0.05;
  light.position.y = 1.1;
  coal.receiveShadow = true;
  group.add(stoneRing, coal, ...embers, ...flames, light);
  group.position.set(campfire.position.x, 0, campfire.position.z);

  const view = {
    group,
    flames,
    embers,
    light,
  };
  syncCampfire(view, campfire);
  return view;
}

function syncCampfire(view: CampfireView, campfire: CampfireStructure): void {
  view.flames.forEach((flame, index) => {
    flame.visible = campfire.lit;
    const time = performance.now() * 0.0016;
    const pulse = 0.88 + Math.sin(time * 1.6 + index * 1.8) * 0.1;
    flame.scale.setScalar(pulse);
    flame.position.x = Math.sin(time * 1.2 + index) * 0.025;
    flame.position.z = Math.cos(time * 1.35 + index * 1.3) * 0.025;
    flame.position.y = 0.24 + index * 0.14 + Math.sin(time * 1.6 + index) * 0.012;
  });
  view.embers.forEach((ember, index) => {
    ember.visible = campfire.lit;
    const pulse = 0.78 + Math.sin(performance.now() * 0.0018 + index * 1.6) * 0.12;
    ember.scale.setScalar(pulse);
  });
  view.light.intensity = campfire.lit ? 2.6 : 0;
  view.light.distance = campfire.lit ? 6.2 : 0;
}

function createFlames(materials: WorldMaterials): THREE.Mesh[] {
  const sizes = [0.16, 0.13, 0.1, 0.07];

  return sizes.map((size, index) => {
    const material = index < 2 ? materials.fireCore : materials.fire;
    const flame = new THREE.Mesh(new THREE.SphereGeometry(size, 8, 6), material);
    flame.position.set(0, 0.24 + index * 0.14, 0);
    flame.scale.set(0.9, 1.35, 0.9);
    flame.renderOrder = 2;
    return flame;
  });
}

function createEmbers(materials: WorldMaterials): THREE.Mesh[] {
  return [0, 1, 2, 3, 4, 5].map((index) => {
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), materials.ember);
    const angle = (index / 4) * Math.PI * 2;
    const radius = index % 2 === 0 ? 0.12 : 0.2;
    ember.position.set(Math.cos(angle) * radius, 0.13, Math.sin(angle) * radius);
    return ember;
  });
}

function createFarmPlot(farmPlot: FarmPlotStructure, materials: WorldMaterials): FarmPlotView {
  const group = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.055, 1.04), materials.farmSoil);
  const sprouts = new THREE.Group();
  const crops = new THREE.Group();
  const ripeFood = new THREE.Group();
  const harvestedStubble = new THREE.Group();

  soil.position.y = 0.028;
  soil.receiveShadow = true;
  group.add(soil);

  for (let row = -1; row <= 1; row += 1) {
    const furrow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.026, 0.045), materials.farmFurrow);
    furrow.position.set(0, 0.07, row * 0.22);
    furrow.receiveShadow = true;
    group.add(furrow);

    for (let index = -1; index <= 1; index += 1) {
      const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 5), materials.berryLeaves);
      sprout.position.set(index * 0.24, 0.16, row * 0.22);
      sprout.castShadow = true;
      sprouts.add(sprout);

      const crop = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 6), materials.berryLeaves);
      crop.position.set(index * 0.24, 0.27, row * 0.22);
      crop.castShadow = true;
      crops.add(crop);

      const food = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), materials.berries);
      food.position.set(index * 0.24 + 0.035, 0.43, row * 0.22 - 0.025);
      food.castShadow = true;
      ripeFood.add(food);

      const stubble = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.12, 5), materials.dryGrass);
      stubble.position.set(index * 0.24, 0.13, row * 0.22);
      stubble.castShadow = true;
      harvestedStubble.add(stubble);
    }
  }

  group.add(sprouts, crops, ripeFood, harvestedStubble);
  group.position.set(farmPlot.position.x, 0, farmPlot.position.z);

  const view = {
    group,
    sprouts,
    crops,
    ripeFood,
    harvestedStubble,
  };
  syncFarmPlot(view, farmPlot);
  return view;
}

function createRabbitTrap(trap: RabbitTrapStructure, materials: WorldMaterials): RabbitTrapView {
  const group = new THREE.Group();
  const sprungMarker = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.48), materials.trapWood);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 18), materials.trapCord);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.38), materials.trapCord);
  const catchBundle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), materials.rabbitFur);
  const catchEarA = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 5), materials.rabbitFur);
  const catchEarB = catchEarA.clone();

  base.position.y = 0.04;
  cord.position.y = 0.105;
  cord.rotation.x = -Math.PI / 2;
  latch.position.set(0.22, 0.12, 0);
  catchBundle.position.set(-0.12, 0.18, 0);
  catchBundle.scale.set(1.2, 0.65, 0.85);
  catchEarA.position.set(-0.17, 0.29, 0.04);
  catchEarB.position.set(-0.08, 0.29, 0.04);
  catchEarA.rotation.x = -0.38;
  catchEarB.rotation.x = -0.38;
  base.castShadow = true;
  latch.castShadow = true;
  catchBundle.castShadow = true;
  catchEarA.castShadow = true;
  catchEarB.castShadow = true;
  sprungMarker.add(catchBundle, catchEarA, catchEarB);
  group.add(base, cord, latch, sprungMarker);
  group.position.set(trap.position.x, 0, trap.position.z);

  const view = {
    group,
    sprungMarker,
  };
  syncRabbitTrap(view, trap);
  return view;
}

function syncRabbitTrap(view: RabbitTrapView, trap: RabbitTrapStructure): void {
  view.sprungMarker.visible = trap.sprung;
}

function syncFarmPlot(view: FarmPlotView, farmPlot: FarmPlotStructure): void {
  const growthRatio = farmPlot.growthSeconds / farmPlot.growthRequiredSeconds;
  view.sprouts.visible = !farmPlot.harvested && growthRatio >= 0.2 && growthRatio < 0.55;
  view.crops.visible = !farmPlot.harvested && growthRatio >= 0.55;
  view.ripeFood.visible = !farmPlot.harvested && growthRatio >= 1;
  view.harvestedStubble.visible = farmPlot.harvested;
}

type BuildGhost = {
  group: THREE.Group;
  cells: THREE.Mesh[];
};

function createBuildGhost(_materials: WorldMaterials): BuildGhost {
  const group = new THREE.Group();
  group.visible = false;
  return {
    group,
    cells: [],
  };
}

function syncBuildGhost(
  ghost: BuildGhost,
  buildMode: {
    ghostTile: { x: number; z: number } | null;
    ghostTiles: Array<{ x: number; z: number }>;
    ghostWallEdge: WallEdgePlacement | null;
    ghostWallEdges: WallEdgePlacement[];
    canPlace: boolean;
  },
  materials: WorldMaterials,
): void {
  const wallEdges = buildMode.ghostWallEdges.length > 0
    ? buildMode.ghostWallEdges
    : buildMode.ghostWallEdge
      ? [buildMode.ghostWallEdge]
      : [];
  const tiles = wallEdges.length > 0
    ? []
    : buildMode.ghostTiles.length > 0
    ? buildMode.ghostTiles
    : buildMode.ghostTile
      ? [buildMode.ghostTile]
      : [];

  if (tiles.length === 0 && wallEdges.length === 0) {
    ghost.group.visible = false;
    return;
  }

  const cellCount = Math.max(tiles.length, wallEdges.length);

  while (ghost.cells.length < cellCount) {
    const cell = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 1), materials.ghostValid);
    cell.position.y = 0.08;
    ghost.cells.push(cell);
    ghost.group.add(cell);
  }

  ghost.group.visible = true;

  ghost.cells.forEach((cell, index) => {
    const tile = tiles[index];
    const wallEdge = wallEdges[index];
    cell.visible = Boolean(tile || wallEdge);
    cell.material = buildMode.canPlace ? materials.ghostValid : materials.ghostInvalid;

    if (tile) {
      cell.scale.set(0.96, 1, 0.96);
      cell.rotation.y = 0;
      cell.position.x = tile.x;
      cell.position.z = tile.z;
    }

    if (wallEdge) {
      const position = getWallEdgePosition(wallEdge);
      const horizontal = wallEdge.edge === "north" || wallEdge.edge === "south";
      cell.scale.set(horizontal ? 0.96 : 0.1, 1, horizontal ? 0.1 : 0.96);
      cell.rotation.y = 0;
      cell.position.x = position.x;
      cell.position.z = position.z;
    }
  });
}

function createWallSegment(wallSegment: WallSegmentStructure, materials: WorldMaterials): THREE.Group {
  const group = new THREE.Group();
  const horizontal = wallSegment.edge === "north" || wallSegment.edge === "south";
  const isShelterWall = wallSegment.barrierKind === "wall";
  const wallLength = 0.92;
  const hingeSign = wallSegment.edge === "west" || wallSegment.edge === "south" ? -1 : 1;
  const postPositions = horizontal
    ? [
      [-wallLength / 2, 0],
      [wallLength / 2, 0],
    ]
    : [
      [0, -wallLength / 2],
      [0, wallLength / 2],
    ];

  for (const [x, z] of postPositions) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isShelterWall ? 0.07 : 0.045,
        isShelterWall ? 0.09 : wallSegment.isGate ? 0.075 : 0.065,
        isShelterWall ? 1.36 : wallSegment.isGate ? 1.08 : 0.98,
        6,
      ),
      isShelterWall ? materials.shelterWallWood : wallSegment.isGate ? materials.gateWood : materials.shelterWood,
    );
    post.position.set(x, isShelterWall ? 0.68 : wallSegment.isGate ? 0.54 : 0.525, z);
    post.castShadow = true;
    group.add(post);
  }

  const panel = new THREE.Group();

  if (isShelterWall) {
    const panelLength = wallSegment.isGate ? 0.72 : wallLength;
    const panelBody = new THREE.Mesh(
      horizontal
        ? new THREE.BoxGeometry(panelLength, 0.82, 0.1)
        : new THREE.BoxGeometry(0.1, 0.82, panelLength),
      wallSegment.isGate ? materials.shelterWallWood : materials.shelterWallPanel,
    );
    const cap = new THREE.Mesh(
      horizontal
        ? new THREE.BoxGeometry(panelLength + 0.08, 0.09, 0.14)
        : new THREE.BoxGeometry(0.14, 0.09, panelLength + 0.08),
      materials.shelterWallWood,
    );

    panelBody.position.set(
      wallSegment.isGate && horizontal ? hingeSign * 0.36 : 0,
      0.62,
      wallSegment.isGate && !horizontal ? hingeSign * 0.36 : 0,
    );
    cap.position.set(
      wallSegment.isGate && horizontal ? hingeSign * 0.36 : 0,
      1.06,
      wallSegment.isGate && !horizontal ? hingeSign * 0.36 : 0,
    );
    panelBody.castShadow = true;
    panelBody.receiveShadow = true;
    cap.castShadow = true;
    cap.receiveShadow = true;
    panel.add(panelBody, cap);

    if (wallSegment.isGate) {
      const handle = new THREE.Mesh(
        horizontal
          ? new THREE.BoxGeometry(0.08, 0.12, 0.14)
          : new THREE.BoxGeometry(0.14, 0.12, 0.08),
        materials.gateIron,
      );
      handle.position.set(horizontal ? hingeSign * 0.68 : 0, 0.64, horizontal ? 0 : hingeSign * 0.68);
      handle.castShadow = true;
      panel.add(handle);
    }
  } else {
    const railMaterial = wallSegment.isGate ? materials.gateWood : materials.shelterWood;

    for (let index = 0; index < 3; index += 1) {
      const rail = new THREE.Mesh(
        horizontal
          ? new THREE.BoxGeometry(wallSegment.isGate ? 0.76 : wallLength, 0.07, 0.07)
          : new THREE.BoxGeometry(0.07, 0.07, wallSegment.isGate ? 0.76 : wallLength),
        railMaterial,
      );
      const y = 0.28 + index * 0.25;

      if (wallSegment.isGate) {
        rail.position.set(
          horizontal ? hingeSign * 0.38 : 0,
          y,
          horizontal ? 0 : hingeSign * 0.38,
        );
      } else {
        rail.position.set(0, y, 0);
      }

      rail.castShadow = true;
      rail.receiveShadow = true;
      panel.add(rail);
    }
  }

  if (wallSegment.isGate && !isShelterWall) {
    const brace = new THREE.Mesh(
      horizontal
        ? new THREE.BoxGeometry(0.82, 0.055, 0.055)
        : new THREE.BoxGeometry(0.055, 0.055, 0.82),
      materials.gateWood,
    );
    const latch = new THREE.Mesh(
      horizontal
        ? new THREE.BoxGeometry(0.1, 0.08, 0.12)
        : new THREE.BoxGeometry(0.12, 0.08, 0.1),
      materials.gateIron,
    );

    brace.position.set(horizontal ? hingeSign * 0.38 : 0, 0.52, horizontal ? 0 : hingeSign * 0.38);
    brace.rotation[horizontal ? "z" : "x"] = -hingeSign * 0.5;
    brace.castShadow = true;
    brace.receiveShadow = true;

    latch.position.set(horizontal ? hingeSign * 0.78 : 0, 0.55, horizontal ? 0 : hingeSign * 0.78);
    latch.castShadow = true;
    panel.add(brace, latch);
  }

  group.add(panel);
  group.userData.gatePanel = panel;
  group.userData.horizontal = horizontal;
  group.userData.hingeSign = hingeSign;
  group.position.set(wallSegment.position.x, 0, wallSegment.position.z);
  syncWallSegment(group, wallSegment);
  return group;
}

function syncWallSegment(group: THREE.Group, wallSegment: WallSegmentStructure): void {
  const panel = group.userData.gatePanel instanceof THREE.Group
    ? group.userData.gatePanel
    : null;

  if (!panel) {
    return;
  }

  if (!wallSegment.isGate) {
    panel.visible = true;
    panel.rotation.y = 0;
    panel.position.set(0, 0, 0);
    return;
  }

  const horizontal = group.userData.horizontal === true;
  const hingeSign = typeof group.userData.hingeSign === "number" ? group.userData.hingeSign : 1;
  panel.visible = true;
  panel.position.set(horizontal ? -hingeSign * 0.46 : 0, 0, horizontal ? 0 : -hingeSign * 0.46);
  panel.rotation.y = wallSegment.open ? -hingeSign * Math.PI / 2.35 : 0;
}

function getWallEdgePosition(edge: Pick<WallEdgePlacement, "tileX" | "tileZ" | "edge">): { x: number; z: number } {
  if (edge.edge === "north") {
    return { x: edge.tileX, z: edge.tileZ - 0.5 };
  }

  if (edge.edge === "south") {
    return { x: edge.tileX, z: edge.tileZ + 0.5 };
  }

  if (edge.edge === "east") {
    return { x: edge.tileX + 0.5, z: edge.tileZ };
  }

  return { x: edge.tileX - 0.5, z: edge.tileZ };
}

type InteractionMarker = {
  group: THREE.Group;
  ring: THREE.Mesh;
};

function createInteractionMarker(materials: WorldMaterials): InteractionMarker {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.64, 0.78, 40),
    materials.interactionRing,
  );

  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  group.add(ring);
  group.visible = false;

  return {
    group,
    ring,
  };
}

function syncInteractionMarker(marker: InteractionMarker, interaction: ActiveInteraction, materials: WorldMaterials): void {
  if (!interaction) {
    marker.group.visible = false;
    return;
  }

  marker.group.visible = true;
  marker.group.position.set(interaction.position.x, 0, interaction.position.z);
  marker.ring.material = interaction.kind === "animal" ? materials.huntRing : materials.interactionRing;
}
