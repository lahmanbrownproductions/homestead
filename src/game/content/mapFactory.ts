import type { AnimalEntity, BerryBushEntity, StoneEntity, Tile, TileTerrain, TreeEntity, WorldState } from "../types";

const CLEARING_RADIUS = 5.2;
const TREE_CHOP_SECONDS = 4.8;

type Lake = {
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
};

const lakes: Lake[] = [
  { x: 17, z: 49, radiusX: 6.8, radiusZ: 4.7 },
  { x: 55, z: 18, radiusX: 7.2, radiusZ: 5.6 },
  { x: 58, z: 58, radiusX: 4.9, radiusZ: 6.7 },
  { x: 31, z: 25, radiusX: 3.4, radiusZ: 2.7 },
];

export function createStartingMap(): WorldState {
  const width = 72;
  const depth = 72;
  const tileSize = 1;
  const tiles: Tile[] = [];
  const trees: TreeEntity[] = [];
  const berryBushes: BerryBushEntity[] = [];
  const stones: StoneEntity[] = [];
  const animals: AnimalEntity[] = [];
  const centerX = (width - 1) / 2;
  const centerZ = (depth - 1) / 2;

  for (let z = 0; z < depth; z += 1) {
    for (let x = 0; x < width; x += 1) {
      const distanceFromCenter = Math.hypot(x - centerX, z - centerZ);
      const biomeNoise = noise2d(x, z, 0.1);
      const detailNoise = noise2d(x, z, 0.31);
      const terrain = pickTerrain(x, z, distanceFromCenter, biomeNoise, detailNoise);

      const tile: Tile = {
        x,
        z,
        terrain,
        buildable: terrain !== "forest" && terrain !== "pine" && terrain !== "water",
      };

      if (terrain !== "clearing" && terrain !== "water" && terrain !== "shore" && shouldPlaceTree(x, z, terrain, distanceFromCenter)) {
        const id = `tree-${x}-${z}`;
        const offsetX = Math.sin(x * 9.31 + z) * 0.2;
        const offsetZ = Math.cos(z * 7.12 - x) * 0.2;

        tile.occupiedBy = id;
        trees.push({
          id,
          tileX: x,
          tileZ: z,
          position: {
            x: x + offsetX,
            z: z + offsetZ,
          },
          chopProgress: 0,
          chopRequired: TREE_CHOP_SECONDS,
          logYield: 4 + Math.floor(Math.abs(Math.sin(x * 2.19 + z * 7.31)) * 2),
          harvested: false,
        });
      }

      if (!tile.occupiedBy && shouldPlaceBerryBush(x, z, terrain, distanceFromCenter)) {
        const id = `berry-bush-${x}-${z}`;
        const offsetX = Math.cos(x * 4.7 + z * 0.6) * 0.16;
        const offsetZ = Math.sin(z * 5.9 - x * 0.3) * 0.16;

        tile.occupiedBy = id;
        berryBushes.push({
          id,
          tileX: x,
          tileZ: z,
          position: {
            x: x + offsetX,
            z: z + offsetZ,
          },
          foodAmount: 2,
          harvested: false,
        });
      }

      if (!tile.occupiedBy && shouldPlaceStone(x, z, terrain, distanceFromCenter)) {
        const id = `stone-${x}-${z}`;
        const offsetX = Math.sin(x * 3.11 + z * 2.4) * 0.12;
        const offsetZ = Math.cos(z * 4.19 - x * 1.2) * 0.12;

        tile.occupiedBy = id;
        stones.push({
          id,
          tileX: x,
          tileZ: z,
          position: {
            x: x + offsetX,
            z: z + offsetZ,
          },
          stoneAmount: 2,
          mineProgress: 0,
          mineRequired: 3.6,
          harvested: false,
        });
      }

      tiles.push(tile);
    }
  }

  for (let z = 4; z < depth - 4; z += 1) {
    for (let x = 4; x < width - 4; x += 1) {
      const tile = tiles[z * width + x];
      const distanceFromCenter = Math.hypot(x - centerX, z - centerZ);

      if (!tile || tile.terrain === "water" || tile.terrain === "shore" || distanceFromCenter < CLEARING_RADIUS + 4) {
        continue;
      }

      if (shouldPlaceRabbit(x, z, tile.terrain)) {
        animals.push(createAnimal("rabbit", x, z));
      }

      if (shouldPlaceDeer(x, z, tile.terrain, distanceFromCenter)) {
        animals.push(createAnimal("deer", x, z));
      }

      if (shouldPlaceWolf(x, z, tile.terrain, distanceFromCenter)) {
        animals.push(createAnimal("wolf", x, z));
      }
    }
  }

  return {
    tileSize,
    width,
    depth,
    tiles,
    trees,
    berryBushes,
    stones,
    animals,
  };
}

