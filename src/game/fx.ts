// Kleine Partikel-Effekte (Explosionen, Mündungsrauch) im Cartoon-Stil.
// Pro Partikel-Sorte ein InstancedMesh mit festem Pool: kein new Mesh() pro Effekt, keine Allokationen pro Frame (CLAUDE.md).
// Leuchtende Sorten (Feuer, Funken, Ring) werden additiv gemischt; sie verblassen, indem ihre Farbe gegen Schwarz läuft.
// Rauch ist normal gemischt und verschwindet, indem er schrumpft.
import * as THREE from 'three';

type Kind = 'fire' | 'spark' | 'ring' | 'smoke';
type Ramp = THREE.Color[];

const ramp = (...hex: number[]): Ramp => hex.map((h) => new THREE.Color(h));
const RAMPS = {
  flash: ramp(0xffffff, 0xfff1c4, 0x000000),
  fire: ramp(0xfff6d0, 0xffd04a, 0xff8a24, 0xd8401c, 0x2a0a04, 0x000000),
  spark: ramp(0xfff3b0, 0xffb23c, 0xff6a1a, 0x000000),
  gold: ramp(0xffe7a0, 0xe2b04f, 0x6a4a14, 0x000000), // Druckwelle in Opus-Gold
  smoke: ramp(0x4a3c34, 0x5c5048, 0x7a6e66),
  muzzle: ramp(0xd8cfc4, 0xb8aea4, 0x9a908a),
  lavender: ramp(0xffffff, 0xe4dcff, 0xb8a7ff, 0x5a4a9a, 0x000000), // Fable
  loud: ramp(0xe8fbff, 0x9fe4ff, 0x4aa8d8, 0x1a3a5a, 0x000000), // Schallwellen der Rechenzentren
  dust: ramp(0xb8a48c, 0x9a8a78, 0x7a6e66),
};

interface Particle {
  alive: boolean;
  t: number; // 0..1 über die Lebenszeit
  life: number;
  delay: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  gravity: number;
  drag: number;
  s0: number; s1: number; // Größe am Anfang und am Ende (ease-out)
  shrink: boolean; // in den letzten 30 % auf 0 schrumpfen
  ramp: Ramp;
  spin: number;
}

const POOL: Record<Kind, number> = { fire: 256, spark: 384, ring: 128, smoke: 256 };

