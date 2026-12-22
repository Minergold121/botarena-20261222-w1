// Developer bot interface plus JSON export/import of a full duel log (hash-verified on import).
import { shortHashOfDuelLog } from './duel-engine-sealed-bid.js';

export const BOT_INTERFACE_SPEC = Object.freeze({
  signature: 'bid(visibleState) -> integer bid | null (pass)',
  visibleState: [
    ['size', 'order size, 1..5 capacity units'],
    ['ceiling', 'price ceiling, 8..28 points'],
    ['cost', 'your cost: 3 × size'],
    ['capacityLeft', 'your remaining capacity this leg (starts 24)'],
    ['ordersLeft', 'orders remaining in this leg, including this one'],
    ['orderIndex / leg / seat', '0..29, leg 0 or 1 (seats swap), your seat 0 or 1'],
    ['myScore / opponentScore', 'running duel totals before this order'],
    ['history', 'revealed past orders: size, ceiling, both bids, winnerSeat'],
    ['random01 / randomStream', 'seeded deterministic randomness for this bot+order'],
    ['seed', 'the duel seed'],
  ],
  validBid: 'whole number, above cost (3/unit), at or below ceiling, capacityLeft ≥ size',
  example: [
    'export const myBot = {',
    "  id: 'my-bot', name: 'My Bot',",
    '  bid(state) {',
    '    if (state.capacityLeft < state.size) return null; // pass',
    '    const margin = Math.ceil((state.ceiling - state.cost) * 0.4);',
    '    return Math.min(state.ceiling, state.cost + Math.max(1, margin));',
    '  },',
    '};',
  ].join('\n'),
});

export function validateBotInterface(bot) {
  const problems = [];
  if (!bot || typeof bot !== 'object') problems.push('bot must be an object');
  else {
    if (!bot.id || typeof bot.id !== 'string') problems.push('bot.id must be a string');
    if (!bot.name || typeof bot.name !== 'string') problems.push('bot.name must be a string');
    if (typeof bot.bid !== 'function') problems.push('bot.bid(visibleState) must be a function');
  }
  return { ok: problems.length === 0, problems };
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch (error) { throw new Error('Not valid JSON: ' + error.message); }
  if (!log || log.format !== 'botarena-duel-log/v1') throw new Error('Expected format "botarena-duel-log/v1".');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('A duel log holds exactly 30 orders.');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('A duel log holds exactly 2 seat-swapped legs.');
  for (const leg of log.legs) {
    if (!Array.isArray(leg.events) || leg.events.length !== 30) throw new Error('Each leg holds exactly 30 order events.');
  }
  const recomputed = shortHashOfDuelLog(log);
  if (log.hash !== recomputed) throw new Error('Log hash mismatch: file says ' + log.hash + ', recomputed ' + recomputed + '.');
  return log;
}

export function downloadDuelLogJson(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'botarena-seed-' + log.seed + '-' + log.hash + '.json';
  link.click();
  URL.revokeObjectURL(url);
}
