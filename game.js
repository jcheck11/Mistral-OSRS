import {
  TILE_SIZE,
  applyDamage,
  cellCenter,
  chooseSpreadCells,
  clamp,
  createRng,
  distance,
  distanceToSegment,
  findOpenCells,
  findPath,
  generateMaze,
  grantXp,
  hasLineOfSight,
  isWallAt,
  targetsInRange,
  worldToCell,
  xpForNextLevel,
} from './src/logic.js';
import {
  ARMOURS,
  FISH_HEAL,
  MAX_SKILL_LEVEL,
  POTION_PRICE,
  QUESTS,
  SELL_PRICES,
  SKILLS,
  WEAPONS,
  burnChance,
  canAfford,
  describeCost,
  gatherDuration,
  grantSkillXp,
  payCost,
  questStatus,
  skillXpForNextLevel,
} from './src/content.js';

const canvas = document.querySelector('#game');
const context = canvas.getContext('2d');
const ui = {
  level: document.querySelector('#level'),
  xpText: document.querySelector('#xp-text'),
  xpBar: document.querySelector('#xp-bar'),
  hpText: document.querySelector('#hp-text'),
  hpBar: document.querySelector('#hp-bar'),
  gold: document.querySelector('#gold'),
  potions: document.querySelector('#potions'),
  sigils: document.querySelector('#sigils'),
  relics: document.querySelector('#relics'),
  location: document.querySelector('#location'),
  objective: document.querySelector('#objective'),
  saveStatus: document.querySelector('#save-status'),
  dialog: document.querySelector('#dialog'),
  dialogTitle: document.querySelector('#dialog-title'),
  dialogText: document.querySelector('#dialog-text'),
  dialogOptions: document.querySelector('#dialog-options'),
  dialogClose: document.querySelector('#dialog-close'),
  skills: document.querySelector('#skills'),
  logs: document.querySelector('#logs'),
  ore: document.querySelector('#ore'),
  rawFish: document.querySelector('#raw-fish'),
  cookedFish: document.querySelector('#cooked-fish'),
  weapon: document.querySelector('#weapon'),
  armour: document.querySelector('#armour'),
};

const OVERWORLD_WIDTH = 1600;
const OVERWORLD_HEIGHT = 1000;
const SAVE_KEY = 'mistral-osrs-save-v1';
const ROAD = [{ x: 300, y: 500 }, { x: 650, y: 500 }, { x: 950, y: 350 }, { x: 1320, y: 220 }];
const keys = new Set();
const camera = { x: 0, y: 0 };
const floaters = [];
const particles = [];
const player = {
  x: 300,
  y: 500,
  radius: 14,
  hp: 100,
  maxHp: 100,
  damage: 12,
  defense: 2,
  level: 1,
  xp: 0,
  gold: 0,
  attackCooldown: 0,
  facing: { x: 1, y: 0 },
  inventory: { potions: 2, sigils: 0, starIron: 0, logs: 0, ore: 0, rawFish: 0, cookedFish: 0 },
  skills: Object.fromEntries(Object.keys(SKILLS).map((key) => [key, { level: 1, xp: 0 }])),
  weapon: 0,
  armour: 0,
  quest: 0,
  records: { slimes: 0, cryptClears: 0, mossjaw: 0 },
};
const skillFields = {};
for (const [key, skill] of Object.entries(SKILLS)) {
  const row = document.createElement('div');
  const label = document.createElement('dt');
  skillFields[key] = document.createElement('dd');
  label.textContent = skill.name;
  row.append(label, skillFields[key]);
  ui.skills.append(row);
}
let enemyId = 0;
let mode = 'overworld';
let crypt = null;
let elapsed = 0;
let lastFrame = 0;
let attackAnimation = 0;
let message = '';
let messageUntil = 0;
let dialogOpen = false;
let dialogOpenedAt = 0;
let activity = null;
let lastSave = 0;

function makeEnemy(name, x, y, options = {}) {
  enemyId += 1;
  const hp = options.hp || 30;
  return {
    id: enemyId,
    name,
    x,
    y,
    homeX: x,
    homeY: y,
    hp,
    maxHp: hp,
    damage: options.damage || 5,
    speed: options.speed || 85,
    xp: options.xp || 25,
    gold: options.gold || 5,
    radius: options.radius || 16,
    kind: options.kind || 'slime',
    guardian: Boolean(options.guardian),
    boss: Boolean(options.boss),
    active: options.active !== false,
    dead: false,
    attackCooldown: 0,
    think: 0,
    path: [],
    respawnDelay: options.respawnDelay || 20000,
    respawnAt: 0,
  };
}

function createOverworld() {
  const random = createRng(7331);
  const trees = [];
  const rocks = [];
  const decorations = [];
  for (let index = 0; index < 150; index += 1) {
    decorations.push({
      x: random() * OVERWORLD_WIDTH,
      y: random() * OVERWORLD_HEIGHT,
      radius: 2 + random() * 7,
      light: random() > 0.5,
    });
  }
  for (let index = 0; index < 95; index += 1) {
    const tree = { x: 35 + random() * (OVERWORLD_WIDTH - 70), y: 35 + random() * (OVERWORLD_HEIGHT - 70), radius: 17 + random() * 9 };
    if (distance(tree, player) > 120 && distance(tree, { x: 1320, y: 220 }) > 130 && distance(tree, { x: 430, y: 500 }) > 90) trees.push(tree);
  }
  for (let index = 0; index < 28; index += 1) {
    const rock = { x: 60 + random() * (OVERWORLD_WIDTH - 120), y: 60 + random() * (OVERWORLD_HEIGHT - 120), radius: 10 + random() * 10 };
    if (distance(rock, player) > 90 && distance(rock, { x: 1320, y: 220 }) > 110 && distance(rock, { x: 430, y: 500 }) > 80 && distance(rock, { x: 590, y: 630 }) > 80) rocks.push(rock);
  }
  const pond = { x: 1050, y: 760, radiusX: 150, radiusY: 90 };
  const npc = { x: 430, y: 500, name: 'Mira', color: '#8c5b8f', talked: false };
  const smith = { x: 560, y: 400, name: 'Torben', color: '#7a5230' };
  const campfire = { x: 400, y: 600 };
  const entrance = { x: 1320, y: 220 };
  const dummy = { x: 590, y: 630, radius: 20, hp: 9999, maxHp: 9999 };
  const enemies = [
    makeEnemy('Moss slime', 730, 450, { hp: 34, damage: 5, xp: 35, gold: 8, kind: 'slime' }),
    makeEnemy('Moss slime', 820, 540, { hp: 34, damage: 5, xp: 35, gold: 8, kind: 'slime' }),
    makeEnemy('Vale rat', 970, 390, { hp: 42, damage: 7, speed: 110, xp: 48, gold: 12, radius: 14, kind: 'rat' }),
    makeEnemy('Vale rat', 1080, 480, { hp: 42, damage: 7, speed: 110, xp: 48, gold: 12, radius: 14, kind: 'rat' }),
    makeEnemy('Stoneback beetle', 760, 790, { hp: 65, damage: 9, speed: 65, xp: 70, gold: 20, radius: 19, kind: 'beetle' }),
    makeEnemy('Stoneback beetle', 1190, 670, { hp: 65, damage: 9, speed: 65, xp: 70, gold: 20, radius: 19, kind: 'beetle' }),
    makeEnemy('Moss slime', 1370, 430, { hp: 34, damage: 5, xp: 35, gold: 8, kind: 'slime' }),
    makeEnemy('Old Mossjaw', 1420, 840, { hp: 280, damage: 17, speed: 78, xp: 350, gold: 150, radius: 30, kind: 'mossjaw', respawnDelay: 90000 }),
  ];
  const shore = 60;
  // Scenery must not block the road, the pond and its shore, or anything that stands in the world.
  const clearings = [
    ...[npc, smith, campfire, dummy].map((spot) => ({ ...spot, radius: 45 })),
    { x: entrance.x - 75, y: entrance.y + 70, radius: 30 },
    ...enemies.map((enemy) => ({ x: enemy.homeX, y: enemy.homeY, radius: enemy.radius + 20 })),
  ];
  const isClear = (item) => clearings.every((spot) => distance(item, spot) >= item.radius + spot.radius)
    && ROAD.slice(1).every((point, index) => distanceToSegment(item, ROAD[index], point) >= item.radius + 37)
    && ((item.x - pond.x) / (pond.radiusX + shore + item.radius)) ** 2 + ((item.y - pond.y) / (pond.radiusY + shore + item.radius)) ** 2 >= 1;
  const asResource = (item) => ({ ...item, remaining: 3, readyAt: 0 });
  return {
    trees: trees.filter(isClear).map(asResource),
    rocks: rocks.filter((rock) => isClear(rock) && trees.every((tree) => distance(rock, tree) >= rock.radius + tree.radius)).map(asResource),
    decorations,
    pond,
    npc,
    smith,
    campfire,
    entrance,
    dummy,
    enemies,
  };
}

