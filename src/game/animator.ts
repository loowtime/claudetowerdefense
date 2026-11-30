// Spielt die Animations-Clips eines Modells ab: ein Loop als Grundzustand (z. B. "idle"), darüber einmalige Clips (z. B. "attack").
// Einmalige Clips blenden den Loop kurz aus und danach wieder ein, damit sich die beiden nicht gegenseitig abschwächen.
import * as THREE from 'three';

export class ClipPlayer {
  readonly mixer: THREE.AnimationMixer;
  private readonly clips: THREE.AnimationClip[];
  private base: THREE.AnimationAction | null = null;
  private oneShot: THREE.AnimationAction | null = null;
  private held = false;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = clips;
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.oneShot || this.held) return;
      this.oneShot.fadeOut(0.15);
      this.oneShot = null;
      this.base?.reset().fadeIn(0.15).play();
    });
  }

  has(name: string) {
    return this.clips.some((c) => c.name === name);
  }

  // true, solange ein einmaliger Clip läuft (oder am Ende stehen bleibt).
  get busy() {
    return !!this.oneShot;
  }

  // Wechselt den Grundzustand (Loop). Läuft gerade ein einmaliger Clip, übernimmt der neue Loop erst danach.
  loop(name: string) {
    const clip = THREE.AnimationClip.findByName(this.clips, name);
    if (!clip) return;
    const next = this.mixer.clipAction(clip);
    if (next === this.base) return;
    const prev = this.base;
    this.base = next;
    if (this.oneShot) {
      prev?.stop();
      return;
    }
    next.reset().play();
    if (prev) next.crossFadeFrom(prev, 0.25, false);
  }

  // Spielt einen Clip einmal. hold: bleibt am Ende stehen (z. B. "sad" bei Game Over).
  play(name: string, { timeScale = 1, hold = false } = {}) {
    const clip = THREE.AnimationClip.findByName(this.clips, name);
    if (!clip) return;
    const action = this.mixer.clipAction(clip);
    if (this.oneShot && this.oneShot !== action) this.oneShot.fadeOut(0.08);
    this.base?.fadeOut(0.08);
    action.reset().setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = hold;
    action.timeScale = timeScale;
    action.fadeIn(0.05).play();
    this.oneShot = action;
    this.held = hold;
  }

  update(dt: number) {
    this.mixer.update(dt);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
