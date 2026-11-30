// Low-Poly-Wasser: ein Mesh nur über Ozean, Bucht und Strand. Wellen und Schaum laufen im Shader
// (nur ein Uniform pro Frame, keine Allokationen); flatShading macht daraus Facetten.
import * as THREE from 'three';
import { type TerrainField, smoothstep, WATER_Y } from './field';
import { type Grid } from './ground';

const DEEP = new THREE.Color(0x2b6478);
const SHALLOW = new THREE.Color(0x5fb0b4);
const SIDE = new THREE.Color(0x1f4450);

export interface Water {
  mesh: THREE.Mesh;
  update(time: number): void;
}

export function buildWater(field: TerrainField, g: Grid): Water {
  const { nx, nz } = g;
  // Regelmäßiges Gitter (Wellen bringen die Unregelmäßigkeit); Höhen des Bodens vom Feld.
  const gx = (k: number) => (k % nx) / 2;
  const gz = (k: number) => Math.floor(k / nx) / 2;
  const ground = new Float32Array(nx * nz);
  for (let k = 0; k < ground.length; k++) ground[k] = field.height(gx(k), gz(k));
  const wet = (k: number) => ground[k] < WATER_Y + 0.04;

  const pos: number[] = [];
  const colors: number[] = [];
  const foam: number[] = [];
  const top: number[] = [];
  const c = new THREE.Color();
  const vert = (k: number, y: number, isTop: number, color?: THREE.Color) => {
    const d = WATER_Y - ground[k]; // Wassertiefe
    pos.push(gx(k), y, gz(k));
    c.copy(color ?? DEEP);
    if (!color) c.lerp(SHALLOW, 1 - smoothstep(0.02, 0.3, d));
    colors.push(c.r, c.g, c.b);
    foam.push(isTop ? 1 - smoothstep(0.0, 0.1, d) : 0);
    top.push(isTop);
  };

  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const cc = a + nx;
      const d = cc + 1;
      if (!(wet(a) || wet(b) || wet(cc) || wet(d))) continue;
      if ((i + j) % 2) {
        vert(a, 0, 1), vert(cc, 0, 1), vert(b, 0, 1);
        vert(b, 0, 1), vert(cc, 0, 1), vert(d, 0, 1);
      } else {
        vert(a, 0, 1), vert(cc, 0, 1), vert(d, 0, 1);
        vert(a, 0, 1), vert(d, 0, 1), vert(b, 0, 1);
      }
    }
  }
  // Seitenwand des Wassers am Kartenrand (Diorama-Schnitt), nur wo Wasser ist.
  const side = (k0: number, k1: number) => {
    if (!(ground[k0] < WATER_Y && ground[k1] < WATER_Y)) return;
    const b0 = ground[k0] - WATER_Y;
    const b1 = ground[k1] - WATER_Y;
    vert(k0, 0, 1, SIDE), vert(k0, b0, 0, SIDE), vert(k1, 0, 1, SIDE);
    vert(k1, 0, 1, SIDE), vert(k0, b0, 0, SIDE), vert(k1, b1, 0, SIDE);
  };
  for (let i = 0; i < nx - 1; i++) side(i + 1, i);
  for (let i = 0; i < nx - 1; i++) side((nz - 1) * nx + i, (nz - 1) * nx + i + 1);
  for (let j = 0; j < nz - 1; j++) side(j * nx, (j + 1) * nx);
  for (let j = 0; j < nz - 1; j++) side((j + 1) * nx + nx - 1, j * nx + nx - 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aFoam', new THREE.Float32BufferAttribute(foam, 1));
  geo.setAttribute('aTop', new THREE.Float32BufferAttribute(top, 1));
  geo.computeVertexNormals();

  const uTime = { value: 0 };
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    transparent: true,
    opacity: 0.86,
    roughness: 0.25,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aFoam;\nattribute float aTop;\nvarying float vFoam;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wv = sin(position.x * 1.9 + uTime * 1.2) * 0.5
                 + sin(position.z * 2.3 - uTime * 0.9 + position.x * 0.7) * 0.35
                 + sin((position.x + position.z) * 3.1 + uTime * 1.7) * 0.15;
        transformed.y += wv * 0.035 * aTop * (1.0 - 0.5 * aFoam);
        vFoam = aFoam * (0.65 + 0.35 * sin(uTime * 1.6 + position.x * 1.3 + position.z * 0.8));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFoam;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.89, 0.80), vFoam);
        diffuseColor.a = mix(diffuseColor.a, 0.95, vFoam);`,
      );
  };
  material.customProgramCacheKey = () => 'map-water-v1';

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'water';
  mesh.position.y = WATER_Y;
  mesh.renderOrder = 1;
  return {
    mesh,
    update(time) {
      uTime.value = time;
    },
  };
}
