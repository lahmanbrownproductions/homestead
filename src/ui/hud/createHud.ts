import type { HomesteadGame } from "../../game/createGame";
import { canAffordBuildingFromState, tierOneBuildings } from "../../game/content/buildings";
import type { InventoryItem, InventorySlot, WorkbenchRecipeId } from "../../game/types";

export type Hud = {
  element: HTMLElement;
  toggleBackpack(): void;
  update(anchors?: {
    interaction: { x: number; y: number } | null;
    player: { x: number; y: number } | null;
    playerActionSide: "left" | "right";
  }): void;
};

export function createHud(game: HomesteadGame): Hud {
  const element = document.createElement("div");
  element.className = "hud";
  element.innerHTML = `
    <section class="hud__survival" aria-label="Homestead status and player survival">
      <div class="hud__chip" aria-label="Homestead status">
        <span class="hud__label">Homestead</span>
        <span class="hud__text" data-status></span>
        <span class="hud__subtext" data-weather></span>
      </div>
      <div class="hud__panel" aria-label="Player survival">
        ${createBarMarkup("health", "Health")}
        ${createBarMarkup("stamina", "Stamina")}
        ${createBarMarkup("hunger", "Hunger")}
        ${createBarMarkup("warmth", "Warmth", false)}
        <div class="hud__buffs" data-buffs></div>
      </div>
    </section>
    <section class="hud__topbar" aria-label="Season progress and stored supplies">
      <section class="hud__season" aria-label="Season progress toward winter">
        <span class="hud__season-art">
          <span class="hud__season-marker" data-season-marker></span>
        </span>
      </section>
      <section class="hud__resources" aria-label="Global resources" data-global-resources></section>
    </section>
    <section class="hud__minimap" aria-label="Mini map">
      <span class="hud__map-title">Territory</span>
      <canvas class="hud__minimap-canvas" data-minimap width="160" height="160"></canvas>
    </section>
    <section class="hud__drawer" data-backpack-drawer hidden>
      <div class="hud__drawer-panel">
        <div class="hud__drawer-header">
          <span>
            <span class="hud__label">Backpack</span>
            <span class="hud__subtext">5 slots / 5 per stack</span>
          </span>
          <span class="hud__key">F</span>
        </div>
        <div class="hud__slots" data-inventory-slots></div>
      </div>
      <div class="hud__drawer-panel">
        <div class="hud__drawer-header">
          <span>
            <span class="hud__label">Tier One Buildings</span>
            <span class="hud__subtext">Wood and stone structures</span>
          </span>
        </div>
        <div class="hud__buildings" data-buildings></div>
      </div>
    </section>
    <section class="hud__workbench" data-workbench-panel hidden>
      <div class="hud__drawer-panel">
        <div class="hud__drawer-header">
          <span>
            <span class="hud__label">Workbench</span>
            <span class="hud__subtext">Crafted gear and shelter parts</span>
          </span>
          <span class="hud__key">E</span>
        </div>
        <div class="hud__crafting" data-workbench-recipes></div>
      </div>
    </section>
    <section class="hud__action" data-action hidden>
      <span class="hud__key">E</span>
      <span>
        <span class="hud__action-label" data-action-label></span>
        <span class="hud__action-detail" data-action-detail></span>
        <span class="hud__attack-cooldown" data-attack-cooldown hidden>
          <span class="hud__attack-cooldown-label" data-attack-cooldown-label></span>
          <span class="hud__attack-cooldown-track">
            <span class="hud__attack-cooldown-fill" data-attack-cooldown-fill></span>
          </span>
        </span>
      </span>
    </section>
    <section class="hud__activity" data-activity hidden>
      <span class="hud__activity-label" data-activity-label></span>
      <span class="hud__action-progress">
        <span class="hud__action-progress-fill" data-activity-progress-fill></span>
      </span>
    </section>
    <section class="hud__feedback" data-feedback aria-live="polite"></section>
    <section class="hud__log" data-activity-log aria-label="Recent activity"></section>
    <button class="hud__music" type="button" data-music-toggle aria-pressed="false">Music On</button>
    <section class="hud__hint">WASD / arrows / Shift / scroll / E / F / X</section>
  `;

  const status = element.querySelector<HTMLElement>("[data-status]");
  const weather = element.querySelector<HTMLElement>("[data-weather]");
  const seasonMarker = element.querySelector<HTMLElement>("[data-season-marker]");
  const globalResources = element.querySelector<HTMLElement>("[data-global-resources]");
  const minimap = element.querySelector<HTMLCanvasElement>("[data-minimap]");
  const backpackDrawer = element.querySelector<HTMLElement>("[data-backpack-drawer]");
  const workbenchPanel = element.querySelector<HTMLElement>("[data-workbench-panel]");
  const workbenchRecipes = element.querySelector<HTMLElement>("[data-workbench-recipes]");
  const inventorySlots = element.querySelector<HTMLElement>("[data-inventory-slots]");
  const buildings = element.querySelector<HTMLElement>("[data-buildings]");
  const action = element.querySelector<HTMLElement>("[data-action]");
  const actionKey = element.querySelector<HTMLElement>(".hud__action .hud__key");
  const actionLabel = element.querySelector<HTMLElement>("[data-action-label]");
  const actionDetail = element.querySelector<HTMLElement>("[data-action-detail]");
  const attackCooldown = element.querySelector<HTMLElement>("[data-attack-cooldown]");
  const attackCooldownLabel = element.querySelector<HTMLElement>("[data-attack-cooldown-label]");
  const attackCooldownFill = element.querySelector<HTMLElement>("[data-attack-cooldown-fill]");
  const activity = element.querySelector<HTMLElement>("[data-activity]");
  const activityLabel = element.querySelector<HTMLElement>("[data-activity-label]");
  const activityProgressFill = element.querySelector<HTMLElement>("[data-activity-progress-fill]");
  const buffs = element.querySelector<HTMLElement>("[data-buffs]");
  const feedback = element.querySelector<HTMLElement>("[data-feedback]");
  const activityLog = element.querySelector<HTMLElement>("[data-activity-log]");

  if (
    !status ||
    !weather ||
    !seasonMarker ||
    !globalResources ||
    !minimap ||
    !backpackDrawer ||
    !workbenchPanel ||
    !workbenchRecipes ||
    !inventorySlots ||
    !buildings ||
    !action ||
    !actionKey ||
    !actionLabel ||
    !actionDetail ||
    !attackCooldown ||
    !attackCooldownLabel ||
    !attackCooldownFill ||
    !activity ||
    !activityLabel ||
    !activityProgressFill ||
    !buffs ||
    !feedback ||
    !activityLog
  ) {
    throw new Error("HUD status element failed to mount.");
  }

  let backpackOpen = false;

  buildings.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof HTMLElement
      ? event.target.closest<HTMLElement>("[data-building-id]")
      : null;

    if (!target) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    game.selectBuilding(target.dataset.buildingId as Parameters<typeof game.selectBuilding>[0]);
    backpackOpen = false;
    backpackDrawer.hidden = true;
    workbenchPanel.hidden = true;
  });

  workbenchRecipes.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof HTMLElement
      ? event.target.closest<HTMLButtonElement>("[data-workbench-recipe]")
      : null;

    if (!target) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    game.craftWorkbenchRecipe(target.dataset.workbenchRecipe as WorkbenchRecipeId);
  });

  const update = (anchors?: {
    interaction: { x: number; y: number } | null;
    player: { x: number; y: number } | null;
    playerActionSide: "left" | "right";
  }) => {
    const { survival, time } = game.state;
    status.textContent = `Day ${time.day} ${labelSeason(time.season)}`;
    weather.textContent = `${time.temperatureF}F / ${labelWeather(time.weather)} / ${renderSeasonTrack(seasonMarker, game)}`;
    renderGlobalResources(globalResources, game);
    renderInventorySlots(inventorySlots, game.state.inventory.slots);
    renderBuildings(buildings, game);
    renderWorkbenchRecipes(workbenchRecipes, game);
    workbenchPanel.hidden = !game.state.workbenchOpen;
    syncBar(element, "health", survival.health / survival.maxHealth, formatNumber(survival.health));
    syncBar(element, "stamina", survival.stamina / survival.maxStamina, formatNumber(survival.stamina));
    syncBar(element, "hunger", survival.hunger / survival.maxHunger, formatNumber(survival.hunger));
    syncBar(element, "warmth", survival.warmth / survival.maxWarmth, formatNumber(survival.warmth));
    renderBuffs(buffs, game);
    renderActivityLog(activityLog, game);
    renderMinimap(minimap, game);

    if (game.state.activeInteraction) {
      action.hidden = false;
      actionLabel.textContent = getActionLabel(game.state.activeInteraction);
      actionDetail.textContent = game.state.activeInteraction.progressLabel ?? "";
      syncAttackCooldown(action, actionKey, attackCooldown, attackCooldownLabel, attackCooldownFill, game.state.activeInteraction);
      syncActionAnchor(action, game.state.activeInteraction, anchors?.player ?? null, anchors?.playerActionSide ?? "right");
    } else {
      action.hidden = true;
      action.classList.remove("hud__action--cooldown");
      action.classList.remove("hud__action--player");
      action.classList.remove("hud__action--player-left", "hud__action--player-right");
      action.style.left = "";
      action.style.top = "";
      actionLabel.textContent = "";
      actionDetail.textContent = "";
      attackCooldown.hidden = true;
      attackCooldownFill.style.transform = "scaleX(0)";
    }

    syncActivityProgress(
      activity,
      activityLabel,
      activityProgressFill,
      game,
      anchors?.interaction ?? null,
    );

    feedback.replaceChildren(
      ...game.state.feedbackMessages.map((message) => {
        const item = document.createElement("span");
        item.className = `hud__feedback-item hud__feedback-item--${message.tone}`;
        item.textContent = message.label;
        item.style.setProperty(
          "--progress",
          String(message.ageSeconds / message.durationSeconds),
        );
        return item;
      }),
    );
  };

  update();

  return {
    element,
    toggleBackpack() {
      backpackOpen = !backpackOpen;
      backpackDrawer.hidden = !backpackOpen;
      if (backpackOpen) {
        game.closeWorkbench();
      }
    },
    update,
  };
}

