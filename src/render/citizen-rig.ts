import * as THREE from 'three';
import { AGE_ADULT, AGE_ELDER, AGE_WORK } from '../data/population';
import { ageOf } from '../sim/queries';
import type { Act, Carry, Citizen, GameState } from '../sim/state';
import { CLOTH_COLORS, GREY_HAIR, HAIR_COLORS, RIG, type Look, type Torso } from './citizen-models';

/**
 * Köylü iskeleti: HAREKET. Şekiller `citizen-models.ts`'te; burada her karede
 * parçaların matrisleri (eklemlerden dönüşleri) hesaplanır. Oyundaki köylüler
 * (`citizens-view.ts`) ve model vitrini aynı kodu kullanır. Yalnızca görüntü.
 */

/** Köylünün görünüşü (durumdan türetilir, saklanmaz). */
export interface Appearance {
  look: Look;
  torso: Torso;
  /** Bütün boy çarpanı (çocuk 0,68; genç 0,86). */
  scale: number;
  cloth: number;
  hair: number;
  elder: boolean;
  child: boolean;
}

/** Bir anlık hareket girdisi. */
export interface PoseInput {
  walking: boolean;
  /** Yürüme evresi (radyan; adım başına π). */
  step: number;
  /** İş başında yapılan hareket (yoksa null). */
  act: Act | null;
  /** İş hareketi evresi (saniye benzeri, sürekli artar). */
  work: number;
  /** Elde/sırtta taşınan yük (yürürken). */
  carry: Carry | null;
  /** Yük el arabasında. */
  barrow: boolean;
}

export const CHILD_SCALE = 0.68;
const YOUTH_SCALE = 0.86;

export function appearanceOf(state: GameState, c: Citizen): Appearance {
  const age = ageOf(state, c);
  const female = c.gender === 'F';
  const child = age < AGE_WORK;
  const elder = age >= AGE_ELDER;
  const look: Look = child ? (female ? 'girl' : 'boy') : elder ? (female ? 'oldWoman' : 'oldMan') : female ? 'woman' : 'man';
  const torso: Torso = female ? 'female' : 'male';
  const cloth = CLOTH_COLORS[torso];
  return {
    look,
    torso,
    scale: child ? CHILD_SCALE : age < AGE_ADULT ? YOUTH_SCALE : 1,
    cloth: cloth[c.id % cloth.length]!,
    hair: elder ? GREY_HAIR[c.id % GREY_HAIR.length]! : HAIR_COLORS[(c.id * 7) % HAIR_COLORS.length]!,
    elder,
    child,
  };
}

/** Kol açıları (radyan), gövde eğilmesi/dönüşü ve aletin elde dönüşü. */
interface Stance {
  armR: number;
  armL: number;
  /** Omuzdan içe doğru kapanma (rotX; sol kolda negatif değer +z'ye, sağ kolda pozitif -z'ye çeker). */
  armRIn: number;
  armLIn: number;
  bend: number;
  /** Gövdenin dikey eksende (rotY) hafif dönüşü. */
  twist: number;
  grip: number;
}

/** Yumuşak geçişli doğrusal ara değer (smoothstep). */
function smoothLerp(a: number, b: number, u: number): number {
  const c = Math.max(0, Math.min(1, u));
  const s = c * c * (3 - 2 * c);
  return a + (b - a) * s;
}