const overworld = createOverworld();

function showMessage(text, duration = 2400) {
  message = text;
  messageUntil = elapsed + duration;
}

function showDialog(title, text, options = []) {
  dialogOpen = true;
  dialogOpenedAt = performance.now();
  activity = null;
  ui.dialogTitle.textContent = title;
  ui.dialogText.textContent = text;
  ui.dialogOptions.replaceChildren(...options.map((option) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = option.label;
    button.disabled = Boolean(option.disabled);
    button.addEventListener('click', option.action);
    return button;
  }));
  ui.dialog.hidden = false;
  ui.dialogClose.focus();
  keys.clear();
}

function closeDialog() {
  dialogOpen = false;
  ui.dialog.hidden = true;
}

function updateObjective() {
  if (mode === 'overworld') {
    ui.location.textContent = 'Emerald Vale';
    const quest = QUESTS[player.quest];
    if (!overworld.npc.talked) {
      ui.objective.textContent = 'Explore Emerald Vale, speak with Mira, and find the crypt entrance.';
    } else if (!quest) {
      ui.objective.textContent = 'Champion of Emerald Vale. Raise your skills and brave the crypt for more star iron.';
    } else {
      const status = questStatus(quest, player.records, player.inventory);
      ui.objective.textContent = status.complete ? `${quest.title}: return to Mira for your reward.` : `${quest.title}: ${status.text}.`;
    }
    return;
  }
  ui.location.textContent = 'The Sunken Crypt';
  if (crypt.chestOpened) {
    ui.objective.textContent = 'Claimed the crypt reward. Return to the entrance portal.';
  } else if (crypt.bossDefeated) {
    ui.objective.textContent = 'The Barrow King is defeated. Open the reward chest.';
  } else if (player.inventory.sigils >= 3) {
    ui.objective.textContent = 'The seal is broken. Defeat the Barrow King at the far end of the crypt.';
  } else {
    ui.objective.textContent = `Defeat the sigil guardians and explore the maze (${player.inventory.sigils} / 3 sigils).`;
  }
}

function updateHud() {
  ui.level.textContent = `Level ${player.level}`;
  ui.xpText.textContent = `${player.xp} / ${xpForNextLevel(player.level)} XP`;
  ui.xpBar.style.width = `${Math.min(100, (player.xp / xpForNextLevel(player.level)) * 100)}%`;
  ui.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  ui.hpBar.style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
  ui.gold.textContent = String(player.gold);
  ui.potions.textContent = String(player.inventory.potions);
  ui.sigils.textContent = `${player.inventory.sigils} / 3`;
  ui.relics.textContent = String(player.inventory.starIron);
  for (const key of ['logs', 'ore', 'rawFish', 'cookedFish']) ui[key].textContent = String(player.inventory[key]);
  for (const [key, field] of Object.entries(skillFields)) {
    const skill = player.skills[key];
    field.textContent = skill.level >= MAX_SKILL_LEVEL ? `${skill.level} (max)` : `${skill.level} (${skill.xp} / ${skillXpForNextLevel(skill.level)})`;
  }
  ui.weapon.textContent = WEAPONS[player.weapon].name;
  ui.armour.textContent = ARMOURS[player.armour].name;
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      level: player.level,
      xp: player.xp,
      hp: player.hp,
      maxHp: player.maxHp,
      damage: player.damage,
      defense: player.defense,
      gold: player.gold,
      inventory: player.inventory,
      skills: player.skills,
      weapon: player.weapon,
      armour: player.armour,
      quest: player.quest,
      records: player.records,
      talked: overworld.npc.talked,
    }));
    ui.saveStatus.textContent = 'Progress saved';
    lastSave = elapsed;
  } catch {
    ui.saveStatus.textContent = 'Progress could not be saved';
  }
}

function loadGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!saved) return;
    for (const key of ['xp', 'defense', 'gold']) {
      if (Number.isFinite(saved[key]) && saved[key] >= 0) player[key] = saved[key];
    }
    for (const key of ['level', 'maxHp', 'damage']) {
      if (Number.isFinite(saved[key]) && saved[key] > 0) player[key] = saved[key];
    }
    if (Number.isFinite(saved.hp) && saved.hp > 0) player.hp = Math.min(saved.hp, player.maxHp);
    if (saved.inventory) {
      for (const key of ['potions', 'starIron', 'logs', 'ore', 'rawFish', 'cookedFish']) {
        if (Number.isFinite(saved.inventory[key]) && saved.inventory[key] >= 0) player.inventory[key] = saved.inventory[key];
      }
    }
    player.inventory.sigils = 0;
    for (const key of Object.keys(SKILLS)) {
      const skill = saved.skills?.[key];
      if (Number.isInteger(skill?.level) && skill.level >= 1 && skill.level <= MAX_SKILL_LEVEL) player.skills[key].level = skill.level;
      if (Number.isFinite(skill?.xp) && skill.xp >= 0) player.skills[key].xp = skill.xp;
    }
    if (WEAPONS[saved.weapon]) player.weapon = saved.weapon;
    if (ARMOURS[saved.armour]) player.armour = saved.armour;
    if (Number.isInteger(saved.quest) && saved.quest >= 0 && saved.quest <= QUESTS.length) player.quest = saved.quest;
    if (saved.records) {
      for (const key of Object.keys(player.records)) {
        if (Number.isFinite(saved.records[key]) && saved.records[key] >= 0) player.records[key] = saved.records[key];
      }
    } else {
      // Older saves did not track clears, but every star iron came from a cleared crypt.
      player.records.cryptClears = player.inventory.starIron;
    }
    overworld.npc.talked = saved.talked === true;
  } catch {
    ui.saveStatus.textContent = 'Progress saves in this browser';
  }
}

function snapCamera() {
  const worldWidth = mode === 'crypt' ? crypt.maze.columns * TILE_SIZE : OVERWORLD_WIDTH;
  const worldHeight = mode === 'crypt' ? crypt.maze.rows * TILE_SIZE : OVERWORLD_HEIGHT;
  camera.x = clamp(player.x - canvas.width / 2, 0, Math.max(0, worldWidth - canvas.width));
  camera.y = clamp(player.y - canvas.height / 2, 0, Math.max(0, worldHeight - canvas.height));
}