function syncActionAnchor(
  action: HTMLElement,
  interaction: NonNullable<HomesteadGame["state"]["activeInteraction"]>,
  playerAnchor: { x: number; y: number } | null,
  side: "left" | "right",
): void {
  if (interaction.kind !== "animal" || !playerAnchor) {
    action.classList.remove("hud__action--player");
    action.classList.remove("hud__action--player-left", "hud__action--player-right");
    action.style.left = "";
    action.style.top = "";
    return;
  }

  action.classList.add("hud__action--player");
  action.classList.toggle("hud__action--player-left", side === "left");
  action.classList.toggle("hud__action--player-right", side === "right");
  action.style.left = `${Math.round(playerAnchor.x)}px`;
  action.style.top = `${Math.round(playerAnchor.y)}px`;
}

function syncActivityProgress(
  activity: HTMLElement,
  activityLabel: HTMLElement,
  activityProgressFill: HTMLElement,
  game: HomesteadGame,
  actionAnchor: { x: number; y: number } | null,
): void {
  const interaction = game.state.activeInteraction;
  const progressRatio = interaction?.progressRatio;

  if (!interaction || typeof progressRatio !== "number" || !actionAnchor || !shouldShowFloatingProgress(game)) {
    activity.hidden = true;
    activity.classList.remove("hud__activity--target");
    activityProgressFill.style.transform = "scaleX(0)";
    return;
  }

  activity.hidden = false;
  activity.classList.toggle("hud__activity--target", interaction.kind === "animal");
  activityLabel.textContent = getActivityLabel(interaction);
  activityProgressFill.style.transform = `scaleX(${Math.max(0, Math.min(1, progressRatio))})`;
  activity.style.left = `${Math.round(actionAnchor.x)}px`;
  activity.style.top = `${Math.round(actionAnchor.y)}px`;
}

