import * as THREE from "three";
import { mountApp } from "./app";
import { createDraft } from "./draft";
import { createPreview } from "./preview";
import { createTownView, type TownView } from "./render/townView";
import { STRINGS } from "./strings";
import "./style.css";

const root = document.getElementById("app");
const viewport = document.getElementById("viewport");
if (root && viewport) {
  const sizeOf = (): [number, number] => [
    viewport.clientWidth || window.innerWidth,
    viewport.clientHeight || window.innerHeight,
  ];

  const preview = createPreview(...sizeOf());
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(...sizeOf());
  viewport.appendChild(renderer.domElement);
  // The draft is a preview. Nothing is confirmed or saved yet.
  const draft = createDraft();
  // The town builds on the first visit. The title screen opens faster.
  let town: TownView | undefined;
  const app = mountApp(root, {
    turnBy: (steps) => preview.turnBy(steps),
    look: () => draft.look(),
    choose(category, id) {
      draft.choose(category, id);
      preview.setLook(draft.look());
      return draft.look();
    },
    enterTown() {
      town ??= createTownView(...sizeOf());
      town.setLook(draft.look());
      town.setOverhead(
        new URLSearchParams(window.location.search).get("view") === "overhead",
      );
      town.toSquare();
    },
  });
  const inTown = (): TownView | undefined =>
    app.current() === "town" ? town : undefined;
  const setSceneLabel = (): void => {
    const label = inTown() ? STRINGS.townSceneLabel : STRINGS.sceneLabel;
    viewport.setAttribute("aria-label", label);
  };
  setSceneLabel();

  // Arrow keys move the character in town. The page must not scroll.
  const onKey = (event: KeyboardEvent, down: boolean): void => {
    if (event.key.startsWith("Arrow") && inTown()) {
      event.preventDefault();
      town?.press(event.key, down);
    }
  };
  document.addEventListener("keydown", (event) => onKey(event, true));
  document.addEventListener("keyup", (event) => onKey(event, false));
  window.addEventListener("blur", () => town?.releaseKeys());
  viewport.addEventListener("pointerdown", (event) => {
    const rect = viewport.getBoundingClientRect();
    inTown()?.click(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -(((event.clientY - rect.top) / rect.height) * 2 - 1),
    );
  });

  window.addEventListener("resize", () => {
    preview.resize(...sizeOf());
    town?.resize(...sizeOf());
    renderer.setSize(...sizeOf());
  });

  // One animation loop drives the whole game.
  let lastTime = 0;
  const loop = (time: number): void => {
    const delta = Math.min((time - lastTime) / 1000, 0.1);
    lastTime = time;
    const active = inTown();
    setSceneLabel();
    if (active) {
      active.step(delta);
      renderer.render(active.scene, active.camera);
      viewport.dataset["pos"] =
        `${active.walker.x.toFixed(1)},${active.walker.z.toFixed(1)}`;
      viewport.dataset["heading"] = active.walker.heading.toFixed(2);
    } else {
      preview.step(delta);
      renderer.render(preview.scene, preview.camera);
    }
    viewport.dataset["yaw"] = String(preview.yawDegrees());
    window.requestAnimationFrame(loop);
  };
  window.requestAnimationFrame(loop);
}
