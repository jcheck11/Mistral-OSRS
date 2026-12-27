export const SKILLS = {
  woodcutting: { name: 'Woodcutting' },
  mining: { name: 'Mining' },
  fishing: { name: 'Fishing' },
  cooking: { name: 'Cooking' },
};
export const MAX_SKILL_LEVEL = 99;
export const FISH_HEAL = 20;
export const POTION_PRICE = 35;
export const SELL_PRICES = { logs: 3, ore: 5 };

export const WEAPONS = [
  { name: 'Worn sword', bonus: 0, color: '#d9e1df' },
  { name: 'Copper blade', bonus: 4, color: '#e09a5f', cost: { gold: 100, ore: 6, logs: 4 } },
  { name: 'Star iron blade', bonus: 10, color: '#9fe3ff', cost: { gold: 600, ore: 12, logs: 8, starIron: 1 } },
];

export const ARMOURS = [
  { name: 'Traveller garb', bonus: 0, color: '#356b83' },
  { name: 'Copper mail', bonus: 2, color: '#a8663b', cost: { gold: 120, ore: 8 } },
  { name: 'Star iron mail', bonus: 5, color: '#5d7fa8', cost: { gold: 700, ore: 16, starIron: 1 } },
];

const ITEM_NAMES = { gold: 'gold', ore: 'ore', logs: 'logs', starIron: 'star iron', cookedFish: 'cooked fish' };

// "records" are lifetime totals; "items" are handed over when the quest is turned in.
export const QUESTS = [
  {
    title: 'Slime season',
    brief: 'Moss slimes are smothering the road. Defeat three of them, then come back to me.',
    done: 'The road is clear again. Take this for your trouble.',
    records: { slimes: 3 },
    reward: { gold: 60, xp: 60 },
  },
  {
    title: 'Provisions for the deep',
    brief: 'Nobody should enter the crypt hungry. Fish the pond, cook your catch on my campfire, and bring me three cooked fish and five logs.',
    done: 'A proper meal and a warm fire. Take these potions for the road ahead.',
    items: { cookedFish: 3, logs: 5 },
    reward: { gold: 80, xp: 100, potions: 2 },
  },
  {
    title: 'The Sunken Crypt',
    brief: 'Now for the crypt in the northeast. Gather its three sigils, defeat the Barrow King, and open his reward chest. Torben can forge star iron into fine gear.',
    done: 'The Barrow King is gone! The whole vale owes you a debt.',
    records: { cryptClears: 1 },
    reward: { gold: 200, xp: 200 },
  },
  {
    title: 'Old Mossjaw',
    brief: 'One terror remains. Old Mossjaw stalks the southeast, beyond the pond. Go well armoured, and bring food.',
    done: 'Old Mossjaw, beaten! You are the champion of Emerald Vale. Keep this star iron.',
    records: { mossjaw: 1 },
    reward: { gold: 400, xp: 400, starIron: 1 },
  },
];

const RECORD_NAMES = { slimes: 'moss slimes defeated', cryptClears: 'crypt chest opened', mossjaw: 'boss defeated' };

export function skillXpForNextLevel(level) {
  return 40 + level * 20;
}

export function grantSkillXp(skill, amount) {
  if (skill.level >= MAX_SKILL_LEVEL) return 0;
  skill.xp += amount;
  let gained = 0;
  while (skill.level < MAX_SKILL_LEVEL && skill.xp >= skillXpForNextLevel(skill.level)) {
    skill.xp -= skillXpForNextLevel(skill.level);
    skill.level += 1;
    gained += 1;
  }
  if (skill.level >= MAX_SKILL_LEVEL) skill.xp = 0;
  return gained;
}

export function gatherDuration(level) {
  return Math.max(700, 1800 - (level - 1) * 60);
}

export function burnChance(level) {
  return Math.max(0, 0.35 - (level - 1) * 0.035);
}

export function canAfford(wallet, cost) {
  return Object.entries(cost).every(([item, amount]) => (wallet[item] || 0) >= amount);
}

export function payCost(wallet, cost) {
  if (!canAfford(wallet, cost)) return false;
  for (const [item, amount] of Object.entries(cost)) wallet[item] -= amount;
  return true;
}

export function describeCost(cost) {
  return Object.entries(cost).map(([item, amount]) => `${amount} ${ITEM_NAMES[item]}`).join(', ');
}

export function questStatus(quest, records, items) {
  const steps = [
    ...Object.entries(quest.records || {}).map(([key, need]) => ({ label: RECORD_NAMES[key], have: records[key] || 0, need })),
    ...Object.entries(quest.items || {}).map(([key, need]) => ({ label: ITEM_NAMES[key], have: items[key] || 0, need })),
  ];
  return {
    complete: steps.every((step) => step.have >= step.need),
    text: steps.map((step) => `${step.label} ${Math.min(step.have, step.need)} / ${step.need}`).join(', '),
  };
}