function pickTerrain(
  x: number,
  z: number,
  distanceFromCenter: number,
  biomeNoise: number,
  detailNoise: number,
): TileTerrain {
  if (distanceFromCenter < CLEARING_RADIUS) {
    return "clearing";
  }

  if (isLake(x, z)) {
    return "water";
  }

  if (isShore(x, z)) {
    return "shore";
  }

  if (isPineBiome(x, z, biomeNoise)) {
    return "pine";
  }

  if (isMeadowBiome(x, z, biomeNoise)) {
    return "meadow";
  }

  if (detailNoise > -0.1 || distanceFromCenter > 13) {
    return "forest";
  }

  return "grass";
}

function shouldPlaceTree(
  x: number,
  z: number,
  terrain: TileTerrain,
  distanceFromCenter: number,
): boolean {
  const scatter = hash01(x, z, 11);
  const localDensity = smoothstep(-1.6, 1.4, noise2d(x + 8, z - 4, 0.18));
  const groveDensity = smoothstep(0.1, 2.1, noise2d(x - 31, z + 19, 0.09));
  const density = terrain === "pine"
    ? 0.68
    : terrain === "forest"
      ? 0.6
      : terrain === "meadow"
        ? 0.22
        : 0.28;
  const clearingFalloff = smoothstep(CLEARING_RADIUS + 1, CLEARING_RADIUS + 7, distanceFromCenter);
  const pocketedDensity = 0.5 + localDensity * 0.34 + groveDensity * 0.24;
  const northernThinning = z < 28
    ? x < 32
      ? 0.38
      : 0.62
    : 1;

  return scatter < density * Math.min(1, pocketedDensity) * clearingFalloff * northernThinning;
}

function shouldPlaceBerryBush(
  x: number,
  z: number,
  terrain: TileTerrain,
  distanceFromCenter: number,
): boolean {
  if (terrain !== "meadow" && terrain !== "grass" && terrain !== "shore") {
    return false;
  }

  const patch = smoothstep(0.4, 2.3, noise2d(x - 12, z + 5, 0.24));
  const chance = terrain === "meadow" ? 0.018 : terrain === "shore" ? 0.012 : 0.006;
  return distanceFromCenter > CLEARING_RADIUS + 3 && hash01(x, z, 29) < chance * (0.35 + patch);
}

function shouldPlaceStone(
  x: number,
  z: number,
  terrain: TileTerrain,
  distanceFromCenter: number,
): boolean {
  if (terrain === "clearing" || terrain === "water") {
    return false;
  }

  const rockyPatch = smoothstep(0.9, 2.4, noise2d(x + 20, z - 16, 0.2));
  const chance = terrain === "shore" ? 0.04 : terrain === "pine" ? 0.024 : 0.018;
  return distanceFromCenter > CLEARING_RADIUS + 2 && hash01(x, z, 47) < chance * (0.52 + rockyPatch);
}

function shouldPlaceRabbit(x: number, z: number, terrain: TileTerrain): boolean {
  if (terrain !== "meadow" && terrain !== "grass" && terrain !== "forest") {
    return false;
  }

  const habitat = terrain === "meadow" ? 0.0055 : terrain === "grass" ? 0.0035 : 0.0016;
  const patch = smoothstep(0.2, 2.2, noise2d(x + 11, z - 7, 0.2));
  return hash01(x, z, 83) < habitat * (0.45 + patch);
}