function syncAttackCooldown(
  action: HTMLElement,
  actionKey: HTMLElement,
  attackCooldown: HTMLElement,
  attackCooldownLabel: HTMLElement,
  attackCooldownFill: HTMLElement,
  interaction: NonNullable<HomesteadGame["state"]["activeInteraction"]>,
): void {
  if (interaction.kind !== "animal" || typeof interaction.cooldownRatio !== "number") {
    action.classList.remove("hud__action--cooldown");
    actionKey.textContent = "E";
    attackCooldown.hidden = true;
    attackCooldownFill.style.transform = "scaleX(0)";
    return;
  }

  const cooldownRatio = Math.max(0, Math.min(1, interaction.cooldownRatio));
  const recovering = cooldownRatio < 1;
  action.classList.toggle("hud__action--cooldown", recovering);
  actionKey.textContent = "E";
  attackCooldown.hidden = false;
  attackCooldownLabel.textContent = recovering ? "Attack recovery" : "Attack ready";
  attackCooldownFill.style.transform = `scaleX(${cooldownRatio})`;
}

function shouldShowFloatingProgress(game: HomesteadGame): boolean {
  const interaction = game.state.activeInteraction;

  if (!interaction) {
    return false;
  }

  if (interaction.kind === "tree" || interaction.kind === "stone") {
    return game.state.activeWork?.targetId === interaction.id;
  }

  if (interaction.kind === "animal") {
    return game.state.selectedAnimalId === interaction.id
      || (interaction.progressRatio ?? 1) < 1
      || (interaction.cooldownRatio ?? 1) < 1;
  }

  return true;
}

