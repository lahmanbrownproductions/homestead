import { createStartingMap } from "./content/mapFactory";
import { getBuildingDefinition } from "./content/buildings";
import type { AnimalEntity, BuildingId, CampfireStructure, FarmPlotStructure, GameState, InventoryItem, InventoryState, RabbitTrapStructure, Season, StockpileStructure, Structure, TimeState, WeatherState } from "./types";

export type HomesteadGame = {
  state: GameState;
  cancelBuild(): void;
  confirmBuildPlacement(): void;
  selectAnimalAt(position: { x: number; z: number } | null): boolean;
  selectBuilding(buildingId: BuildingId): void;
  updateBuildGhost(tile: { x: number; z: number } | null): void;
  updateBuildGhostTiles(tiles: Array<{ x: number; z: number }>): void;
  update(
    deltaSeconds: number,
    input: { movement: { x: number; z: number }; actionPressed: boolean; sprinting: boolean },
  ): void;
};

const INTERACTION_RANGE = 1.45;
const DAY_LENGTH_SECONDS = 180;
const DAYS_PER_SEASON = 5;
const START_HOUR = 5.8;
const SEASON_ORDER: Season[] = ["late-summer", "autumn", "winter", "spring"];
const SLEEP_START_HOUR = 20.7;
const SLEEP_END_HOUR = 5.4;
const SLEEP_WAKE_HOUR = 6.2;
const COMFORT_LOW_F = 42;
const COMFORT_HIGH_F = 70;
const STOCKPILE_ACCESS_RANGE = 2.6;
const CAMPFIRE_ACCESS_RANGE = 2.1;
const CAMPFIRE_WOOD_BURN_SECONDS = 22;
const CAMPFIRE_WARMTH_RANGE = 5.6;
const SHELTER_COMFORT_RANGE = 3.8;
const WALK_SPEED = 1.9;
const SPRINT_SPEED = 4.2;
const SPRINT_STAMINA_PER_SECOND = 8.5;
const FARM_REPLANT_FOOD_COST = 1;
const RABBIT_TRAP_PLAYER_SCARE_RANGE = 7.5;
const RABBIT_TRAP_MIN_CHECK_SECONDS = 18;
const RABBIT_TRAP_MAX_CHECK_SECONDS = 46;
const RABBIT_HUNT_RANGE = 0.95;
const DEER_HUNT_RANGE = 1.05;
const RABBIT_FLEE_RANGE = 4.4;
const DEER_FLEE_RANGE = 14;
const RABBIT_TRACK_RANGE = 7.5;
const DEER_TRACK_RANGE = 16;
const ANIMAL_CURSOR_SELECT_RANGE = 0.92;
const RABBIT_HUNT_PROGRESS_PER_ACTION = 0.72;
const DEER_HUNT_PROGRESS_PER_ACTION = 0.78;
const RABBIT_FOOD_YIELD = 1;
const RABBIT_HIDE_YIELD = 1;
const DEER_FOOD_YIELD = 5;
const DEER_HIDE_YIELD = 3;
const TRAP_FOOD_YIELD = 2;
const TRAP_HIDE_YIELD = 1;
const TREE_CHOP_STAMINA_PER_SECOND = 15;
const TREE_CHOP_PROGRESS_PER_SECOND = 1;
const STONE_MINE_STAMINA_PER_SECOND = 12;
const STONE_MINE_PROGRESS_PER_SECOND = 1;
const FARM_GROWTH_SECONDS = DAY_LENGTH_SECONDS * 1.6;
const FARM_FOOD_YIELD = 5;
let nextFeedbackId = 1;