function shouldPlaceDeer(x: number, z: number, terrain: TileTerrain, distanceFromCenter: number): boolean {
  if (terrain !== "forest" && terrain !== "pine" && terrain !== "meadow") {
    return false;
  }

  const habitat = terrain === "meadow" ? 0.00055 : 0.00085;
  const wildness = smoothstep(CLEARING_RADIUS + 10, 30, distanceFromCenter);
  return hash01(x, z, 97) < habitat * (0.35 + wildness);
}

function shouldPlaceWolf(x: number, z: number, terrain: TileTerrain, distanceFromCenter: number): boolean {
  if (terrain !== "forest" && terrain !== "pine") {
    return false;
  }

  const habitat = terrain === "pine" ? 0.003 : 0.002;
  const wildness = smoothstep(CLEARING_RADIUS + 16, 34, distanceFromCenter);
  const denPatch = smoothstep(0.45, 2.35, noise2d(x - 18, z + 27, 0.14));
  return hash01(x, z, 131) < habitat * (0.22 + wildness + denPatch * 0.35);
}

function createAnimal(kind: AnimalEntity["kind"], x: number, z: number): AnimalEntity {
  const offsetX = (hash01(x, z, 101) - 0.5) * 0.46;
  const offsetZ = (hash01(x, z, 103) - 0.5) * 0.46;
  const wanderAngle = hash01(x, z, kind === "rabbit" ? 109 : 113) * Math.PI * 2;

  return {
    id: `${kind}-${x}-${z}`,
    kind,
    position: {
      x: x + offsetX,
      z: z + offsetZ,
    },
    home: {
      x,
      z,
    },
    facingRadians: wanderAngle,
    targetFacingRadians: wanderAngle,
    wanderAngle,
    wanderSeconds: 0,
    huntProgress: 0,
    huntRequired: kind === "rabbit" ? 2.1 : kind === "deer" ? 5.6 : 7.4,
    huntCooldownSeconds: 0,
    attackCooldownSeconds: 0,
    harvested: false,
  };
}

function isPineBiome(x: number, z: number, biomeNoise: number): boolean {
  const northWest = ellipticalDistance(x, z, 16, 18, 21, 18);
  const northRidge = ellipticalDistance(x, z, 44, 10, 26, 13);
  return northWest + biomeNoise * 0.08 < 1 || northRidge + biomeNoise * 0.06 < 1;
}

function isMeadowBiome(x: number, z: number, biomeNoise: number): boolean {
  const southMeadow = ellipticalDistance(x, z, 24, 58, 25, 15);
  const eastMeadow = ellipticalDistance(x, z, 57, 42, 14, 20);
  return southMeadow - biomeNoise * 0.1 < 1 || eastMeadow - biomeNoise * 0.08 < 1;
}

function isLake(x: number, z: number): boolean {
  return lakes.some((lake) => lakeDistance(lake, x, z) < 1);
}

function isShore(x: number, z: number): boolean {
  return lakes.some((lake) => {
    const distance = lakeDistance(lake, x, z);
    return distance >= 1 && distance < 1.22;
  });
}

function lakeDistance(lake: Lake, x: number, z: number): number {
  const wobble = Math.sin(x * 0.8 + z * 0.37) * 0.08 + Math.cos(z * 0.54) * 0.05;
  return ((x - lake.x) / lake.radiusX) ** 2 + ((z - lake.z) / lake.radiusZ) ** 2 + wobble;
}

function ellipticalDistance(
  x: number,
  z: number,
  centerX: number,
  centerZ: number,
  radiusX: number,
  radiusZ: number,
): number {
  return ((x - centerX) / radiusX) ** 2 + ((z - centerZ) / radiusZ) ** 2;
}

function noise2d(x: number, z: number, scale: number): number {
  return Math.sin(x * scale * 2.1 + z * scale * 0.7)
    + Math.cos(z * scale * 2.4 - x * scale * 0.9)
    + Math.sin((x + z) * scale * 0.8);
}

function hash01(x: number, z: number, seed: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const x = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}
