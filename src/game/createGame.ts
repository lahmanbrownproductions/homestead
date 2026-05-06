import { createStartingMap } from "./content/mapFactory";
import { getBuildingDefinition } from "./content/buildings";
import type { AnimalEntity, BuildingId, CampfireStructure, FarmPlotStructure, GameState, InventoryItem, InventoryState, RabbitTrapStructure, Season, StockpileStructure, Structure, TimeState, WallEdgePlacement, WallSegmentStructure, WeatherState, WorkbenchRecipeId } from "./types";

export type HomesteadGame = {
  state: GameState;
  cancelBuild(): void;
  confirmBuildPlacement(): void;
  selectAnimalAt(position: { x: number; z: number } | null): boolean;
  selectBuilding(buildingId: BuildingId): void;
  closeWorkbench(): void;
  craftWorkbenchRecipe(recipeId: WorkbenchRecipeId): void;
  updateBuildGhost(tile: { x: number; z: number } | null): void;
  updateBuildGhostTiles(tiles: Array<{ x: number; z: number }>): void;
  updateBuildWallGhost(edge: WallEdgePlacement | null): void;
  updateBuildWallGhostEdges(edges: WallEdgePlacement[]): void;
  update(
    deltaSeconds: number,
    input: { movement: { x: number; z: number }; actionPressed: boolean; demolishPressed: boolean; sprinting: boolean },
  ): void;
};

