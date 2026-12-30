/** One cell of the board layout: a session band, a department column, a row. */
export interface SheetCell {
  group: string;
  dept: string;
  row: number;
}

/** The bands of the board layout as they are drawn, by session id. */
export type SheetGroups = ReadonlyMap<string, { columns: ReadonlyMap<string, ReadonlyArray<{ id: string }>>; rows: number }>;

/** Where a job is on the sheet, or null when it is not there. */
export function findJob(groups: SheetGroups, id: string): SheetCell | null {
  for (const [group, { columns }] of groups) {
    for (const [dept, jobs] of columns) {
      const row = jobs.findIndex((job) => job.id === id);
      if (row !== -1) return { group, dept, row };
    }
  }
  return null;
}

/** An empty cell, moved to the foot of its column when a job has come into its place. */
export function emptyCell(groups: SheetGroups, cell: SheetCell): SheetCell | null {
  const group = groups.get(cell.group);
  const jobs = group?.columns.get(cell.dept);
  if (!group || !jobs) return null;
  return { ...cell, row: Math.min(Math.max(cell.row, jobs.length), group.rows) };
}

/**
 * Where a cell is once the sheet has been reloaded. It stays with its job, wherever a
 * colleague's change has put it, and an empty cell stays an empty cell: what is typed
 * next must never reach a job that slid into its place. Null when the job is gone.
 */
export function followCell(before: SheetGroups, after: SheetGroups, cell: SheetCell): SheetCell | null {
  const id = before.get(cell.group)?.columns.get(cell.dept)?.[cell.row]?.id;
  return id ? findJob(after, id) : emptyCell(after, cell);
}

/** Where to go when this person took the job away: the next job down, or the foot of the column. */
export function nextCell(before: SheetGroups, after: SheetGroups, cell: SheetCell): SheetCell | null {
  for (const { id } of before.get(cell.group)?.columns.get(cell.dept)?.slice(cell.row + 1) ?? []) {
    const next = findJob(after, id);
    if (next?.group === cell.group && next.dept === cell.dept) return next;
  }
  return emptyCell(after, { ...cell, row: 0 });
}

/** The jobs inside a block of cells, row by row, with null for an empty cell. */
export function jobsBetween(
  groups: SheetGroups, columns: readonly string[], from: SheetCell, to: SheetCell
): Array<{ dept: string; id: string | null }> {
  const cells: Array<{ dept: string; id: string | null }> = [];
  const [left, right] = [columns.indexOf(from.dept), columns.indexOf(to.dept)].sort((a, b) => a - b);
  if (left === -1) return cells;
  for (let row = Math.min(from.row, to.row); row <= Math.max(from.row, to.row); row += 1) {
    for (let column = left; column <= right; column += 1) {
      const dept = columns[column];
      cells.push({ dept, id: groups.get(from.group)?.columns.get(dept)?.[row]?.id ?? null });
    }
  }
  return cells;
}

/**
 * The same selection after the sheet has been reloaded. A block stays a block only while it
 * still holds exactly the jobs that were picked; otherwise it shrinks to the cell in use.
 */
export function followBlock(
  before: SheetGroups, after: SheetGroups, columns: readonly string[], cursor: SheetCell, focus: SheetCell | null
): { cursor: SheetCell | null; focus: SheetCell | null } {
  const at = followCell(before, after, cursor);
  if (!at || !focus) return { cursor: at, focus: null };
  const far = followCell(before, after, focus);
  if (!far || far.group !== at.group) return { cursor: at, focus: null };
  const same = JSON.stringify(jobsBetween(before, columns, cursor, focus)) === JSON.stringify(jobsBetween(after, columns, at, far));
  return { cursor: at, focus: same ? far : null };
}

/**
 * The same for the list layout, where the rows are one job each. The block moves only as a
 * whole, else it shrinks to the active row. Null when the active row's job is gone.
 */
export function followRows<T extends { r: number; r2: number }>(before: readonly string[], after: readonly string[], selection: T): T | null {
  const at = after.indexOf(before[selection.r]);
  if (at === -1) return null;
  const by = at - selection.r;
  for (let row = Math.min(selection.r, selection.r2); row <= Math.max(selection.r, selection.r2); row += 1) {
    if (before[row] !== after[row + by]) return { ...selection, r: at, r2: at };
  }
  return { ...selection, r: at, r2: selection.r2 + by };
}

/** Where to go when this person took the rows away: the next row down, or the last one left. */
export function nextRow<T extends { r: number; r2: number }>(before: readonly string[], after: readonly string[], selection: T): T | null {
  const below = before.slice(Math.max(selection.r, selection.r2) + 1);
  const at = below.map((id) => after.indexOf(id)).find((row) => row !== -1) ?? after.length - 1;
  return at === -1 ? null : { ...selection, r: at, r2: at };
}
