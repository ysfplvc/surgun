import { BUILDINGS, type BuildingType } from '../data/buildings';
import { yearsToTicks } from './calendar';
import type { Building, Citizen, GameState, Gender, Household } from './state';

/** Varlık oluşturucular. Kimlikler state.nextId'den verilir (deterministik). */

export function newId(state: GameState): number {
  return state.nextId++;
}

/** Binanın haritadaki yeri. */
export interface Site {
  x: number;
  y: number;
  rot: 0 | 1;
}

export function createBuilding(
  state: GameState,
  type: BuildingType,
  complete: boolean,
  site: Site = { x: 0, y: 0, rot: 0 },
): Building {
  const def = BUILDINGS[type];
  const b: Building = {
    id: newId(state),
    type,
    x: site.x,
    y: site.y,
    rot: site.rot,
    complete,
    buildProgress: complete ? def.buildWork : 0,
    desiredWorkers: 0,
    field: type === 'field' ? { crop: 'wheat', stage: 'fallow', sownTiles: 0, harvestedTiles: 0 } : null,
  };
  state.buildings.push(b);
  return b;
}

export function createHousehold(state: GameState, familyName: string, homeId: number | null): Household {
  const h: Household = { id: newId(state), familyName, homeId };
  state.households.push(h);
  return h;
}

export interface CitizenInit {
  firstName: string;
  familyName: string;
  gender: Gender;
  /** Şu anki yaş (yıl). */
  age: number;
  householdId: number | null;
  father?: Citizen | null;
  mother?: Citizen | null;
}

export function createCitizen(state: GameState, init: CitizenInit): Citizen {
  const f = init.father ?? null;
  const m = init.mother ?? null;
  const c: Citizen = {
    id: newId(state),
    firstName: init.firstName,
    familyName: init.familyName,
    gender: init.gender,
    birthTick: state.tick - yearsToTicks(init.age),
    householdId: init.householdId,
    ancestors: [
      f?.id ?? null,
      m?.id ?? null,
      f?.ancestors[0] ?? null,
      f?.ancestors[1] ?? null,
      m?.ancestors[0] ?? null,
      m?.ancestors[1] ?? null,
    ],
    spouseId: null,
    health: 100,
    nourishment: 100,
    jobBuildingId: null,
    pregnancy: null,
    lastBirthTick: null,
    widowedTick: null,
    lastHarm: null,
  };
  state.citizens.push(c);
  return c;
}

/** İki kişi evlenemeyecek kadar yakın akraba mı? (kardeş, kuzen, ebeveyn, büyükanne/baba) */
export function areRelated(a: Citizen, b: Citizen): boolean {
  if (a.ancestors.includes(b.id) || b.ancestors.includes(a.id)) return true;
  const set = new Set(a.ancestors.filter((x): x is number => x !== null));
  return b.ancestors.some((x) => x !== null && set.has(x));
}