const INTERACTION_RANGE = 1.45;
const DAY_LENGTH_SECONDS = 180;
const DAYS_PER_SEASON = 5;
const START_HOUR = 5.8;
const SEASON_ORDER: Season[] = ["late-summer", "autumn", "winter", "spring"];
const COMFORT_LOW_F = 42;
const COMFORT_HIGH_F = 70;
const STOCKPILE_ACCESS_RANGE = 2.6;
const CAMPFIRE_ACCESS_RANGE = 2.1;
const CAMPFIRE_WOOD_BURN_SECONDS = 22;
const CAMPFIRE_WARMTH_RANGE = 5.6;
const WALK_SPEED = 1.9;
const SPRINT_SPEED = 4.2;
const SPRINT_STAMINA_PER_SECOND = 8.5;
const FARM_REPLANT_FOOD_COST = 1;
const RABBIT_TRAP_PLAYER_SCARE_RANGE = 7.5;
const RABBIT_TRAP_MIN_CHECK_SECONDS = 18;
const RABBIT_TRAP_MAX_CHECK_SECONDS = 46;
const RABBIT_HUNT_RANGE = 0.95;
const DEER_HUNT_RANGE = 1.05;
const WOLF_HUNT_RANGE = 1.08;
const RABBIT_FLEE_RANGE = 4.4;
const DEER_FLEE_RANGE = 14;
const WOLF_AGGRO_RANGE = 11.5;
const WOLF_FIRE_FEAR_RANGE = 7.2;
const WOLF_ATTACK_RANGE = 1.38;
const WOLF_PERSONAL_SPACE = 1.16;
const WOLF_ATTACK_DAMAGE = 18;
const WOLF_ATTACK_COOLDOWN_SECONDS = 2.3;
const RABBIT_TRACK_RANGE = 7.5;
const DEER_TRACK_RANGE = 16;
const WOLF_TRACK_RANGE = 14;
const ANIMAL_CURSOR_SELECT_RANGE = 0.92;
const RABBIT_HUNT_PROGRESS_PER_ACTION = 0.72;
const DEER_HUNT_PROGRESS_PER_ACTION = 0.78;
const WOLF_HUNT_PROGRESS_PER_ACTION = 0.64;
const RABBIT_HUNT_COOLDOWN_SECONDS = 0.42;
const DEER_HUNT_COOLDOWN_SECONDS = 0.72;
const WOLF_HUNT_COOLDOWN_SECONDS = 0.82;
const RABBIT_FOOD_YIELD = 1;
const RABBIT_HIDE_YIELD = 1;
const DEER_FOOD_YIELD = 5;
const DEER_HIDE_YIELD = 3;
const WOLF_FOOD_YIELD = 2;
const WOLF_HIDE_YIELD = 4;
const TRAP_FOOD_YIELD = 2;
const TRAP_HIDE_YIELD = 1;
const TREE_CHOP_STAMINA_PER_SECOND = 9;
const TREE_CHOP_PROGRESS_PER_SECOND = 1;
const STONE_MINE_STAMINA_PER_SECOND = 8.25;
const STONE_MINE_PROGRESS_PER_SECOND = 1;
const FARM_GROWTH_SECONDS = DAY_LENGTH_SECONDS * 1.6;
const FARM_FOOD_YIELD = 5;
const WINTER_COAT_HIDE_COST = 6;
const WINTER_COAT_WARMTH_BONUS_F = 24;
const MAX_ACTIVITY_LOG_ENTRIES = 7;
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
      ghostWallEdge: null,
      ghostWallEdges: [],
      canPlace: false,
    },
    activeWork: null,
    world,
    activeInteraction: null,
    selectedAnimalId: null,
    activeBuffs: {
      fireWarmth: false,
      shelterComfort: false,
      winterCoat: false,
    },
    crafted: {
      winterCoat: false,
    },
    workbenchOpen: false,
    feedbackMessages: [],
    activityLog: [],
  };

  return {
    state,
    cancelBuild() {
      state.buildMode.selectedBuildingId = null;
      state.buildMode.ghostTile = null;
      state.buildMode.ghostTiles = [];
      state.buildMode.ghostWallEdge = null;
      state.buildMode.ghostWallEdges = [];
      state.buildMode.canPlace = false;
    },
    confirmBuildPlacement() {
      placeSelectedBuilding(state);
    },
    selectAnimalAt(position) {
      return selectAnimalAtPosition(state, position);
    },
    selectBuilding(buildingId) {
      state.workbenchOpen = false;
      state.buildMode.selectedBuildingId = buildingId;
      state.buildMode.ghostTile = null;
      state.buildMode.ghostTiles = [];
      state.buildMode.ghostWallEdge = null;
      state.buildMode.ghostWallEdges = [];
      state.buildMode.canPlace = false;
    },
    closeWorkbench() {
      state.workbenchOpen = false;
    },
    craftWorkbenchRecipe(recipeId) {
      craftWorkbenchRecipe(state, recipeId);
    },
    updateBuildGhost(tile) {
      if (!state.buildMode.selectedBuildingId) {
        state.buildMode.ghostTile = null;
        state.buildMode.ghostTiles = [];
        state.buildMode.ghostWallEdge = null;
        state.buildMode.ghostWallEdges = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTile = tile;
      state.buildMode.ghostTiles = tile ? [tile] : [];
      state.buildMode.ghostWallEdge = null;
      state.buildMode.ghostWallEdges = [];
      state.buildMode.canPlace = tile ? canPlaceSelectedBuilding(state, [tile]) : false;
    },
    updateBuildGhostTiles(tiles) {
      if (!state.buildMode.selectedBuildingId) {
        state.buildMode.ghostTile = null;
        state.buildMode.ghostTiles = [];
        state.buildMode.ghostWallEdge = null;
        state.buildMode.ghostWallEdges = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTiles = dedupeTiles(tiles);
      state.buildMode.ghostTile = state.buildMode.ghostTiles[0] ?? null;
      state.buildMode.ghostWallEdge = null;
      state.buildMode.ghostWallEdges = [];
      state.buildMode.canPlace = canPlaceSelectedBuilding(state, state.buildMode.ghostTiles);
    },
    updateBuildWallGhost(edge) {
      if (!isWallEdgeBuilding(state.buildMode.selectedBuildingId)) {
        state.buildMode.ghostWallEdge = null;
        state.buildMode.ghostWallEdges = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTile = edge ? { x: edge.tileX, z: edge.tileZ } : null;
      state.buildMode.ghostTiles = [];
      state.buildMode.ghostWallEdge = edge;
      state.buildMode.ghostWallEdges = edge ? [edge] : [];
      state.buildMode.canPlace = edge ? canPlaceSelectedWallEdges(state, [edge]) : false;
    },
    updateBuildWallGhostEdges(edges) {
      if (!isWallEdgeBuilding(state.buildMode.selectedBuildingId)) {
        state.buildMode.ghostWallEdge = null;
        state.buildMode.ghostWallEdges = [];
        state.buildMode.canPlace = false;
        return;
      }

      state.buildMode.ghostTile = edges[0] ? { x: edges[0].tileX, z: edges[0].tileZ } : null;
      state.buildMode.ghostTiles = [];
      state.buildMode.ghostWallEdges = dedupeWallEdges(edges);
      state.buildMode.ghostWallEdge = state.buildMode.ghostWallEdges[0] ?? null;
      state.buildMode.canPlace = canPlaceSelectedWallEdges(state, state.buildMode.ghostWallEdges);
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
      if (state.workbenchOpen && state.activeInteraction?.kind !== "workbench") {
        state.workbenchOpen = false;
      }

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

      if (input.actionPressed && state.activeInteraction?.kind === "workbench") {
        state.workbenchOpen = true;
        state.activeInteraction = findActiveInteraction(state);
      }

      if (input.actionPressed && state.activeInteraction?.kind === "wallSegment") {
        toggleGate(state, state.activeInteraction.id);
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

      if (input.demolishPressed && state.activeInteraction) {
        demolishStructure(state, state.activeInteraction.id);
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
    const huntRange = getAnimalHuntRange(animal);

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
      progressLabel: `${getStoredResourceCount(state)}/${closestStructure.capacity} stored / X demolish`,
    };
  }

  if (closestStructure?.kind === "campfire") {
    return {
      id: closestStructure.id,
      kind: "campfire",
      label: closestStructure.lit ? "Turn off fire" : "Light fire",
      position: closestStructure.position,
      progressLabel: closestStructure.lit ? "Saving wood when off / X demolish" : "Costs wood while lit / X demolish",
    };
  }

  if (closestStructure?.kind === "workbench") {
    return {
      id: closestStructure.id,
      kind: "workbench",
      label: "Use workbench",
      position: closestStructure.position,
      progressLabel: "Craft gear and shelter parts / X demolish",
    };
  }

  if (closestStructure?.kind === "wallSegment") {
    return {
      id: closestStructure.id,
      kind: "wallSegment",
      label: getWallInteractionLabel(closestStructure),
      position: closestStructure.position,
      progressLabel: closestStructure.isGate ? "E toggle / X demolish" : "X demolish",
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
        ? `Costs ${FARM_REPLANT_FOOD_COST} food / X demolish`
        : ready
          ? `Food +${FARM_FOOD_YIELD} / X demolish`
          : `${Math.round(growthRatio * 100)}% grown / X demolish`,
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
          : "Set and waiting / X demolish",
      progressRatio: closestStructure.sprung ? 1 : undefined,
    };
  }

  if (closestAnimal) {
    const foodYield = getAnimalFoodYield(closestAnimal);
    const hideYield = getAnimalHideYield(closestAnimal);
    const cooldownSeconds = getAnimalHuntCooldownSeconds(closestAnimal);
    return {
      id: closestAnimal.id,
      kind: "animal",
      label: `Hunt ${labelAnimalKind(closestAnimal)}`,
      position: closestAnimal.position,
      progressLabel: `Food +${foodYield} / Hide +${hideYield}`,
      progressRatio: calculateAnimalHealthRatio(closestAnimal),
      cooldownLabel: closestAnimal.huntCooldownSeconds > 0 ? "Attack recovery" : "Attack ready",
      cooldownRatio: cooldownSeconds > 0
        ? 1 - closestAnimal.huntCooldownSeconds / cooldownSeconds
        : 1,
    };
  }

  if (closestStone) {
    return {
      id: closestStone.id,
      kind: "stone",
      label: "Gather stone",
      position: closestStone.position,
      progressLabel: `Stone +${closestStone.stoneAmount}`,
      progressRatio: state.activeWork?.kind === "stone" && state.activeWork.targetId === closestStone.id
        ? closestStone.mineProgress / closestStone.mineRequired
        : undefined,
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
      progressRatio: state.activeWork?.kind === "tree" && state.activeWork.targetId === closestTree.id
        ? closestTree.chopProgress / closestTree.chopRequired
        : undefined,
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
  const trackRange = getAnimalTrackRange(animal);

  if (distance > trackRange) {
    state.selectedAnimalId = null;
    pushFeedback(state, `Lost ${labelAnimalKind(animal)}`, "warning");
    return null;
  }

  const huntRange = getAnimalHuntRange(animal);
  const foodYield = getAnimalFoodYield(animal);
  const hideYield = getAnimalHideYield(animal);
  const cooldownSeconds = getAnimalHuntCooldownSeconds(animal);
  const closeEnough = distance <= huntRange + 0.2;

  return {
    id: animal.id,
    kind: "animal",
    label: closeEnough
      ? `Hunt ${labelAnimalKind(animal)}`
      : `Tracking ${labelAnimalKind(animal)}`,
    position: animal.position,
    progressLabel: closeEnough ? `Food +${foodYield} / Hide +${hideYield}` : "Too far",
    progressRatio: calculateAnimalHealthRatio(animal),
    cooldownLabel: animal.huntCooldownSeconds > 0 ? "Attack recovery" : "Attack ready",
    cooldownRatio: cooldownSeconds > 0
      ? 1 - animal.huntCooldownSeconds / cooldownSeconds
      : 1,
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
    const trackRange = getAnimalTrackRange(animal);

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

    if (animal.attackCooldownSeconds > 0) {
      animal.attackCooldownSeconds = Math.max(0, animal.attackCooldownSeconds - deltaSeconds);
    }

    if (animal.huntCooldownSeconds > 0) {
      animal.huntCooldownSeconds = Math.max(0, animal.huntCooldownSeconds - deltaSeconds);
    }

    if (animal.kind === "wolf") {
      updateWolf(state, animal, deltaSeconds);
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

function updateWolf(state: GameState, wolf: AnimalEntity, deltaSeconds: number): void {
  const distanceToPlayer = Math.hypot(
    wolf.position.x - state.player.position.x,
    wolf.position.z - state.player.position.z,
  );
  const nearbyFire = findNearestLitCampfire(state, wolf.position, WOLF_FIRE_FEAR_RANGE);
  let speed = 0.62;
  let moveX = 0;
  let moveZ = 0;

  if (nearbyFire) {
    const fireDistance = Math.max(0.001, nearbyFire.distance);
    moveX = (wolf.position.x - nearbyFire.position.x) / fireDistance;
    moveZ = (wolf.position.z - nearbyFire.position.z) / fireDistance;
    speed = 4.45;
    wolf.huntProgress = Math.max(0, wolf.huntProgress - deltaSeconds * 0.55);
  } else if (distanceToPlayer <= WOLF_AGGRO_RANGE) {
    const playerDirectionX = distanceToPlayer > 0.001
      ? (state.player.position.x - wolf.position.x) / distanceToPlayer
      : Math.sin(wolf.facingRadians);
    const playerDirectionZ = distanceToPlayer > 0.001
      ? (state.player.position.z - wolf.position.z) / distanceToPlayer
      : Math.cos(wolf.facingRadians);
    wolf.targetFacingRadians = Math.atan2(
      playerDirectionX,
      playerDirectionZ,
    );
    maybeWolfAttack(state, wolf, distanceToPlayer);

    if (distanceToPlayer < WOLF_PERSONAL_SPACE) {
      moveX = -playerDirectionX;
      moveZ = -playerDirectionZ;
      speed = 1.9;
    } else if (distanceToPlayer > WOLF_ATTACK_RANGE) {
      moveX = playerDirectionX;
      moveZ = playerDirectionZ;
      speed = distanceToPlayer <= 3.2 ? 3.2 : 2.55;
    } else {
      speed = 0;
    }
  } else {
    wolf.wanderSeconds -= deltaSeconds;

    if (wolf.wanderSeconds <= 0) {
      const seed = hash01(wolf.position.x + state.time.elapsedSeconds * 0.05, wolf.position.z + wolf.home.z);
      const homeAngle = Math.atan2(wolf.home.x - wolf.position.x, wolf.home.z - wolf.position.z);
      const homeDistance = Math.hypot(wolf.home.x - wolf.position.x, wolf.home.z - wolf.position.z);
      wolf.wanderAngle = homeDistance > 6.5
        ? homeAngle
        : seed * Math.PI * 2;
      wolf.wanderSeconds = 1.8 + seed * 3.6;
    }

    moveX = Math.sin(wolf.wanderAngle);
    moveZ = Math.cos(wolf.wanderAngle);
    wolf.huntProgress = Math.max(0, wolf.huntProgress - deltaSeconds * 0.28);
  }

  moveAnimal(state, wolf, moveX, moveZ, speed * deltaSeconds);
  wolf.facingRadians = rotateTowardAngle(wolf.facingRadians, wolf.targetFacingRadians, deltaSeconds * 7.5);
}

function maybeWolfAttack(state: GameState, wolf: AnimalEntity, distanceToPlayer: number): void {
  if (distanceToPlayer > WOLF_ATTACK_RANGE || wolf.attackCooldownSeconds > 0) {
    return;
  }

  wolf.attackCooldownSeconds = WOLF_ATTACK_COOLDOWN_SECONDS;
  state.survival.health = clamp(state.survival.health - WOLF_ATTACK_DAMAGE, 0, state.survival.maxHealth);
  state.survival.stamina = clamp(state.survival.stamina - 14, 0, state.survival.maxStamina);
  pushFeedback(state, "Wolf bite", "warning");

  if (state.survival.health <= 0 && state.status !== "dead") {
    state.survival.health = 0;
    state.activeWork = null;
    state.activeInteraction = null;
    state.status = "dead";
    pushFeedback(state, "Killed by wolves", "warning");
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

  if (animal.huntCooldownSeconds > 0) {
    state.selectedAnimalId = animal.id;
    return;
  }

  const distance = Math.hypot(
    animal.position.x - state.player.position.x,
    animal.position.z - state.player.position.z,
  );
  const huntRange = getAnimalHuntRange(animal);

  if (distance > huntRange + 0.2) {
    pushFeedback(state, `${capitalize(labelAnimalKind(animal))} escaped`, "warning");
    return;
  }

  const progress = getAnimalHuntProgressPerAction(animal);
  animal.huntProgress = clamp(animal.huntProgress + progress, 0, animal.huntRequired);
  animal.huntCooldownSeconds = getAnimalHuntCooldownSeconds(animal);
  animal.wanderSeconds = 0;
  spendStamina(state, calculateActionStaminaCost(state, getAnimalHuntStaminaCost(animal)));

  if (animal.huntProgress < animal.huntRequired) {
    state.selectedAnimalId = animal.id;
    pushFeedback(state, `${capitalize(labelAnimalKind(animal))} wounded`, "warning");
    return;
  }

  animal.harvested = true;
  state.selectedAnimalId = null;
  gatherAnimalYields(
    state,
    getAnimalFoodYield(animal),
    getAnimalHideYield(animal),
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

function toggleGate(state: GameState, wallId: string): void {
  const gate = state.structures.find(
    (structure): structure is WallSegmentStructure => (
      structure.id === wallId && structure.kind === "wallSegment" && structure.isGate
    ),
  );

  if (!gate) {
    return;
  }

  gate.open = !gate.open;
  const label = gate.barrierKind === "wall" ? "Door" : "Gate";
  pushFeedback(state, gate.open ? `${label} opened` : `${label} closed`, "wood");
}

function craftWorkbenchRecipe(state: GameState, recipeId: WorkbenchRecipeId): void {
  if (!hasWorkbench(state)) {
    pushFeedback(state, "Need workbench", "warning");
    return;
  }

  if (isWallEdgeBuilding(recipeId)) {
    state.workbenchOpen = false;
    state.buildMode.selectedBuildingId = recipeId;
    state.buildMode.ghostTile = null;
    state.buildMode.ghostTiles = [];
    state.buildMode.ghostWallEdge = null;
    state.buildMode.ghostWallEdges = [];
    state.buildMode.canPlace = false;
    pushFeedback(state, `Placing ${getBuildingDefinition(recipeId).name.toLowerCase()}`, "wood");
    return;
  }

  if (state.crafted.winterCoat) {
    pushFeedback(state, "Winter coat already made", "warning");
    return;
  }

  if (countAvailableResource(state, "hide") < WINTER_COAT_HIDE_COST) {
    pushFeedback(state, `Need ${WINTER_COAT_HIDE_COST} hide`, "warning");
    return;
  }

  consumeResource(state, "hide", WINTER_COAT_HIDE_COST);
  state.crafted.winterCoat = true;
  state.activeBuffs.winterCoat = true;
  pushFeedback(state, "Winter coat crafted", "hide");
}

function demolishStructure(state: GameState, structureId: string): void {
  const index = state.structures.findIndex((structure) => structure.id === structureId);

  if (index < 0) {
    return;
  }

  const [structure] = state.structures.splice(index, 1);

  if (structure.kind !== "wallSegment") {
    freeStructureTile(state, structure.id);
  }

  if (structure.kind === "workbench") {
    state.workbenchOpen = false;
    if (isWallEdgeBuilding(state.buildMode.selectedBuildingId)) {
      state.buildMode.selectedBuildingId = null;
      state.buildMode.ghostWallEdge = null;
      state.buildMode.ghostWallEdges = [];
      state.buildMode.canPlace = false;
    }
  }

  pushFeedback(state, `${labelStructure(structure)} demolished`, "warning");
}

function labelStructure(structure: Structure): string {
  if (structure.kind === "stockpile") {
    return "Storage";
  }

  if (structure.kind === "campfire") {
    return "Campfire";
  }

  if (structure.kind === "workbench") {
    return "Workbench";
  }

  if (structure.kind === "wallSegment") {
    if (structure.barrierKind === "wall") {
      return structure.isGate ? "Door" : "Shelter wall";
    }

    return structure.isGate ? "Fence gate" : "Fence";
  }

  if (structure.kind === "farmPlot") {
    return "Farm";
  }

  return "Trap";
}

function getWallInteractionLabel(wall: WallSegmentStructure): string {
  if (wall.barrierKind === "wall") {
    if (wall.isGate) {
      return wall.open ? "Close door" : "Open door";
    }

    return "Shelter wall";
  }

  if (wall.isGate) {
    return wall.open ? "Close fence gate" : "Open fence gate";
  }

  return "Fence";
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
  const fireWarmth = getNearbyFireWarmthInfluence(state) > 0.08;
  state.activeBuffs.fireWarmth = fireWarmth;
  state.activeBuffs.shelterComfort = shelterComfort;
  state.activeBuffs.winterCoat = state.crafted.winterCoat;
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
  const fullAndWarmBonus = hungerRatio >= 0.9 && warmthRatio >= 0.75 ? 0.35 : 0;
  const foodReserveBonus = getTotalFoodCount(state) > 0 ? 0.22 : 0;
  const shelterStaminaBonus = shelterComfort && !isMoving && !isWorking ? 0.34 : 0;
  const weatherFatiguePenalty = calculateWeatherFatiguePenalty(state.time.weather);
  const staminaRecoveryFactor = Math.max(
    0.06,
    0.1 + foodRecoveryFactor + warmthRatio * 0.2 + wellFedBonus + fullAndWarmBonus + foodReserveBonus + shelterStaminaBonus - weatherFatiguePenalty * 0.28,
  );
  const staminaRecoveryRate = isMoving ? 2.3 : 4.1;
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
  let ateFromInventory = 0;
  let ateFromStorage = 0;

  while (state.survival.hunger <= 95) {
    const source = consumeAvailableFood(state);

    if (!source) {
      break;
    }

    state.survival.hunger = clamp(state.survival.hunger + 18, 0, state.survival.maxHunger);
    state.survival.saturation = clamp(state.survival.saturation + 18, 0, state.survival.maxSaturation);
    ate += 1;

    if (source === "storage") {
      ateFromStorage += 1;
    } else {
      ateFromInventory += 1;
    }
  }

  if (ate > 0) {
    if (ateFromStorage > 0 && ateFromInventory === 0) {
      pushFeedback(state, `Ate from storage -${ateFromStorage} food`, "food");
    } else if (ateFromInventory > 0 && ateFromStorage === 0) {
      pushFeedback(state, ateFromInventory > 1 ? `Ate ${ateFromInventory} food` : "Ate food", "food");
    } else {
      pushFeedback(state, `Ate ${ate} food, storage -${ateFromStorage}`, "food");
    }
  }
}

function consumeAvailableFood(state: GameState): "inventory" | "storage" | null {
  if (removeFromInventory(state.inventory, "food", 1) > 0) {
    return "inventory";
  }

  if (isPlayerNearStockpile(state, state.player.position) && state.resources.food > 0) {
    state.resources.food -= 1;
    return "storage";
  }

  return null;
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
  const coatWeatherProtection = state.crafted.winterCoat ? 0.38 : 0;
  const coatTemperatureBonus = state.crafted.winterCoat ? WINTER_COAT_WARMTH_BONUS_F : 0;
  const weatherColdPenalty = calculateWeatherColdPenalty(state.time.weather) * Math.max(0, 1 - fireInfluence * 0.72 - coatWeatherProtection);
  const fireTemperatureBonus = fireInfluence * 72;
  const fireComfortBonus = fireInfluence * 28;
  const effectiveTemperature = state.time.temperatureF + daylightBonus + fireTemperatureBonus + coatTemperatureBonus - weatherColdPenalty;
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

function findNearestLitCampfire(
  state: GameState,
  position: { x: number; z: number },
  range: number,
): { position: { x: number; z: number }; distance: number } | null {
  let closest = null as { position: { x: number; z: number }; distance: number } | null;

  for (const structure of state.structures) {
    if (structure.kind !== "campfire" || !structure.lit) {
      continue;
    }

    const distance = Math.hypot(structure.position.x - position.x, structure.position.z - position.z);

    if (distance <= range && (!closest || distance < closest.distance)) {
      closest = {
        position: structure.position,
        distance,
      };
    }
  }

  return closest;
}

function getAnimalHuntRange(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_HUNT_RANGE;
  }

  if (animal.kind === "deer") {
    return DEER_HUNT_RANGE;
  }

  return WOLF_HUNT_RANGE;
}

function getAnimalTrackRange(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_TRACK_RANGE;
  }

  if (animal.kind === "deer") {
    return DEER_TRACK_RANGE;
  }

  return WOLF_TRACK_RANGE;
}

function getAnimalHuntProgressPerAction(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_HUNT_PROGRESS_PER_ACTION;
  }

  if (animal.kind === "deer") {
    return DEER_HUNT_PROGRESS_PER_ACTION;
  }

  return WOLF_HUNT_PROGRESS_PER_ACTION;
}

function getAnimalHuntCooldownSeconds(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_HUNT_COOLDOWN_SECONDS;
  }

  if (animal.kind === "deer") {
    return DEER_HUNT_COOLDOWN_SECONDS;
  }

  return WOLF_HUNT_COOLDOWN_SECONDS;
}

function calculateAnimalHealthRatio(animal: AnimalEntity): number {
  return clamp(1 - animal.huntProgress / animal.huntRequired, 0, 1);
}

function getAnimalHuntStaminaCost(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return 6;
  }

  if (animal.kind === "deer") {
    return 12;
  }

  return 15;
}

function getAnimalFoodYield(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_FOOD_YIELD;
  }

  if (animal.kind === "deer") {
    return DEER_FOOD_YIELD;
  }

  return WOLF_FOOD_YIELD;
}

function getAnimalHideYield(animal: AnimalEntity): number {
  if (animal.kind === "rabbit") {
    return RABBIT_HIDE_YIELD;
  }

  if (animal.kind === "deer") {
    return DEER_HIDE_YIELD;
  }

  return WOLF_HIDE_YIELD;
}

function labelAnimalKind(animal: AnimalEntity): string {
  return animal.kind === "wolf" ? "wolf" : animal.kind;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function isPlayerNearShelter(state: GameState, position: { x: number; z: number }): boolean {
  const wallEdges = new Set<string>();

  for (const structure of state.structures) {
    if (structure.kind === "wallSegment" && structure.barrierKind === "wall" && !structure.open) {
      wallEdges.add(wallEdgeKey(structure));
    }
  }

  if (wallEdges.size < 4) {
    return false;
  }

  const start = {
    x: Math.round(position.x),
    z: Math.round(position.z),
  };

  if (!isInWorldBounds(state, start)) {
    return false;
  }

  const seen = new Set<string>();
  const queue = [start];

  while (queue.length > 0) {
    const tile = queue.shift();

    if (!tile) {
      continue;
    }

    const key = tileKey(tile.x, tile.z);

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);

    if (tile.x <= 0 || tile.z <= 0 || tile.x >= state.world.width - 1 || tile.z >= state.world.depth - 1) {
      return false;
    }

    for (const neighbor of getOpenNeighborTiles(tile, wallEdges)) {
      queue.push(neighbor);
    }
  }

  return true;
}

function getOpenNeighborTiles(
  tile: { x: number; z: number },
  wallEdges: Set<string>,
): Array<{ x: number; z: number }> {
  const neighbors: Array<{ x: number; z: number }> = [];

  if (!wallEdges.has(wallEdgeKey({ tileX: tile.x, tileZ: tile.z, edge: "east" }))) {
    neighbors.push({ x: tile.x + 1, z: tile.z });
  }

  if (!wallEdges.has(wallEdgeKey({ tileX: tile.x, tileZ: tile.z, edge: "west" }))) {
    neighbors.push({ x: tile.x - 1, z: tile.z });
  }

  if (!wallEdges.has(wallEdgeKey({ tileX: tile.x, tileZ: tile.z, edge: "south" }))) {
    neighbors.push({ x: tile.x, z: tile.z + 1 });
  }

  if (!wallEdges.has(wallEdgeKey({ tileX: tile.x, tileZ: tile.z, edge: "north" }))) {
    neighbors.push({ x: tile.x, z: tile.z - 1 });
  }

  return neighbors;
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
  if (isWalkable(state, next) && !isWallBlockingMovement(state, current, next)) {
    return next;
  }

  const xOnly = {
    x: next.x,
    z: current.z,
  };

  if (isWalkable(state, xOnly) && !isWallBlockingMovement(state, current, xOnly)) {
    return xOnly;
  }

  const zOnly = {
    x: current.x,
    z: next.z,
  };

  if (isWalkable(state, zOnly) && !isWallBlockingMovement(state, current, zOnly)) {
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

function isWallBlockingMovement(
  state: GameState,
  current: { x: number; z: number },
  next: { x: number; z: number },
): boolean {
  const currentTile = {
    x: Math.round(current.x),
    z: Math.round(current.z),
  };
  const nextTile = {
    x: Math.round(next.x),
    z: Math.round(next.z),
  };

  if (currentTile.x === nextTile.x && currentTile.z === nextTile.z) {
    return false;
  }

  const wallEdges = new Set<string>();

  for (const structure of state.structures) {
    if (structure.kind === "wallSegment" && !structure.open) {
      wallEdges.add(wallEdgeKey(structure));
    }
  }

  if (nextTile.x > currentTile.x && wallEdges.has(wallEdgeKey({ tileX: currentTile.x, tileZ: currentTile.z, edge: "east" }))) {
    return true;
  }

  if (nextTile.x < currentTile.x && wallEdges.has(wallEdgeKey({ tileX: currentTile.x, tileZ: currentTile.z, edge: "west" }))) {
    return true;
  }

  if (nextTile.z > currentTile.z && wallEdges.has(wallEdgeKey({ tileX: currentTile.x, tileZ: currentTile.z, edge: "south" }))) {
    return true;
  }

  return nextTile.z < currentTile.z && wallEdges.has(wallEdgeKey({ tileX: currentTile.x, tileZ: currentTile.z, edge: "north" }));
}

function getStructureCollisionRadius(structure: Structure): number {
  if (structure.kind === "farmPlot") {
    return 0;
  }

  if (structure.kind === "wallSegment") {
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

  const wallEdges = isWallEdgeBuilding(selectedBuildingId)
    ? state.buildMode.ghostWallEdges.length > 0
      ? state.buildMode.ghostWallEdges
      : state.buildMode.ghostWallEdge
        ? [state.buildMode.ghostWallEdge]
        : []
    : [];
  const tiles = state.buildMode.ghostTiles.length > 0
    ? state.buildMode.ghostTiles
    : state.buildMode.ghostTile
      ? [state.buildMode.ghostTile]
      : [];

  if ((isWallEdgeBuilding(selectedBuildingId) ? wallEdges.length === 0 : tiles.length === 0) || !canPlace) {
    pushFeedback(state, "Cannot place there", "warning");
    return;
  }

  const definition = getBuildingDefinition(selectedBuildingId);
  const buildCount = isWallEdgeBuilding(selectedBuildingId) ? wallEdges.length : tiles.length;
  const tileCount = getBuildTileCostMultiplier(selectedBuildingId, buildCount);

  if (!canAffordCost(state, definition.cost, tileCount)) {
    pushFeedback(state, "Need resources", "warning");
    return;
  }

  consumeBuildingCost(state, definition.cost, tileCount);

  const structures = isWallEdgeBuilding(selectedBuildingId)
    ? wallEdges.map((edge) => createWallSegmentFromEdge(edge, selectedBuildingId))
    : selectedBuildingId === "farm-plot"
    ? tiles.map((tile) => createStructureFromBuilding(selectedBuildingId, tile))
    : [createStructureFromBuilding(selectedBuildingId, tiles[0])];

  for (const structure of structures) {
    state.structures.push(structure);

    if (structure.kind !== "wallSegment") {
      occupyStructureTile(state, structure);
    }
  }

  state.buildMode.selectedBuildingId = null;
  state.buildMode.ghostTile = null;
  state.buildMode.ghostTiles = [];
  state.buildMode.ghostWallEdge = null;
  state.buildMode.ghostWallEdges = [];
  state.buildMode.canPlace = false;
  pushFeedback(state, getBuildFeedbackLabel(selectedBuildingId, definition.name, structures.length), "wood");
}

function canPlaceSelectedBuilding(state: GameState, tiles: Array<{ x: number; z: number }>): boolean {
  if (!state.buildMode.selectedBuildingId) {
    return false;
  }

  const buildingId = state.buildMode.selectedBuildingId;

  if (isWallEdgeBuilding(buildingId)) {
    return canPlaceSelectedWallEdges(state, state.buildMode.ghostWallEdges);
  }

  const definition = getBuildingDefinition(buildingId);
  const selectedTiles = buildingId === "farm-plot"
    ? dedupeTiles(tiles)
    : tiles.slice(0, 1);

  return selectedTiles.length > 0
    && selectedTiles.every((tile) => isBuildableTile(state, tile))
    && canAffordCost(state, definition.cost, getBuildTileCostMultiplier(buildingId, selectedTiles.length));
}

function canPlaceSelectedWallEdges(state: GameState, edges: WallEdgePlacement[]): boolean {
  if (!isWallEdgeBuilding(state.buildMode.selectedBuildingId)) {
    return false;
  }

  if (!hasWorkbench(state)) {
    return false;
  }

  const selectedEdges = dedupeWallEdges(edges);
  const definition = getBuildingDefinition(state.buildMode.selectedBuildingId);

  return selectedEdges.length > 0
    && selectedEdges.every((edge) => isBuildableWallEdge(state, edge))
    && canAffordCost(state, definition.cost, selectedEdges.length);
}

function isBuildableTile(state: GameState, tile: { x: number; z: number }): boolean {
  const targetTile = state.world.tiles.find((candidate) => candidate.x === tile.x && candidate.z === tile.z);
  const playerTile = {
    x: Math.round(state.player.position.x),
    z: Math.round(state.player.position.z),
  };
  return Boolean(targetTile?.buildable && !targetTile.occupiedBy && (tile.x !== playerTile.x || tile.z !== playerTile.z));
}

function isBuildableWallEdge(state: GameState, edge: WallEdgePlacement): boolean {
  const targetTile = state.world.tiles.find((candidate) => candidate.x === edge.tileX && candidate.z === edge.tileZ);
  return Boolean(targetTile && targetTile.terrain !== "water" && !hasWallEdge(state, edge));
}

function hasWorkbench(state: GameState): boolean {
  return state.structures.some((structure) => structure.kind === "workbench");
}

function isInWorldBounds(state: GameState, tile: { x: number; z: number }): boolean {
  return tile.x >= 0 && tile.z >= 0 && tile.x < state.world.width && tile.z < state.world.depth;
}

function tileKey(x: number, z: number): string {
  return `${x}:${z}`;
}

function wallEdgeKey(edge: Pick<WallEdgePlacement, "tileX" | "tileZ" | "edge">): string {
  if (edge.edge === "east") {
    return `v:${edge.tileX + 1}:${edge.tileZ}`;
  }

  if (edge.edge === "west") {
    return `v:${edge.tileX}:${edge.tileZ}`;
  }

  if (edge.edge === "south") {
    return `h:${edge.tileX}:${edge.tileZ + 1}`;
  }

  return `h:${edge.tileX}:${edge.tileZ}`;
}

function hasWallEdge(state: GameState, edge: WallEdgePlacement): boolean {
  const key = wallEdgeKey(edge);
  return state.structures.some((structure) => structure.kind === "wallSegment" && wallEdgeKey(structure) === key);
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

  if (buildingId === "workbench") {
    return {
      id: suffix,
      kind: "workbench",
      position,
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

  if (isWallEdgeBuilding(buildingId)) {
    return createWallSegmentFromEdge({
      tileX: tile.x,
      tileZ: tile.z,
      edge: "north",
    }, buildingId);
  }

  throw new Error(`Unhandled building id: ${buildingId}`);
}

function createWallSegmentFromEdge(edge: WallEdgePlacement, buildingId: Extract<BuildingId, "fence" | "fence-gate" | "wall-segment" | "door">): Structure {
  const position = getWallEdgePosition(edge);
  const isGate = isGateBuilding(buildingId);
  const barrierKind = buildingId === "wall-segment" || buildingId === "door" ? "wall" : "fence";
  return {
    id: `${buildingId}-${wallEdgeKey(edge)}-${Date.now()}`,
    kind: "wallSegment",
    barrierKind,
    tileX: edge.tileX,
    tileZ: edge.tileZ,
    edge: edge.edge,
    isGate,
    open: false,
    position,
  };
}

function getWallEdgePosition(edge: WallEdgePlacement): { x: number; z: number } {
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

function getBuildTileCostMultiplier(buildingId: BuildingId, tileCount: number): number {
  return buildingId === "farm-plot" || isWallEdgeBuilding(buildingId) ? tileCount : 1;
}

function getBuildFeedbackLabel(buildingId: BuildingId, name: string, count: number): string {
  if (buildingId === "farm-plot") {
    return `Farm x${count} planted`;
  }

  if (buildingId === "wall-segment") {
    return count > 1 ? `Wall x${count} built` : "Wall built";
  }

  if (buildingId === "door") {
    return count > 1 ? `Door x${count} built` : "Door built";
  }

  if (buildingId === "fence") {
    return count > 1 ? `Fence x${count} built` : "Fence built";
  }

  if (buildingId === "fence-gate") {
    return count > 1 ? `Fence gate x${count} built` : "Fence gate built";
  }

  return `${name} built`;
}

function isWallEdgeBuilding(buildingId: BuildingId | WorkbenchRecipeId | null): buildingId is "fence" | "fence-gate" | "wall-segment" | "door" {
  return buildingId === "fence" || buildingId === "fence-gate" || buildingId === "wall-segment" || buildingId === "door";
}

function isGateBuilding(buildingId: BuildingId): boolean {
  return buildingId === "fence-gate" || buildingId === "door";
}

function countInventoryResource(state: GameState, item: InventoryItem): number {
  return state.inventory.slots.reduce((sum, slot) => (
    slot.item === item ? sum + slot.quantity : sum
  ), 0);
}

function countAvailableResource(state: GameState, item: InventoryItem): number {
  return countInventoryResource(state, item) + state.resources[item];
}

function consumeResource(state: GameState, item: InventoryItem, amount: number): void {
  let remaining = amount;
  const fromInventory = removeFromInventory(state.inventory, item, remaining);
  remaining -= fromInventory;
  state.resources[item] = Math.max(0, state.resources[item] - remaining);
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

function dedupeWallEdges(edges: WallEdgePlacement[]): WallEdgePlacement[] {
  const seen = new Set<string>();
  const deduped: WallEdgePlacement[] = [];

  for (const edge of edges) {
    const key = wallEdgeKey(edge);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(edge);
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
  const id = nextFeedbackId;
  state.feedbackMessages.push({
    id,
    label,
    tone,
    ageSeconds: 0,
    durationSeconds: 1.1,
  });
  state.activityLog.unshift({
    id,
    label,
    tone,
  });

  if (state.activityLog.length > MAX_ACTIVITY_LOG_ENTRIES) {
    state.activityLog.length = MAX_ACTIVITY_LOG_ENTRIES;
  }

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

function freeStructureTile(state: GameState, entityId: string): void {
  const tile = state.world.tiles.find((candidate) => candidate.occupiedBy === entityId);

  if (tile) {
    tile.occupiedBy = undefined;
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