/** İş hareketi. */
function workStance(act: Act, t: number): Stance {
  switch (act) {
    case 'chop':
    case 'mine': {
      // Çift elle yavaşça kaldır → hızlı indir → kısa duraksama
      const u = (t * 1.15) % 1;
      let a: number;
      let bend: number;
      let twist: number;
      if (u < 0.62) {
        const p = u / 0.62;
        a = smoothLerp(0.65, 2.35, p);
        bend = smoothLerp(0.24, -0.05, p);
        twist = smoothLerp(0.08, -0.14, p);
      } else if (u < 0.8) {
        const p = (u - 0.62) / 0.18;
        a = smoothLerp(2.35, 0.52, p);
        bend = smoothLerp(-0.05, 0.28, p);
        twist = smoothLerp(-0.14, 0.12, p);
      } else {
        const p = (u - 0.8) / 0.2;
        a = smoothLerp(0.52, 0.65, p);
        bend = smoothLerp(0.28, 0.24, p);
        twist = smoothLerp(0.12, 0.08, p);
      }
      return { armR: a, armL: a - 0.12, armRIn: 0, armLIn: -0.68, bend, twist, grip: 0 };
    }
    case 'hammer': {
      // Tek elle seri vuruş; sol kol işi tutar gibi sabit
      const u = (t * 2.0) % 1;
      const lift = u < 0.6 ? smoothLerp(0, 1, u / 0.6) : smoothLerp(1, 0, (u - 0.6) / 0.4);
      return {
        armR: 0.8 + lift * 1.15,
        armL: 0.48,
        armRIn: 0,
        armLIn: -0.25,
        bend: 0.22 - lift * 0.05,
        twist: -0.05 + lift * 0.08,
        grip: 0,
      };
    }
    case 'dig': {
      // 4 evreli kürek döngüsü: sapla → doldur → kaldırıp yana savur → dön
      const u = (t * 0.75) % 1;
      if (u < 0.22) {
        const p = u / 0.22;
        return {
          armR: smoothLerp(0.85, 0.35, p),
          armL: smoothLerp(0.65, 0.25, p),
          armRIn: 0,
          armLIn: -0.62,
          bend: smoothLerp(0.18, 0.44, p),
          twist: 0,
          grip: smoothLerp(0.35, 0.12, p),
        };
      }
      if (u < 0.46) {
        const p = (u - 0.22) / 0.24;
        return {
          armR: smoothLerp(0.35, 0.55, p),
          armL: smoothLerp(0.25, 0.45, p),
          armRIn: 0,
          armLIn: -0.62,
          bend: smoothLerp(0.44, 0.36, p),
          twist: smoothLerp(0, 0.08, p),
          grip: smoothLerp(0.12, 0.68, p),
        };
      }
      if (u < 0.76) {
        const p = (u - 0.46) / 0.3;
        return {
          armR: smoothLerp(0.55, 1.15, p),
          armL: smoothLerp(0.45, 0.95, p),
          armRIn: 0,
          armLIn: -0.58,
          bend: smoothLerp(0.36, 0.12, p),
          twist: smoothLerp(0.08, 0.36, p),
          grip: smoothLerp(0.68, 0.98, p),
        };
      }
      const p = (u - 0.76) / 0.24;
      return {
        armR: smoothLerp(1.15, 0.85, p),
        armL: smoothLerp(0.95, 0.65, p),
        armRIn: 0,
        armLIn: -0.62,
        bend: smoothLerp(0.12, 0.18, p),
        twist: smoothLerp(0.36, 0, p),
        grip: smoothLerp(0.98, 0.35, p),
      };
    }
    case 'gather':
      // Eğilerek sağ elde orakla biçme; sol kol ekinleri toplar gibi uzanır
      return {
        armR: 0.48 + Math.sin(t * 3) * 0.32,
        armL: 0.62 + Math.sin(t * 3 + 1.4) * 0.08,
        armRIn: 0,
        armLIn: -0.22,
        bend: 0.52 + Math.sin(t * 2) * 0.08,
        twist: Math.sin(t * 3) * 0.1,
        grip: 0.42 + Math.cos(t * 3) * 0.18,
      };
    case 'fish':
      return {
        armR: 1.0 + Math.sin(t * 0.8) * 0.04,
        armL: 0.86,
        armRIn: 0,
        armLIn: -0.5,
        bend: 0.04,
        twist: 0,
        grip: 0.9,
      };
  }
}

interface CarryHold {
  armR: number | null;
  armL: number | null;
  armRIn?: number;
  armLIn?: number;
  bend?: number;
}

/** Yük taşırken kolların tutuşu (null: o kol serbestçe sallanır). */
const CARRY_ARMS: Record<Carry, CarryHold> = {
  log: { armR: 2.85, armL: null, bend: 0.05 },
  bundle: { armR: 2.85, armL: null, bend: 0.05 },
  sack: { armR: -0.55, armL: -0.55, armRIn: 0.2, armLIn: -0.2, bend: 0.18 },
  stone: { armR: 1.05, armL: 1.05, armRIn: 0.32, armLIn: -0.32, bend: 0.1 },
  bucket: { armR: 0.12, armL: null, bend: 0.02 },
  basket: { armR: 2.9, armL: null },
};

/** Etek ucunun yüksekliği ve eğilmede belin öne yatma katsayısı. */
const SKIRT_HEM = 0.05;
const SKIRT_LEAN = 0.7;

/** Parça matrisleri: hepsi dünya koordinatında, `pose` her çağrıda yeniden yazar. */
export class CitizenRig {
  readonly torso = new THREE.Matrix4();
  /** Bacak tabanı: el arabası buna bağlıdır (eğilmez, zıplamaz). */
  readonly base = new THREE.Matrix4();
  /** Kadın eteği: yürürken yerden kesilmeden adım ritmiyle hafifçe salınır. */
  readonly skirt = new THREE.Matrix4();
  readonly head = new THREE.Matrix4();
  readonly armR = new THREE.Matrix4();
  readonly armL = new THREE.Matrix4();
  readonly legR = new THREE.Matrix4();
  readonly legL = new THREE.Matrix4();
  /** Sağ eldeki alet (yalnızca iş başında anlamlı). */
  readonly tool = new THREE.Matrix4();
  private readonly t = new THREE.Matrix4();
  private readonly r = new THREE.Matrix4();

