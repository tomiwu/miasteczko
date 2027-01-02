import * as THREE from "three";
import { createCharacter } from "../character";
import type { Emote, OtherCharacter } from "../logic/otherCharacter";
import type { Point } from "../logic/geometry";

// The fog hides a figure beyond this distance. The renderer skips it.
const DRAW_RANGE = 50;
const BUBBLE_HEIGHT = 2.7;
const BUBBLE_SIZE = 0.55;
const STEP_RATE = 9;
const SWING = 0.5;
const HOP = 0.06;
// The arm lifts above the shoulder. The wave moves it a little each side.
const WAVE_ARM = 2.6;
const WAVE_SWING = 0.35;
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
  readonly arms: readonly THREE.Object3D[];
  readonly bubbles: Readonly<Record<Emote, THREE.Object3D>>;
  // A start offset. Two townspeople do not step in time.
  readonly phase: number;
}

function buildFigure(entity: OtherCharacter, index: number): Figure {
  const root = new THREE.Group();
  const body = createCharacter(entity.look);
  const arms: THREE.Object3D[] = [];
  body.traverse((node) => {
    if (node.userData["side"] !== undefined) {
      arms.push(node);
    }
  });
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
  return { root, body, arms, bubbles, phase: index * 1.7 };
}

// Moves the arms. Walking swings them. A wave lifts the right one.
function poseArms(figure: Figure, entity: OtherCharacter, time: number): void {
  const swing = Math.sin(time * STEP_RATE + figure.phase);
  for (const arm of figure.arms) {
    const side = arm.userData["side"] as number;
    const raised = entity.animation === "wave" && side > 0;
    arm.rotation.x = entity.animation === "walk" ? swing * side * SWING : 0;
    arm.rotation.z = raised
      ? WAVE_ARM + Math.sin(time * WAVE_RATE) * WAVE_SWING
      : side * 0.42;
  }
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
  const figureOf = (entity: OtherCharacter): Figure => {
    let figure = figures.get(entity.id);
    if (!figure) {
      figure = buildFigure(entity, figures.size);
      figures.set(entity.id, figure);
      group.add(figure.root);
    }
    return figure;
  };
  return {
    group,
    update(entities, time, camera): void {
      for (const entity of entities) {
        const figure = figureOf(entity);
        figure.root.position.set(entity.x, heightAt(entity), entity.z);
        figure.root.visible =
          figure.root.position.distanceTo(camera.position) < DRAW_RANGE;
        figure.body.rotation.y = entity.heading;
        const hop =
          entity.animation === "walk"
            ? Math.abs(Math.sin(time * STEP_RATE + figure.phase)) * HOP
            : 0;
        figure.body.position.y = hop;
        poseArms(figure, entity, time);
        for (const [emote, bubble] of Object.entries(figure.bubbles)) {
          bubble.visible = emote === entity.emote;
          bubble.quaternion.copy(camera.quaternion);
        }
      }
    },
  };
}