function getActivityLabel(interaction: NonNullable<HomesteadGame["state"]["activeInteraction"]>): string {
  if (interaction.kind === "animal") {
    return `${interaction.label.replace("Hunt ", "")} health`;
  }

  return interaction.progressLabel ?? interaction.label;
}

function getActionLabel(interaction: NonNullable<HomesteadGame["state"]["activeInteraction"]>): string {
  if (interaction.kind === "animal") {
    return interaction.label.replace("Hunt ", "Attack ");
  }

  return interaction.label;
}

function labelWeather(weather: HomesteadGame["state"]["time"]["weather"]): string {
  if (weather.kind === "rain") {
    return weather.intensity > 0.66 ? "Heavy Rain" : "Rain";
  }

  if (weather.kind === "snow") {
    return weather.intensity > 0.66 ? "Heavy Snow" : "Snow";
  }

  return "Clear";
}

function renderSeasonTrack(marker: HTMLElement, game: HomesteadGame): string {
  const time = game.state.time;
  const dayProgress = time.hour / 24;
  const seasonProgress = time.seasonDay - 1 + dayProgress;
  const daysPerSeason = 5;
  const daysFromLateSummerToWinter = daysPerSeason * 2;
  let progressToWinter = 0;
  let daysUntilWinter = daysFromLateSummerToWinter;

  if (time.season === "late-summer") {
    progressToWinter = seasonProgress / daysFromLateSummerToWinter;
    daysUntilWinter = daysFromLateSummerToWinter - seasonProgress;
  } else if (time.season === "autumn") {
    progressToWinter = (daysPerSeason + seasonProgress) / daysFromLateSummerToWinter;
    daysUntilWinter = daysPerSeason - seasonProgress;
  } else if (time.season === "winter") {
    progressToWinter = 1;
    daysUntilWinter = 0;
  } else {
    progressToWinter = 0;
    daysUntilWinter = daysFromLateSummerToWinter;
  }

  const clampedProgress = Math.max(0, Math.min(1, progressToWinter));
  marker.style.left = `${36 + clampedProgress * 49}%`;

  if (time.season === "winter") {
    return "Winter has arrived";
  }

  if (time.season === "spring") {
    return "Winter is past";
  }

  return `Winter in ${Math.max(1, Math.ceil(daysUntilWinter))} days`;
}

