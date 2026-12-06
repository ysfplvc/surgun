import * as THREE from 'three';

/**
 * İzometrik ortografik kamera (GDD Bölüm 18).
 *  - 45° + k·90° yönlerinde durur; Q/E veya düğmelerle 90° döner (yumuşak geçişle).
 *  - Tek parmak / fare sürükleme: kaydırma. İki parmak: yakınlaştırma.
 *  - Fare tekerleği: yakınlaştırma. WASD / oklar: kaydırma.
 */

const ELEVATION = Math.atan(1 / Math.SQRT2); // ≈35,26° — klasik izometrik açı
const CAMERA_DISTANCE = 120;
const MIN_VIEW_HEIGHT = 10;
const MAX_VIEW_HEIGHT = 90;
const DEFAULT_VIEW_HEIGHT = 36;

export class IsoCamera {
  readonly camera: THREE.OrthographicCamera;

  private target = new THREE.Vector3(0, 0, 0);
  private yawIndex = 0; // 0..3 → 45°, 135°, 225°, 315°
  private yaw = Math.PI / 4;
  private targetYaw = Math.PI / 4;
  private viewHeight = DEFAULT_VIEW_HEIGHT;
  private aspect = 1;

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private lastPinchDistance = 0;
  private readonly keys = new Set<string>();
  private home = new THREE.Vector3(0, 0, 0);
  /** Dokunma/tıklama başlangıcı (kaydırmadan ayırt etmek için). */
  private tapStart: { x: number; y: number; time: number; moved: number; multi: boolean } | null = null;

  /** Kısa dokunuş/tıklama (sürüklemeden). Ekran koordinatı verir. */
  onTap: ((clientX: number, clientY: number) => void) | null = null;
  /** Oyuncu kamerayı elle kaydırdı (sürükleme veya klavye); köylü takibini bırakmak için. */
  onUserPan: (() => void) | null = null;

  constructor(
    private readonly dom: HTMLElement,
    private readonly worldHalfSize: number,
  ) {
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    this.attachInput();
    this.resize(dom.clientWidth, dom.clientHeight);
  }

  resize(width: number, height: number): void {
    this.aspect = width / Math.max(1, height);
    this.applyProjection();
  }

  rotate(direction: 1 | -1): void {
    this.yawIndex = (this.yawIndex + direction + 4) % 4;
    this.targetYaw += (direction * Math.PI) / 2;
  }

  zoomBy(factor: number): void {
    this.viewHeight = THREE.MathUtils.clamp(this.viewHeight * factor, MIN_VIEW_HEIGHT, MAX_VIEW_HEIGHT);
    this.applyProjection();
  }

  /** Kamerayı bir noktaya odaklar ve orayı "ev" (sıfırlama noktası) yapar. */
  lookAt(x: number, z: number): void {
    this.home.set(x, 0, z);
    this.target.copy(this.home);
  }

  /** Kamerayı bir noktaya kaydırır (ev noktası değişmez). */
  panTo(x: number, z: number): void {
    this.target.set(x, 0, z);
  }

  reset(): void {
    this.target.copy(this.home);
    this.viewHeight = DEFAULT_VIEW_HEIGHT;
    this.applyProjection();
  }

  /** Her karede çağrılır: dönüş animasyonu ve klavye kaydırması. */
  update(dt: number): void {
    this.yaw += (this.targetYaw - this.yaw) * Math.min(1, dt * 10);
    if (Math.abs(this.targetYaw - this.yaw) < 1e-4) this.yaw = this.targetYaw;

    const speed = this.viewHeight * 0.9 * dt;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (dx || dy) {
      this.panWorld(dx * speed, dy * speed);
      this.onUserPan?.();
    }

    const horizontal = Math.cos(ELEVATION) * CAMERA_DISTANCE;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * horizontal,
      this.target.y + Math.sin(ELEVATION) * CAMERA_DISTANCE,
      this.target.z + Math.cos(this.yaw) * horizontal,
    );
    this.camera.lookAt(this.target);
  }

  get focus(): THREE.Vector3 {
    return this.target;
  }

  /** Ekranda görünen dikey dünya yüksekliği (yakınlaştırma düzeyi). */
  get zoomHeight(): number {
    return this.viewHeight;
  }

  private applyProjection(): void {
    const h = this.viewHeight / 2;
    this.camera.top = h;
    this.camera.bottom = -h;
    this.camera.left = -h * this.aspect;
    this.camera.right = h * this.aspect;
    this.camera.updateProjectionMatrix();
  }

  /** Ekran yönünde (sağ, aşağı) dünya birimi kadar kaydırır. */
  private panWorld(right: number, down: number): void {
    // Kameranın yere izdüşümü: sağ ve "ekranda aşağı" yönleri.
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const downX = Math.sin(this.yaw);
    const downZ = Math.cos(this.yaw);
    this.target.x += rightX * right + downX * down;
    this.target.z += rightZ * right + downZ * down;
    const limit = this.worldHalfSize;
    this.target.x = THREE.MathUtils.clamp(this.target.x, -limit, limit);
    this.target.z = THREE.MathUtils.clamp(this.target.z, -limit, limit);
  }

  private panPixels(dxPx: number, dyPx: number): void {
    const unitsPerPixel = this.viewHeight / Math.max(1, this.dom.clientHeight);
    // Yer düzlemi ekranda sin(yükseklik açısı) oranında basık görünür.
    this.panWorld(-dxPx * unitsPerPixel, -dyPx * unitsPerPixel / Math.sin(ELEVATION));
  }

  private attachInput(): void {
    const el = this.dom;
    el.style.touchAction = 'none';

    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) this.tapStart = { x: e.clientX, y: e.clientY, time: performance.now(), moved: 0, multi: false };
      else if (this.tapStart) this.tapStart.multi = true;
      if (this.pointers.size === 2) this.lastPinchDistance = this.pinchDistance();
    });

    el.addEventListener('pointermove', (e) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      if (this.pointers.size === 1) {
        this.panPixels(e.clientX - prev.x, e.clientY - prev.y);
        if (this.tapStart) this.tapStart.moved += Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
        if (!this.tapStart || this.tapStart.moved >= 10) this.onUserPan?.();
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const dist = this.pinchDistance();
        if (this.lastPinchDistance > 0 && dist > 0) this.zoomBy(this.lastPinchDistance / dist);
        this.lastPinchDistance = dist;
      }
    });

    const release = (e: PointerEvent) => {
      const t = this.tapStart;
      if (e.type === 'pointerup' && t && this.pointers.size === 1 && !t.multi && t.moved < 10 && performance.now() - t.time < 450) {
        this.onTap?.(e.clientX, e.clientY);
      }
      if (this.pointers.size <= 1) this.tapStart = null;
      this.pointers.delete(e.pointerId);
      this.lastPinchDistance = this.pointers.size === 2 ? this.pinchDistance() : 0;
    };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomBy(Math.exp(e.deltaY * 0.001));
      },
      { passive: false },
    );

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyQ') this.rotate(-1);
      else if (e.code === 'KeyE') this.rotate(1);
      else this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private pinchDistance(): number {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return 0;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