function canStandOverworld(x, y, radius) {
  if (x < radius || y < radius || x > OVERWORLD_WIDTH - radius || y > OVERWORLD_HEIGHT - radius) return false;
  const pond = overworld.pond;
  const pondDistance = ((x - pond.x) ** 2) / ((pond.radiusX + radius) ** 2) + ((y - pond.y) ** 2) / ((pond.radiusY + radius) ** 2);
  if (pondDistance < 1) return false;
  return [...overworld.trees, ...overworld.rocks].every((obstacle) => distance({ x, y }, obstacle) >= radius + obstacle.radius);
}

function canStandCrypt(x, y, radius) {
  if (!crypt) return false;
  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8;
    if (isWallAt(crypt.maze, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)) return false;
  }
  return !isWallAt(crypt.maze, x, y);
}

function moveWithCollision(entity, dx, dy) {
  const canStand = mode === 'crypt' ? canStandCrypt : canStandOverworld;
  if (canStand(entity.x + dx, entity.y, entity.radius)) entity.x += dx;
  if (canStand(entity.x, entity.y + dy, entity.radius)) entity.y += dy;
}

function moveToward(entity, target, amount) {
  const length = distance(entity, target);
  if (length < 1 || amount <= 0) return;
  const dx = ((target.x - entity.x) / length) * Math.min(amount, length);
  const dy = ((target.y - entity.y) / length) * Math.min(amount, length);
  moveWithCollision(entity, dx, dy);
}

function addFloater(x, y, text, color) {
  floaters.push({ x, y, text, color, life: 900, maxLife: 900 });
}

function burst(x, y, color) {
  for (let index = 0; index < 8; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 90;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color, life: 450 + Math.random() * 250, maxLife: 700 });
  }
}

function updateEffects(dt) {
  for (const floater of floaters) {
    floater.life -= dt;
    floater.y -= dt * 0.035;
  }
  for (const particle of particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt / 1000;
    particle.y += particle.vy * dt / 1000;
    particle.vx *= 0.96;
    particle.vy *= 0.96;
  }
  for (let index = floaters.length - 1; index >= 0; index -= 1) if (floaters[index].life <= 0) floaters.splice(index, 1);
  for (let index = particles.length - 1; index >= 0; index -= 1) if (particles[index].life <= 0) particles.splice(index, 1);
}

function hurtPlayer(amount) {
  const dealt = Math.max(1, Math.round(amount - player.defense - ARMOURS[player.armour].bonus));
  activity = null;
  player.hp = Math.max(0, player.hp - dealt);
  addFloater(player.x, player.y - 32, `-${dealt}`, '#ff9a8f');
  if (player.hp <= 0) handleDeath();
}

function handleDeath() {
  const lostGold = Math.floor(player.gold * 0.1);
  player.gold -= lostGold;
  player.hp = player.maxHp;
  if (mode === 'crypt') {
    enterCrypt();
    showMessage(`You were defeated and lost ${lostGold} gold. A new crypt run begins.`, 5000);
  } else {
    player.x = 300;
    player.y = 500;
    showMessage(`You were defeated and lost ${lostGold} gold. Mira helped you recover.`, 4000);
    snapCamera();
  }
  updateObjective();
  saveGame();
}

function defeatEnemy(enemy) {
  const notes = [];
  enemy.dead = true;
  enemy.hp = 0;
  player.gold += enemy.gold;
  const levels = grantXp(player, enemy.xp);
  burst(enemy.x, enemy.y, enemy.boss ? '#e4c77e' : '#b7d38a');
  if (mode === 'crypt') {
    if (enemy.guardian) {
      player.inventory.sigils += 1;
      if (player.inventory.sigils >= 3 && crypt.boss && !crypt.boss.active) {
        crypt.boss.active = true;
        notes.push('The three sigils blaze. The Barrow King awakens!');
      } else {
        notes.push(`Sigil recovered (${player.inventory.sigils} / 3).`);
      }
    } else if (enemy.boss) {
      crypt.bossDefeated = true;
      showDialog('The Barrow King falls', 'The crypt falls silent. A reward chest has appeared beside the throne. Press E beside it to claim your star iron.');
    } else if (Math.random() < 0.25) {
      player.inventory.potions += 1;
      notes.push('A healing potion was recovered.');
    }
  } else {
    enemy.respawnAt = elapsed + enemy.respawnDelay;
    if (enemy.kind === 'slime') player.records.slimes += 1;
    if (enemy.kind === 'mossjaw') {
      player.records.mossjaw += 1;
      notes.push('Old Mossjaw crashes to the ground!');
    }
  }
  if (levels > 0) notes.push(`Level ${player.level}! Health and damage increased.`);
  if (notes.length > 0) showMessage(notes.join(' '), 2500 + notes.length * 1200);
  updateObjective();
  updateHud();
  saveGame();
}

function attack() {
  if (dialogOpen || player.attackCooldown > 0) return;
  activity = null;
  player.attackCooldown = 360;
  attackAnimation = 180;
  const targets = mode === 'crypt'
    ? crypt.enemies.filter((enemy) => !enemy.dead && (!enemy.boss || enemy.active) && hasLineOfSight(crypt.maze, player, enemy))
    : overworld.enemies.filter((enemy) => !enemy.dead);
  let hit = false;
  for (const target of targetsInRange(player, targets, 82)) {
    const result = applyDamage(target, player.damage + WEAPONS[player.weapon].bonus + Math.floor(Math.random() * 5) - 2);
    hit = true;
    addFloater(target.x, target.y - target.radius - 12, `-${result.dealt}`, '#ffd27a');
    burst(target.x, target.y, '#e7c873');
    if (result.defeated) defeatEnemy(target);
  }
  if (mode === 'overworld' && distance(player, overworld.dummy) < 82 + overworld.dummy.radius) {
    hit = true;
    addFloater(overworld.dummy.x, overworld.dummy.y - 45, 'Training hit', '#f3e9cf');
    burst(overworld.dummy.x, overworld.dummy.y, '#b79855');
  }
  if (!hit) showMessage('No enemy in range.', 900);
}

function drinkPotion() {
  if (dialogOpen) return;
  if (player.inventory.potions <= 0) {
    showMessage('You have no healing potions.', 1200);
    return;
  }
  if (player.hp >= player.maxHp) {
    showMessage('Your health is already full.', 1200);
    return;
  }
  player.inventory.potions -= 1;
  player.hp = Math.min(player.maxHp, player.hp + 40);
  addFloater(player.x, player.y - 35, '+40', '#9ce6a0');
  showMessage('Healing potion used.', 1200);
  updateHud();
  saveGame();
}

function eatFish() {
  if (dialogOpen) return;
  if (player.inventory.cookedFish <= 0) {
    showMessage('You have no cooked fish.', 1200);
    return;
  }
  if (player.hp >= player.maxHp) {
    showMessage('Your health is already full.', 1200);
    return;
  }
  player.inventory.cookedFish -= 1;
  player.hp = Math.min(player.maxHp, player.hp + FISH_HEAL);
  addFloater(player.x, player.y - 35, `+${FISH_HEAL}`, '#9ce6a0');
  updateObjective();
  updateHud();
  saveGame();
}

function trainSkill(key, amount) {
  if (grantSkillXp(player.skills[key], amount) > 0) showMessage(`${SKILLS[key].name} level ${player.skills[key].level}!`, 2500);
}