export class Effects {
  private readonly meshes = {} as Record<Kind, THREE.InstancedMesh>;
  private readonly pools = {} as Record<Kind, Particle[]>;
  private readonly next = { fire: 0, spark: 0, ring: 0, smoke: 0 } as Record<Kind, number>;
  private readonly tmp = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const glow = () => new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
    const geometry: Record<Kind, THREE.BufferGeometry> = {
      fire: new THREE.IcosahedronGeometry(1, 2),
      spark: new THREE.OctahedronGeometry(1, 0).scale(0.6, 0.6, 1.6),
      ring: new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2),
      smoke: new THREE.IcosahedronGeometry(1, 2),
    };
    const material: Record<Kind, THREE.Material> = {
      fire: glow(),
      spark: glow(),
      ring: Object.assign(glow(), { side: THREE.DoubleSide }),
      smoke: new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.9, depthWrite: false }),
    };
    for (const kind of Object.keys(POOL) as Kind[]) {
      const mesh = new THREE.InstancedMesh(geometry[kind], material[kind], POOL[kind]);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, this.color.set(0xffffff));
      mesh.renderOrder = kind === 'smoke' ? 1 : 2; // Glühen über dem Rauch
      scene.add(mesh);
      this.meshes[kind] = mesh;
      this.pools[kind] = Array.from({ length: POOL[kind] }, () => ({
        alive: false, t: 0, life: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        gravity: 0, drag: 0, s0: 0, s1: 0, shrink: false, ramp: RAMPS.fire, spin: 0,
      }));
    }
  }

  // Explosion am Boden bei (x, z); radius = Wirkungsradius in Tiles.
  explosion(x: number, z: number, radius = 1) {
    const r = radius;
    // Blitz: kurz, hell, groß
    this.spawn('fire', { x, y: 0.35, z, life: 0.14, s0: 0.25 * r, s1: 0.75 * r, ramp: RAMPS.flash });
    // Feuerbälle quellen auf und verglühen
    for (let i = 0; i < 7; i++) {
      const [dx, dy, dz] = randomDir();
      this.spawn('fire', {
        x: x + dx * 0.18 * r, y: 0.3 + Math.abs(dy) * 0.15 * r, z: z + dz * 0.18 * r,
        vx: dx * 1.6 * r, vy: 0.6 + Math.abs(dy) * 1.2, vz: dz * 1.6 * r, drag: 4,
        life: 0.45 + Math.random() * 0.2, delay: Math.random() * 0.06,
        s0: 0.12 * r, s1: (0.32 + Math.random() * 0.14) * r, ramp: RAMPS.fire,
      });
    }
    // Druckwelle über den Boden
    this.spawn('ring', { x, y: 0.04, z, life: 0.32, s0: 0.2 * r, s1: 1.15 * r, ramp: RAMPS.gold });
    // Funken fliegen weg und fallen
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = (2.5 + Math.random() * 2.5) * r;
      this.spawn('spark', {
        x, y: 0.35, z, vx: Math.cos(a) * speed, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * speed,
        gravity: -9, drag: 1.5, life: 0.35 + Math.random() * 0.3, s0: 0.05, s1: 0.035, ramp: RAMPS.spark,
      });
    }
    // Rauch steigt auf, sobald das Feuer abklingt
    for (let i = 0; i < 6; i++) {
      const [dx, , dz] = randomDir();
      this.spawn('smoke', {
        x: x + dx * 0.3 * r, y: 0.35, z: z + dz * 0.3 * r, vx: dx * 0.35, vy: 0.5 + Math.random() * 0.4, vz: dz * 0.35,
        drag: 1, life: 0.8 + Math.random() * 0.4, delay: 0.12 + Math.random() * 0.1,
        s0: 0.12 * r, s1: (0.28 + Math.random() * 0.1) * r, shrink: true, ramp: RAMPS.smoke,
      });
    }
  }

  // Funkeln beim Treffer eines Sternchens (Fable): kleiner Lichtblitz und ein paar Funken in Lavendel.
  sparkle(x: number, z: number) {
    this.spawn('fire', { x, y: 0.32, z, life: 0.16, s0: 0.06, s1: 0.2, ramp: RAMPS.lavender });
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      this.spawn('spark', {
        x, y: 0.32, z, vx: Math.cos(a) * 1.8, vy: 1 + Math.random() * 1.5, vz: Math.sin(a) * 1.8,
        gravity: -6, drag: 2, life: 0.25 + Math.random() * 0.15, s0: 0.035, s1: 0.02, ramp: RAMPS.lavender,
      });
    }
  }

  // Lautstärkewelle eines Rechenzentrums: zwei Ringe laufen bis radius über den Boden, ein dritter etwas höher
  // und kleiner (wirkt wie eine Schallglocke). Leuchtend, verblasst nach außen.
  soundWave(x: number, z: number, radius: number) {
    this.spawn('ring', { x, y: 0.03, z, life: 1.1, s0: 0.45, s1: radius, ramp: RAMPS.loud });
    this.spawn('ring', { x, y: 0.03, z, life: 1.1, delay: 0.12, s0: 0.45, s1: radius * 0.85, ramp: RAMPS.loud });
    this.spawn('ring', { x, y: 0.55, z, life: 0.8, s0: 0.3, s1: radius * 0.55, ramp: RAMPS.loud });
  }

  // Staubwolke am Boden, z. B. wenn ein Haus einem Rechenzentrum weichen muss.
  dust(x: number, z: number) {
    for (let i = 0; i < 8; i++) {
      const [dx, , dz] = randomDir();
      this.spawn('smoke', {
        x: x + dx * 0.15, y: 0.1, z: z + dz * 0.15, vx: dx * 1.2, vy: 0.3 + Math.random() * 0.4, vz: dz * 1.2, drag: 3,
        life: 0.7 + Math.random() * 0.3, s0: 0.08, s1: 0.2 + Math.random() * 0.08, shrink: true, ramp: RAMPS.dust,
      });
    }
  }

  // Abschuss: kleiner Blitz und zwei Rauchwölkchen an der Mündung, leicht in Schussrichtung (dx, dz).
  muzzle(x: number, y: number, z: number, dx: number, dz: number) {
    this.spawn('fire', { x, y, z, life: 0.1, s0: 0.08, s1: 0.2, ramp: RAMPS.flash });
    for (let i = 0; i < 3; i++) {
      this.spawn('smoke', {
        x, y, z, vx: dx * (0.6 + i * 0.3), vy: 0.5 + i * 0.15, vz: dz * (0.6 + i * 0.3), drag: 2.5,
        life: 0.5 + i * 0.1, delay: i * 0.03, s0: 0.05, s1: 0.13 + i * 0.03, shrink: true, ramp: RAMPS.muzzle,
      });
    }
  }

  update(dt: number) {
    const o = this.tmp;
    for (const kind of Object.keys(POOL) as Kind[]) {
      const mesh = this.meshes[kind];
      let n = 0;
      for (const p of this.pools[kind]) {
        if (!p.alive) continue;
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.t += dt / p.life;
        if (p.t >= 1) {
          p.alive = false;
          continue;
        }
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp; p.vz *= damp; p.vy = p.vy * damp + p.gravity * dt;
        p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt;
        const ease = 1 - (1 - p.t) ** 3;
        let size = p.s0 + (p.s1 - p.s0) * ease;
        if (p.shrink && p.t > 0.7) size *= (1 - p.t) / 0.3;
        o.position.set(p.x, p.y, p.z);
        if (kind === 'spark') {
          // Funken zeigen in Flugrichtung
          o.rotation.set(-Math.atan2(p.vy, Math.hypot(p.vx, p.vz)), Math.atan2(p.vx, p.vz), 0, 'YXZ');
        } else {
          o.rotation.set(0, p.spin + p.t, 0);
        }
        o.scale.setScalar(size);
        o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix);
        mesh.setColorAt(n++, sample(p.ramp, p.t, this.color));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private spawn(kind: Kind, init: Partial<Particle>) {
    const pool = this.pools[kind];
    const p = pool[this.next[kind]];
    this.next[kind] = (this.next[kind] + 1) % pool.length; // Ringpuffer: bei Überlauf wird das älteste überschrieben
    p.alive = true;
    p.t = 0;
    p.delay = init.delay ?? 0;
    p.life = init.life ?? 0.5;
    p.x = init.x ?? 0; p.y = init.y ?? 0; p.z = init.z ?? 0;
    p.vx = init.vx ?? 0; p.vy = init.vy ?? 0; p.vz = init.vz ?? 0;
    p.gravity = init.gravity ?? 0;
    p.drag = init.drag ?? 0;
    p.s0 = init.s0 ?? 0.1; p.s1 = init.s1 ?? p.s0;
    p.shrink = init.shrink ?? false;
    p.ramp = init.ramp ?? RAMPS.fire;
    p.spin = Math.random() * Math.PI * 2;
  }
}

// Zufällige Richtung auf der Einheitskugel (nur beim Erzeugen, nicht pro Frame).
function randomDir(): [number, number, number] {
  const a = Math.random() * Math.PI * 2;
  const y = Math.random() * 2 - 1;
  const k = Math.sqrt(1 - y * y);
  return [Math.cos(a) * k, y, Math.sin(a) * k];
}

// Farbe entlang der Stützpunkte bei t (0..1), Ergebnis in out.
function sample(stops: Ramp, t: number, out: THREE.Color) {
  const f = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(f);
  return out.copy(stops[i]).lerp(stops[i + 1] ?? stops[i], f - i);
}