function renderBuffs(root: HTMLElement, game: HomesteadGame): void {
  const activeBuffs = [
    game.state.activeBuffs.fireWarmth
      ? {
        label: "Fire Warmth",
        description: "Nearby lit fire raises warmth and reduces rain or snow chill.",
      }
      : null,
    game.state.activeBuffs.shelterComfort
      ? {
        label: "Shelter Comfort",
        description: "Standing inside connected shelter walls improves idle stamina recovery and healing.",
      }
      : null,
    game.state.activeBuffs.winterCoat
      ? {
        label: "Winter Coat",
        description: "Crafted hide coat raises effective warmth and reduces weather chill.",
      }
      : null,
  ].filter((buff): buff is { label: string; description: string } => buff !== null);

  root.replaceChildren(
    ...activeBuffs.map((buff) => {
      const item = document.createElement("span");
      item.className = "hud__buff";
      item.tabIndex = 0;
      item.textContent = buff.label;
      item.title = buff.description;
      item.dataset.tooltip = buff.description;
      item.setAttribute("aria-label", `${buff.label}: ${buff.description}`);
      return item;
    }),
  );
}

function renderActivityLog(root: HTMLElement, game: HomesteadGame): void {
  root.replaceChildren(
    ...game.state.activityLog.map((entry) => {
      const item = document.createElement("span");
      item.className = `hud__log-item hud__log-item--${entry.tone}`;
      item.textContent = entry.label;
      return item;
    }),
  );
}

function renderGlobalResources(root: HTMLElement, game: HomesteadGame): void {
  const totals = {
    food: game.state.resources.food + countInventoryItem(game, "food"),
    hide: game.state.resources.hide + countInventoryItem(game, "hide"),
    wood: game.state.resources.wood + countInventoryItem(game, "wood"),
    stone: game.state.resources.stone + countInventoryItem(game, "stone"),
  };

  root.replaceChildren(
    createResourceItem("Food", totals.food),
    createResourceItem("Wood", totals.wood),
    createResourceItem("Stone", totals.stone),
    createResourceItem("Hide", totals.hide),
  );
}

function createResourceItem(label: string, value: number): HTMLElement {
  const item = document.createElement("span");
  item.className = "hud__resource";
  const labelElement = document.createElement("span");
  labelElement.className = "hud__resource-label";
  labelElement.textContent = label;
  const valueElement = document.createElement("span");
  valueElement.className = "hud__resource-value";
  valueElement.textContent = String(value);
  item.replaceChildren(labelElement, valueElement);
  return item;
}

function countInventoryItem(game: HomesteadGame, item: InventoryItem): number {
  return game.state.inventory.slots.reduce((sum, slot) => {
    if (slot.item !== item) {
      return sum;
    }

    return sum + slot.quantity;
  }, 0);
}

function renderInventorySlots(root: HTMLElement, slots: InventorySlot[]): void {
  root.replaceChildren(
    ...slots.map((slot, index) => {
      const item = document.createElement("div");
      item.className = "hud__slot";

      if (slot.item) {
        item.innerHTML = `
          <span class="hud__slot-icon">${labelItemIcon(slot.item)}</span>
          <span class="hud__slot-name">${labelItem(slot.item)}</span>
          <span class="hud__slot-count">${slot.quantity}/5</span>
        `;
      } else {
        item.innerHTML = `
          <span class="hud__slot-icon">+</span>
          <span class="hud__slot-name">Empty</span>
          <span class="hud__slot-count">${index + 1}</span>
        `;
      }

      return item;
    }),
  );
}

function renderBuildings(root: HTMLElement, game: HomesteadGame): void {
  root.replaceChildren(
    ...tierOneBuildings.map((building) => {
      const item = document.createElement("button");
      const canBuild = canAffordBuildingFromState(game.state, building.cost);
      const selected = game.state.buildMode.selectedBuildingId === building.id;
      item.className = `hud__building${canBuild ? " hud__building--ready" : ""}${selected ? " hud__building--selected" : ""}`;
      item.dataset.buildingId = building.id;
      item.type = "button";
      item.disabled = !canBuild;
      item.innerHTML = `
        <span class="hud__building-name">${building.name}</span>
        <span class="hud__building-description">${building.description}</span>
        <span class="hud__building-cost">${formatCost(building.cost)}</span>
      `;
      return item;
    }),
  );
}