const GATHERING = {
  tree: { skill: 'woodcutting', item: 'logs', xp: 20, text: '+1 log' },
  rock: { skill: 'mining', item: 'ore', xp: 22, text: '+1 ore' },
  pond: { skill: 'fishing', item: 'rawFish', xp: 20, text: '+1 raw fish' },
  campfire: { skill: 'cooking', item: 'cookedFish', xp: 25, text: '+1 cooked fish' },
};

function startActivity(type, target) {
  if (activity?.target === target) return;
  if (type === 'campfire' && player.inventory.rawFish <= 0) {
    showMessage('You need raw fish to cook. Try the pond to the east.', 1800);
    return;
  }
  activity = { type, target, progress: 0, duration: gatherDuration(player.skills[GATHERING[type].skill].level) };
}

function updateActivity(dt) {
  if (!activity) return;
  activity.progress += dt;
  if (activity.progress < activity.duration) return;
  const { type, target } = activity;
  const gathering = GATHERING[type];
  const skill = player.skills[gathering.skill];
  let finished = false;
  if (type === 'campfire') {
    player.inventory.rawFish -= 1;
    finished = player.inventory.rawFish <= 0;
  } else if (type !== 'pond') {
    target.remaining -= 1;
    if (target.remaining <= 0) {
      target.readyAt = elapsed + 25000;
      finished = true;
    }
  }
  if (type === 'campfire' && Math.random() < burnChance(skill.level)) {
    addFloater(player.x, player.y - 40, 'Burnt!', '#c9a08a');
  } else {
    player.inventory[gathering.item] += 1;
    addFloater(player.x, player.y - 40, gathering.text, '#d9f0b0');
    trainSkill(gathering.skill, gathering.xp);
  }
  activity.progress = 0;
  activity.duration = gatherDuration(skill.level);
  if (finished) activity = null;
  updateObjective();
  saveGame();
}

function restoreResources() {
  for (const resource of [...overworld.trees, ...overworld.rocks]) {
    if (resource.remaining <= 0 && elapsed >= resource.readyAt) resource.remaining = 3;
  }
}

function talkToMira() {
  const speaker = 'Mira, keeper of the vale';
  if (!overworld.npc.talked) {
    overworld.npc.talked = true;
    player.inventory.potions += 1;
    showDialog(speaker, `Welcome, adventurer. Take this potion. ${QUESTS[player.quest]?.brief || ''}`);
  } else {
    const quest = QUESTS[player.quest];
    if (!quest) {
      showDialog(speaker, 'The vale is safe because of you, champion. The crypt rearranges its tunnels each time you enter, so there is always more star iron to find.');
      return;
    }
    const status = questStatus(quest, player.records, player.inventory);
    if (!status.complete) {
      showDialog(quest.title, `${quest.brief} Progress: ${status.text}.`);
      return;
    }
    if (quest.items) payCost(player.inventory, quest.items);
    const { gold = 0, xp = 0, potions = 0, starIron = 0 } = quest.reward;
    player.gold += gold;
    player.inventory.potions += potions;
    player.inventory.starIron += starIron;
    const levels = grantXp(player, xp);
    player.quest += 1;
    const rewards = [`${gold} gold`, `${xp} XP`];
    if (potions) rewards.push(`${potions} potions`);
    if (starIron) rewards.push(`${starIron} star iron`);
    if (levels > 0) showMessage(`Level ${player.level}! Health and damage increased.`, 3500);
    const next = QUESTS[player.quest];
    showDialog(`Quest complete: ${quest.title}`, `${quest.done} You receive ${rewards.join(', ')}.${next ? ` ${next.brief}` : ''}`);
  }
  updateObjective();
  saveGame();
}

function openForge(text = 'Bring me ore, logs and star iron, and I will forge you something worth carrying.') {
  const refresh = (result) => {
    updateObjective();
    updateHud();
    saveGame();
    openForge(result);
  };
  const upgrade = (slot, list, stat) => {
    const next = list[player[slot] + 1];
    if (!next) return { label: `${list[player[slot]].name} (best available)`, disabled: true };
    const wallet = { gold: player.gold, ...player.inventory };
    return {
      label: `Forge ${next.name} (+${next.bonus} ${stat}): ${describeCost(next.cost)}`,
      disabled: !canAfford(wallet, next.cost),
      action: () => {
        const { gold = 0, ...materials } = next.cost;
        player.gold -= gold;
        payCost(player.inventory, materials);
        player[slot] += 1;
        refresh(`There. One ${next.name.toLowerCase()}, still warm from the anvil.`);
      },
    };
  };
  const sell = (item, name) => ({
    label: `Sell all ${name} (${player.inventory[item]} for ${player.inventory[item] * SELL_PRICES[item]} gold)`,
    disabled: player.inventory[item] <= 0,
    action: () => {
      player.gold += player.inventory[item] * SELL_PRICES[item];
      player.inventory[item] = 0;
      refresh('A fair trade.');
    },
  });
  showDialog('Torben, the smith', text, [
    upgrade('weapon', WEAPONS, 'damage'),
    upgrade('armour', ARMOURS, 'defence'),
    {
      label: `Buy a healing potion: ${POTION_PRICE} gold`,
      disabled: player.gold < POTION_PRICE,
      action: () => {
        player.gold -= POTION_PRICE;
        player.inventory.potions += 1;
        refresh('Drink it before you need it, not after.');
      },
    },
    sell('logs', 'logs'),
    sell('ore', 'ore'),
  ]);
}

function nearestResource() {
  let best = null;
  const consider = (type, target, label) => {
    const gap = distance(player, target) - target.radius;
    if (target.remaining > 0 && gap < 42 && (!best || gap < best.gap)) best = { type, target, label, gap };
  };
  for (const tree of overworld.trees) consider('tree', tree, 'Chop tree');
  for (const rock of overworld.rocks) consider('rock', rock, 'Mine rock');
  if (best) return best;
  const { pond } = overworld;
  const reach = player.radius + 30;
  const inReach = ((player.x - pond.x) / (pond.radiusX + reach)) ** 2 + ((player.y - pond.y) / (pond.radiusY + reach)) ** 2 < 1;
  return inReach ? { type: 'pond', target: pond, label: 'Fish in the pond' } : null;
}

function nearestInteraction() {
  if (mode === 'overworld') {
    if (distance(player, overworld.entrance) < 95) return { type: 'entrance', label: 'Enter the Sunken Crypt' };
    if (distance(player, overworld.npc) < 80) return { type: 'npc', label: `Talk to ${overworld.npc.name}` };
    if (distance(player, overworld.smith) < 80) return { type: 'smith', label: `Trade with ${overworld.smith.name}` };
    if (distance(player, overworld.campfire) < 65) return { type: 'campfire', target: overworld.campfire, label: 'Cook fish on the campfire' };
    return nearestResource();
  } else if (crypt) {
    if (distance(player, crypt.portal) < 75) return { type: 'exit', label: 'Return to Emerald Vale' };
    if (distance(player, crypt.chest) < 80) return { type: 'chest', label: crypt.bossDefeated ? 'Open the reward chest' : 'Inspect the sealed chest' };
  }
  return null;
}

