export type InputActions = {
  moveX: number;
  moveZ: number;
  actionPressed: boolean;
  demolishPressed: boolean;
  cancelPressed: boolean;
  inventoryTogglePressed: boolean;
  pointer: {
    x: number;
    y: number;
  };
  primaryPressed: boolean;
  primaryDown: boolean;
  primaryReleased: boolean;
  sprintHeld: boolean;
  zoomDelta: number;
};

const keys = new Set<string>();

export function createInputController(): {
  actions: InputActions;
  endFrame(): void;
  dispose(): void;
} {
  const actions: InputActions = {
    moveX: 0,
    moveZ: 0,
    actionPressed: false,
    demolishPressed: false,
    cancelPressed: false,
    inventoryTogglePressed: false,
    pointer: {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    },
    primaryPressed: false,
    primaryDown: false,
    primaryReleased: false,
    sprintHeld: false,
    zoomDelta: 0,
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.code === "KeyE" && !event.repeat) {
      actions.actionPressed = true;
      return;
    }

    if ((event.code === "KeyX" || event.code === "Delete") && !event.repeat) {
      actions.demolishPressed = true;
      return;
    }

    if (event.code === "KeyF" && !event.repeat) {
      actions.inventoryTogglePressed = true;
      return;
    }

    if (event.code === "Escape" && !event.repeat) {
      actions.cancelPressed = true;
      return;
    }

    keys.add(event.code);
    syncMovement(actions);
    syncSprint(actions);
  };

  const handleKeyUp = (event: KeyboardEvent) => {
    if (event.code === "KeyE" || event.code === "KeyF") {
      return;
    }

    keys.delete(event.code);
    syncMovement(actions);
    syncSprint(actions);
  };

  const handleWheel = (event: WheelEvent) => {
    event.preventDefault();
    actions.zoomDelta += Math.sign(event.deltaY);
  };

  const handlePointerMove = (event: PointerEvent) => {
    actions.pointer.x = event.clientX;
    actions.pointer.y = event.clientY;
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest(".hud")) {
      return;
    }

    if (event.button === 0) {
      actions.primaryPressed = true;
      actions.primaryDown = true;
    }

    if (event.button === 2) {
      actions.cancelPressed = true;
    }
  };

  const handlePointerUp = (event: PointerEvent) => {
    if (event.button === 0) {
      actions.primaryDown = false;
      actions.primaryReleased = true;
    }
  };

  const handleContextMenu = (event: MouseEvent) => {
    event.preventDefault();
  };

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("wheel", handleWheel, { passive: false });
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("contextmenu", handleContextMenu);

  return {
    actions,
    endFrame() {
      actions.actionPressed = false;
      actions.demolishPressed = false;
      actions.cancelPressed = false;
      actions.inventoryTogglePressed = false;
      actions.primaryPressed = false;
      actions.primaryReleased = false;
      actions.zoomDelta = 0;
    },
    dispose() {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("contextmenu", handleContextMenu);
      keys.clear();
    },
  };
}

function syncMovement(actions: InputActions): void {
  actions.moveX = axis("KeyD", "KeyA") + axis("ArrowRight", "ArrowLeft");
  actions.moveZ = axis("KeyS", "KeyW") + axis("ArrowDown", "ArrowUp");
}

function axis(positive: string, negative: string): number {
  return Number(keys.has(positive)) - Number(keys.has(negative));
}

function syncSprint(actions: InputActions): void {
  actions.sprintHeld = keys.has("ShiftLeft");
}
