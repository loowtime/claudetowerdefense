import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/**
 * 3D-Hintergrund fürs Hauptmenü: kleines Diorama aus Primitiven.
 * Läuft nur, solange keine Partie läuft (siehe src/main.ts).
 * Gleichzeitig die Stil-Referenz fürs Spiel (siehe CLAUDE.md).
 */

export const MODEL_COLORS = {
  opus: 0xe2b04f,
  sonnet: 0xd97757,
  haiku: 0x8fb8a3,
  fable: 0xb8a7ff,
} as const;

const SKY = 0x241b17;
const BALLOON_COUNT = 28;
const SHOT_POOL = 24;
const RANGE = 10;
const SHOT_TIME = 0.45;
const COLUMN_TOP = 2.8;
const CLAWD_SCALE = 2.6;

export interface Diorama {
  scene: THREE.Scene;
  update(dt: number): void;
  /** Ersetzt die Platzhalter-Sternchen durch das echte Turm-Modell (Clawd aus dem Asset-Plan). */
  setTowerModel(model: { scene: THREE.Group; animations: THREE.AnimationClip[] }): void;
  dispose(): void;
}

function makeSparkle(color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const ray = new THREE.CapsuleGeometry(0.11, 1.5, 2, 6);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(ray, mat);
    m.rotation.z = (i * Math.PI) / 4;
    g.add(m);
  }
  return g;
}

function makeTower(color: number): { group: THREE.Group; spark: THREE.Group } {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a3c34, roughness: 0.9, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.6, 7), stone);
  base.position.y = 0.3;
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.55, 2.2, 7),
    new THREE.MeshStandardMaterial({ color: 0xf3ece2, roughness: 0.7, flatShading: true }),
  );
  column.position.y = 1.7;
  const spark = makeSparkle(color);
  spark.position.y = 3.6;
  group.add(base, column, spark);
  return { group, spark };
}