function interact() {
  if (dialogOpen) return;
  const interaction = nearestInteraction();
  if (!interaction) {
    showMessage('Nothing to interact with here.', 1200);
    return;
  }
  if (interaction.type === 'entrance') {
    enterCrypt();
  } else if (interaction.type === 'npc') {
    talkToMira();
  } else if (interaction.type === 'smith') {
    openForge();
  } else if (GATHERING[interaction.type]) {
    startActivity(interaction.type, interaction.target);
  } else if (interaction.type === 'exit') {
    const completed = crypt.chestOpened;
    leaveCrypt(completed);
  } else if (interaction.type === 'chest') {
    if (!crypt.bossDefeated) {
      showMessage('The chest is sealed by the Barrow King.', 1800);
    } else if (!crypt.chestOpened) {
      crypt.chestOpened = true;
      player.inventory.starIron += 1;
      player.inventory.potions += 1;
      player.gold += 500;
      player.records.cryptClears += 1;
      if (grantXp(player, 500) > 0) showMessage(`Level ${player.level}! Health and damage increased.`, 3500);
      showDialog('Crypt reward', 'You found 1 star iron, 500 gold, 500 XP, and a healing potion. The entrance portal will take you back to Emerald Vale.');
      updateObjective();
      saveGame();
    } else {
      showMessage('The reward chest is empty.', 1200);
    }
  }
  updateHud();
}

function enterCrypt() {
  const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  const maze = generateMaze(21, 15, seed);
  const random = createRng(seed ^ 0x9e3779b9);
  const startCenter = cellCenter(maze.start);
  const exitCenter = cellCenter(maze.exit);
  const openCells = findOpenCells(maze).filter((cell) => {
    const center = cellCenter(cell);
    return distance(center, startCenter) > TILE_SIZE * 5 && !(cell.x === maze.exit.x && cell.y === maze.exit.y);
  });
  const guardianCells = chooseSpreadCells(openCells, 3, random, 5);
  const remainingCells = openCells.filter((cell) => !guardianCells.some((guardian) => guardian.x === cell.x && guardian.y === cell.y));
  const minionCells = chooseSpreadCells(remainingCells, 7, random, 3);
  const guardianNames = ['Rootbound Sentinel', 'Ashen Sentinel', 'Tidewrought Sentinel'];
  const enemies = guardianCells.map((cell, index) => {
    const center = cellCenter(cell);
    return makeEnemy(guardianNames[index] || 'Sigil Guardian', center.x, center.y, {
      hp: 70 + index * 15,
      damage: 8 + index * 2,
      speed: 72,
      xp: 120,
      gold: 40,
      radius: 18,
      kind: 'guardian',
      guardian: true,
    });
  });
  for (const cell of minionCells) {
    const center = cellCenter(cell);
    enemies.push(makeEnemy('Crypt skeleton', center.x, center.y, { hp: 38, damage: 7, speed: 82, xp: 55, gold: 14, kind: 'skeleton', radius: 15 }));
  }
  const boss = makeEnemy('Barrow King', exitCenter.x, exitCenter.y, {
    hp: 360,
    damage: 16,
    speed: 68,
    xp: 800,
    gold: 250,
    radius: 27,
    kind: 'boss',
    boss: true,
    active: false,
  });
  enemies.push(boss);
  crypt = {
    maze,
    enemies,
    boss,
    bossDefeated: false,
    chestOpened: false,
    portal: { x: startCenter.x - 32, y: startCenter.y - 32 },
    chest: { x: exitCenter.x - 32, y: exitCenter.y - 32, radius: 22 },
  };
  mode = 'crypt';
  activity = null;
  player.inventory.sigils = 0;
  player.x = startCenter.x + 35;
  player.y = startCenter.y + 35;
  player.hp = player.maxHp;
  snapCamera();
  updateObjective();
  updateHud();
  showMessage('Find the three sigil guardians. Press E at the portal to leave.', 4200);
  saveGame();
}

function leaveCrypt(completed) {
  mode = 'overworld';
  crypt = null;
  player.x = overworld.entrance.x - 75;
  player.y = overworld.entrance.y + 70;
  player.hp = player.maxHp;
  player.inventory.sigils = 0;
  snapCamera();
  updateObjective();
  updateHud();
  showMessage(completed ? 'You escaped with the crypt reward.' : 'You left the crypt. Unfinished sigils were lost.', 3000);
  saveGame();
}

function updateOverworld(dt) {
  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (dx || dy) {
    activity = null;
    const length = Math.hypot(dx, dy);
    player.facing = { x: dx / length, y: dy / length };
    moveWithCollision(player, (dx / length) * 220 * dt / 1000, (dy / length) * 220 * dt / 1000);
  }
  updateActivity(dt);
  restoreResources();
  for (const enemy of overworld.enemies) {
    if (enemy.dead) {
      if (enemy.respawnAt && elapsed >= enemy.respawnAt) {
        enemy.dead = false;
        enemy.hp = enemy.maxHp;
        enemy.x = enemy.homeX;
        enemy.y = enemy.homeY;
      }
      continue;
    }
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    const playerDistance = distance(enemy, player);
    if (playerDistance >= 280) moveToward(enemy, { x: enemy.homeX, y: enemy.homeY }, enemy.speed * dt / 1000);
    else if (playerDistance > enemy.radius + player.radius) moveToward(enemy, player, enemy.speed * dt / 1000);
    if (playerDistance < enemy.radius + player.radius + 12 && enemy.attackCooldown <= 0) {
      hurtPlayer(enemy.damage);
      enemy.attackCooldown = 1100;
    }
  }
}

function updateCrypt(dt) {
  const activeCrypt = crypt;
  let dx = 0;
  let dy = 0;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    player.facing = { x: dx / length, y: dy / length };
    moveWithCollision(player, (dx / length) * 210 * dt / 1000, (dy / length) * 210 * dt / 1000);
  }
  for (const enemy of activeCrypt.enemies) {
    if (crypt !== activeCrypt) return;
    if (enemy.dead || (enemy.boss && !enemy.active)) continue;
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    const playerDistance = distance(enemy, player);
    const aggroRange = enemy.boss ? 650 : 340;
    if (playerDistance > aggroRange) {
      enemy.path = [];
      continue;
    }
    enemy.think -= dt;
    if (enemy.think <= 0 || enemy.path.length === 0) {
      enemy.path = findPath(activeCrypt.maze, worldToCell(enemy.x, enemy.y), worldToCell(player.x, player.y));
      enemy.think = 350 + Math.random() * 250;
    }
    let target = player;
    if (enemy.path.length > 1) {
      const next = cellCenter(enemy.path[1]);
      if (distance(enemy, next) < 12) enemy.path.shift();
      target = enemy.path.length > 1 ? cellCenter(enemy.path[1]) : player;
    }
    if (distance(enemy, target) > 5) moveToward(enemy, target, enemy.speed * dt / 1000);
    if (playerDistance < enemy.radius + player.radius + 12 && enemy.attackCooldown <= 0 && hasLineOfSight(activeCrypt.maze, enemy, player)) {
      hurtPlayer(enemy.damage);
      if (crypt !== activeCrypt) return;
      enemy.attackCooldown = enemy.boss ? 850 : 1200;
    }
  }
}

function updateCamera(dt) {
  const worldWidth = mode === 'crypt' ? crypt.maze.columns * TILE_SIZE : OVERWORLD_WIDTH;
  const worldHeight = mode === 'crypt' ? crypt.maze.rows * TILE_SIZE : OVERWORLD_HEIGHT;
  const targetX = clamp(player.x - canvas.width / 2, 0, Math.max(0, worldWidth - canvas.width));
  const targetY = clamp(player.y - canvas.height / 2, 0, Math.max(0, worldHeight - canvas.height));
  const blend = Math.min(1, dt / 140);
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;
}

function update(dt) {
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  attackAnimation = Math.max(0, attackAnimation - dt);
  updateEffects(dt);
  if (!dialogOpen) {
    if (mode === 'crypt') updateCrypt(dt);
    else updateOverworld(dt);
  }
  updateCamera(dt);
  updateHud();
  if (elapsed - lastSave > 5000) saveGame();
}

