/** A run of consecutive active days inside one week row of the month grid. */
export type StreakBand = {
  start: string;
  row: number;
  column: number;
  length: number;
};

/**
 * Board P1B-S6 joins consecutive active days into one pill per week row: a
 * run that crosses Saturday continues as a new pill on Sunday's row, and the
 * month's first and last days end a run.
 */
export function streakBands(
  cells: readonly (string | null)[],
  active: (date: string) => boolean,
): StreakBand[] {
  const bands: StreakBand[] = [];
  cells.forEach((date, index) => {
    if (!date || !active(date)) return;
    const row = Math.floor(index / 7);
    const column = index % 7;
    const last = bands.at(-1);
    if (last && last.row === row && last.column + last.length === column)
      last.length += 1;
    else bands.push({ start: date, row, column, length: 1 });
  });
  return bands;
}