function renderWorkbenchRecipes(root: HTMLElement, game: HomesteadGame): void {
  const recipes: Array<{
    id: WorkbenchRecipeId;
    name: string;
    description: string;
    cost: Partial<Record<InventoryItem, number>>;
    complete?: boolean;
  }> = [
    {
      id: "winter-coat",
      name: "Winter Coat",
      description: "Permanent cold protection in snow and winter.",
      cost: {
        hide: 6,
      },
      complete: game.state.crafted.winterCoat,
    },
    {
      id: "fence",
      name: "Fence",
      description: "Start placing light edge fencing.",
      cost: {
        wood: 2,
      },
    },
    {
      id: "fence-gate",
      name: "Fence Gate",
      description: "Start placing an openable fence entry.",
      cost: {
        wood: 3,
      },
    },
    {
      id: "wall-segment",
      name: "Shelter Wall",
      description: "Start placing solid walls that create shelter comfort.",
      cost: {
        wood: 4,
        hide: 1,
      },
    },
    {
      id: "door",
      name: "Shelter Door",
      description: "Start placing an openable shelter wall entry.",
      cost: {
        wood: 4,
        hide: 1,
      },
    },
  ];

  root.replaceChildren(
    ...recipes.map((recipe) => {
      const item = document.createElement("button");
      const canCraft = !recipe.complete && canAffordWorkbenchRecipe(game, recipe.cost);
      item.className = `hud__building${canCraft ? " hud__building--ready" : ""}${recipe.complete ? " hud__building--complete" : ""}`;
      item.dataset.workbenchRecipe = recipe.id;
      item.type = "button";
      item.disabled = !canCraft;
      item.innerHTML = `
        <span class="hud__building-name">${recipe.name}</span>
        <span class="hud__building-description">${recipe.description}</span>
        <span class="hud__building-cost">${recipe.complete ? "Crafted" : formatCost(recipe.cost)}</span>
      `;
      return item;
    }),
  );
}

function canAffordWorkbenchRecipe(game: HomesteadGame, cost: Partial<Record<InventoryItem, number>>): boolean {
  return Object.entries(cost).every(([item, amount]) => {
    const resource = item as InventoryItem;
    return countInventoryItem(game, resource) + game.state.resources[resource] >= (amount ?? 0);
  });
}

