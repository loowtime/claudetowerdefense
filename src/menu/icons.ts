// "Fotos" der echten 3D-Modelle fürs UI: Turmbilder in der HUD-Leiste und Kartenfotos in der Kartenwahl.
// Nutzt den vorhandenen Renderer und ein Offscreen-Ziel: kein zweiter Renderer, kein zweiter Loop (CLAUDE.md).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const ICON_SIZE = 256; // Pixel; Karten zeigen das Bild bei ~60 px, also auch auf Retina (3x) scharf

/** Rendert eine Szene einmal offscreen und gibt sie als PNG-Data-URL zurück (ohne scene.background: transparent). */
export function snapshot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number): string {
  const target = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const pixels = new Uint8Array(width * height * 4);
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0); // ohne scene.background bleibt der Hintergrund transparent
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  target.dispose();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  // WebGL liefert die Zeilen von unten nach oben
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** towers: Turm-ID + Objekt seines Modells (dasselbe, das im Spiel platziert wird). */
export function renderTowerIcons(renderer: THREE.WebGLRenderer, towers: { id: string; scene: THREE.Object3D }[]): Record<string, string> {
  const scene = new THREE.Scene();
  // Gleiches Abendlicht wie Menü und Spiel (CLAUDE.md)
  scene.add(new THREE.HemisphereLight(0xffd9b8, 0x2a1f1a, 1.4));
  const sun = new THREE.DirectionalLight(0xffb98a, 2.6);
  sun.position.set(-2, 3, 2.5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 50);
  const view = new THREE.Vector3(1.05, 0.95, 1.85).normalize(); // schräg von vorn oben, Modelle schauen nach +Z
  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();

  const icons: Record<string, string> = {};
  for (const { id, scene: modelScene } of towers) {
    // Wie view.ts beim Platzieren: Rig-sicher klonen, nur das Accessoire dieses Turms zeigen
    const obj = cloneSkinned(modelScene);
    obj.traverse((o) => { if (o.name.startsWith('acc_')) o.visible = o.name === `acc_${id}`; });
    scene.add(obj);
    // Kamera so weit weg, dass das sichtbare Modell ins Bild passt (Clawd und Gebäude gleich gerahmt).
    // Nur sichtbare Teile messen, sonst zählen die ausgeblendeten Accessoires der anderen Türme mit.
    obj.updateMatrixWorld(true);
    box.makeEmpty();
    obj.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) box.expandByObject(o); });
    box.getCenter(center);
    const radius = box.getSize(size).length() / 2;
    const FILL = 0.92; // Kugel um das Modell ist großzügig; so bleibt etwas Rand im Bild
    camera.position.copy(center).addScaledVector(view, (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * FILL);
    camera.lookAt(center);
    icons[id] = snapshot(renderer, scene, camera, ICON_SIZE, ICON_SIZE);
    scene.remove(obj);
  }
  return icons;
}