export function createGame(): HomesteadGame {
  const world = createStartingMap();
  const time = createTimeState((START_HOUR / 24) * DAY_LENGTH_SECONDS);
  const state: GameState = {
    status: "alive",
    time,
    resources: {
      food: 0,
      hide: 0,
      stone: 0,
      wood: 0,
    },
    inventory: {
      slots: createInventorySlots(5),
      maxSlots: 5,
      maxStackSize: 5,
    },
    survival: {
      health: 100,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      hunger: 100,
      maxHunger: 100,
      saturation: 0,
      maxSaturation: 30,
      warmth: 100,
      maxWarmth: 100,
    },
    player: {
      id: "player",
      position: {
        x: world.width / 2,
        z: world.depth / 2,
      },
      facingRadians: Math.PI,
      speed: WALK_SPEED,
    },
    structures: [],
    buildMode: {
      selectedBuildingId: null,
      ghostTile: null,
      ghostTiles: [],
      canPlace: false,
    },
    activeWork: null,
    world,
    activeInteraction: null,
    selectedAnimalId: null,
    activeBuffs: {
      shelterComfort: false,
    },
    feedbackMessages: [],
  };

  return {
    state,
    cancelBuild() {
      state.buildMode.selectedBuildingId = null;
      state.buildMode.ghostTile = null;
      state.buildMode.ghostTiles = [];
      state.buildMode.canPlace = false;
    },
    confirmBuildPlacement() {
      placeSelectedBuilding(state);
    },
    selectAnimalAt(position) {
      return selectAnimalAtPosition(state, position);
    },
    selectBuilding(buildingId) {
      state.buildMode.selectedBuildingId = buildingId;
      state.buildMode.ghostTile = null;
      state.buildMode.ghostTiles = [];
      state.buildMode.canPlace = false;
    },
    updateBuildGhost(tile) {
      if (!state.buildMode.selectedBuildingId) {
        state.buildMode.ghostTile = null;
        state.buildMode.ghostTiles = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTile = tile;
      state.buildMode.ghostTiles = tile ? [tile] : [];
      state.buildMode.canPlace = tile ? canPlaceSelectedBuilding(state, [tile]) : false;
    },
    updateBuildGhostTiles(tiles) {
      if (!state.buildMode.selectedBuildingId) {
        state.buildMode.ghostTile = null;
        state.buildMode.ghostTiles = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTiles = dedupeTiles(tiles);
      state.buildMode.ghostTile = state.buildMode.ghostTiles[0] ?? null;
      state.buildMode.canPlace = canPlaceSelectedBuilding(state, state.buildMode.ghostTiles);
    },
    update(deltaSeconds, input) {
      if (state.status === "dead") {
        return;
      }

      updateTime(state, deltaSeconds);
      updateCampfires(state, deltaSeconds);
      updateFarmPlots(state, deltaSeconds);
      updateRabbitTraps(state, deltaSeconds);
      updateAnimals(state, deltaSeconds);
      updateFeedbackMessages(state, deltaSeconds);

      const movement = input.movement;
      const length = Math.hypot(movement.x, movement.z);
      const isMoving = length > 0;
      const isSprinting = input.sprinting && isMoving && state.survival.stamina > 1;

      if (isMoving) {
        const normalizedX = movement.x / length;
        const normalizedZ = movement.z / length;
        const speed = isSprinting ? SPRINT_SPEED : state.player.speed;
        const nextX = state.player.position.x + normalizedX * speed * deltaSeconds;
        const nextZ = state.player.position.z + normalizedZ * speed * deltaSeconds;

        const nextPosition = resolveStructureCollisions(state, {
          x: clamp(nextX, 1, state.world.width - 2),
          z: clamp(nextZ, 1, state.world.depth - 2),
        });
        const walkablePosition = resolveTerrainMovement(state, state.player.position, nextPosition);

        state.player.position.x = walkablePosition.x;
        state.player.position.z = walkablePosition.z;
        state.player.facingRadians = Math.atan2(normalizedX, normalizedZ);
      }

      state.activeInteraction = findActiveInteraction(state);

      if (input.actionPressed && state.activeInteraction?.kind === "tree") {
        beginTreeChop(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "berryBush") {
        gatherBerries(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "stone") {
        beginStoneMine(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "stockpile") {
        depositInventory(state);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "campfire") {
        refuelCampfireFromAvailableWood(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "leanTo") {
        sleepAtShelter(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "farmPlot") {
        harvestFarmPlot(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "animal") {
        huntAnimal(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "rabbitTrap") {
        collectRabbitTrap(state, state.activeInteraction.id);
        state.activeInteraction = findActiveInteraction(state);
      }

      updateActiveWork(state, deltaSeconds);
      updateSurvival(state, deltaSeconds, isMoving, isSprinting, state.activeWork !== null);
    },
  };
}

function findActiveInteraction(state: GameState): GameState["activeInteraction"] {
  let closestTree = null as GameState["world"]["trees"][number] | null;
  let closestBush = null as GameState["world"]["berryBushes"][number] | null;
  let closestStone = null as GameState["world"]["stones"][number] | null;
  let closestAnimal = null as GameState["world"]["animals"][number] | null;
  let closestStructure = null as Structure | null;
  let closestDistance = Number.POSITIVE_INFINITY;
  const selectedAnimalInteraction = getSelectedAnimalInteraction(state);

  if (selectedAnimalInteraction) {
    return selectedAnimalInteraction;
  }

  for (const tree of state.world.trees) {
    if (tree.harvested) {
      continue;
    }

    const distance = Math.hypot(
      tree.position.x - state.player.position.x,
      tree.position.z - state.player.position.z,
    );

    if (distance < closestDistance && distance <= INTERACTION_RANGE) {
      closestTree = tree;
      closestDistance = distance;
    }
  }

  for (const bush of state.world.berryBushes) {
    if (bush.harvested) {
      continue;
    }

    const distance = Math.hypot(
      bush.position.x - state.player.position.x,
      bush.position.z - state.player.position.z,
    );

    if (distance < closestDistance && distance <= INTERACTION_RANGE) {
      closestTree = null;
      closestStone = null;
      closestBush = bush;
      closestDistance = distance;
    }
  }

  for (const stone of state.world.stones) {
    if (stone.harvested) {
      continue;
    }

    const distance = Math.hypot(
      stone.position.x - state.player.position.x,
      stone.position.z - state.player.position.z,
    );

    if (distance < closestDistance && distance <= INTERACTION_RANGE) {
      closestTree = null;
      closestBush = null;
      closestStone = stone;
      closestDistance = distance;
    }
  }

  for (const animal of state.world.animals) {
    if (animal.harvested) {
      continue;
    }

    const distance = Math.hypot(
      animal.position.x - state.player.position.x,
      animal.position.z - state.player.position.z,
    );
    const huntRange = animal.kind === "rabbit" ? RABBIT_HUNT_RANGE : DEER_HUNT_RANGE;

    if (distance < closestDistance && distance <= huntRange) {
      closestTree = null;
      closestBush = null;
      closestStone = null;
      closestAnimal = animal;
      closestStructure = null;
      closestDistance = distance;
    }
  }

  for (const structure of state.structures) {
    const distance = Math.hypot(
      structure.position.x - state.player.position.x,
      structure.position.z - state.player.position.z,
    );

    if (distance < closestDistance && distance <= INTERACTION_RANGE + 0.55) {
      closestTree = null;
      closestBush = null;
      closestStone = null;
      closestAnimal = null;
      closestStructure = structure;
      closestDistance = distance;
    }
  }

  if (!closestTree && !closestBush && !closestStone && !closestAnimal && !closestStructure) {
    return null;
  }

  if (closestStructure?.kind === "stockpile") {
    return {
      id: closestStructure.id,
      kind: "stockpile",
      label: "Deposit supplies",
      position: closestStructure.position,
      progressLabel: `${getStoredResourceCount(state)}/${closestStructure.capacity} stored`,
    };
  }

  if (closestStructure?.kind === "campfire") {
    return {
      id: closestStructure.id,
      kind: "campfire",
      label: closestStructure.lit ? "Turn off fire" : "Light fire",
      position: closestStructure.position,
      progressLabel: closestStructure.lit ? "Saving wood when off" : "Costs wood while lit",
    };
  }

  if (closestStructure?.kind === "leanTo") {
    return {
      id: closestStructure.id,
      kind: "leanTo",
      label: isNight(state.time.hour) ? "Sleep until morning" : "Rest at shelter",
      position: closestStructure.position,
      progressLabel: isNight(state.time.hour) ? "Warm and safe through night" : "Available after dusk",
    };
  }

  if (closestStructure?.kind === "farmPlot") {
    const ready = isFarmReady(closestStructure);
    const growthRatio = closestStructure.harvested
      ? 0
      : closestStructure.growthSeconds / closestStructure.growthRequiredSeconds;
    return {
      id: closestStructure.id,
      kind: "farmPlot",
      label: closestStructure.harvested ? "Replant food" : ready ? "Harvest food" : "Growing food",
      position: closestStructure.position,
      progressLabel: closestStructure.harvested
        ? `Costs ${FARM_REPLANT_FOOD_COST} food`
        : ready
          ? `Food +${FARM_FOOD_YIELD}`
          : `${Math.round(growthRatio * 100)}% grown`,
      progressRatio: ready ? 1 : growthRatio,
    };
  }

  if (closestStructure?.kind === "rabbitTrap") {
    return {
      id: closestStructure.id,
      kind: "rabbitTrap",
      label: closestStructure.sprung ? "Collect trap" : "Check rabbit trap",
      position: closestStructure.position,
      progressLabel: closestStructure.sprung
        ? `Food +${TRAP_FOOD_YIELD} / Hide +${TRAP_HIDE_YIELD}`
        : isPlayerNear(closestStructure.position, state.player.position, RABBIT_TRAP_PLAYER_SCARE_RANGE)
          ? "Too much noise nearby"
          : "Set and waiting",
      progressRatio: closestStructure.sprung ? 1 : undefined,
    };
  }

  if (closestAnimal) {
    const foodYield = closestAnimal.kind === "rabbit" ? RABBIT_FOOD_YIELD : DEER_FOOD_YIELD;
    const hideYield = closestAnimal.kind === "rabbit" ? RABBIT_HIDE_YIELD : DEER_HIDE_YIELD;
    return {
      id: closestAnimal.id,
      kind: "animal",
      label: closestAnimal.kind === "rabbit" ? "Hunt rabbit" : "Hunt deer",
      position: closestAnimal.position,
      progressLabel: `Food +${foodYield} / Hide +${hideYield}`,
      progressRatio: closestAnimal.huntProgress / closestAnimal.huntRequired,
    };
  }

  if (closestStone) {
    return {
      id: closestStone.id,
      kind: "stone",
      label: "Gather stone",
      position: closestStone.position,
      progressLabel: `Stone +${closestStone.stoneAmount}`,
      progressRatio: closestStone.mineProgress / closestStone.mineRequired,
    };
  }

  if (closestBush) {
    return {
      id: closestBush.id,
      kind: "berryBush",
      label: "Gather berries",
      position: closestBush.position,
      progressLabel: `Food +${closestBush.foodAmount}`,
    };
  }

  if (closestTree) {
    return {
      id: closestTree.id,
      kind: "tree",
      label: "Chop tree",
      position: closestTree.position,
      progressLabel: `${Math.round((closestTree.chopProgress / closestTree.chopRequired) * 100)}%`,
      progressRatio: closestTree.chopProgress / closestTree.chopRequired,
    };
  }

  return null;
}

function getSelectedAnimalInteraction(state: GameState): GameState["activeInteraction"] {
  const animal = state.world.animals.find((candidate) => candidate.id === state.selectedAnimalId);

  if (!animal || animal.harvested) {
    state.selectedAnimalId = null;
    return null;
  }

  const distance = Math.hypot(
    animal.position.x - state.player.position.x,
    animal.position.z - state.player.position.z,
  );
  const trackRange = animal.kind === "rabbit" ? RABBIT_TRACK_RANGE : DEER_TRACK_RANGE;

  if (distance > trackRange) {
    state.selectedAnimalId = null;
    pushFeedback(state, animal.kind === "rabbit" ? "Lost rabbit" : "Lost deer", "warning");
    return null;
  }

  const huntRange = animal.kind === "rabbit" ? RABBIT_HUNT_RANGE : DEER_HUNT_RANGE;
  const foodYield = animal.kind === "rabbit" ? RABBIT_FOOD_YIELD : DEER_FOOD_YIELD;
  const hideYield = animal.kind === "rabbit" ? RABBIT_HIDE_YIELD : DEER_HIDE_YIELD;
  const closeEnough = distance <= huntRange + 0.2;

  return {
    id: animal.id,
    kind: "animal",
    label: closeEnough
      ? animal.kind === "rabbit" ? "Hunt rabbit" : "Hunt deer"
      : animal.kind === "rabbit" ? "Tracking rabbit" : "Tracking deer",
    position: animal.position,
    progressLabel: closeEnough ? `Food +${foodYield} / Hide +${hideYield}` : "Too far",
    progressRatio: animal.huntProgress / animal.huntRequired,
  };
}

function selectAnimalAtPosition(state: GameState, position: { x: number; z: number } | null): boolean {
  if (!position) {
    return false;
  }

  let selectedAnimal = null as AnimalEntity | null;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const animal of state.world.animals) {
    if (animal.harvested) {
      continue;
    }

    const pointerDistance = Math.hypot(animal.position.x - position.x, animal.position.z - position.z);
    const playerDistance = Math.hypot(animal.position.x - state.player.position.x, animal.position.z - state.player.position.z);
    const trackRange = animal.kind === "rabbit" ? RABBIT_TRACK_RANGE : DEER_TRACK_RANGE;

    if (pointerDistance <= ANIMAL_CURSOR_SELECT_RANGE && playerDistance <= trackRange && pointerDistance < closestDistance) {
      selectedAnimal = animal;
      closestDistance = pointerDistance;
    }
  }

  if (!selectedAnimal) {
    return false;
  }

  state.selectedAnimalId = selectedAnimal.id;
  return true;
}

function beginTreeChop(state: GameState, treeId: string): void {
  const tree = state.world.trees.find((candidate) => candidate.id === treeId);

  if (!tree || tree.harvested) {
    return;
  }

  if (state.survival.stamina <= 8) {
    pushFeedback(state, "Too tired", "warning");
    return;
  }

  state.activeWork = {
    kind: "tree",
    targetId: tree.id,
  };
}

function updateActiveWork(state: GameState, deltaSeconds: number): void {
  if (!state.activeWork) {
    return;
  }

  if (state.activeWork.kind === "tree") {
    updateTreeChop(state, state.activeWork.targetId, deltaSeconds);
    return;
  }

  if (state.activeWork.kind === "stone") {
    updateStoneMine(state, state.activeWork.targetId, deltaSeconds);
  }
}

function updateTreeChop(state: GameState, treeId: string, deltaSeconds: number): void {
  const tree = state.world.trees.find((candidate) => candidate.id === treeId);

  if (!tree || tree.harvested) {
    state.activeWork = null;
    return;
  }

  const distance = Math.hypot(
    tree.position.x - state.player.position.x,
    tree.position.z - state.player.position.z,
  );

  if (distance > INTERACTION_RANGE + 0.35) {
    state.activeWork = null;
    pushFeedback(state, "Chop cancelled", "warning");
    return;
  }

  if (state.survival.stamina <= 1) {
    state.activeWork = null;
    pushFeedback(state, "Exhausted", "warning");
    return;
  }

  spendStamina(state, TREE_CHOP_STAMINA_PER_SECOND * deltaSeconds);
  tree.chopProgress = clamp(
    tree.chopProgress + TREE_CHOP_PROGRESS_PER_SECOND * deltaSeconds * calculateWorkSpeedFactor(state),
    0,
    tree.chopRequired,
  );

  if (tree.chopProgress < tree.chopRequired) {
    return;
  }

  tree.harvested = true;
  state.activeWork = null;
  const gathered = addToInventory(state.inventory, "wood", tree.logYield);

  if (gathered > 0) {
    pushFeedback(state, `Tree felled +${gathered} wood`, "wood");
  }

  if (gathered < tree.logYield) {
    pushFeedback(state, "Some logs left behind", "warning");
  }

  freeOccupiedTile(state, treeId);
}

function gatherBerries(state: GameState, bushId: string): void {
  const bush = state.world.berryBushes.find((candidate) => candidate.id === bushId);

  if (!bush || bush.harvested) {
    return;
  }

  const gatheredFood = addToInventory(state.inventory, "food", bush.foodAmount);

  if (gatheredFood === 0) {
    pushFeedback(state, "Backpack full", "warning");
    return;
  }

  bush.harvested = true;
  spendStamina(state, calculateActionStaminaCost(state, 4));
  pushFeedback(state, `+${gatheredFood} food`, "food");
  freeOccupiedTile(state, bushId);
}

function beginStoneMine(state: GameState, stoneId: string): void {
  const stone = state.world.stones.find((candidate) => candidate.id === stoneId);

  if (!stone || stone.harvested) {
    return;
  }

  if (state.survival.stamina <= 8) {
    pushFeedback(state, "Too tired", "warning");
    return;
  }

  state.activeWork = {
    kind: "stone",
    targetId: stone.id,
  };
}

function updateStoneMine(state: GameState, stoneId: string, deltaSeconds: number): void {
  const stone = state.world.stones.find((candidate) => candidate.id === stoneId);

  if (!stone || stone.harvested) {
    state.activeWork = null;
    return;
  }

  const distance = Math.hypot(
    stone.position.x - state.player.position.x,
    stone.position.z - state.player.position.z,
  );

  if (distance > INTERACTION_RANGE + 0.35) {
    state.activeWork = null;
    pushFeedback(state, "Mining cancelled", "warning");
    return;
  }

  if (state.survival.stamina <= 1) {
    state.activeWork = null;
    pushFeedback(state, "Exhausted", "warning");
    return;
  }

  spendStamina(state, STONE_MINE_STAMINA_PER_SECOND * deltaSeconds);
  stone.mineProgress = clamp(
    stone.mineProgress + STONE_MINE_PROGRESS_PER_SECOND * deltaSeconds * calculateWorkSpeedFactor(state),
    0,
    stone.mineRequired,
  );

  if (stone.mineProgress < stone.mineRequired) {
    return;
  }

  stone.harvested = true;
  state.activeWork = null;
  const gatheredStone = addToInventory(state.inventory, "stone", stone.stoneAmount);

  if (gatheredStone > 0) {
    pushFeedback(state, `+${gatheredStone} stone`, "stone");
  }

  if (gatheredStone < stone.stoneAmount) {
    pushFeedback(state, "Some stone left behind", "warning");
  }

  freeOccupiedTile(state, stoneId);
}

function depositInventory(state: GameState): void {
  const remainingCapacity = getStockpileCapacity(state) - getStoredResourceCount(state);

  if (remainingCapacity <= 0) {
    pushFeedback(state, "Stockpile full", "warning");
    return;
  }

  let moved = 0;
  let capacityLeft = remainingCapacity;

  for (const item of ["wood", "stone", "food", "hide"] as InventoryItem[]) {
    if (capacityLeft <= 0) {
      break;
    }

    const removed = removeFromInventory(state.inventory, item, capacityLeft);
    state.resources[item] += removed;
    moved += removed;
    capacityLeft -= removed;
  }

  pushFeedback(state, moved > 0 ? `Deposited ${moved}` : "Backpack empty", moved > 0 ? "stone" : "warning");
}

function updateCampfires(state: GameState, deltaSeconds: number): void {
  for (const structure of state.structures) {
    if (structure.kind !== "campfire") {
      continue;
    }

    if (!structure.lit) {
      continue;
    }

    burnCampfireWood(state, structure, deltaSeconds);
  }
}

function updateFarmPlots(state: GameState, deltaSeconds: number): void {
  for (const structure of state.structures) {
    if (structure.kind !== "farmPlot" || structure.harvested) {
      continue;
    }

    structure.growthSeconds = clamp(
      structure.growthSeconds + deltaSeconds,
      0,
      structure.growthRequiredSeconds,
    );
  }
}

function updateRabbitTraps(state: GameState, deltaSeconds: number): void {
  for (const structure of state.structures) {
    if (structure.kind !== "rabbitTrap" || structure.sprung) {
      continue;
    }

    if (isPlayerNear(structure.position, state.player.position, RABBIT_TRAP_PLAYER_SCARE_RANGE)) {
      continue;
    }

    structure.catchSeconds += deltaSeconds;

    if (structure.catchSeconds < structure.catchRequiredSeconds) {
      continue;
    }

    if (Math.random() < getRabbitTrapCatchChance(state, structure)) {
      structure.sprung = true;
    } else {
      resetRabbitTrapCheck(structure);
    }
  }
}

function updateAnimals(state: GameState, deltaSeconds: number): void {
  for (const animal of state.world.animals) {
    if (animal.harvested) {
      continue;
    }

    const distanceToPlayer = Math.hypot(
      animal.position.x - state.player.position.x,
      animal.position.z - state.player.position.z,
    );
    const fleeRange = animal.kind === "rabbit" ? RABBIT_FLEE_RANGE : DEER_FLEE_RANGE;
    const calmSpeed = animal.kind === "rabbit" ? 0.34 : 0.52;
    const fleeSpeed = animal.kind === "rabbit" ? 2.15 : 5.35;
    let speed = calmSpeed;
    let moveX = 0;
    let moveZ = 0;

    if (distanceToPlayer < fleeRange && distanceToPlayer > 0.001) {
      moveX = (animal.position.x - state.player.position.x) / distanceToPlayer;
      moveZ = (animal.position.z - state.player.position.z) / distanceToPlayer;
      speed = fleeSpeed;
    } else {
      animal.wanderSeconds -= deltaSeconds;

      if (animal.wanderSeconds <= 0) {
        const seed = hash01(animal.position.x + state.time.elapsedSeconds * 0.07, animal.position.z + animal.home.x);
        const homeAngle = Math.atan2(animal.home.x - animal.position.x, animal.home.z - animal.position.z);
        const homeDistance = Math.hypot(animal.home.x - animal.position.x, animal.home.z - animal.position.z);
        animal.wanderAngle = homeDistance > 5
          ? homeAngle
          : seed * Math.PI * 2;
        animal.wanderSeconds = animal.kind === "deer" ? 2.2 + seed * 3.4 : 1.2 + seed * 2.2;
      }

      moveX = Math.sin(animal.wanderAngle);
      moveZ = Math.cos(animal.wanderAngle);
    }

    if (distanceToPlayer > fleeRange + 1.6) {
      animal.huntProgress = Math.max(0, animal.huntProgress - deltaSeconds * 0.38);
    }

    moveAnimal(state, animal, moveX, moveZ, speed * deltaSeconds);
    animal.facingRadians = rotateTowardAngle(animal.facingRadians, animal.targetFacingRadians, deltaSeconds * 5.8);
  }
}

function moveAnimal(
  state: GameState,
  animal: AnimalEntity,
  moveX: number,
  moveZ: number,
  distance: number,
): void {
  const length = Math.hypot(moveX, moveZ);

  if (length <= 0) {
    return;
  }

  const normalizedX = moveX / length;
  const normalizedZ = moveZ / length;
  const next = {
    x: clamp(animal.position.x + normalizedX * distance, 1, state.world.width - 2),
    z: clamp(animal.position.z + normalizedZ * distance, 1, state.world.depth - 2),
  };

  if (isWalkable(state, next)) {
    animal.position.x = next.x;
    animal.position.z = next.z;
    animal.targetFacingRadians = Math.atan2(normalizedX, normalizedZ);
    return;
  }

  animal.wanderSeconds = 0;
}

function harvestFarmPlot(state: GameState, farmPlotId: string): void {
  const farmPlot = state.structures.find(
    (structure): structure is FarmPlotStructure => structure.id === farmPlotId && structure.kind === "farmPlot",
  );

  if (!farmPlot) {
    return;
  }

  if (farmPlot.harvested) {
    replantFarmPlot(state, farmPlot);
    return;
  }

  if (!isFarmReady(farmPlot)) {
    pushFeedback(state, "Still growing", "warning");
    return;
  }

  const gathered = addToInventory(state.inventory, "food", FARM_FOOD_YIELD);
  farmPlot.harvested = true;

  if (gathered > 0) {
    pushFeedback(state, `Harvested +${gathered} food`, "food");
  }

  if (gathered < FARM_FOOD_YIELD) {
    pushFeedback(state, "Backpack full", "warning");
  }
}

function replantFarmPlot(state: GameState, farmPlot: FarmPlotStructure): void {
  if (!consumeAvailableFoodForSeed(state)) {
    pushFeedback(state, "Need food for seed", "warning");
    return;
  }

  farmPlot.harvested = false;
  farmPlot.growthSeconds = 0;
  pushFeedback(state, "Replanted food", "food");
}

function huntAnimal(state: GameState, animalId: string): void {
  const animal = state.world.animals.find((candidate) => candidate.id === animalId);

  if (!animal || animal.harvested) {
    return;
  }

  const distance = Math.hypot(
    animal.position.x - state.player.position.x,
    animal.position.z - state.player.position.z,
  );
  const huntRange = animal.kind === "rabbit" ? RABBIT_HUNT_RANGE : DEER_HUNT_RANGE;

  if (distance > huntRange + 0.2) {
    pushFeedback(state, animal.kind === "rabbit" ? "Rabbit escaped" : "Deer bolted", "warning");
    return;
  }

  const progress = animal.kind === "rabbit" ? RABBIT_HUNT_PROGRESS_PER_ACTION : DEER_HUNT_PROGRESS_PER_ACTION;
  animal.huntProgress = clamp(animal.huntProgress + progress, 0, animal.huntRequired);
  animal.wanderSeconds = 0;
  spendStamina(state, calculateActionStaminaCost(state, animal.kind === "rabbit" ? 6 : 12));

  if (animal.huntProgress < animal.huntRequired) {
    state.selectedAnimalId = animal.id;
    pushFeedback(state, animal.kind === "rabbit" ? "Rabbit wounded" : "Deer wounded", "warning");
    return;
  }

  animal.harvested = true;
  state.selectedAnimalId = null;
  gatherAnimalYields(
    state,
    animal.kind === "rabbit" ? RABBIT_FOOD_YIELD : DEER_FOOD_YIELD,
    animal.kind === "rabbit" ? RABBIT_HIDE_YIELD : DEER_HIDE_YIELD,
  );
}

function collectRabbitTrap(state: GameState, trapId: string): void {
  const trap = state.structures.find(
    (structure): structure is RabbitTrapStructure => structure.id === trapId && structure.kind === "rabbitTrap",
  );

  if (!trap) {
    return;
  }

  if (!trap.sprung) {
    pushFeedback(state, "Trap is empty", "warning");
    return;
  }

  trap.sprung = false;
  resetRabbitTrapCheck(trap);
  gatherAnimalYields(state, TRAP_FOOD_YIELD, TRAP_HIDE_YIELD);
}

function gatherAnimalYields(state: GameState, food: number, hide: number): void {
  const gatheredFood = addToInventory(state.inventory, "food", food);
  const gatheredHide = addToInventory(state.inventory, "hide", hide);

  if (gatheredFood > 0) {
    pushFeedback(state, `+${gatheredFood} food`, "food");
  }

  if (gatheredHide > 0) {
    pushFeedback(state, `+${gatheredHide} hide`, "hide");
  }

  if (gatheredFood < food || gatheredHide < hide) {
    pushFeedback(state, "Backpack full", "warning");
  }
}

function refuelCampfireFromAvailableWood(
  state: GameState,
  campfireId: string,
  showFeedback = true,
): void {
  const campfire = state.structures.find(
    (structure): structure is CampfireStructure => structure.id === campfireId && structure.kind === "campfire",
  );

  if (!campfire) {
    return;
  }

  if (campfire.lit) {
    campfire.lit = false;
    if (showFeedback) {
      pushFeedback(state, "Fire off", "wood");
    }
    return;
  }

  if (!consumeAvailableWoodForFire(state, campfire)) {
    pushFeedback(state, "No wood for fire", "warning");
    return;
  }

  campfire.lit = true;

  if (showFeedback) {
    pushFeedback(state, "Fire lit", "wood");
  }
}

function burnCampfireWood(
  state: GameState,
  campfire: CampfireStructure,
  deltaSeconds: number,
): void {
  const burnDebt = deltaSeconds / CAMPFIRE_WOOD_BURN_SECONDS;
  const nextDebt = campfire.burnDebt + burnDebt;

  if (nextDebt < 1) {
    campfire.burnDebt = nextDebt;
    return;
  }

  if (consumeAvailableWoodForFire(state, campfire)) {
    campfire.burnDebt = nextDebt - 1;
    return;
  }

  campfire.lit = false;
  campfire.burnDebt = 0;

  if (isPlayerNear(campfire.position, state.player.position, CAMPFIRE_ACCESS_RANGE)
    || hasNearbyStockpile(state, campfire.position)) {
    pushFeedback(state, "Fire went out", "warning");
  }
}

function sleepAtShelter(state: GameState, leanToId: string): void {
  const shelter = state.structures.find(
    (structure) => structure.id === leanToId && structure.kind === "leanTo",
  );

  if (!shelter) {
    return;
  }

  if (!isNight(state.time.hour)) {
    pushFeedback(state, "Shelter ready after dusk", "warning");
    return;
  }

  const currentDayStart = Math.floor(state.time.elapsedSeconds / DAY_LENGTH_SECONDS) * DAY_LENGTH_SECONDS;
  const wakeOffset = (SLEEP_WAKE_HOUR / 24) * DAY_LENGTH_SECONDS;
  const wakeTime = state.time.hour >= SLEEP_START_HOUR
    ? currentDayStart + DAY_LENGTH_SECONDS + wakeOffset
    : currentDayStart + wakeOffset;

  state.activeWork = null;
  state.time = createTimeState(wakeTime);
  state.survival.warmth = Math.max(state.survival.warmth, state.survival.maxWarmth * 0.9);
  state.survival.stamina = Math.max(state.survival.stamina, state.survival.maxStamina * 0.94);
  state.survival.health = clamp(state.survival.health + 10, 0, state.survival.maxHealth);
  pushFeedback(state, "Slept until morning", "wood");
}

function consumeAvailableWoodForFire(state: GameState, campfire: CampfireStructure): boolean {
  if (removeFromInventory(state.inventory, "wood", 1) > 0) {
    return true;
  }

  if (hasNearbyStockpile(state, campfire.position) && state.resources.wood > 0) {
    state.resources.wood -= 1;
    return true;
  }

  return false;
}

function addToInventory(
  inventory: InventoryState,
  item: InventoryItem,
  amount: number,
): number {
  let remaining = amount;

  for (const slot of inventory.slots) {
    if (slot.item !== item || remaining <= 0) {
      continue;
    }

    const accepted = Math.min(remaining, inventory.maxStackSize - slot.quantity);
    slot.quantity += accepted;
    remaining -= accepted;
  }

  for (const slot of inventory.slots) {
    if (slot.item !== null || remaining <= 0) {
      continue;
    }

    const accepted = Math.min(remaining, inventory.maxStackSize);
    slot.item = item;
    slot.quantity = accepted;
    remaining -= accepted;
  }

  return amount - remaining;
}

function spendStamina(state: GameState, amount: number): void {
  state.survival.stamina = clamp(state.survival.stamina - amount, 0, state.survival.maxStamina);
}

function updateTime(state: GameState, deltaSeconds: number): void {
  state.time = createTimeState(state.time.elapsedSeconds + deltaSeconds);
}

function createTimeState(elapsedSeconds: number): TimeState {
  const dayIndex = Math.floor(elapsedSeconds / DAY_LENGTH_SECONDS);
  const dayProgress = (elapsedSeconds % DAY_LENGTH_SECONDS) / DAY_LENGTH_SECONDS;
  const seasonIndex = Math.floor(dayIndex / DAYS_PER_SEASON) % SEASON_ORDER.length;
  const season = SEASON_ORDER[seasonIndex];
  const hour = dayProgress * 24;
  const daylight = calculateDaylight(hour);
  const temperatureF = calculateTemperature(season, hour, daylight);
  const weather = calculateWeather(dayIndex, dayProgress, season, temperatureF);

  return {
    elapsedSeconds,
    day: dayIndex + 1,
    seasonDay: (dayIndex % DAYS_PER_SEASON) + 1,
    season,
    hour,
    temperatureF,
    daylight,
    weather,
  };
}

function calculateWeather(dayIndex: number, dayProgress: number, season: Season, temperatureF: number): WeatherState {
  const stormSeed = hash01(dayIndex + 17, dayIndex * 3.7 + 11);
  const stormWindowStart = 0.18 + hash01(dayIndex + 3.1, dayIndex + 9.4) * 0.48;
  const stormDuration = 0.18 + hash01(dayIndex + 6.8, dayIndex + 2.2) * 0.2;
  const stormProgress = Math.abs(dayProgress - stormWindowStart) / stormDuration;
  const stormEnvelope = clamp(1 - stormProgress, 0, 1);
  const stormStrength = smoothstep(0.06, 1, stormEnvelope) * (0.58 + hash01(dayIndex + 22, dayIndex - 4) * 0.42);
  const stormChanceBySeason: Record<Season, number> = {
    "late-summer": 0.36,
    autumn: 0.52,
    winter: 0.62,
    spring: 0.48,
  };

  if (stormSeed > stormChanceBySeason[season] || stormStrength <= 0.02) {
    return {
      kind: "clear",
      intensity: 0,
    };
  }

  const coldEnoughForSnow = temperatureF <= 34 || season === "winter";
  return {
    kind: coldEnoughForSnow ? "snow" : "rain",
    intensity: stormStrength,
  };
}

function calculateTemperature(season: Season, hour: number, daylight: number): number {
  const rangeBySeason: Record<Season, { low: number; high: number }> = {
    "late-summer": { low: 50, high: 76 },
    autumn: { low: 28, high: 56 },
    winter: { low: -14, high: 20 },
    spring: { low: 32, high: 58 },
  };
  const range = rangeBySeason[season];
  const afternoonPeak = (Math.sin(((hour - 8) / 24) * Math.PI * 2) + 1) / 2;
  const dailyWarmth = 0.18 + afternoonPeak * 0.72 + daylight * 0.1;

  return Math.round(range.low + (range.high - range.low) * dailyWarmth);
}

function calculateDaylight(hour: number): number {
  const sunrise = 5.4;
  const sunset = 20.7;
  const dawn = smoothstep(sunrise - 2.4, sunrise + 1.8, hour);
  const dusk = 1 - smoothstep(sunset - 1.8, sunset + 2.4, hour);
  const sunArc = Math.sin(clamp((hour - sunrise) / (sunset - sunrise), 0, 1) * Math.PI);
  const baseNightLight = 0.28;

  return clamp(baseNightLight + dawn * dusk * 0.56 + sunArc * dawn * dusk * 0.16, baseNightLight, 1);
}

function updateSurvival(
  state: GameState,
  deltaSeconds: number,
  isMoving: boolean,
  isSprinting: boolean,
  isWorking: boolean,
): void {
  const survival = state.survival;
  const shelterComfort = isPlayerNearShelter(state, state.player.position);
  state.activeBuffs.shelterComfort = shelterComfort;
  autoConsumeFood(state);

  const hungerRatio = survival.hunger / survival.maxHunger;
  const warmthRatio = survival.warmth / survival.maxWarmth;
  const carriedRatio = calculateInventoryFillRatio(state.inventory);
  const seasonalHungerPressure = state.time.season === "winter" ? 0.18 : state.time.season === "autumn" ? 0.1 : 0;
  const coldHungerPressure = clamp((55 - state.survival.warmth) / 55, 0, 1) * 0.18;
  const workHungerPressure = isWorking ? 0.32 : 0;
  const hungerDrain = survival.saturation > 0
    ? 0
    : (0.34 + seasonalHungerPressure + coldHungerPressure + workHungerPressure + (isMoving ? 0.13 : 0) + carriedRatio * 0.08) * deltaSeconds;
  const saturationDrain = (0.62 + seasonalHungerPressure + (isMoving ? 0.18 : 0) + (isWorking ? 0.34 : 0)) * deltaSeconds;
  const targetWarmth = calculateTargetWarmth(state);
  const warmthRecoverFactor = 0.18 + hungerRatio * 0.62 + (isMoving ? 0.14 : 0);
  const warmthRate = targetWarmth > survival.warmth ? 2.8 * warmthRecoverFactor : 4.6;
  const warmthDelta = (targetWarmth - survival.warmth) * 0.018 * warmthRate * deltaSeconds;
  const foodRecoveryFactor = hungerRatio < 0.8 ? hungerRatio * 0.45 : 0.36 + hungerRatio * 0.24;
  const wellFedBonus = survival.saturation > 0 || hungerRatio >= 0.95 ? 0.48 : hungerRatio >= 0.8 ? 0.16 : 0;
  const foodReserveBonus = getTotalFoodCount(state) > 0 ? 0.22 : 0;
  const shelterStaminaBonus = shelterComfort && !isMoving && !isWorking ? 0.34 : 0;
  const weatherFatiguePenalty = calculateWeatherFatiguePenalty(state.time.weather);
  const staminaRecoveryFactor = Math.max(
    0.04,
    0.1 + foodRecoveryFactor + warmthRatio * 0.2 + wellFedBonus + foodReserveBonus + shelterStaminaBonus - weatherFatiguePenalty * 0.28,
  );
  const staminaRecoveryRate = isMoving ? 1.55 : 2.75;
  const weatherStaminaDrain = weatherFatiguePenalty * (isMoving || isWorking ? 1.25 : 0.25);
  const staminaDelta = isSprinting
    ? -calculateSprintStaminaCost(state) * deltaSeconds
    : (staminaRecoveryRate * staminaRecoveryFactor - weatherStaminaDrain) * deltaSeconds;

  survival.hunger = clamp(survival.hunger - hungerDrain, 0, survival.maxHunger);
  survival.saturation = clamp(survival.saturation - saturationDrain, 0, survival.maxSaturation);
  survival.warmth = clamp(survival.warmth + warmthDelta, 0, survival.maxWarmth);
  survival.stamina = clamp(survival.stamina + staminaDelta, 0, survival.maxStamina);

  const starvationPressure = clamp((25 - survival.hunger) / 25, 0, 1);
  const coldPressure = clamp((35 - survival.warmth) / 35, 0, 1);
  const exhaustionPressure = clamp((10 - survival.stamina) / 10, 0, 1) * 0.25;
  const damagePressure = starvationPressure + coldPressure + exhaustionPressure;
  const recoveryReadiness = clamp((hungerRatio - 0.45) / 0.55, 0, 1)
    * clamp((warmthRatio - 0.45) / 0.55, 0, 1)
    * clamp((survival.stamina / survival.maxStamina - 0.25) / 0.75, 0, 1);

  if (damagePressure > 0) {
    survival.health = clamp(
      survival.health - (0.35 + damagePressure * 1.4) * deltaSeconds,
      0,
      survival.maxHealth,
    );
  } else if (survival.health < survival.maxHealth) {
    const shelterHealthBonus = shelterComfort ? 0.18 : 0;
    survival.health = clamp(
      survival.health + (0.42 * recoveryReadiness + shelterHealthBonus * recoveryReadiness) * deltaSeconds,
      0,
      survival.maxHealth,
    );
  }

  if (survival.health <= 0 && state.status !== "dead") {
    survival.health = 0;
    state.activeWork = null;
    state.activeInteraction = null;
    state.status = "dead";
    pushFeedback(state, "You collapsed", "warning");
  }
}

function autoConsumeFood(state: GameState): void {
  if (state.survival.hunger > 95 || state.survival.saturation > 0) {
    return;
  }

  let ate = 0;

  while (state.survival.hunger <= 95 && consumeAvailableFood(state)) {
    state.survival.hunger = clamp(state.survival.hunger + 18, 0, state.survival.maxHunger);
    state.survival.saturation = clamp(state.survival.saturation + 18, 0, state.survival.maxSaturation);
    ate += 1;
  }

  if (ate > 0) {
    pushFeedback(state, ate > 1 ? `Ate ${ate} food` : "Ate food", "food");
  }
}

function consumeAvailableFood(state: GameState): boolean {
  if (removeFromInventory(state.inventory, "food", 1) > 0) {
    return true;
  }

  if (isPlayerNearStockpile(state, state.player.position) && state.resources.food > 0) {
    state.resources.food -= 1;
    return true;
  }

  return false;
}

function consumeAvailableFoodForSeed(state: GameState): boolean {
  if (removeFromInventory(state.inventory, "food", FARM_REPLANT_FOOD_COST) >= FARM_REPLANT_FOOD_COST) {
    return true;
  }

  if (isPlayerNearStockpile(state, state.player.position) && state.resources.food >= FARM_REPLANT_FOOD_COST) {
    state.resources.food -= FARM_REPLANT_FOOD_COST;
    return true;
  }

  return false;
}

function getTotalFoodCount(state: GameState): number {
  return state.resources.food + state.inventory.slots.reduce((sum, slot) => (
    slot.item === "food" ? sum + slot.quantity : sum
  ), 0);
}

function removeFromInventory(
  inventory: InventoryState,
  item: InventoryItem,
  amount: number,
): number {
  let remaining = amount;

  for (const slot of inventory.slots) {
    if (slot.item !== item || remaining <= 0) {
      continue;
    }

    const removed = Math.min(remaining, slot.quantity);
    slot.quantity -= removed;
    remaining -= removed;

    if (slot.quantity <= 0) {
      slot.item = null;
      slot.quantity = 0;
    }
  }

  compactInventory(inventory);
  return amount - remaining;
}

function compactInventory(inventory: InventoryState): void {
  const counts = new Map<InventoryItem, number>();

  for (const slot of inventory.slots) {
    if (!slot.item) {
      continue;
    }

    counts.set(slot.item, (counts.get(slot.item) ?? 0) + slot.quantity);
    slot.item = null;
    slot.quantity = 0;
  }

  let slotIndex = 0;

  for (const item of ["food", "wood", "stone", "hide"] as InventoryItem[]) {
    let remaining = counts.get(item) ?? 0;

    while (remaining > 0 && slotIndex < inventory.slots.length) {
      const slot = inventory.slots[slotIndex];
      const quantity = Math.min(remaining, inventory.maxStackSize);
      slot.item = item;
      slot.quantity = quantity;
      remaining -= quantity;
      slotIndex += 1;
    }
  }
}

function calculateTargetWarmth(state: GameState): number {
  const daylightBonus = state.time.daylight * 10;
  const fireInfluence = getNearbyFireWarmthInfluence(state);
  const weatherColdPenalty = calculateWeatherColdPenalty(state.time.weather) * (1 - fireInfluence * 0.72);
  const fireTemperatureBonus = fireInfluence * 72;
  const fireComfortBonus = fireInfluence * 28;
  const effectiveTemperature = state.time.temperatureF + daylightBonus + fireTemperatureBonus - weatherColdPenalty;
  const ambientTarget = ((effectiveTemperature - COMFORT_LOW_F) / (COMFORT_HIGH_F - COMFORT_LOW_F)) * 100 + fireComfortBonus;
  const fireSafeTarget = fireInfluence > 0 ? 48 + fireInfluence * 50 : 0;
  return clamp(Math.max(ambientTarget, fireSafeTarget), 0, 100);
}

function calculateWeatherColdPenalty(weather: WeatherState): number {
  if (weather.kind === "rain") {
    return 8 + weather.intensity * 14;
  }

  if (weather.kind === "snow") {
    return 12 + weather.intensity * 18;
  }

  return 0;
}

function getNearbyFireWarmthInfluence(state: GameState): number {
  let influence = 0;

  for (const structure of state.structures) {
    if (structure.kind !== "campfire" || !structure.lit) {
      continue;
    }

    const distance = Math.hypot(
      structure.position.x - state.player.position.x,
      structure.position.z - state.player.position.z,
    );
    const falloff = clamp(1 - distance / CAMPFIRE_WARMTH_RANGE, 0, 1);
    influence = Math.max(influence, smoothstep(0, 1, falloff));
  }

  return influence;
}

function isPlayerNearShelter(state: GameState, position: { x: number; z: number }): boolean {
  return state.structures.some(
    (structure) => structure.kind === "leanTo" && isPlayerNear(structure.position, position, SHELTER_COMFORT_RANGE),
  );
}

function isNight(hour: number): boolean {
  return hour >= SLEEP_START_HOUR || hour < SLEEP_END_HOUR;
}

function calculateSprintStaminaCost(state: GameState): number {
  const coldPenalty = clamp((62 - state.survival.warmth) / 62, 0, 1) * 4.2;
  const hungerPenalty = clamp((45 - state.survival.hunger) / 45, 0, 1) * 1.8;
  const carryPenalty = calculateInventoryFillRatio(state.inventory) * 1.2;
  const weatherPenalty = calculateWeatherFatiguePenalty(state.time.weather) * 2.2;
  return SPRINT_STAMINA_PER_SECOND + coldPenalty + hungerPenalty + carryPenalty + weatherPenalty;
}

function createInventorySlots(count: number): InventoryState["slots"] {
  return Array.from({ length: count }, () => ({
    item: null,
    quantity: 0,
  }));
}

function calculateInventoryFillRatio(inventory: InventoryState): number {
  const totalItems = inventory.slots.reduce((sum, slot) => sum + slot.quantity, 0);
  return totalItems / (inventory.maxSlots * inventory.maxStackSize);
}

function calculateActionStaminaCost(state: GameState, baseCost: number): number {
  const coldPenalty = clamp((62 - state.survival.warmth) / 62, 0, 1) * 0.65;
  const hungerPenalty = clamp((40 - state.survival.hunger) / 40, 0, 1) * 0.25;
  return Math.round(baseCost * (1 + coldPenalty + hungerPenalty));
}

function calculateWorkSpeedFactor(state: GameState): number {
  const coldPenalty = clamp((58 - state.survival.warmth) / 58, 0, 0.55);
  const hungerPenalty = clamp((45 - state.survival.hunger) / 45, 0, 0.35);
  const staminaPenalty = clamp((25 - state.survival.stamina) / 25, 0, 0.45);
  const weatherPenalty = calculateWeatherFatiguePenalty(state.time.weather) * 0.18;
  return clamp(1 - coldPenalty - hungerPenalty - staminaPenalty - weatherPenalty, 0.25, 1);
}

function calculateWeatherFatiguePenalty(weather: WeatherState): number {
  if (weather.kind === "rain") {
    return 0.45 + weather.intensity * 0.55;
  }

  if (weather.kind === "snow") {
    return 0.65 + weather.intensity * 0.7;
  }

  return 0;
}

function getStockpiles(state: GameState): StockpileStructure[] {
  return state.structures.filter(
    (structure): structure is StockpileStructure => structure.kind === "stockpile",
  );
}

function getStoredResourceCount(state: GameState): number {
  return state.resources.food + state.resources.hide + state.resources.stone + state.resources.wood;
}

function getStockpileCapacity(state: GameState): number {
  return getStockpiles(state).reduce((sum, stockpile) => sum + stockpile.capacity, 0);
}

function getRabbitTrapCatchChance(state: GameState, trap: RabbitTrapStructure): number {
  const tile = state.world.tiles.find(
    (candidate) => candidate.x === Math.round(trap.position.x) && candidate.z === Math.round(trap.position.z),
  );

  if (tile?.terrain === "meadow") {
    return 0.44;
  }

  if (tile?.terrain === "grass" || tile?.terrain === "forest") {
    return 0.31;
  }

  return 0.2;
}

function isPlayerNearStockpile(state: GameState, position: { x: number; z: number }): boolean {
  return getStockpiles(state).some((stockpile) => isPlayerNear(stockpile.position, position, STOCKPILE_ACCESS_RANGE));
}

function hasNearbyStockpile(state: GameState, position: { x: number; z: number }): boolean {
  return getStockpiles(state).some((stockpile) => isPlayerNear(stockpile.position, position, STOCKPILE_ACCESS_RANGE));
}

function isPlayerNear(
  a: { x: number; z: number },
  b: { x: number; z: number },
  range: number,
): boolean {
  return Math.hypot(a.x - b.x, a.z - b.z) <= range;
}

function resolveStructureCollisions(
  state: GameState,
  position: { x: number; z: number },
): { x: number; z: number } {
  let resolved = { ...position };

  for (const structure of state.structures) {
    const radius = getStructureCollisionRadius(structure);
    const dx = resolved.x - structure.position.x;
    const dz = resolved.z - structure.position.z;
    const distance = Math.hypot(dx, dz);

    if (distance >= radius || distance === 0) {
      continue;
    }

    const push = radius - distance;
    resolved = {
      x: clamp(resolved.x + (dx / distance) * push, 1, state.world.width - 2),
      z: clamp(resolved.z + (dz / distance) * push, 1, state.world.depth - 2),
    };
  }

  return resolved;
}

function resolveTerrainMovement(
  state: GameState,
  current: { x: number; z: number },
  next: { x: number; z: number },
): { x: number; z: number } {
  if (isWalkable(state, next)) {
    return next;
  }

  const xOnly = {
    x: next.x,
    z: current.z,
  };

  if (isWalkable(state, xOnly)) {
    return xOnly;
  }

  const zOnly = {
    x: current.x,
    z: next.z,
  };

  if (isWalkable(state, zOnly)) {
    return zOnly;
  }

  return current;
}

function isWalkable(state: GameState, position: { x: number; z: number }): boolean {
  const tile = state.world.tiles.find(
    (candidate) => candidate.x === Math.round(position.x) && candidate.z === Math.round(position.z),
  );

  return tile?.terrain !== "water";
}

function getStructureCollisionRadius(structure: Structure): number {
  if (structure.kind === "farmPlot") {
    return 0;
  }

  if (structure.kind === "rabbitTrap") {
    return 0.42;
  }

  if (structure.kind === "campfire") {
    return 0.62;
  }

  if (structure.kind === "stockpile") {
    return 0.96;
  }

  return 1.05;
}

function placeSelectedBuilding(state: GameState): void {
  const { selectedBuildingId, canPlace } = state.buildMode;

  if (!selectedBuildingId) {
    return;
  }

  const tiles = state.buildMode.ghostTiles.length > 0
    ? state.buildMode.ghostTiles
    : state.buildMode.ghostTile
      ? [state.buildMode.ghostTile]
      : [];

  if (tiles.length === 0 || !canPlace) {
    pushFeedback(state, "Cannot place there", "warning");
    return;
  }

  const definition = getBuildingDefinition(selectedBuildingId);
  const tileCount = selectedBuildingId === "farm-plot" ? tiles.length : 1;

  if (!canAffordCost(state, definition.cost, tileCount)) {
    pushFeedback(state, "Need resources", "warning");
    return;
  }

  consumeBuildingCost(state, definition.cost, tileCount);

  const structures = selectedBuildingId === "farm-plot"
    ? tiles.map((tile) => createStructureFromBuilding(selectedBuildingId, tile))
    : [createStructureFromBuilding(selectedBuildingId, tiles[0])];

  for (const structure of structures) {
    state.structures.push(structure);
    occupyStructureTile(state, structure);
  }

  state.buildMode.selectedBuildingId = null;
  state.buildMode.ghostTile = null;
  state.buildMode.ghostTiles = [];
  state.buildMode.canPlace = false;
  pushFeedback(state, selectedBuildingId === "farm-plot" ? `Farm x${structures.length} planted` : `${definition.name} built`, "wood");
}

function canPlaceSelectedBuilding(state: GameState, tiles: Array<{ x: number; z: number }>): boolean {
  if (!state.buildMode.selectedBuildingId) {
    return false;
  }

  const definition = getBuildingDefinition(state.buildMode.selectedBuildingId);
  const selectedTiles = state.buildMode.selectedBuildingId === "farm-plot" ? dedupeTiles(tiles) : tiles.slice(0, 1);

  return selectedTiles.length > 0
    && selectedTiles.every((tile) => isBuildableTile(state, tile))
    && canAffordCost(state, definition.cost, state.buildMode.selectedBuildingId === "farm-plot" ? selectedTiles.length : 1);
}

function isBuildableTile(state: GameState, tile: { x: number; z: number }): boolean {
  const targetTile = state.world.tiles.find((candidate) => candidate.x === tile.x && candidate.z === tile.z);
  return Boolean(targetTile?.buildable && !targetTile.occupiedBy);
}

function canAffordCost(state: GameState, cost: Partial<Record<InventoryItem, number>>, multiplier: number): boolean {
  return Object.entries(cost).every(([item, amount]) => {
    const resource = item as InventoryItem;
    return countInventoryResource(state, resource) + state.resources[resource] >= (amount ?? 0) * multiplier;
  });
}

function consumeBuildingCost(state: GameState, cost: Partial<Record<InventoryItem, number>>, multiplier = 1): void {
  for (const [item, amount] of Object.entries(cost)) {
    let remaining = (amount ?? 0) * multiplier;
    const resource = item as InventoryItem;
    const fromInventory = removeFromInventory(state.inventory, resource, remaining);
    remaining -= fromInventory;
    state.resources[resource] -= remaining;
  }
}

function createStructureFromBuilding(buildingId: BuildingId, tile: { x: number; z: number }): Structure {
  const position = {
    x: tile.x,
    z: tile.z,
  };
  const suffix = `${buildingId}-${tile.x}-${tile.z}-${Date.now()}`;

  if (buildingId === "storage-pile") {
    return {
      id: suffix,
      kind: "stockpile",
      position,
      capacity: 80,
    };
  }

  if (buildingId === "campfire") {
    return {
      id: suffix,
      kind: "campfire",
      position,
      lit: false,
      burnDebt: 0,
    };
  }

  if (buildingId === "rabbit-trap") {
    return {
      id: suffix,
      kind: "rabbitTrap",
      position,
      catchSeconds: 0,
      catchRequiredSeconds: randomRabbitTrapCheckSeconds(),
      sprung: false,
    };
  }

  if (buildingId === "farm-plot") {
    return {
      id: `${suffix}`,
      kind: "farmPlot",
      tileX: tile.x,
      tileZ: tile.z,
      position,
      growthSeconds: 0,
      growthRequiredSeconds: FARM_GROWTH_SECONDS,
      harvested: false,
    };
  }

  return {
    id: suffix,
    kind: "leanTo",
    position,
  };
}

function countInventoryResource(state: GameState, item: InventoryItem): number {
  return state.inventory.slots.reduce((sum, slot) => (
    slot.item === item ? sum + slot.quantity : sum
  ), 0);
}

function dedupeTiles(tiles: Array<{ x: number; z: number }>): Array<{ x: number; z: number }> {
  const seen = new Set<string>();
  const deduped: Array<{ x: number; z: number }> = [];

  for (const tile of tiles) {
    const key = `${tile.x}:${tile.z}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(tile);
  }

  return deduped;
}

function isFarmReady(farmPlot: FarmPlotStructure): boolean {
  return !farmPlot.harvested && farmPlot.growthSeconds >= farmPlot.growthRequiredSeconds;
}

function occupyStartingStructureTiles(state: GameState): void {
  for (const structure of state.structures) {
    occupyStructureTile(state, structure);
  }
}

function occupyStructureTile(state: GameState, structure: Structure): void {
  const tile = state.world.tiles.find(
    (candidate) => candidate.x === Math.round(structure.position.x) && candidate.z === Math.round(structure.position.z),
  );

  if (tile) {
    tile.occupiedBy = structure.id;
    tile.buildable = false;
  }
}

function pushFeedback(
  state: GameState,
  label: string,
  tone: GameState["feedbackMessages"][number]["tone"],
): void {
  state.feedbackMessages.push({
    id: nextFeedbackId,
    label,
    tone,
    ageSeconds: 0,
    durationSeconds: 1.1,
  });
  nextFeedbackId += 1;
}

function updateFeedbackMessages(state: GameState, deltaSeconds: number): void {
  for (const message of state.feedbackMessages) {
    message.ageSeconds += deltaSeconds;
  }

  state.feedbackMessages = state.feedbackMessages.filter(
    (message) => message.ageSeconds < message.durationSeconds,
  );
}

function freeOccupiedTile(state: GameState, entityId: string): void {
  const tile = state.world.tiles.find((candidate) => candidate.occupiedBy === entityId);

  if (tile) {
    tile.occupiedBy = undefined;
    tile.terrain = "grass";
    tile.buildable = true;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const x = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return x * x * (3 - 2 * x);
}

function hash01(x: number, z: number): number {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function rotateTowardAngle(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));

  if (Math.abs(delta) <= maxStep) {
    return target;
  }

  return current + Math.sign(delta) * maxStep;
}

function resetRabbitTrapCheck(trap: RabbitTrapStructure): void {
  trap.catchSeconds = 0;
  trap.catchRequiredSeconds = randomRabbitTrapCheckSeconds();
}

function randomRabbitTrapCheckSeconds(): number {
  return RABBIT_TRAP_MIN_CHECK_SECONDS
    + Math.random() * (RABBIT_TRAP_MAX_CHECK_SECONDS - RABBIT_TRAP_MIN_CHECK_SECONDS);
}
