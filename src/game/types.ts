export type TileTerrain = "grass" | "forest" | "clearing" | "meadow" | "pine" | "water" | "shore";

export type Tile = {
  x: number;
  z: number;
  terrain: TileTerrain;
  buildable: boolean;
  occupiedBy?: string;
};

export type PlayerState = {
  id: "player";
  position: {
    x: number;
    z: number;
  };
  facingRadians: number;
  speed: number;
};

export type InventoryItem = "wood" | "food" | "stone" | "hide";

export type InventorySlot = {
  item: InventoryItem | null;
  quantity: number;
};

export type InventoryState = {
  slots: InventorySlot[];
  maxSlots: number;
  maxStackSize: number;
};

export type SurvivalStats = {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  maxHunger: number;
  saturation: number;
  maxSaturation: number;
  warmth: number;
  maxWarmth: number;
};

export type Season = "late-summer" | "autumn" | "winter" | "spring";

export type WeatherKind = "clear" | "rain" | "snow";

export type WeatherState = {
  kind: WeatherKind;
  intensity: number;
};

export type TimeState = {
  elapsedSeconds: number;
  day: number;
  seasonDay: number;
  season: Season;
  hour: number;
  temperatureF: number;
  daylight: number;
  weather: WeatherState;
};

export type TreeEntity = {
  id: string;
  tileX: number;
  tileZ: number;
  position: {
    x: number;
    z: number;
  };
  chopProgress: number;
  chopRequired: number;
  logYield: number;
  harvested: boolean;
};

export type BerryBushEntity = {
  id: string;
  tileX: number;
  tileZ: number;
  position: {
    x: number;
    z: number;
  };
  foodAmount: number;
  harvested: boolean;
};

export type StoneEntity = {
  id: string;
  tileX: number;
  tileZ: number;
  position: {
    x: number;
    z: number;
  };
  stoneAmount: number;
  mineProgress: number;
  mineRequired: number;
  harvested: boolean;
};

export type AnimalKind = "rabbit" | "deer" | "wolf";

export type AnimalEntity = {
  id: string;
  kind: AnimalKind;
  position: {
    x: number;
    z: number;
  };
  home: {
    x: number;
    z: number;
  };
  facingRadians: number;
  targetFacingRadians: number;
  wanderAngle: number;
  wanderSeconds: number;
  huntProgress: number;
  huntRequired: number;
  huntCooldownSeconds: number;
  attackCooldownSeconds: number;
  harvested: boolean;
};

export type StockpileStructure = {
  id: string;
  kind: "stockpile";
  position: {
    x: number;
    z: number;
  };
  capacity: number;
};

export type CampfireStructure = {
  id: string;
  kind: "campfire";
  position: {
    x: number;
    z: number;
  };
  lit: boolean;
  burnDebt: number;
};

export type WorkbenchStructure = {
  id: string;
  kind: "workbench";
  position: {
    x: number;
    z: number;
  };
};

export type WallEdge = "north" | "east" | "south" | "west";

export type WallEdgePlacement = {
  tileX: number;
  tileZ: number;
  edge: WallEdge;
};

export type WallSegmentStructure = {
  id: string;
  kind: "wallSegment";
  barrierKind: "fence" | "wall";
  tileX: number;
  tileZ: number;
  edge: WallEdge;
  isGate: boolean;
  open: boolean;
  position: {
    x: number;
    z: number;
  };
};

export type FarmPlotStructure = {
  id: string;
  kind: "farmPlot";
  tileX: number;
  tileZ: number;
  position: {
    x: number;
    z: number;
  };
  growthSeconds: number;
  growthRequiredSeconds: number;
  harvested: boolean;
};

export type RabbitTrapStructure = {
  id: string;
  kind: "rabbitTrap";
  position: {
    x: number;
    z: number;
  };
  catchSeconds: number;
  catchRequiredSeconds: number;
  sprung: boolean;
};

export type Structure = StockpileStructure | CampfireStructure | WorkbenchStructure | WallSegmentStructure | FarmPlotStructure | RabbitTrapStructure;

export type BuildingId = "storage-pile" | "campfire" | "workbench" | "fence" | "fence-gate" | "wall-segment" | "door" | "farm-plot" | "rabbit-trap";

export type BuildModeState = {
  selectedBuildingId: BuildingId | null;
  ghostTile: {
    x: number;
    z: number;
  } | null;
  ghostTiles: Array<{
    x: number;
    z: number;
  }>;
  ghostWallEdge: WallEdgePlacement | null;
  ghostWallEdges: WallEdgePlacement[];
  canPlace: boolean;
};

export type WorkbenchRecipeId = "winter-coat" | "fence" | "fence-gate" | "wall-segment" | "door";

export type ActiveInteraction = {
  id: string;
  kind: "tree" | "berryBush" | "stone" | "stockpile" | "campfire" | "workbench" | "wallSegment" | "farmPlot" | "animal" | "rabbitTrap";
  label: string;
  position: {
    x: number;
    z: number;
  };
  progressLabel?: string;
  progressRatio?: number;
  cooldownLabel?: string;
  cooldownRatio?: number;
} | null;

export type FeedbackMessage = {
  id: number;
  label: string;
  tone: "wood" | "food" | "stone" | "hide" | "warning";
  ageSeconds: number;
  durationSeconds: number;
};

export type ActivityLogEntry = {
  id: number;
  label: string;
  tone: FeedbackMessage["tone"];
};

export type WorldState = {
  tileSize: number;
  width: number;
  depth: number;
  tiles: Tile[];
  trees: TreeEntity[];
  berryBushes: BerryBushEntity[];
  stones: StoneEntity[];
  animals: AnimalEntity[];
};

export type GameState = {
  status: "alive" | "dead";
  time: TimeState;
  resources: {
    food: number;
    hide: number;
    stone: number;
    wood: number;
  };
  inventory: InventoryState;
  survival: SurvivalStats;
  player: PlayerState;
  structures: Structure[];
  buildMode: BuildModeState;
  activeWork: {
    kind: "tree" | "stone";
    targetId: string;
  } | null;
  world: WorldState;
  activeInteraction: ActiveInteraction;
  selectedAnimalId: string | null;
  activeBuffs: {
    fireWarmth: boolean;
    shelterComfort: boolean;
    winterCoat: boolean;
  };
  crafted: {
    winterCoat: boolean;
  };
  workbenchOpen: boolean;
  feedbackMessages: FeedbackMessage[];
  activityLog: ActivityLogEntry[];
};