function renderMinimap(canvas: HTMLCanvasElement, game: HomesteadGame): void {
  const context = canvas.getContext("2d");

  if (!context) {
    return;
  }

  const { width, height } = canvas;
  const world = game.state.world;
  const playerPosition = game.state.player.position;
  const viewRadius = 18;
  const mapScale = width / (viewRadius * 2.8);
  const toMap = (x: number, z: number) => {
    const dx = x - playerPosition.x;
    const dz = z - playerPosition.z;

    return {
      x: width / 2 + (dx - dz) * mapScale,
      y: height / 2 + (dx + dz) * mapScale,
    };
  };

  context.clearRect(0, 0, width, height);
  context.save();
  context.beginPath();
  context.arc(width / 2, height / 2, width / 2 - 2, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = "rgba(22, 28, 18, 0.9)";
  context.fillRect(0, 0, width, height);

  for (const tile of world.tiles) {
    if (Math.hypot(tile.x - playerPosition.x, tile.z - playerPosition.z) > viewRadius + 2) {
      continue;
    }

    context.fillStyle = getMinimapTerrainColor(tile.terrain);

    const cornerA = toMap(tile.x, tile.z);
    const cornerB = toMap(tile.x + 1, tile.z);
    const cornerC = toMap(tile.x + 1, tile.z + 1);
    const cornerD = toMap(tile.x, tile.z + 1);

    context.beginPath();
    context.moveTo(cornerA.x, cornerA.y);
    context.lineTo(cornerB.x, cornerB.y);
    context.lineTo(cornerC.x, cornerC.y);
    context.lineTo(cornerD.x, cornerD.y);
    context.closePath();
    context.fill();
  }

  drawMapDots(context, world.berryBushes.filter((bush) => !bush.harvested), toMap, "#c95d74");
  drawMapDots(context, world.stones.filter((stone) => !stone.harvested), toMap, "#c3c9bf");
  drawMapDots(context, world.trees.filter((tree) => !tree.harvested), toMap, "#8fb86b", 1.1);
  drawMapDots(context, world.animals.filter((animal) => !animal.harvested && animal.kind !== "wolf"), toMap, "#d8c39b", 1.35);
  drawMapDots(context, world.animals.filter((animal) => !animal.harvested && animal.kind === "wolf"), toMap, "#e06455", 1.75);

  const player = toMap(playerPosition.x, playerPosition.z);
  context.fillStyle = "#fff3b0";
  context.beginPath();
  context.arc(player.x, player.y, 3.2, 0, Math.PI * 2);
  context.fill();
  context.restore();

  context.strokeStyle = "rgba(245, 240, 223, 0.2)";
  context.lineWidth = 2;
  context.beginPath();
  context.arc(width / 2, height / 2, width / 2 - 2, 0, Math.PI * 2);
  context.stroke();
}

function getMinimapTerrainColor(terrain: HomesteadGame["state"]["world"]["tiles"][number]["terrain"]): string {
  if (terrain === "water") {
    return "rgba(58, 107, 120, 0.88)";
  }

  if (terrain === "shore") {
    return "rgba(137, 130, 77, 0.82)";
  }

  if (terrain === "clearing") {
    return "rgba(150, 163, 92, 0.84)";
  }

  if (terrain === "meadow") {
    return "rgba(103, 124, 59, 0.78)";
  }

  if (terrain === "pine") {
    return "rgba(34, 68, 43, 0.78)";
  }

  if (terrain === "grass") {
    return "rgba(75, 106, 55, 0.75)";
  }

  return "rgba(28, 63, 30, 0.72)";
}

function drawMapDots(
  context: CanvasRenderingContext2D,
  entities: Array<{ position: { x: number; z: number } }>,
  toMap: (x: number, z: number) => { x: number; y: number },
  color: string,
  radius = 1.6,
): void {
  context.fillStyle = color;

  for (const entity of entities) {
    const point = toMap(entity.position.x, entity.position.z);
    if (point.x < -4 || point.y < -4 || point.x > 164 || point.y > 164) {
      continue;
    }

    context.beginPath();
    context.arc(point.x, point.y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function createBarMarkup(id: string, label: string, showValue = true): string {
  return `
    <div class="hud__bar" data-bar="${id}">
      <span class="hud__bar-label">${label}</span>
      <span class="hud__bar-track"><span class="hud__bar-fill" data-bar-fill="${id}"></span></span>
      <span class="hud__bar-value" data-bar-value="${id}" ${showValue ? "" : "hidden"}></span>
    </div>
  `;
}

function syncBar(root: HTMLElement, id: string, ratio: number, label: string): void {
  const fill = root.querySelector<HTMLElement>(`[data-bar-fill="${id}"]`);
  const value = root.querySelector<HTMLElement>(`[data-bar-value="${id}"]`);

  if (!fill || !value) {
    return;
  }

  fill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio))})`;
  value.textContent = label;
}

function labelSeason(season: HomesteadGame["state"]["time"]["season"]): string {
  if (season === "late-summer") {
    return "Late Summer";
  }

  if (season === "autumn") {
    return "Early Fall";
  }

  return season[0].toUpperCase() + season.slice(1);
}

function formatNumber(value: number): string {
  return String(Math.round(value));
}

function labelItem(item: InventoryItem): string {
  if (item === "wood") {
    return "Wood";
  }

  if (item === "food") {
    return "Food";
  }

  if (item === "hide") {
    return "Hide";
  }

  return "Stone";
}

function labelItemIcon(item: InventoryItem): string {
  if (item === "wood") {
    return "W";
  }

  if (item === "food") {
    return "F";
  }

  if (item === "hide") {
    return "H";
  }

  return "S";
}

function formatCost(cost: Partial<Record<InventoryItem, number>>): string {
  return Object.entries(cost)
    .map(([item, amount]) => `${labelItem(item as InventoryItem)} ${amount}`)
    .join(" / ");
}
