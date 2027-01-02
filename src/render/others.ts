import * as THREE from "three";
import { createCharacter } from "../character";
import type { Emote, OtherCharacter } from "../logic/otherCharacter";
import { createGait, moveSpeed, stepGait, type Gait } from "../logic/gait";
import type { Point } from "../logic/geometry";
import { ARM_REST } from "../outfit";
import { mergeFigure } from "./mergeFigure";
import { applyGait } from "./pose";

// The fog hides a figure beyond this distance. The renderer skips it.
const DRAW_RANGE = 50;
const BUBBLE_HEIGHT = 2.7;
const BUBBLE_SIZE = 0.55;
// The arm lifts to the side. A higher arm puts the hand inside the hair.
const WAVE_ARM = 1.95;
const WAVE_SWING = 0.3;
const WAVE_RATE = 10;

function heartShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5);
  shape.bezierCurveTo(-0.9, 0.1, -0.5, 0.7, 0, 0.3);
  shape.bezierCurveTo(0.5, 0.7, 0.9, 0.1, 0, -0.5);
  return shape;
}

function starShape(): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.6 : 0.26;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  return shape;
}

const EMOTE_LOOKS: Readonly<
  Record<Emote, { shape: () => THREE.Shape; color: number }>
> = {
  heart: { shape: heartShape, color: 0xff6f9c },
  star: { shape: starShape, color: 0xffcf33 },
};

// A white round bubble with one colored emoji shape. It has no text.
function buildBubble(emote: Emote): THREE.Group {
  const look = EMOTE_LOOKS[emote];
  const bubble = new THREE.Group();
  bubble.name = "bubble";
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }),
  );
  const icon = new THREE.Mesh(
    new THREE.ShapeGeometry(look.shape()),
    new THREE.MeshBasicMaterial({ color: look.color, fog: false }),
  );
  icon.position.z = 0.01;
  bubble.add(disc, icon);
  bubble.scale.setScalar(BUBBLE_SIZE * 2);
  return bubble;
}

interface Figure {
  readonly root: THREE.Group;
  readonly body: THREE.Group;
  readonly bubbles: Readonly<Record<Emote, THREE.Object3D>>;
  readonly gait: Gait;
  // The place and the game time of the last update. They give the speed.
  last: Point & { time: number };
}

function buildFigure(
  entity: OtherCharacter,
  index: number,
  time: number,
): Figure {
  const root = new THREE.Group();
  const body = createCharacter(entity.look);
  mergeFigure(body);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x674768,
      transparent: true,
      opacity: 0.23,
    }),
  );
  shadow.position.y = 0.09;
  const bubbles = {
    heart: buildBubble("heart"),
    star: buildBubble("star"),
  };
  for (const bubble of Object.values(bubbles)) {
    bubble.position.y = BUBBLE_HEIGHT;
    bubble.visible = false;
  }
  root.add(body, shadow, ...Object.values(bubbles));
  // A start offset. Two townspeople do not breathe in time.
  const gait = createGait(index * 1.7);
  return {
    root,
    body,
    bubbles,
    gait,
    last: { x: entity.x, z: entity.z, time },
  };
}

// Walks like the player. The distance since the last update gives the speed.
function walk(figure: Figure, entity: OtherCharacter, time: number): void {
  const { gait, last } = figure;
  const dt = time - last.time;
  const speed =
    entity.animation === "walk"
      ? moveSpeed(last, entity, entity.heading, dt)
      : 0;
  stepGait(gait, dt, speed);
  figure.last = { x: entity.x, z: entity.z, time };
  applyGait(figure.body, gait);
}

// A wave lifts the right arm. Without a wave, the arm hangs again.
function wave(figure: Figure, entity: OtherCharacter, time: number): void {
  const arm = figure.body
    .getObjectByName("outfit")!
    .children.find((c) => c.userData["side"] === 1)!;
  arm.rotation.z =
    entity.animation === "wave"
      ? WAVE_ARM + Math.sin(time * WAVE_RATE) * WAVE_SWING
      : ARM_REST;
}

export interface Others {
  readonly group: THREE.Group;
  // Puts every entity in its place. The bubbles face the camera.
  update(
    entities: readonly OtherCharacter[],
    time: number,
    camera: THREE.Camera,
  ): void;
}

// Draws characters that are not the player. Each one comes from an entity.
export function createOthers(heightAt: (p: Point) => number): Others {
  const group = new THREE.Group();
  const figures = new Map<string, Figure>();
  const figureOf = (entity: OtherCharacter, time: number): Figure => {
    let figure = figures.get(entity.id);
    if (!figure) {
      figure = buildFigure(entity, figures.size, time);
      figures.set(entity.id, figure);
      group.add(figure.root);
    }
    return figure;
  };
  return {
    group,
    update(entities, time, camera): void {
      for (const entity of entities) {
        const figure = figureOf(entity, time);
        figure.root.position.set(entity.x, heightAt(entity), entity.z);
        figure.root.visible =
          figure.root.position.distanceTo(camera.position) < DRAW_RANGE;
        figure.body.rotation.y = entity.heading;
        walk(figure, entity, time);
        wave(figure, entity, time);
        for (const [emote, bubble] of Object.entries(figure.bubbles)) {
          bubble.visible = emote === entity.emote;
          bubble.quaternion.copy(camera.quaternion);
        }
      }
    },
  };
}