export function createDiorama(): Diorama {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 24, 62);

  scene.add(new THREE.HemisphereLight(0xffd9b8, 0x2a1f1a, 1.1));
  const sun = new THREE.DirectionalLight(0xffb98a, 2.2);
  sun.position.set(-14, 18, 10);
  scene.add(sun);

  // Weg der Gegner (reicht über den Kartenrand hinaus, damit er nicht im Nichts endet)
  const curve = new THREE.CatmullRomCurve3(
    [
      [-40, 0, -4], [-22, 0, -6], [-12, 0, -9], [-5, 0, -2], [-8, 0, 5],
      [0, 0, 9], [7, 0, 3], [4, 0, -6], [12, 0, -8], [22, 0, -2], [40, 0, 2],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const pathSamples = curve.getSpacedPoints(400);

  // Gelände: Hügel, aber entlang des Wegs eingeebnet, damit der Weg sichtbar oben liegt
  const heightAt = (x: number, z: number) => {
    let d = Infinity;
    for (const s of pathSamples) d = Math.min(d, (s.x - x) ** 2 + (s.z - z) ** 2);
    const hills = 1.2 + Math.sin(x * 0.21) * Math.cos(z * 0.17) * 1.2 + Math.sin(x * 0.07 + z * 0.11) * 1.4;
    const blend = THREE.MathUtils.smoothstep(Math.sqrt(d), 2, 6); // 0 am Weg, 1 ab 6 Einheiten Abstand
    return -0.25 + Math.max(0, hills) * blend;
  };
  const ground = new THREE.PlaneGeometry(90, 90, 60, 60);
  ground.rotateX(-Math.PI / 2);
  const pos = ground.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  ground.computeVertexNormals();
  scene.add(
    new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ color: 0x6b5446, roughness: 1, flatShading: true })),
  );
  const pathGeo = new THREE.TubeGeometry(curve, 160, 1.1, 6, false);
  pathGeo.scale(1, 0.12, 1);
  scene.add(new THREE.Mesh(pathGeo, new THREE.MeshStandardMaterial({ color: 0xe9dcc8, roughness: 0.95 })));

  // Vier Tower, je ein Modell (Platzhalter bis die Clawd-Modelle aus dem Asset-Plan da sind)
  const sparks: THREE.Group[] = [];
  const placements: [keyof typeof MODEL_COLORS, number, number][] = [
    ['opus', -2, 3.5],
    ['sonnet', 2.5, -3],
    ['haiku', -11, -3],
    ['fable', 9, 7],
  ];
  const towers: {
    id: keyof typeof MODEL_COLORS; group: THREE.Group; spark: THREE.Group; muzzle: THREE.Vector3;
    color: THREE.Color; cooldown: number; rate: number;
    clawd?: THREE.Object3D; mixer?: THREE.AnimationMixer; attack?: THREE.AnimationAction;
  }[] = [];
  placements.forEach(([model, x, z], i) => {
    const t = makeTower(MODEL_COLORS[model]);
    t.group.position.set(x, heightAt(x, z) - 0.15, z);
    scene.add(t.group);
    sparks.push(t.spark);
    towers.push({
      id: model,
      group: t.group,
      spark: t.spark,
      muzzle: new THREE.Vector3(x, t.group.position.y + 3.6, z),
      color: new THREE.Color(MODEL_COLORS[model]),
      cooldown: i * 0.35,
      rate: model === 'fable' ? 0.35 : 0.8 + i * 0.25,
    });
  });

  // Gegner: Ballons mit RAM-Riegel dahinter, je ein InstancedMesh (2 Draw-Calls für alle)
  const balloons = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.5, 10, 8).scale(1, 1.15, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.35, flatShading: true }),
    BALLOON_COUNT,
  );
  const tierColors = [0xe06c5a, 0x5b8def, 0x6cc48a].map((c) => new THREE.Color(c));
  for (let i = 0; i < BALLOON_COUNT; i++) balloons.setColorAt(i, tierColors[i % tierColors.length]);
  const ramSticks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.7, 0.05).translate(0, -0.2, -0.55),
    new THREE.MeshStandardMaterial({ color: 0x2f7a46, roughness: 0.5, emissive: 0x0d2414 }),
    BALLOON_COUNT,
  );
  scene.add(balloons, ramSticks);
  const balloonPos = Array.from({ length: BALLOON_COUNT }, () => new THREE.Vector3());
  const balloonHit = new Float32Array(BALLOON_COUNT);

  // Geschosse: Sternchen-Shuriken in Tower-Farbe, Objekt-Pool
  const stars = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.32, 0).scale(1, 0.25, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0x332211 }),
    SHOT_POOL,
  );
  scene.add(stars);
  // Instanzen bewegen sich weit weg von der Basis-Geometrie, daher kein Frustum-Culling
  balloons.frustumCulled = ramSticks.frustumCulled = stars.frustumCulled = false;
  const shots = Array.from({ length: SHOT_POOL }, () => ({
    active: false, t: 0, target: 0, from: new THREE.Vector3(), spin: 0,
  }));
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < SHOT_POOL; i++) {
    stars.setMatrixAt(i, hidden);
    stars.setColorAt(i, towers[0].color);
  }

  const tmp = new THREE.Object3D();
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  let time = 0;

  return {
    scene,
    update(dt) {
      time += dt;

      for (let i = 0; i < BALLOON_COUNT; i++) {
        const u = (time * 0.016 + i / BALLOON_COUNT) % 1;
        curve.getPointAt(u, p);
        curve.getTangentAt(u, tangent);
        balloonPos[i].set(p.x, 1.1 + Math.sin(time * 2 + i) * 0.18, p.z);
        balloonHit[i] = Math.max(0, balloonHit[i] - dt * 4);
        tmp.position.copy(balloonPos[i]);
        tmp.rotation.set(Math.sin(time * 1.7 + i) * 0.12, Math.atan2(tangent.x, tangent.z), Math.sin(time * 1.3 + i) * 0.12);
        tmp.scale.setScalar(1 + balloonHit[i] * 0.35);
        tmp.updateMatrix();
        balloons.setMatrixAt(i, tmp.matrix);
        ramSticks.setMatrixAt(i, tmp.matrix);
      }
      balloons.instanceMatrix.needsUpdate = true;
      ramSticks.instanceMatrix.needsUpdate = true;
      sparks.forEach((s, i) => (s.rotation.y = time * (0.6 + i * 0.15)));
      for (const tw of towers) tw.mixer?.update(dt);

      // Tower feuern auf den nächsten Ballon in Reichweite
      for (const tw of towers) {
        tw.cooldown -= dt;
        if (tw.cooldown > 0) continue;
        let best = -1;
        let bestD = RANGE * RANGE;
        for (let i = 0; i < BALLOON_COUNT; i++) {
          const d = balloonPos[i].distanceToSquared(tw.muzzle);
          if (d < bestD) (bestD = d), (best = i);
        }
        const slot = shots.findIndex((s) => !s.active);
        if (best < 0 || slot < 0) continue;
        tw.cooldown = tw.rate;
        const s = shots[slot];
        Object.assign(s, { active: true, t: 0, target: best, spin: Math.random() * Math.PI });
        s.from.copy(tw.muzzle);
        if (tw.clawd) {
          const target = balloonPos[best];
          tw.clawd.rotation.y = Math.atan2(target.x - tw.group.position.x, target.z - tw.group.position.z);
          tw.attack?.reset().play();
        }
        stars.setColorAt(slot, tw.color);
        stars.instanceColor!.needsUpdate = true;
      }

      shots.forEach((s, i) => {
        if (!s.active) return;
        s.t += dt / SHOT_TIME;
        if (s.t >= 1) {
          s.active = false;
          balloonHit[s.target] = 1;
          stars.setMatrixAt(i, hidden);
          return;
        }
        tmp.position.lerpVectors(s.from, balloonPos[s.target], s.t);
        tmp.position.y += Math.sin(s.t * Math.PI) * 1.2; // kleiner Bogen
        tmp.rotation.set(0.3, s.spin + s.t * 14, 0);
        tmp.scale.setScalar(1);
        tmp.updateMatrix();
        stars.setMatrixAt(i, tmp.matrix);
      });
      stars.instanceMatrix.needsUpdate = true;
    },
    setTowerModel(model) {
      const idle = THREE.AnimationClip.findByName(model.animations, 'idle');
      const attack = THREE.AnimationClip.findByName(model.animations, 'attack');
      for (const tw of towers) {
        if (tw.clawd) continue;
        const clawd = cloneSkinned(model.scene);
        // Wie in der Engine: nur das Accessoire dieses Turms zeigen
        clawd.traverse((o) => { if (o.name.startsWith('acc_')) o.visible = o.name === `acc_${tw.id}`; });
        clawd.scale.setScalar(CLAWD_SCALE);
        clawd.position.y = COLUMN_TOP;
        tw.group.add(clawd);
        tw.spark.visible = false;
        tw.muzzle.y = tw.group.position.y + COLUMN_TOP + 0.3 * CLAWD_SCALE;
        tw.clawd = clawd;
        tw.mixer = new THREE.AnimationMixer(clawd);
        if (idle) tw.mixer.clipAction(idle).play();
        if (attack) {
          tw.attack = tw.mixer.clipAction(attack).setLoop(THREE.LoopOnce, 1);
          tw.attack.clampWhenFinished = false;
        }
      }
    },
    dispose() {
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
    },
  };
}
