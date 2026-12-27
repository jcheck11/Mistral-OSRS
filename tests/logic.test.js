import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDamage,
  chooseSpreadCells,
  createRng,
  findOpenCells,
  findPath,
  generateMaze,
  grantXp,
  hasLineOfSight,
  targetsInRange,
  xpForNextLevel,
} from '../src/logic.js';

test('experience gains levels and increases stats', () => {
  const player = { level: 1, xp: 0, hp: 80, maxHp: 100, damage: 12 };
  assert.equal(xpForNextLevel(1), 100);
  assert.equal(grantXp(player, 350), 2);
  assert.equal(player.level, 3);
  assert.equal(player.xp, 50);
  assert.equal(player.maxHp, 120);
  assert.equal(player.damage, 16);
  assert.equal(player.hp, 120);
});

test('maze generation is deterministic and keeps start and exit connected', () => {
  const first = generateMaze(21, 15, 42);
  const second = generateMaze(21, 15, 42);
  assert.deepEqual(first, second);
  assert.equal(first.grid[first.start.y][first.start.x], 0);
  assert.equal(first.grid[first.exit.y][first.exit.x], 0);
  assert.ok(findPath(first, first.start, first.exit).length > 0);
  for (const cell of findOpenCells(first)) {
    assert.ok(findPath(first, first.start, cell).length > 0);
  }
});

test('spread cell selection returns unique cells', () => {
  const random = createRng(7);
  const cells = Array.from({ length: 30 }, (_, index) => ({ x: index % 6, y: Math.floor(index / 6) }));
  const chosen = chooseSpreadCells(cells, 4, random, 2);
  assert.equal(chosen.length, 4);
  assert.equal(new Set(chosen.map((cell) => `${cell.x},${cell.y}`)).size, 4);
});

test('attacks respect range and damage cannot reduce health below zero', () => {
  const attacker = { x: 0, y: 0 };
  const near = { x: 40, y: 0, hp: 20, radius: 10 };
  const far = { x: 200, y: 0, hp: 20, radius: 10 };
  assert.deepEqual(targetsInRange(attacker, [near, far]), [near]);
  assert.deepEqual(applyDamage(near, 50), { dealt: 50, defeated: true });
  assert.equal(near.hp, 0);
});

test('walls block line of sight', () => {
  const maze = { columns: 3, rows: 2, grid: [[0, 1, 0], [0, 0, 0]] };
  assert.equal(hasLineOfSight(maze, { x: 50, y: 32 }, { x: 140, y: 32 }), false);
  assert.equal(hasLineOfSight(maze, { x: 50, y: 96 }, { x: 140, y: 96 }), true);
});
