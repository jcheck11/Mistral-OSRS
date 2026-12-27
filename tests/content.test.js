import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARMOURS,
  MAX_SKILL_LEVEL,
  QUESTS,
  WEAPONS,
  burnChance,
  gatherDuration,
  grantSkillXp,
  payCost,
  questStatus,
} from '../src/content.js';

test('skills level up, carry leftover experience, and stop at the cap', () => {
  const skill = { level: 1, xp: 50 };
  assert.equal(grantSkillXp(skill, 20), 1);
  assert.deepEqual(skill, { level: 2, xp: 10 });
  const nearCap = { level: MAX_SKILL_LEVEL - 1, xp: 0 };
  assert.equal(grantSkillXp(nearCap, 1e6), 1);
  assert.deepEqual(nearCap, { level: MAX_SKILL_LEVEL, xp: 0 });
});

test('higher skill levels work faster and burn less', () => {
  assert.ok(gatherDuration(10) < gatherDuration(1));
  assert.ok(gatherDuration(MAX_SKILL_LEVEL) > 0);
  assert.ok(burnChance(5) < burnChance(1));
  assert.equal(burnChance(MAX_SKILL_LEVEL), 0);
});

test('costs are only paid in full', () => {
  const wallet = { ore: 6, logs: 1 };
  assert.equal(payCost(wallet, { ore: 6, logs: 4 }), false);
  assert.deepEqual(wallet, { ore: 6, logs: 1 });
  assert.equal(payCost(wallet, { ore: 6 }), true);
  assert.equal(wallet.ore, 0);
});

test('each gear tier improves on the last and has a price', () => {
  for (const list of [WEAPONS, ARMOURS]) {
    for (let index = 1; index < list.length; index += 1) {
      assert.ok(list[index].bonus > list[index - 1].bonus);
      assert.ok(list[index].cost.gold > 0);
    }
  }
});

test('quest progress covers records and items', () => {
  assert.deepEqual(questStatus(QUESTS[0], { slimes: 1 }, {}), { complete: false, text: 'moss slimes defeated 1 / 3' });
  assert.equal(questStatus(QUESTS[1], {}, { cookedFish: 3, logs: 4 }).complete, false);
  assert.equal(questStatus(QUESTS[1], {}, { cookedFish: 3, logs: 5 }).complete, true);
});
