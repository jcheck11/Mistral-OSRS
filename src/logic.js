export const TILE_SIZE = 64;

export function clamp(value, minimum, maximum) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function distance(first, second) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

export function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function xpForNextLevel(level) {
  return level * 100;
}

export function grantXp(player, amount) {
  player.xp += amount;
  let levelsGained = 0;
  while (player.xp >= xpForNextLevel(player.level)) {
    player.xp -= xpForNextLevel(player.level);
    player.level += 1;
    player.maxHp += 10;
    player.damage += 2;
    player.hp = player.maxHp;
    levelsGained += 1;
  }
  return levelsGained;
}

export function generateMaze(columns = 21, rows = 15, seed = 1) {
  const cols = Math.max(5, columns % 2 === 0 ? columns - 1 : columns);
  const rowCount = Math.max(5, rows % 2 === 0 ? rows - 1 : rows);
  const grid = Array.from({ length: rowCount }, () => Array(cols).fill(1));
  const random = createRng(seed);
  const start = { x: 1, y: 1 };
  const exit = { x: cols - 2, y: rowCount - 2 };
  const stack = [start];
  grid[start.y][start.x] = 0;
  const directions = [[2, 0], [-2, 0], [0, 2], [0, -2]];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const candidates = directions
      .map(([dx, dy]) => ({ x: current.x + dx, y: current.y + dy }))
      .filter((cell) => cell.x > 0 && cell.x < cols - 1 && cell.y > 0 && cell.y < rowCount - 1 && grid[cell.y][cell.x] === 1);
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const next = candidates[Math.floor(random() * candidates.length)];
    grid[current.y + (next.y - current.y) / 2][current.x + (next.x - current.x) / 2] = 0;
    grid[next.y][next.x] = 0;
    stack.push(next);
  }

  for (let y = 1; y < rowCount - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      const betweenCells = (x % 2 === 0) !== (y % 2 === 0);
      if (betweenCells && grid[y][x] === 1 && random() < 0.08) {
        grid[y][x] = 0;
      }
    }
  }

  const carveRoom = (cell) => {
    for (let y = cell.y - 1; y <= cell.y + 1; y += 1) {
      for (let x = cell.x - 1; x <= cell.x + 1; x += 1) {
        if (x > 0 && x < cols - 1 && y > 0 && y < rowCount - 1) {
          grid[y][x] = 0;
        }
      }
    }
  };
  carveRoom(start);
  carveRoom(exit);

  return { columns: cols, rows: rowCount, grid, start, exit };
}

export function findOpenCells(maze) {
  const cells = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.columns; x += 1) {
      if (maze.grid[y][x] === 0) cells.push({ x, y });
    }
  }
  return cells;
}

export function cellCenter(cell, tileSize = TILE_SIZE) {
  return { x: cell.x * tileSize + tileSize / 2, y: cell.y * tileSize + tileSize / 2 };
}

export function worldToCell(x, y, tileSize = TILE_SIZE) {
  return { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) };
}

export function isWallAt(maze, x, y, tileSize = TILE_SIZE) {
  const cell = worldToCell(x, y, tileSize);
  return cell.x < 0 || cell.y < 0 || cell.x >= maze.columns || cell.y >= maze.rows || maze.grid[cell.y][cell.x] === 1;
}

export function hasLineOfSight(maze, from, to, tileSize = TILE_SIZE) {
  const steps = Math.max(1, Math.ceil(distance(from, to) / (tileSize / 8)));
  for (let index = 0; index <= steps; index += 1) {
    const ratio = index / steps;
    if (isWallAt(maze, from.x + (to.x - from.x) * ratio, from.y + (to.y - from.y) * ratio, tileSize)) return false;
  }
  return true;
}

export function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared === 0 ? 0 : clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
  return distance(point, { x: start.x + dx * ratio, y: start.y + dy * ratio });
}

export function findPath(maze, start, goal) {
  const startKey = `${start.x},${start.y}`;
  const goalKey = `${goal.x},${goal.y}`;
  if (start.x < 0 || start.y < 0 || start.x >= maze.columns || start.y >= maze.rows || start.y >= maze.grid.length || maze.grid[start.y][start.x] === 1) return [];
  if (goal.x < 0 || goal.y < 0 || goal.x >= maze.columns || goal.y >= maze.rows || goal.y >= maze.grid.length || maze.grid[goal.y][goal.x] === 1) return [];
  const queue = [start];
  const cameFrom = new Map([[startKey, null]]);
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index];
    if (`${current.x},${current.y}` === goalKey) {
      const path = [];
      let cursor = current;
      while (cursor) {
        path.unshift(cursor);
        cursor = cameFrom.get(`${cursor.x},${cursor.y}`);
      }
      return path;
    }
    for (const [dx, dy] of directions) {
      const next = { x: current.x + dx, y: current.y + dy };
      const key = `${next.x},${next.y}`;
      if (next.x < 0 || next.y < 0 || next.x >= maze.columns || next.y >= maze.rows || maze.grid[next.y][next.x] === 1 || cameFrom.has(key)) continue;
      cameFrom.set(key, current);
      queue.push(next);
    }
  }
  return [];
}

export function chooseSpreadCells(cells, count, random, minimumDistance = 4) {
  const shuffled = [...cells];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  const chosen = [];
  for (const cell of shuffled) {
    if (chosen.every((selected) => Math.hypot(selected.x - cell.x, selected.y - cell.y) >= minimumDistance)) {
      chosen.push(cell);
      if (chosen.length === count) return chosen;
    }
  }
  for (const cell of shuffled) {
    if (!chosen.some((selected) => selected.x === cell.x && selected.y === cell.y)) {
      chosen.push(cell);
      if (chosen.length === count) break;
    }
  }
  return chosen;
}

export function targetsInRange(attacker, targets, range = 80) {
  return targets.filter((target) => target.hp > 0 && distance(attacker, target) <= range + (target.radius || 0));
}

export function applyDamage(target, amount) {
  const dealt = Math.max(1, Math.round(amount));
  target.hp = Math.max(0, target.hp - dealt);
  return { dealt, defeated: target.hp === 0 };
}