function drawStump(tree) {
  context.fillStyle = '#69503a';
  context.fillRect(tree.x - 9, tree.y + 8, 18, 14);
  context.fillStyle = '#b08b5e';
  context.beginPath();
  context.ellipse(tree.x, tree.y + 8, 9, 5, 0, 0, Math.PI * 2);
  context.fill();
}

function drawCampfire() {
  const { x, y } = overworld.campfire;
  const flicker = Math.sin(elapsed / 90) * 3;
  context.fillStyle = 'rgba(255, 190, 90, 0.16)';
  context.beginPath();
  context.arc(x, y, 42 + flicker, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#69503a';
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(x - 17, y + 13);
  context.lineTo(x + 17, y + 5);
  context.moveTo(x + 17, y + 13);
  context.lineTo(x - 17, y + 5);
  context.stroke();
  for (const [color, size] of [['#e2793f', 1], ['#ffd27a', 0.55]]) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x - 13 * size, y + 6);
    context.quadraticCurveTo(x - 10 * size, y - 10 * size, x + flicker * size, y - (26 + flicker) * size);
    context.quadraticCurveTo(x + 13 * size, y - 8 * size, x + 13 * size, y + 6);
    context.fill();
  }
}

function drawAnvil() {
  const x = overworld.smith.x + 38;
  const y = overworld.smith.y + 12;
  context.fillStyle = '#69503a';
  context.fillRect(x - 10, y, 20, 14);
  context.fillStyle = '#4c5560';
  context.fillRect(x - 17, y - 10, 34, 8);
  context.fillRect(x - 7, y - 3, 14, 5);
}

function drawActivity() {
  if (!activity) return;
  context.fillStyle = '#151a18';
  context.fillRect(player.x - 24, player.y + 28, 48, 7);
  context.fillStyle = '#9ce6a0';
  context.fillRect(player.x - 23, player.y + 29, 46 * Math.min(1, activity.progress / activity.duration), 5);
}

