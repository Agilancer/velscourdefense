// The red dots mean "you can do something here now", never just "something new" (cards have their NEW pill for that):
// a reward to claim, a free pack, a squad hero who can level, ascend or awaken, an open squad place a
// benched hero could fill, a Bastion Work you can afford, a mode with entries left.
import { loginReady, hourlyReady, quests, achievementReady } from './rewards.js';
import { PACKS, canOpen } from './gacha.js';
import { canLevel, canAscend } from './upgrade.js';
import { RESEARCH, researchCost } from './research.js';
import { CARDS } from '../data/cards.js';
import { SQUAD_MAX } from './progress.js';
import { unitDef, ownedHeroes } from './power.js';
import { MODES, entriesLeft } from './modes.js';

/** A hero card worth a dot: one who fights in the squad and can level, ascend or awaken with what is in hand (the
 * bench is left alone: with a little essence every 1-star hero could ascend, and a dot on every card says nothing). */
export function heroDot(save, id) {
  return save.squad.includes(id) && (canLevel(save, id) || canAscend(save, id));
}
/** A pack that opens without spending shards (the daily pack, a ticket, a credit). */
export const freeOpen = (save, pack) => { const h = canOpen(save, pack); return !!h && h !== 'shards'; };
export function badges(save) {
  const q = quests(save);
  return {
    rewards: loginReady(save) || hourlyReady(save).hours >= 1 || q.some((x) => x.done && !x.claimed) || achievementReady(save).length > 0,
    summon: PACKS.some((p) => freeOpen(save, p)),
    collection: ownedHeroes(save).some((id) => heroDot(save, id)),
    squad: save.squad.filter((id) => save.cards['h:' + id]?.n > 0).length < SQUAD_MAX && ownedHeroes(save).some((id) => !save.squad.includes(id)),
    works: Object.keys(RESEARCH).some((k) => (save.research[k] || 0) < RESEARCH[k].max && save.gold >= researchCost(k, save.research[k] || 0)),
    modes: save.frontier >= 6 && MODES.some((m) => m.kind !== 'endless' && entriesLeft(save, m.id) > 0),
  };
}
export { unitDef, ownedHeroes, CARDS };
