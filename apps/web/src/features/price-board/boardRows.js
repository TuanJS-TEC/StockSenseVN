// Rows of the electronic board: snapshot <-> in-memory board, and stream updates with per-cell flash counters.

// Flattened cell values of a row: what is compared to decide which cells flash.
export function cellsOf(row) {
  const cells = { reference: row.reference, ceiling: row.ceiling, floor: row.floor, price: row.price, matchedVolume: row.matchedVolume,
    change: row.change, changePercent: row.changePercent, volume: row.volume, avg: row.avg, high: row.high, low: row.low,
    foreignBuy: row.foreignBuy, foreignSell: row.foreignSell, foreignRoom: row.foreignRoom };
  for (let i = 0; i < 3; i += 1) {
    [cells[`bp${i}`], cells[`bv${i}`]] = row.bids?.[i] ?? [];
    [cells[`ap${i}`], cells[`av${i}`]] = row.asks?.[i] ?? [];
  }
  return cells;
}

export const fromSnapshot = (snapshot) => ({
  updatedAt: snapshot.updatedAt, indices: snapshot.indices ?? [], vn30: new Set(snapshot.vn30 ?? []),
  rows: new Map(snapshot.rows.map((row) => [row.symbol, { ...row, cells: cellsOf(row), flash: {} }])),
});

export const toSnapshot = (board) => ({
  updatedAt: board.updatedAt, indices: board.indices, vn30: [...board.vn30],
  rows: [...board.rows.values()].map(({ cells, flash, ...row }) => row),
});

// Changed rows from the stream; a cell's flash counter re-keys it so its highlight animation replays.
export function applyUpdate(board, update) {
  if (!board) return board;
  const rows = new Map(board.rows);
  for (const row of update.rows) {
    const previous = rows.get(row.symbol);
    const cells = cellsOf(row);
    const flash = { ...previous?.flash };
    if (previous) for (const id of Object.keys(cells)) if (cells[id] !== previous.cells[id]) flash[id] = (flash[id] ?? 0) + 1;
    rows.set(row.symbol, { ...row, cells, flash });
  }
  return { ...board, rows, updatedAt: update.updatedAt, indices: update.indices ?? board.indices };
}
