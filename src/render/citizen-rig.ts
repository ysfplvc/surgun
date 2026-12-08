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

/** Kol açıları (radyan, omuzdan; + ileri/yukarı), gövde eğilmesi ve aletin elde dönüşü. */
interface Stance {
  armR: number;
  armL: number;
  bend: number;
  grip: number;
}

/** İş hareketi. */
function workStance(act: Act, t: number): Stance {
  switch (act) {
    case 'chop':
    case 'mine': {
      // Kaldır (yavaş) - indir (hızlı)
      const u = (t * 1.3) % 1;
      const lift = u < 0.7 ? u / 0.7 : 1 - (u - 0.7) / 0.3;
      const a = 0.9 + lift * 1.9;
      return { armR: a, armL: a, bend: 0.15 * (1 - lift), grip: 0 };
    }
    case 'hammer': {
      const u = (t * 2.2) % 1;
      const lift = u < 0.6 ? u / 0.6 : 1 - (u - 0.6) / 0.4;
      return { armR: 0.9 + lift * 1.2, armL: 0.7, bend: 0.25, grip: 0 };
    }
    case 'dig': {
      const lift = Math.sin(((t * 0.9) % 1) * Math.PI);
      const a = 0.5 + lift * 0.8;
      return { armR: a, armL: a + 0.2, bend: 0.3 - lift * 0.15, grip: 0 };
    }
    case 'gather':
      return { armR: 0.5 + Math.sin(t * 3) * 0.3, armL: 0.4 + Math.sin(t * 3 + 1.5) * 0.2, bend: 0.55 + Math.sin(t * 2) * 0.12, grip: 0.4 };
    case 'fish':
      return { armR: 1.0 + Math.sin(t * 0.8) * 0.05, armL: 0.9, bend: 0, grip: 0.9 };
  }
}

/** Yük taşırken kolların tutuşu (null: o kol serbestçe sallanır). */
const CARRY_ARMS: Record<Carry, { armR: number | null; armL: number | null }> = {
  log: { armR: 2.9, armL: null },
  bundle: { armR: 2.9, armL: null },
  sack: { armR: -2.7, armL: -2.7 },
  stone: { armR: 1.1, armL: 1.1 },
  bucket: { armR: 0.12, armL: null },
  basket: { armR: 2.95, armL: null },
};

/** Parça matrisleri: hepsi dünya koordinatında, `pose` her çağrıda yeniden yazar. */
export class CitizenRig {
  readonly torso = new THREE.Matrix4();
  /** Bacak tabanı: etek ve el arabası buna bağlıdır (eğilmez). */
  readonly base = new THREE.Matrix4();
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
    const s: Stance = working ? workStance(input.act!, input.work) : { armR: 0, armL: 0, bend: 0, grip: 0 };
    if (app.elder) s.bend += 0.16;
    // Gövde kalçadan öne eğilir.
    this.torso.copy(base);
    if (s.bend) this.torso.multiply(t.makeTranslation(0, RIG.hip, 0)).multiply(r.makeRotationZ(-s.bend)).multiply(t.makeTranslation(0, -RIG.hip, 0));
    // Baş: eğilince öne bakmaya çalışır.
    this.head.copy(this.torso).multiply(t.makeTranslation(0, RIG.neck, 0)).multiply(r.makeRotationZ(s.bend * 0.5));
    // Bacaklar ve serbest kollar yürürken karşılıklı sallanır.
    const sw = input.walking ? Math.sin(input.step) * (app.elder ? 0.4 : 0.6) : 0;
    let armR = s.armR;
    let armL = s.armL;
    if (!working) {
      const hold = input.barrow ? { armR: 1.0, armL: 1.0 } : input.carry ? CARRY_ARMS[input.carry] : { armR: null, armL: null };
      armR = hold.armR ?? -sw * 0.7;
      armL = hold.armL ?? sw * 0.7;
    }
    const sh = RIG.shoulder;
    this.armR.copy(this.torso).multiply(t.makeTranslation(sh.x, sh.y, sh.z)).multiply(r.makeRotationZ(armR));
    this.armL.copy(this.torso).multiply(t.makeTranslation(sh.x, sh.y, -sh.z)).multiply(r.makeRotationZ(armL));
    this.tool.copy(this.armR).multiply(t.makeTranslation(0, -RIG.arm, 0)).multiply(r.makeRotationZ(s.grip));
    this.legR.copy(base).multiply(t.makeTranslation(0, RIG.hip, RIG.legSide)).multiply(r.makeRotationZ(sw));
    this.legL.copy(base).multiply(t.makeTranslation(0, RIG.hip, -RIG.legSide)).multiply(r.makeRotationZ(-sw));
  }
}
