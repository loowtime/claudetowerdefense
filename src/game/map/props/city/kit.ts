// Bausteine für die Stadt-Props: geteilte Low-Poly-Geometrien, ein Teile-Sammler und "bake",
// das alle statischen Teile eines Props pro Material zu EINEM Mesh zusammenfügt (wenige Draw-Calls).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Geteilte Einheits-Geometrien (Unterkante y = 0, Mitte x/z = 0). Werden nur als Vorlage benutzt,
// bake() kopiert sie, deshalb nie verändern.
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  /** Satteldach: First entlang x, Giebel vorne/hinten (z). Breite/Tiefe/Höhe 1. */
  gable: prism(),
  /** Vierseitige Pyramide, Grundfläche 1 × 1, Höhe 1. */
  pyramid: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 7, 1).translate(0, 0.5, 0),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  /** Etwas rundere Kugel für Hügel (immer noch Low-Poly). */
  blob: new THREE.IcosahedronGeometry(0.5, 1),
  /** Spitzer Strahl, liegt entlang +y von 0 bis 1 (für das Claude-Sternchen und Palmwedel). */
  spike: new THREE.CylinderGeometry(0.15, 0.5, 1, 5, 1).translate(0, 0.5, 0),
  disc: new THREE.CircleGeometry(0.5, 24),
};

function prism() {
  // Querschnitt im y-z-Dreieck, extrudiert entlang x (-0.5 … 0.5).
  const a = [-0.5, 0, 0.5], b = [-0.5, 0, -0.5], t = [-0.5, 1, 0];
  const A = [0.5, 0, 0.5], B = [0.5, 0, -0.5], T = [0.5, 1, 0];
  const tris = [
    a, t, b, A, B, T, // Giebelseiten
    a, A, T, a, T, t, // Dachfläche vorne
    b, t, T, b, T, B, // Dachfläche hinten
    a, b, B, a, B, A, // Boden
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(tris.length * 2).fill(0), 2));
  g.computeVertexNormals();
  return g;
}

/** Deterministischer Zufall pro Prop (gleiche Map = gleiches Aussehen). */
export function rng(seed: number) {
  let s = Math.abs(Math.floor(seed * 9301 + 49297)) % 233280 || 1;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Sammelt Teile eines Props. `part()` legt ein Mesh an (Position = Unterkante bei y).
 * Am Ende macht `bake()` aus allen Teilen eines Materials ein einziges Mesh.
 */
export class Kit {
  readonly root = new THREE.Group();

  part(geo: THREE.BufferGeometry, material: THREE.Material, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.root) {
    const m = new THREE.Mesh(geo, material);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  box(material: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
    return this.part(GEO.box, material, w, h, d, x, y, z, parent);
  }
}

const tmpM = new THREE.Matrix4();
const inv = new THREE.Matrix4();

/**
 * Fügt alle Meshes unter `group` (rekursiv, ohne die in `keep`) pro Material zu je einem Mesh zusammen
 * und hängt sie direkt an `group`. Bewegte Teile (eigene Gruppen in `keep`) bleiben eigenständig und
 * werden für sich gebacken.
 */
export function bake(group: THREE.Object3D, keep: THREE.Object3D[] = []) {
  group.updateMatrixWorld(true);
  inv.copy(group.matrixWorld).invert();
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    for (const c of o.children) {
      if (keep.includes(c)) continue;
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !mesh.userData.noBake) {
        const src = mesh.geometry;
        const g = src.index ? src.toNonIndexed() : src.clone();
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        g.applyMatrix4(tmpM.multiplyMatrices(inv, mesh.matrixWorld));
        const material = mesh.material as THREE.Material;
        if (!byMat.has(material)) byMat.set(material, []);
        byMat.get(material)!.push(g);
        remove.push(mesh);
      }
      walk(c);
    }
  };
  walk(group);
  for (const m of remove) m.removeFromParent();
  for (const [material, geos] of byMat) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) group.add(new THREE.Mesh(merged, material));
  }
  for (const k of keep) bake(k);
}
