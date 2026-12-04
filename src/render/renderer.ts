import * as THREE from 'three';
import type { GameState } from '../sim/state';
import { dateFromTick } from '../sim/calendar';
import { IsoCamera } from './camera';
import { WorldView, WORLD_TILES } from './world-view';

/**
 * Görselleştirme katmanı. Simülasyon durumunu OKUR, asla değiştirmez.
 */
export class GameRenderer {
  readonly isoCamera: IsoCamera;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sun: THREE.DirectionalLight;
  private readonly world: WorldView;

  constructor(container: HTMLElement, seed: number) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    // Telefonlarda piksel oranını sınırlamak performansın en ucuz yolu.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xfff5e0, 0x4d6b3c, 1.4));
    this.sun = new THREE.DirectionalLight(0xffe8bd, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = 30;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 200 });
    this.scene.add(this.sun, this.sun.target);

    this.world = new WorldView(this.scene, seed);
    this.isoCamera = new IsoCamera(this.renderer.domElement, WORLD_TILES / 2);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      this.renderer.setSize(w, h);
      this.isoCamera.resize(w, h);
    };
    window.addEventListener('resize', onResize);
    onResize();
  }

  render(state: GameState, dt: number): void {
    this.world.setSeason(dateFromTick(state.tick).season);
    this.world.update(dt);
    this.isoCamera.update(dt);

    // Güneş ve gölge kutusu kamerayla birlikte gezer.
    const f = this.isoCamera.focus;
    this.sun.position.set(f.x + 30, 50, f.z + 20);
    this.sun.target.position.copy(f);

    this.renderer.render(this.scene, this.isoCamera.camera);
  }
}
