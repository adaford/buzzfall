// The shape of the hive: seven columns of eight cells, every other column half
// a cell lower than its neighbours. Row 0 is the floor.

export const COLS = 7;
export const ROWS = 8;
export const CELLS = COLS * ROWS;

/**
 * Where a bee lets go of its letter, in cells above the floor of a column.
 * Neighbouring columns are offset by half a cell; this evens that out, so
 * every letter starts from the same height on the screen.
 */
export const dropHeight = (col) => ROWS + (col % 2 === 0 ? 0.05 : 0.55);

/** Row in the next column over that is half a cell up (+1) or down (-1). */
function stepRow(col, row, dir) {
  const high = col % 2 === 0; // even columns sit half a cell higher
  if (dir > 0) return high ? row + 1 : row;
  return high ? row : row - 1;
}

const isInside = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS;

// Worked out once, also for the letters that are to land above the top row.
const beside = Array.from({ length: COLS }, (_, col) => Array.from({ length: ROWS + 4 }, (__, row) => {
  const cells = [[col, row + 1], [col, row - 1]];
  for (const side of [-1, 1]) {
    cells.push([col + side, stepRow(col, row, 1)], [col + side, stepRow(col, row, -1)]);
  }
  return cells.filter(([c, r]) => isInside(c, r));
}));

/** The up to six cells touching (col, row), as [col, row] pairs. Everybody gets the same list, so only read it. */
export const around = (col, row) => beside[col][row] ?? [];

export function touching(a, b) {
  return around(a.col, a.row).some(([c, r]) => c === b.col && r === b.row);
}

/** How far apart two cells are on the screen, in cells. */
export function apart(a, b) {
  const up = ({ col, row }) => row + (col % 2 === 0 ? 0.5 : 0);
  return Math.hypot((a.col - b.col) * 0.866, up(a) - up(b));
}

/** Every cell up to `reach` steps from (col, row), as [col, row] pairs. */
export function within(col, row, reach) {
  const cells = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const steps = apart({ col, row }, { col: c, row: r });
      if (steps && steps <= reach + 0.01) cells.push([c, r]);
    }
  }
  return cells;
}

/** Cells on the three straight lines through (col, row), nearest first. */
export function lines(col, row) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    if (r !== row) cells.push({ col, row: r, distance: Math.abs(r - row) });
  }
  for (const side of [-1, 1]) {
    for (const dir of [-1, 1]) {
      let c = col;
      let r = row;
      for (let distance = 1; ; distance++) {
        r = stepRow(c, r, dir);
        c += side;
        if (!isInside(c, r)) break;
        cells.push({ col: c, row: r, distance });
      }
    }
  }
  return cells.sort((a, b) => a.distance - b.distance);
}