  /** `base`: köylünün yerdeki konumu, yönü ve boyu (ayak tabanı). */
  pose(base: THREE.Matrix4, app: Appearance, input: PoseInput): void {
    const { t, r } = this;
    this.base.copy(base);
    const working = !!input.act;
    const s: Stance = working
      ? workStance(input.act!, input.work)
      : { armR: 0, armL: 0, armRIn: 0, armLIn: 0, bend: 0, twist: 0, grip: 0 };

    // Bacak salınımı yetişkin adım boyuyla (ADULT_STRIDE ≈ 0,26) uyumludur.
    const sw = input.walking ? Math.sin(input.step) * (app.elder ? 0.44 : 0.58) : 0;
    let armR = s.armR;
    let armL = s.armL;
    let armRIn = s.armRIn;
    let armLIn = s.armLIn;

    if (!working) {
      const hold: CarryHold = input.barrow
        ? { armR: 0.85, armL: 0.85, bend: 0.12 }
        : input.carry
          ? CARRY_ARMS[input.carry]
          : { armR: null, armL: null };
      armR = hold.armR ?? -sw * 0.65;
      armL = hold.armL ?? sw * 0.65;
      armRIn = hold.armRIn ?? 0;
      armLIn = hold.armLIn ?? 0;
      if (hold.bend) s.bend += hold.bend;
    }
    if (app.elder) s.bend += 0.16;

    // Zıplama yerine yalnızca gövdede çok hafif adım esnemesi ve yan ağırlık aktarımı.
    const walkBob = input.walking ? (1 - Math.cos(input.step * 2)) * 0.008 : 0;
    const sway = input.walking ? Math.sin(input.step) * 0.036 : 0;

    // Etek: kalçadan çok hafif yan/ileri adım salınımı (kayma hissini kırar, zıplamaz).
    this.skirt.copy(base);
    if (input.walking) {
      this.skirt
        .multiply(t.makeTranslation(0, RIG.hip, 0))
        .multiply(r.makeRotationX(sway * 0.75))
        .multiply(r.makeRotationZ(Math.sin(input.step) * 0.045))
        .multiply(t.makeTranslation(0, -RIG.hip, 0));
    }

    // Eğilince etek ucu yerde kalır, beli gövdeyle birlikte öne yatar (kaydırma).
    if (s.bend) {
      this.skirt
        .multiply(t.makeTranslation(0, SKIRT_HEM, 0))
        .multiply(r.makeShear(0, 0, Math.sin(s.bend) * SKIRT_LEAN, 0, 0, 0))
        .multiply(t.makeTranslation(0, -SKIRT_HEM, 0));
    }

    // Gövde kalçadan öne eğilir, gerekirse döner ve yürürken hafifçe esner.
    this.torso.copy(base);
    if (walkBob) this.torso.multiply(t.makeTranslation(0, walkBob, 0));
    if (s.bend || s.twist || sway) {
      this.torso.multiply(t.makeTranslation(0, RIG.hip, 0));
      if (s.twist) this.torso.multiply(r.makeRotationY(s.twist));
      if (s.bend) this.torso.multiply(r.makeRotationZ(-s.bend));
      if (sway) this.torso.multiply(r.makeRotationX(sway));
      this.torso.multiply(t.makeTranslation(0, -RIG.hip, 0));
    }

    // Baş: eğilince öne bakmaya çalışır.
    this.head.copy(this.torso).multiply(t.makeTranslation(0, RIG.neck, 0)).multiply(r.makeRotationZ(s.bend * 0.5));

    const sh = RIG.shoulder;
    this.armR.copy(this.torso).multiply(t.makeTranslation(sh.x, sh.y, sh.z)).multiply(r.makeRotationZ(armR));
    if (armRIn) this.armR.multiply(r.makeRotationX(armRIn));

    this.armL.copy(this.torso).multiply(t.makeTranslation(sh.x, sh.y, -sh.z)).multiply(r.makeRotationZ(armL));
    if (armLIn) this.armL.multiply(r.makeRotationX(armLIn));

    this.tool.copy(this.armR).multiply(t.makeTranslation(0, -RIG.arm, 0)).multiply(r.makeRotationZ(s.grip));
    this.legR.copy(base).multiply(t.makeTranslation(0, RIG.hip, RIG.legSide)).multiply(r.makeRotationZ(sw));
    this.legL.copy(base).multiply(t.makeTranslation(0, RIG.hip, -RIG.legSide)).multiply(r.makeRotationZ(-sw));
  }
}