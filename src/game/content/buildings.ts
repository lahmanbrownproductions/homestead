import type { BuildingId, GameState, InventoryItem, InventoryState } from "../types";

export type BuildingCost = Partial<Record<InventoryItem, number>>;

export type BuildingDefinition = {
  id: BuildingId;
  name: string;
  description: string;
  tier: 1;
  cost: BuildingCost;
};

export const buildingDefinitions: BuildingDefinition[] = [
  {
    id: "storage-pile",
    name: "Storage Pile",
    description: "Stores gathered supplies near camp.",
    tier: 1,
    cost: {
      wood: 8,
      stone: 2,
    },
  },
  {
    id: "campfire",
    name: "Campfire",
    description: "Provides warmth and light at night.",
    tier: 1,
    cost: {
      wood: 5,
      stone: 4,
    },
  },
  {
    id: "workbench",
    name: "Workbench",
    description: "Unlocks crafted gear, walls, and gates.",
    tier: 1,
    cost: {
      wood: 6,
      stone: 2,
    },
  },
  {
    id: "fence",
    name: "Fence",
    description: "A light edge barrier for corrals and camp boundaries.",
    tier: 1,
    cost: {
      wood: 2,
    },
  },
  {
    id: "fence-gate",
    name: "Fence Gate",
    description: "An openable fence edge for camp entry.",
    tier: 1,
    cost: {
      wood: 3,
    },
  },
  {
    id: "wall-segment",
    name: "Shelter Wall",
    description: "A solid edge wall that can enclose shelter comfort.",
    tier: 1,
    cost: {
      wood: 4,
      hide: 1,
    },
  },
  {
    id: "door",
    name: "Shelter Door",
    description: "An openable shelter wall entry.",
    tier: 1,
    cost: {
      wood: 4,
      hide: 1,
    },
  },
  {
    id: "farm-plot",
    name: "Farm Plot",
    description: "Drag to plant food plots before winter.",
    tier: 1,
    cost: {
      food: 1,
      wood: 2,
      stone: 1,
    },
  },
  {
    id: "rabbit-trap",
    name: "Rabbit Trap",
    description: "Passively catches rabbits for food and hides.",
    tier: 1,
    cost: {
      wood: 3,
      stone: 1,
    },
  },
];

export const tierOneBuildings = buildingDefinitions.filter(
  (building) => building.id !== "fence"
    && building.id !== "fence-gate"
    && building.id !== "wall-segment"
    && building.id !== "door",
);

export function countInventoryItem(inventory: InventoryState, item: InventoryItem): number {
  return inventory.slots.reduce((sum, slot) => {
    if (slot.item !== item) {
      return sum;
    }

    return sum + slot.quantity;
  }, 0);
}

export function canAffordBuilding(inventory: InventoryState, cost: BuildingCost): boolean {
  return Object.entries(cost).every(([item, amount]) => {
    return countInventoryItem(inventory, item as InventoryItem) >= amount;
  });
}

export function canAffordBuildingFromState(state: GameState, cost: BuildingCost): boolean {
  return Object.entries(cost).every(([item, amount]) => {
    const resource = item as InventoryItem;
    return countInventoryItem(state.inventory, resource) + state.resources[resource] >= amount;
  });
}

export function getBuildingDefinition(id: BuildingId): BuildingDefinition {
  const building = buildingDefinitions.find((candidate) => candidate.id === id);

  if (!building) {
    throw new Error(`Unknown building id: ${id}`);
  }

  return building;
}
