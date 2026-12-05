import { BUILDINGS } from '../data/buildings';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../data/calendar';
import { ACHIEVEMENT_IDS, LORD_REWARD_IDS, LORD_REWARDS, TIER_KEYS, type LordRewardId } from '../data/progress';
import { TECH_IDS, TECHS, type TechId } from '../data/tech';
import { t } from '../i18n';
import { tierRequirements, techProblem } from '../sim/progress';
import type { GameState, LordRequest } from '../sim/state';
import { button, el } from './dom';
import { Panel, section, statRow } from './panel';

export interface ProgressActions {
  unlockTech(id: TechId): void;
  deliver(): void;
  spendFavor(id: LordRewardId): void;
  close(): void;
}

/** Lord isteğinin kısa açıklaması (karar penceresi de kullanır). */
export function requestText(r: LordRequest): string {
  return r.kind === 'deliver'
    ? t('lord.deliver', { amount: r.amount, resource: `res.${r.resource}` })
    : t('lord.build', { building: BUILDINGS[r.building].nameKey });
}

/**
 * Gelişme paneli (GDD 14): kademe ve şartları, bilgi puanı ve teknoloji ağacı,
 * lord isteği ve iyilik puanıyla alınan lütuflar, başarımlar.
 */
export class ProgressPanel extends Panel {
  constructor(root: HTMLElement, private readonly actions: ProgressActions) {
    super(root, t('progress.title'), () => actions.close());
  }

  protected override key(state: GameState): string {
    const p = state.progress;
    return JSON.stringify([
      Math.floor(state.tick / TICKS_PER_DAY),
      p.techs.length,
      p.favor,
      p.request,
      p.townRights,
      Math.floor(p.knowledge),
      state.merchant !== null,
    ]);
  }

  protected render(state: GameState): void {
    const p = state.progress;
    const parts: HTMLElement[] = [];

    // ---- Kademe ----
    parts.push(section(t('progress.tier')));
    parts.push(statRow(t('progress.current'), t(TIER_KEYS[p.tier]!)));
    if (p.tier < 2) {
      const next = (p.tier + 1) as 1 | 2;
      parts.push(el('p', 'panel-hint', t('progress.nextTier', { tier: TIER_KEYS[next]! })));
      for (const line of tierRequirements(state, next)) {
        parts.push(statRow(t(line.key, line.params), line.ok ? '✔' : '✘', line.ok ? '' : 'warn'));
      }
    } else parts.push(el('p', 'panel-hint', t('progress.maxTier')));

    // ---- Bilgi ve teknoloji ----
    parts.push(section(t('progress.knowledge')));
    parts.push(statRow(t('progress.points'), String(Math.floor(p.knowledge))));
    parts.push(el('p', 'panel-hint', t('progress.knowledgeHint')));
    for (const id of TECH_IDS) {
      const def = TECHS[id];
      const problem = techProblem(state, id);
      const row = el('div', 'tech-row');
      const info = el('div', 'tech-info');
      info.append(el('div', 'tech-name', t(def.nameKey)), el('div', 'tech-desc', t(def.descKey)));
      row.append(info);
      if (problem === 'tech.known') row.append(el('span', 'tech-state good', '✔'));
      else {
        const label = `📜 ${def.cost}`;
        const b = button(label, () => this.actions.unlockTech(id), 'btn btn-ok');
        b.disabled = problem !== null;
        if (problem && problem !== 'tech.needKnowledge') {
          b.title = problem === 'tech.needTier' ? t(problem, { tier: TIER_KEYS[def.tier]! }) : t(problem);
          row.append(el('span', 'tech-state', problem === 'tech.needTier' ? `🔒 ${t(TIER_KEYS[def.tier]!)}` : `🔒 ${t('tech.needPrereq')}`));
        } else row.append(b);
      }
      parts.push(row);
    }

    // ---- Lord ----
    parts.push(section(t('progress.lord')));
    if (p.tier < 1) parts.push(el('p', 'panel-hint', t('lord.notYet')));
    else {
      parts.push(statRow(t('lord.favor'), String(p.favor), p.favor < 0 ? 'warn' : ''));
      parts.push(statRow(t('lord.record'), t('lord.recordValue', { done: p.requestsDone, failed: p.requestsFailed })));
      const r = p.request;
      if (r) {
        const days = Math.max(0, Math.ceil((r.deadlineTick - state.tick) / TICKS_PER_DAY));
        parts.push(el('p', '', `🏰 ${requestText(r)}`));
        if (r.kind === 'deliver') {
          parts.push(statRow(t('lord.delivered'), `${r.delivered} / ${r.amount}`));
          const b = button(t('lord.deliverNow', { have: Math.floor(state.resources[r.resource]) }), () => this.actions.deliver(), 'btn btn-ok btn-wide');
          b.disabled = state.resources[r.resource] < 1;
          parts.push(b);
        }
        parts.push(el('p', 'panel-hint', t('lord.deadline', { days })));
      } else parts.push(el('p', 'panel-hint', t('lord.noRequest')));
      if (p.discountUntil > state.tick) {
        parts.push(el('p', 'panel-hint', t('lord.discountLeft', { years: ((p.discountUntil - state.tick) / TICKS_PER_YEAR).toFixed(1) })));
      }
      parts.push(el('p', 'panel-hint', t('lord.rewardsHint')));
      for (const id of LORD_REWARD_IDS) {
        if (id === 'town_rights' && p.townRights) continue;
        const def = LORD_REWARDS[id];
        const row = el('div', 'tech-row');
        const info = el('div', 'tech-info');
        info.append(el('div', 'tech-name', t(`favor.${id}`)), el('div', 'tech-desc', t(`favor.${id}.desc`)));
        const b = button(`⭐ ${def.cost}`, () => this.actions.spendFavor(id), 'btn btn-ok');
        b.disabled = p.favor < def.cost;
        row.append(info, b);
        parts.push(row);
      }
      if (p.tier >= 2) parts.push(el('p', 'panel-hint', t('lord.taxHint', { tax: Math.ceil(state.citizens.length * 0.3), silver: Math.floor(state.resources.silver) })));
    }

    // ---- Başarımlar ----
    const got = ACHIEVEMENT_IDS.filter((id) => p.achievements[id] !== undefined).length;
    parts.push(section(t('progress.achievements', { got, total: ACHIEVEMENT_IDS.length })));
    for (const id of ACHIEVEMENT_IDS) {
      const done = p.achievements[id] !== undefined;
      parts.push(statRow(`${done ? '🏆' : '·'} ${t(`ach.${id}`)}`, done ? t('progress.year', { year: Math.floor(p.achievements[id]! / TICKS_PER_YEAR) + 1 }) : '', done ? '' : 'muted'));
    }
    this.body.replaceChildren(...parts);
  }
}