function drawTree(tree) {
  if (tree.remaining <= 0) {
    drawStump(tree);
    return;
  }
  context.fillStyle = 'rgba(20, 35, 24, 0.25)';
  context.beginPath();
  context.ellipse(tree.x + 5, tree.y + 15, tree.radius + 8, 10, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#69503a';
  context.fillRect(tree.x - 5, tree.y, 10, 25);
  context.fillStyle = '#2f6745';
  context.beginPath();
  context.arc(tree.x, tree.y - 8, tree.radius, 0, Math.PI * 2);
  context.arc(tree.x - tree.radius * 0.65, tree.y + 3, tree.radius * 0.72, 0, Math.PI * 2);
  context.arc(tree.x + tree.radius * 0.65, tree.y + 2, tree.radius * 0.78, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#4b8755';
  context.beginPath();
  context.arc(tree.x - 5, tree.y - 14, tree.radius * 0.55, 0, Math.PI * 2);
  context.fill();
}

function drawRock(rock) {
  context.fillStyle = 'rgba(20, 28, 25, 0.25)';
  context.beginPath();
  context.ellipse(rock.x + 4, rock.y + 8, rock.radius + 5, 7, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = rock.remaining > 0 ? '#7c8580' : '#5f6762';
  context.beginPath();
  context.arc(rock.x, rock.y, rock.radius, 0, Math.PI * 2);
  context.fill();
  if (rock.remaining <= 0) return;
  context.fillStyle = '#a1a79a';
  context.beginPath();
  context.arc(rock.x - 4, rock.y - 5, rock.radius * 0.55, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#e09a5f';
  context.fillRect(rock.x + 2, rock.y, 4, 4);
  context.fillRect(rock.x - 6, rock.y + 3, 3, 3);
}

function drawEntrance() {
  const { x, y } = overworld.entrance;
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  context.beginPath();
  context.ellipse(x, y + 35, 55, 15, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#596067';
  context.fillRect(x - 48, y - 45, 96, 85);
  context.fillStyle = '#303944';
  context.beginPath();
  context.arc(x, y - 5, 31, Math.PI, 0);
  context.lineTo(x + 31, y + 40);
  context.lineTo(x - 31, y + 40);
  context.closePath();
  context.fill();
  context.strokeStyle = '#8bc7c0';
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y - 5, 37, Math.PI, 0);
  context.stroke();
  context.fillStyle = '#b9f3df';
  context.font = 'bold 14px system-ui';
  context.textAlign = 'center';
  context.fillText('SUNKEN CRYPT', x, y - 62);
}

function drawNpc(npc) {
  context.fillStyle = 'rgba(0, 0, 0, 0.25)';
  context.beginPath();
  context.ellipse(npc.x, npc.y + 20, 18, 7, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = npc.color;
  context.beginPath();
  context.moveTo(npc.x - 15, npc.y + 20);
  context.lineTo(npc.x - 10, npc.y - 12);
  context.lineTo(npc.x + 10, npc.y - 12);
  context.lineTo(npc.x + 15, npc.y + 20);
  context.closePath();
  context.fill();
  context.fillStyle = '#e0b58c';
  context.beginPath();
  context.arc(npc.x, npc.y - 22, 10, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#e5d7b5';
  context.font = '13px system-ui';
  context.textAlign = 'center';
  context.fillText(npc.name, npc.x, npc.y - 43);
}

function drawDummy() {
  const dummy = overworld.dummy;
  context.fillStyle = 'rgba(0, 0, 0, 0.25)';
  context.beginPath();
  context.ellipse(dummy.x, dummy.y + 28, 25, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#8c6844';
  context.fillRect(dummy.x - 5, dummy.y - 5, 10, 38);
  context.fillRect(dummy.x - 25, dummy.y + 2, 50, 8);
  context.fillStyle = '#c29a5d';
  context.beginPath();
  context.arc(dummy.x, dummy.y - 18, 15, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#6b4b35';
  context.lineWidth = 3;
  context.beginPath();
  context.arc(dummy.x, dummy.y - 18, 8, 0, Math.PI * 2);
  context.stroke();
}

function drawEnemy(enemy) {
  if (enemy.dead) return;
  if (enemy.boss && !enemy.active) {
    context.save();
    context.globalAlpha = 0.45;
    context.fillStyle = '#171b27';
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius + 5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#8bc7c0';
    context.lineWidth = 2;
    context.stroke();
    context.restore();
    return;
  }
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  context.beginPath();
  context.ellipse(enemy.x, enemy.y + enemy.radius * 0.7, enemy.radius + 5, 7, 0, 0, Math.PI * 2);
  context.fill();
  if (enemy.kind === 'slime') {
    context.fillStyle = '#72a85b';
    context.beginPath();
    context.ellipse(enemy.x, enemy.y + 5, enemy.radius + 4, enemy.radius - 2, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#b4db7a';
    context.beginPath();
    context.arc(enemy.x - 5, enemy.y - 5, 4, 0, Math.PI * 2);
    context.arc(enemy.x + 6, enemy.y - 5, 4, 0, Math.PI * 2);
    context.fill();
  } else if (enemy.kind === 'rat') {
    context.fillStyle = '#8b8177';
    context.beginPath();
    context.ellipse(enemy.x, enemy.y, enemy.radius + 5, enemy.radius - 2, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(enemy.x - 9, enemy.y - 12, 6, 0, Math.PI * 2);
    context.arc(enemy.x + 9, enemy.y - 12, 6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#b4a598';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(enemy.x + 15, enemy.y + 5);
    context.quadraticCurveTo(enemy.x + 35, enemy.y + 15, enemy.x + 27, enemy.y - 10);
    context.stroke();
  } else if (enemy.kind === 'beetle') {
    context.fillStyle = '#596b58';
    context.beginPath();
    context.ellipse(enemy.x, enemy.y, enemy.radius + 4, enemy.radius, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#a1b28b';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(enemy.x, enemy.y - enemy.radius);
    context.lineTo(enemy.x, enemy.y + enemy.radius);
    context.stroke();
  } else if (enemy.kind === 'skeleton') {
    context.strokeStyle = '#d8d4bd';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(enemy.x, enemy.y - 8);
    context.lineTo(enemy.x, enemy.y + 14);
    context.moveTo(enemy.x - 12, enemy.y);
    context.lineTo(enemy.x + 12, enemy.y);
    context.moveTo(enemy.x, enemy.y + 14);
    context.lineTo(enemy.x - 9, enemy.y + 25);
    context.moveTo(enemy.x, enemy.y + 14);
    context.lineTo(enemy.x + 9, enemy.y + 25);
    context.stroke();
    context.fillStyle = '#e7e1c8';
    context.beginPath();
    context.arc(enemy.x, enemy.y - 17, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#303744';
    context.fillRect(enemy.x - 5, enemy.y - 19, 3, 4);
    context.fillRect(enemy.x + 3, enemy.y - 19, 3, 4);
  } else if (enemy.kind === 'guardian') {
    context.fillStyle = '#554568';
    context.beginPath();
    context.moveTo(enemy.x - enemy.radius, enemy.y + enemy.radius);
    context.lineTo(enemy.x - 10, enemy.y - 15);
    context.lineTo(enemy.x + 10, enemy.y - 15);
    context.lineTo(enemy.x + enemy.radius, enemy.y + enemy.radius);
    context.closePath();
    context.fill();
    context.fillStyle = '#d6b66f';
    context.save();
    context.translate(enemy.x, enemy.y - 25);
    context.rotate(Math.PI / 4);
    context.fillRect(-6, -6, 12, 12);
    context.restore();
  } else if (enemy.kind === 'mossjaw') {
    context.fillStyle = '#3f5a37';
    context.beginPath();
    context.ellipse(enemy.x, enemy.y, enemy.radius + 9, enemy.radius - 3, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#7fae55';
    for (const [dx, dy, size] of [[-18, -14, 10], [2, -21, 12], [20, -12, 9]]) {
      context.beginPath();
      context.arc(enemy.x + dx, enemy.y + dy, size, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#ffd27a';
    context.fillRect(enemy.x - 15, enemy.y - 5, 7, 5);
    context.fillRect(enemy.x + 8, enemy.y - 5, 7, 5);
    context.fillStyle = '#1b2418';
    context.fillRect(enemy.x - 22, enemy.y + 7, 44, 11);
    context.fillStyle = '#efe7cd';
    for (let tooth = 0; tooth < 6; tooth += 1) {
      context.beginPath();
      context.moveTo(enemy.x - 21 + tooth * 7, enemy.y + 7);
      context.lineTo(enemy.x - 14 + tooth * 7, enemy.y + 7);
      context.lineTo(enemy.x - 17.5 + tooth * 7, enemy.y + 15);
      context.fill();
    }
    context.font = 'bold 13px system-ui';
    context.textAlign = 'center';
    context.fillText(enemy.name.toUpperCase(), enemy.x, enemy.y - enemy.radius - 28);
  } else if (enemy.kind === 'boss') {
    context.fillStyle = '#292b3d';
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius + 5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d6b66f';
    context.beginPath();
    context.moveTo(enemy.x - 20, enemy.y - 23);
    context.lineTo(enemy.x - 15, enemy.y - 42);
    context.lineTo(enemy.x - 5, enemy.y - 29);
    context.lineTo(enemy.x + 5, enemy.y - 45);
    context.lineTo(enemy.x + 15, enemy.y - 29);
    context.lineTo(enemy.x + 23, enemy.y - 40);
    context.lineTo(enemy.x + 20, enemy.y - 20);
    context.closePath();
    context.fill();
    context.fillStyle = '#e98c72';
    context.fillRect(enemy.x - 12, enemy.y - 10, 7, 5);
    context.fillRect(enemy.x + 5, enemy.y - 10, 7, 5);
  }
  if (enemy.hp < enemy.maxHp || distance(player, enemy) < 160) {
    const width = enemy.boss ? 70 : 46;
    context.fillStyle = '#151a18';
    context.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 22, width, 6);
    context.fillStyle = enemy.guardian || enemy.boss ? '#d6b66f' : '#b85450';
    context.fillRect(enemy.x - width / 2, enemy.y - enemy.radius - 22, width * (enemy.hp / enemy.maxHp), 6);
  }
}

function drawPlayer() {
  const { x, y } = player;
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  context.beginPath();
  context.ellipse(x, y + 19, 18, 7, 0, 0, Math.PI * 2);
  context.fill();
  if (attackAnimation > 0) {
    const angle = Math.atan2(player.facing.y, player.facing.x);
    context.strokeStyle = 'rgba(244, 231, 195, 0.75)';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(x, y, 45, angle - 0.7, angle + 0.7);
    context.stroke();
  }
  context.fillStyle = ARMOURS[player.armour].color;
  context.beginPath();
  context.moveTo(x - 13, y + 18);
  context.lineTo(x - 10, y - 10);
  context.lineTo(x + 10, y - 10);
  context.lineTo(x + 13, y + 18);
  context.closePath();
  context.fill();
  context.fillStyle = '#e0b58c';
  context.beginPath();
  context.arc(x, y - 20, 10, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#493b35';
  context.beginPath();
  context.arc(x, y - 25, 10, Math.PI, 0);
  context.fill();
  context.strokeStyle = WEAPONS[player.weapon].color;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x + player.facing.x * 12, y + player.facing.y * 12);
  context.lineTo(x + player.facing.x * 30, y + player.facing.y * 30);
  context.stroke();
}

function drawPortal() {
  const portal = crypt.portal;
  const pulse = 4 + Math.sin(elapsed / 250) * 2;
  context.strokeStyle = '#8bc7c0';
  context.lineWidth = 4;
  context.beginPath();
  context.ellipse(portal.x, portal.y, 24 + pulse, 34 + pulse, 0, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = 'rgba(139, 199, 192, 0.18)';
  context.beginPath();
  context.ellipse(portal.x, portal.y, 20, 30, 0, 0, Math.PI * 2);
  context.fill();
}

function drawChest() {
  const chest = crypt.chest;
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  context.beginPath();
  context.ellipse(chest.x, chest.y + 17, 28, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = crypt.bossDefeated ? '#b78b45' : '#5e5a58';
  context.fillRect(chest.x - 23, chest.y - 10, 46, 28);
  context.fillStyle = crypt.bossDefeated ? '#e4c77e' : '#85817a';
  context.beginPath();
  context.arc(chest.x, chest.y - 10, 23, Math.PI, 0);
  context.fill();
  context.fillStyle = '#3c352d';
  context.fillRect(chest.x - 4, chest.y - 2, 8, 10);
}

function drawCrypt() {
  const { maze } = crypt;
  context.fillStyle = '#0d1018';
  context.fillRect(0, 0, maze.columns * TILE_SIZE, maze.rows * TILE_SIZE);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.columns; x += 1) {
      const px = x * TILE_SIZE;
      const py = y * TILE_SIZE;
      if (maze.grid[y][x] === 1) {
        context.fillStyle = (x + y) % 2 ? '#282d3a' : '#2d3240';
        context.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        context.fillStyle = '#3b4250';
        context.fillRect(px, py, TILE_SIZE, 7);
        context.fillStyle = '#1b202b';
        context.fillRect(px + TILE_SIZE - 6, py, 6, TILE_SIZE);
      } else {
        context.fillStyle = (x + y) % 2 ? '#3b3542' : '#403946';
        context.fillRect(px, py, TILE_SIZE, TILE_SIZE);
        context.strokeStyle = 'rgba(20, 18, 28, 0.35)';
        context.lineWidth = 2;
        context.strokeRect(px + 4, py + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        if ((x * 7 + y * 11) % 13 === 0) {
          context.fillStyle = '#5b4c5c';
          context.fillRect(px + 13, py + 19, 18, 3);
          context.fillRect(px + 30, py + 22, 3, 13);
        }
      }
    }
  }
  drawPortal();
  drawChest();
  for (const enemy of crypt.enemies) drawEnemy(enemy);
}

function drawOverworld() {
  context.fillStyle = '#6f9f5b';
  context.fillRect(0, 0, OVERWORLD_WIDTH, OVERWORLD_HEIGHT);
  for (const decoration of overworld.decorations) {
    context.fillStyle = decoration.light ? 'rgba(190, 213, 126, 0.35)' : 'rgba(40, 100, 60, 0.25)';
    context.beginPath();
    context.arc(decoration.x, decoration.y, decoration.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.strokeStyle = '#b7a36a';
  context.lineWidth = 74;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(ROAD[0].x, ROAD[0].y);
  for (const point of ROAD.slice(1)) context.lineTo(point.x, point.y);
  context.stroke();
  context.strokeStyle = '#c9b77d';
  context.lineWidth = 52;
  context.stroke();
  context.fillStyle = '#4f8f9a';
  context.beginPath();
  context.ellipse(overworld.pond.x, overworld.pond.y, overworld.pond.radiusX, overworld.pond.radiusY, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = '#8bc7c0';
  context.lineWidth = 5;
  context.stroke();
  for (const tree of overworld.trees) drawTree(tree);
  for (const rock of overworld.rocks) drawRock(rock);
  drawEntrance();
  drawNpc(overworld.npc);
  drawNpc(overworld.smith);
  drawAnvil();
  drawCampfire();
  drawDummy();
  for (const enemy of overworld.enemies) drawEnemy(enemy);
}

function drawEffects() {
  for (const particle of particles) {
    context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    context.fillStyle = particle.color;
    context.fillRect(particle.x - 3, particle.y - 3, 6, 6);
  }
  context.globalAlpha = 1;
  context.textAlign = 'center';
  context.font = 'bold 16px system-ui';
  for (const floater of floaters) {
    context.globalAlpha = Math.max(0, floater.life / floater.maxLife);
    context.fillStyle = floater.color;
    context.fillText(floater.text, floater.x, floater.y);
  }
  context.globalAlpha = 1;
}

function drawMinimap() {
  if (!crypt) return;
  const width = 174;
  const height = 126;
  const x = canvas.width - width - 18;
  const y = 42;
  const scale = Math.min(width / crypt.maze.columns, height / crypt.maze.rows);
  context.fillStyle = 'rgba(10, 14, 20, 0.88)';
  context.fillRect(x - 8, y - 22, width + 16, height + 30);
  context.strokeStyle = '#8c7647';
  context.strokeRect(x - 8, y - 22, width + 16, height + 30);
  context.fillStyle = '#d6b66f';
  context.font = 'bold 11px system-ui';
  context.textAlign = 'left';
  context.fillText('CRYPT MAP', x, y - 7);
  for (let row = 0; row < crypt.maze.rows; row += 1) {
    for (let column = 0; column < crypt.maze.columns; column += 1) {
      context.fillStyle = crypt.maze.grid[row][column] ? '#303644' : '#726477';
      context.fillRect(x + column * scale, y + row * scale, Math.ceil(scale), Math.ceil(scale));
    }
  }
  const drawDot = (position, color, radius = 3) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x + (position.x / TILE_SIZE) * scale, y + (position.y / TILE_SIZE) * scale, radius, 0, Math.PI * 2);
    context.fill();
  };
  drawDot(crypt.portal, '#8bc7c0');
  for (const enemy of crypt.enemies) {
    if (!enemy.dead && enemy.guardian) drawDot(enemy, '#e4c77e', 3);
    if (!enemy.dead && enemy.boss && enemy.active) drawDot(enemy, '#ff8c82', 4);
  }
  if (crypt.bossDefeated) drawDot(crypt.chest, '#9ce6a0', 3);
  drawDot(player, '#ffffff', 3);
}

function drawMessage() {
  const interaction = nearestInteraction();
  if (interaction && !dialogOpen) {
    context.fillStyle = 'rgba(10, 16, 13, 0.88)';
    context.fillRect(canvas.width / 2 - 210, canvas.height - 54, 420, 36);
    context.strokeStyle = '#8c7647';
    context.strokeRect(canvas.width / 2 - 210, canvas.height - 54, 420, 36);
    context.fillStyle = '#f3e9cf';
    context.font = '15px system-ui';
    context.textAlign = 'center';
    context.fillText(`E — ${interaction.label}`, canvas.width / 2, canvas.height - 30);
  }
  if (elapsed < messageUntil) {
    // The crypt minimap occupies the top right corner.
    const width = canvas.width - 40 - (mode === 'crypt' ? 200 : 0);
    context.fillStyle = 'rgba(10, 16, 13, 0.9)';
    context.fillRect(20, 16, width, 48);
    context.strokeStyle = '#8c7647';
    context.strokeRect(20, 16, width, 48);
    context.fillStyle = '#f3e9cf';
    context.font = '16px system-ui';
    context.textAlign = 'center';
    context.fillText(message, 20 + width / 2, 46, width - 30);
  }
}

function draw() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.translate(-Math.round(camera.x), -Math.round(camera.y));
  if (mode === 'crypt') drawCrypt();
  else drawOverworld();
  drawEffects();
  drawPlayer();
  drawActivity();
  context.restore();
  if (mode === 'crypt') drawMinimap();
  drawMessage();
}

function frame(timestamp) {
  const dt = lastFrame ? Math.min(50, timestamp - lastFrame) : 16;
  lastFrame = timestamp;
  elapsed = timestamp;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', (event) => {
  // Leave browser shortcuts alone; macOS also never sends keyup for keys held with Command.
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (!dialogOpen && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (dialogOpen) {
    // Keys still being mashed from combat must not dismiss a dialog before it can be read.
    if (event.repeat || performance.now() - dialogOpenedAt < 400) {
      if (key !== 'tab') event.preventDefault();
      return;
    }
    if (key === 'escape' || key === 'e') closeDialog();
    return;
  }
  keys.add(key);
  if (event.repeat) return;
  if (event.code === 'Space' || key === 'j') attack();
  if (key === 'e') interact();
  if (key === 'q') drinkPotion();
  if (key === 'f') eatFish();
});

window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
canvas.addEventListener('click', attack);
for (const [selector, action] of [['#attack-button', attack], ['#interact-button', interact], ['#potion-button', drinkPotion], ['#eat-button', eatFish]]) {
  document.querySelector(selector).addEventListener('click', (event) => {
    event.currentTarget.blur();
    action();
  });
}
ui.dialogClose.addEventListener('click', closeDialog);

loadGame();
updateObjective();
updateHud();
snapCamera();
requestAnimationFrame(frame);
