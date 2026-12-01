// lib/discipline.js
// Discipline Streak: sales closed by a stop-loss or take-profit order, in a row.

export const STREAK_TARGET = 5;
const PLANNED_EXITS = ['STOP_LOSS', 'TAKE_PROFIT'];

// sells = trade_history sales, newest first.
export function disciplineStreak(sells) {
  let current = 0;
  let best = 0;
  let run = 0;
  let unbroken = true;
  (sells || []).forEach((sale) => {
    if (PLANNED_EXITS.includes(sale.kind)) {
      run += 1;
      if (unbroken) current = run;
      best = Math.max(best, run);
    } else {
      run = 0;
      unbroken = false;
    }
  });
  return { current, best };
}
