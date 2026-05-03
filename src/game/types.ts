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

export type AnimalKind = "rabbit" | "deer";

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

export type LeanToStructure = {
  id: string;
  kind: "leanTo";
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

export type Structure = StockpileStructure | CampfireStructure | LeanToStructure | FarmPlotStructure | RabbitTrapStructure;

export type BuildingId = "storage-pile" | "campfire" | "lean-to" | "farm-plot" | "rabbit-trap";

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
  canPlace: boolean;
};

export type ActiveInteraction = {
  id: string;
  kind: "tree" | "berryBush" | "stone" | "stockpile" | "campfire" | "leanTo" | "farmPlot" | "animal" | "rabbitTrap";
  label: string;
  position: {
    x: number;
    z: number;
  };
  progressLabel?: string;
  progressRatio?: number;
} | null;

export type FeedbackMessage = {
  id: number;
  label: string;
  tone: "wood" | "food" | "stone" | "hide" | "warning";
  ageSeconds: number;
  durationSeconds: number;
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
    shelterComfort: boolean;
  };
  feedbackMessages: FeedbackMessage[];
};
