// Eight deterministic built-in bots: Sprint, Marge, Taktik v1/v2, Zufall-fix, Sparfuchs, Konter, Endspurt.
// Bot interface: bid(visibleState) -> whole-number bid above cost and at/below ceiling, or null to pass.
export function clampBidToRules(state, target) {
  if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
  return Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(target)));
}

function headroom(state) { return state.ceiling - state.cost; }
function marginPerUnit(state) { return headroom(state) / state.size; }
function opponentBidMargins(state) {
  return state.history
    .map((past) => past.bids[1 - state.seat] === null ? null : past.bids[1 - state.seat] - 3 * past.size)
    .filter((margin) => margin !== null && margin > 0);
}

export function sprintBotBid(state) { // bids low to win volume
  return clampBidToRules(state, state.cost + 1 + (state.size >= 4 ? 1 : 0));
}

export function margeBotBid(state) { // bids for margin, skips thin orders
  if (marginPerUnit(state) < 1.1 && state.ordersLeft > 6) return null;
  return clampBidToRules(state, state.cost + Math.max(2, Math.ceil(headroom(state) * 0.72)));
}

export function taktikV1BotBid(state) { // adapts to remaining capacity and orders left
  const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
  let fraction = capacityPerOrder > 1.6 ? 0.34 : capacityPerOrder > 1.0 ? 0.48 : 0.62;
  if (state.ordersLeft <= 5 && state.capacityLeft >= state.size * 2) fraction = 0.12; // endgame: spend it
  if (marginPerUnit(state) < 0.8 && state.ordersLeft > 8) return null;
  return clampBidToRules(state, state.cost + Math.max(1, headroom(state) * fraction));
}

export function taktikV2BotBid(state) { // v2: opponent model + reserve price per unit + endgame dump
  const margins = opponentBidMargins(state);
  const predictedMargin = margins.length
    ? margins.reduce((sum, m) => sum + m, 0) / margins.length : headroom(state) * 0.45;
  const capacityPerOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
  const reservePerUnit = state.ordersLeft <= 6 ? 0.25 : capacityPerOrder < 0.9 ? 1.7 : capacityPerOrder < 1.4 ? 1.15 : 0.7;
  if (marginPerUnit(state) < reservePerUnit && state.ordersLeft > 4) return null; // keep capacity for richer orders
  let target = state.cost + Math.max(1, Math.min(headroom(state) * 0.8, predictedMargin - 1));
  if (state.ordersLeft <= 5 && state.capacityLeft >= state.size * 2) target = state.cost + 1;
  return clampBidToRules(state, target);
}

export function zufallFixBotBid(state) { // seeded pseudo-random, identical for the same seed
  if (state.random01 < 0.14) return null;
  return clampBidToRules(state, state.cost + 1 + Math.floor(state.randomStream() * Math.max(1, headroom(state))));
}

export function sparfuchsBotBid(state) { // hoards capacity, only rich orders early
  const threshold = state.ordersLeft <= 6 ? 0.7 : state.ordersLeft <= 12 ? 1.5 : 2.2;
  if (marginPerUnit(state) < threshold) return null;
  return clampBidToRules(state, state.cost + Math.max(2, headroom(state) * 0.52));
}

export function konterBotBid(state) { // undercuts the opponent's last revealed margin
  const margins = opponentBidMargins(state);
  const last = margins.length ? margins[margins.length - 1] : 3;
  if (marginPerUnit(state) < 0.6 && state.ordersLeft > 8) return null;
  return clampBidToRules(state, state.cost + Math.max(1, last - 1));
}

export function endspurtBotBid(state) { // waits, then sprints the last stretch
  if (state.orderIndex < 11 && marginPerUnit(state) < 2.6) return null;
  const fraction = state.ordersLeft <= 8 ? 0.1 : 0.3;
  return clampBidToRules(state, state.cost + Math.max(1, headroom(state) * fraction));
}

export const BUILT_IN_BOTS = [
  { id: 'sprint', name: 'Sprint', tagline: 'bids low, wins volume', color: '#e4572e', accent: '#ffb59d', icon: '»', bid: sprintBotBid },
  { id: 'marge', name: 'Marge', tagline: 'bids for margin', color: '#7c3aed', accent: '#d6c2ff', icon: '%', bid: margeBotBid },
  { id: 'taktik-v1', name: 'Taktik v1', tagline: 'capacity-aware pacing', color: '#0e7c86', accent: '#a7e6ea', icon: '◈', bid: taktikV1BotBid },
  { id: 'taktik-v2', name: 'Taktik v2', tagline: 'opponent model + reserve', color: '#0b5fa5', accent: '#a9d6f5', icon: '⬢', bid: taktikV2BotBid },
  { id: 'zufall-fix', name: 'Zufall-fix', tagline: 'seeded pseudo-random', color: '#d97706', accent: '#fde0ae', icon: '⚄', bid: zufallFixBotBid },
  { id: 'sparfuchs', name: 'Sparfuchs', tagline: 'hoards, strikes rich', color: '#15803d', accent: '#b7e4c7', icon: '◆', bid: sparfuchsBotBid },
  { id: 'konter', name: 'Konter', tagline: 'undercuts last margin', color: '#be185d', accent: '#fbcfe8', icon: '↩', bid: konterBotBid },
  { id: 'endspurt', name: 'Endspurt', tagline: 'waits, then sprints', color: '#b45309', accent: '#fcd9a8', icon: '⏱', bid: endspurtBotBid },
];

export function botById(id) {
  return BUILT_IN_BOTS.find((bot) => bot.id === id) ?? BUILT_IN_BOTS[0];
}
