import "./styles.css";
import { createGame } from "./game/createGame";
import { createHomesteadApp } from "./render/app/createHomesteadApp";
import { createHud } from "./ui/hud/createHud";

const root = document.querySelector<HTMLDivElement>("#app");

if (!root) {
  throw new Error("Homestead requires an #app root element.");
}

const game = createGame();
const hud = createHud(game);
const startScreen = createGameScreen({
  title: "Homestead",
  eyebrow: "Daybreak on the edge of the woods",
  body: "Gather food, build a fire, raise a shelter, and make it through the cold nights.",
  actionLabel: "Begin",
});
const gameOverScreen = createGameScreen({
  title: "You Collapsed",
  eyebrow: "The homestead falls quiet",
  body: "Cold, hunger, or exhaustion overtook you. Start again and get shelter and fire online sooner.",
  actionLabel: "Restart",
  hidden: true,
});
const app = createHomesteadApp({
  game,
  hud,
  onGameOver() {
    app.stop();
    gameOverScreen.hidden = false;
  },
});

startScreen.querySelector("button")?.addEventListener("click", () => {
  startScreen.hidden = true;
  app.start();
});

gameOverScreen.querySelector("button")?.addEventListener("click", () => {
  window.location.reload();
});

root.append(app.canvas, hud.element, startScreen, gameOverScreen);
app.renderStill();

function createGameScreen(options: {
  title: string;
  eyebrow: string;
  body: string;
  actionLabel: string;
  hidden?: boolean;
}): HTMLElement {
  const screen = document.createElement("section");
  screen.className = "game-screen";
  screen.hidden = Boolean(options.hidden);
  screen.innerHTML = `
    <div class="game-screen__content">
      <span class="game-screen__eyebrow">${options.eyebrow}</span>
      <h1>${options.title}</h1>
      <p>${options.body}</p>
      <button class="game-screen__button" type="button">${options.actionLabel}</button>
    </div>
  `;
  return screen;
}
