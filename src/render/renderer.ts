import * as THREE from 'three';
import type { BuildingType } from '../data/buildings';
import type { Site } from '../sim/entities';
import { dateFromTick } from '../sim/calendar';
import { getMap, type WorldMap } from '../sim/map';
import { footprintOf, occupancyGrid } from '../sim/placement';
import type { GameState } from '../sim/state';
import { BuildingsView } from './buildings-view';
import { IsoCamera } from './camera';
import { CitizensView } from './citizens-view';
import { HALF_MAP, tileToWorldX, tileToWorldZ, worldToTile } from './coords';
import { TerrainView } from './terrain-view';

/**
 * Görselleştirme katmanı. Simülasyon durumunu OKUR, asla değiştirmez.
 */
export class GameRenderer {
  readonly isoCamera: IsoCamera;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly sun: THREE.DirectionalLight;
  private world: { map: WorldMap; terrain: TerrainView; buildings: BuildingsView; citizens: CitizensView } | null = null;
  private clearedKey = '';
  private readonly ghost: THREE.Mesh;
  private readonly ghostMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, depthWrite: false });
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(private readonly container: HTMLElement) {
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
    const s = 34;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 220 });
    this.scene.add(this.sun, this.sun.target);

    const ghostGeo = new THREE.BoxGeometry(1, 1, 1);
    ghostGeo.translate(0, 0.5, 0);
    this.ghost = new THREE.Mesh(ghostGeo, this.ghostMat);
    this.ghost.visible = false;
    this.ghost.renderOrder = 10;
    this.scene.add(this.ghost);

    this.isoCamera = new IsoCamera(this.renderer.domElement, HALF_MAP);

    const onResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      this.renderer.setSize(w, h);
      this.isoCamera.resize(w, h);
    };
    window.addEventListener('resize', onResize);
    onResize();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** Yeni oyun veya kayıt yüklendiğinde dünyayı (gerekirse) yeniden kurar. */
  setWorld(state: GameState): void {
    const map = getMap(state);
    if (this.world?.map !== map) {
      if (this.world) {
        this.scene.remove(this.world.terrain.group, this.world.buildings.group, this.world.citizens.group);
        this.world.terrain.dispose();
      }
      const terrain = new TerrainView(map);
      const buildings = new BuildingsView(map);
      const citizens = new CitizensView(map);
      this.scene.add(terrain.group, buildings.group, citizens.group);
      this.world = { map, terrain, buildings, citizens };
      this.clearedKey = '';
    }
    this.isoCamera.lookAt(tileToWorldX(map.start.x), tileToWorldZ(map.start.y));
  }

  render(state: GameState, dt: number, speed: number): void {
    const w = this.world;
    if (!w) return;
    w.terrain.setSeason(dateFromTick(state.tick).season);
    w.terrain.update(dt);
    this.scene.background = w.terrain.sky;

    const key = state.buildings.map((b) => `${b.id}:${b.x}:${b.y}:${b.rot}`).join(',');
    if (key !== this.clearedKey) {
      this.clearedKey = key;
      w.terrain.setCleared(occupancyGrid(state));
    }
    w.buildings.sync(state);
    w.citizens.update(state, dt, speed);
    this.isoCamera.update(dt);

    // Güneş ve gölge kutusu kamerayla birlikte gezer.
    const f = this.isoCamera.focus;
    this.sun.position.set(f.x + 30, 50, f.z + 20);
    this.sun.target.position.copy(f);

    this.renderer.render(this.scene, this.isoCamera.camera);
  }

  private aim(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.isoCamera.camera);
  }

  /** Ekrandaki noktada görünen binanın kimliği (model yüksekliği hesaba katılır). */
  pickBuilding(clientX: number, clientY: number): number | null {
    if (!this.world) return null;
    this.aim(clientX, clientY);
    for (const hit of this.raycaster.intersectObjects(this.world.buildings.group.children, true)) {
      for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
        if (typeof o.userData.buildingId === 'number') return o.userData.buildingId as number;
      }
    }
    return null;
  }

  /** Ekrandaki noktanın altındaki karo. */
  pickTile(clientX: number, clientY: number): { x: number; y: number } | null {
    this.aim(clientX, clientY);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;
    return worldToTile(hit.x, hit.z);
  }

  /** Kameranın baktığı karo (mobilde hayalet önizleme buraya konur). */
  centerTile(): { x: number; y: number } {
    const f = this.isoCamera.focus;
    return worldToTile(f.x, f.z);
  }

  showGhost(type: BuildingType, site: Site, valid: boolean): void {
    const r = footprintOf(type, site);
    this.ghost.visible = true;
    this.ghost.position.set(tileToWorldX(r.x + r.w / 2), 0, tileToWorldZ(r.y + r.h / 2));
    this.ghost.scale.set(r.w, type === 'field' ? 0.15 : 1.2, r.h);
    this.ghostMat.color.setHex(valid ? 0x22c55e : 0xef4444);
  }

  hideGhost(): void {
    this.ghost.visible = false;
  }

  select(buildingId: number | null): void {
    this.world?.buildings.select(buildingId);
  }

  /** Kayıt önizlemesi için küçük ekran görüntüsü (JPEG data URL). */
  thumbnail(state: GameState, width = 192, height = 108): string {
    this.render(state, 0, 0);
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return '';
    const src = this.canvas;
    const scale = Math.max(width / src.width, height / src.height);
    const sw = width / scale;
    const sh = height / scale;
    ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, width, height);
    return out.toDataURL('image/jpeg', 0.7);
  }
}
