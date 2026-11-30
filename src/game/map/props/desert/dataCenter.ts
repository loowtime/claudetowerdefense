// Bestehende Server-Halle in der Wüste (2×1): Glasdach mit Rack-Reihen voller blinkender LEDs,
// LED-Band an der Front, Kühlung mit drehenden Lüftern, Antenne mit Warnlicht.
import * as THREE from 'three';
import { box, mat, PALETTE, type PropBuilder } from '../common';
import { BarBuilder, LED_COLORS, LedBank, rng } from './util';

const FAN_GEO = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 7);
const BLADE_GEO = new THREE.BoxGeometry(0.13, 0.012, 0.025);

export const dataCenter: PropBuilder = (ctx) => {
  const g = new THREE.Group();
  const rand = rng(ctx.c * 31 + ctx.r * 17 + 5);
  const W = ctx.w * 0.88; // Hallenlänge (x)
  const D = ctx.h * 0.66; // Hallentiefe (z)
  const H = 0.36;
  const wall = mat(0xbdb3a6);
  const trim = mat(PALETTE.stone);
  const glass = mat(0x1a1f25, { roughness: 0.25, metalness: 0.4 });
  const concrete = mat(0x8f857a);

  // Sockel und Halle.
  g.add(box(W + 0.12, 0.04, D + 0.2, concrete, 0, -0.03, 0.02));
  g.add(box(W, H, D, wall, 0, 0, -0.02));
  g.add(box(W + 0.03, 0.035, D + 0.03, trim, 0, H, -0.02)); // Dachkante
  g.add(box(W + 0.02, 0.025, 0.02, mat(PALETTE.opus, { metalness: 0.3, roughness: 0.5 }), 0, H - 0.07, D / 2 - 0.01)); // Gold-Streifen

  // Front (zur Kamera): dunkles Fensterband mit Racks dahinter, Tor, Tür.
  const fz = D / 2 - 0.02;
  g.add(box(W * 0.62, 0.13, 0.02, glass, -W * 0.12, 0.1, fz + 0.005));
  g.add(box(0.2, 0.2, 0.02, mat(0x6f6760), W * 0.33, 0, fz + 0.005)); // Rolltor
  g.add(box(0.07, 0.14, 0.02, trim, W * 0.42, 0, fz + 0.005)); // Tür

  const leds = new LedBank();
  const palette = [LED_COLORS.green, LED_COLORS.green, LED_COLORS.green, LED_COLORS.blue, LED_COLORS.blue, LED_COLORS.amber];
  const pick = () => palette[Math.floor(rand() * palette.length)];
  // LED-Band in der Front: zwei Reihen.
  const bandW = W * 0.62;
  const nFront = 18;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < nFront; i++) {
      const x = -W * 0.12 - bandW / 2 + (i + 0.5) * (bandW / nFront);
      leds.add(x, 0.135 + row * 0.055, fz + 0.02, pick(), 2 + rand() * 7);
    }
  }

  // Glasdach: drei Oberlicht-Streifen, darunter Rack-Reihen mit LEDs (gut sichtbar von oben).
  const roofY = H + 0.035;
  const skyW = W * 0.6;
  const skyX = -W * 0.17;
  const racks = new BarBuilder();
  for (let s = 0; s < 3; s++) {
    const z = -0.02 - D / 2 + (s + 0.5) * (D / 3);
    g.add(box(skyW, 0.012, D / 3 - 0.07, glass, skyX, roofY, z));
    const n = 12;
    for (let i = 0; i < n; i++) {
      const x = skyX - skyW / 2 + (i + 0.5) * (skyW / n);
      racks.box(x, roofY + 0.016, z, skyW / n - 0.018, 0.008, D / 3 - 0.13);
      leds.add(x, roofY + 0.024, z - 0.035, pick(), 1.5 + rand() * 8);
      leds.add(x, roofY + 0.024, z + 0.035, pick(), 1.5 + rand() * 8);
    }
  }
  g.add(racks.build(mat(0x2b3036)));
  g.add(leds.build(0.03, 0.012, 0.03));

  // Kühlung auf dem Dach: zwei Einheiten mit drehenden Lüftern.
  const fans: THREE.Object3D[] = [];
  const hvac = mat(0xd9d2c7);
  const dark = mat(0x2b2b2e);
  for (let k = 0; k < 2; k++) {
    const x = W * 0.28;
    const z = -0.02 + (k - 0.5) * (D * 0.48);
    g.add(box(0.36, 0.08, D * 0.4, hvac, x, roofY, z));
    for (let f = 0; f < 2; f++) {
      const fx = x + (f - 0.5) * 0.17;
      const fan = new THREE.Mesh(FAN_GEO, dark);
      fan.position.set(fx, roofY + 0.09, z);
      g.add(fan);
      const blades = new THREE.Group();
      blades.position.set(fx, roofY + 0.105, z);
      const b1 = new THREE.Mesh(BLADE_GEO, mat(0x9aa3ad, { metalness: 0.5, roughness: 0.4 }));
      const b2 = b1.clone();
      b2.rotation.y = Math.PI / 2;
      blades.add(b1, b2);
      blades.rotation.y = rand() * Math.PI;
      g.add(blades);
      fans.push(blades);
    }
  }

  // Seitlich: Generator und Rohre zur Halle.
  const gx = -W / 2 - 0.02;
  g.add(box(0.1, 0.16, 0.24, mat(0x7c8a72), gx - 0.04, 0, 0.12));
  const pipes = new BarBuilder()
    .bar(gx - 0.02, 0.2, -0.12, gx + 0.04, 0.2, -0.12, 0.035)
    .bar(gx - 0.02, 0.02, -0.12, gx - 0.02, 0.2, -0.12, 0.035)
    .bar(gx - 0.02, 0.26, 0.02, gx + 0.04, 0.26, 0.02, 0.035)
    .bar(gx - 0.02, 0.02, 0.02, gx - 0.02, 0.26, 0.02, 0.035);
  g.add(pipes.build(mat(PALETTE.steel, { metalness: 0.4, roughness: 0.5 })));

  // Antenne mit rotem Warnlicht.
  const ax = -W / 2 + 0.12;
  const az = -D / 2 + 0.06;
  g.add(new BarBuilder().bar(ax, roofY, az, ax, roofY + 0.42, az, 0.018).build(mat(PALETTE.steel)));
  const beaconMat = new THREE.MeshBasicMaterial({ color: LED_COLORS.red });
  const beacon = box(0.045, 0.045, 0.045, beaconMat, ax, roofY + 0.42, az);
  g.add(beacon);

  const seed = rand() * 100;
  const phase = rand() * 2;
  return {
    object: g,
    update(time, dt) {
      leds.update(time, seed);
      for (const f of fans) f.rotation.y += dt * 9;
      const on = (time + phase) % 1.6 < 0.18;
      beaconMat.color.copy(on ? LED_COLORS.red : DIM_RED);
    },
  };
};

const DIM_RED = new THREE.Color(0x3a1512);
