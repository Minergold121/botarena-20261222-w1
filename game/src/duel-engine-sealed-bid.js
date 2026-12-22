// BotArena sealed-bid duel engine: 30 orders x 2 seat-swapped legs, deterministic from seed.
export const DUEL_RULES = Object.freeze({
  ordersPerLeg: 30, legs: 2, capacityPerLeg: 24, costPerUnit: 3,
  orderSizeMin: 1, orderSizeMax: 5, ceilingMin: 8, ceilingMax: 28,
  tiePrioritySeat: 0, // Seat 1 (index 0) wins equal bids — fixed and shown in the UI.
});

export function hashSeedToUint32(seed) {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function seededRandomStream(seed) {
  let a = hashSeedToUint32(seed) || 1;
  return function nextRandom01() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrderSequenceFromSeed(seed) {
  const next = seededRandomStream('orders:' + seed);
  const orders = [];
  for (let i = 0; i < DUEL_RULES.ordersPerLeg; i++) {
    orders.push({
      index: i,
      size: DUEL_RULES.orderSizeMin + Math.floor(next() * 5),          // 1..5 units
      ceiling: DUEL_RULES.ceilingMin + Math.floor(next() * 21),        // 8..28 points
    });
  }
  return orders;
}

export function validateBidAgainstRules(bid, order, capacityLeft) {
  const cost = DUEL_RULES.costPerUnit * order.size;
  if (bid === null || bid === undefined) return { valid: false, kind: 'pass', reason: 'passes' };
  if (!Number.isInteger(bid)) return { valid: false, kind: 'invalid', reason: 'bid ' + bid + ' is not a whole number' };
  if (capacityLeft < order.size) return { valid: false, kind: 'invalid', reason: 'only ' + capacityLeft + ' capacity left for a ' + order.size + '-unit order' };
  if (bid <= cost) return { valid: false, kind: 'invalid', reason: 'bid ' + bid + ' is not above cost ' + cost + ' (3/unit)' };
  if (bid > order.ceiling) return { valid: false, kind: 'invalid', reason: 'bid ' + bid + ' is above ceiling ' + order.ceiling };
  return { valid: true, kind: 'valid', reason: 'valid: cost ' + cost + ' < ' + bid + ' ≤ ceiling ' + order.ceiling };
}

function visibleStateForBot(bot, seat, order, leg, capacity, score, history, seed) {
  const rng = seededRandomStream(['bot-rng', seed, bot.id, leg, order.index].join(':'));
  return Object.freeze({
    seed, leg, seat, orderIndex: order.index, ordersLeft: DUEL_RULES.ordersPerLeg - order.index,
    size: order.size, ceiling: order.ceiling, cost: DUEL_RULES.costPerUnit * order.size,
    capacityLeft: capacity[seat], myScore: score[seat], opponentScore: score[1 - seat],
    history: history.slice(), random01: rng(), randomStream: rng,
  });
}

export function explainOrderOutcome(event, seatNames) {
  const [a, b] = event.bids;
  const name = (seat) => seatNames[seat];
  if (event.winnerSeat === null) {
    return 'Nobody wins order ' + (event.index + 1) + ': ' + name(0) + ' ' + a.verdict.reason +
      '; ' + name(1) + ' ' + b.verdict.reason + '. No capacity spent, no points.';
  }
  const w = event.winnerSeat, l = 1 - w;
  const winBid = event.bids[w].bid, lose = event.bids[l];
  let why;
  if (!lose.verdict.valid) why = name(l) + ' ' + lose.verdict.reason + ', so the only valid bid wins';
  else if (winBid === lose.bid) why = 'equal bids ' + winBid + ' = ' + lose.bid + ' — fixed Seat 1 priority decides';
  else why = winBid + ' < ' + lose.bid + ' — the lowest valid bid wins';
  return name(w) + ' wins order ' + (event.index + 1) + ': ' + why +
    '. Profit ' + winBid + ' − cost ' + event.cost + ' = +' + event.profit +
    ', capacity −' + event.size + ' → ' + event.capacityAfter[w] + ' left.';
}

export function runSealedBidDuel(botA, botB, seed) {
  const orders = generateOrderSequenceFromSeed(seed);
  const legs = [];
  const totals = { [botA.id]: 0, [botB.id]: 0 };
  const ordersWon = { [botA.id]: 0, [botB.id]: 0 };
  for (let leg = 0; leg < DUEL_RULES.legs; leg++) {
    // Leg 2 swaps the seats: the same 30 orders, capacities reset to 24 each.
    const seatBots = leg === 0 ? [botA, botB] : [botB, botA];
    const capacity = [DUEL_RULES.capacityPerLeg, DUEL_RULES.capacityPerLeg];
    const score = [0, 0];
    const history = [];
    const events = [];
    for (const order of orders) {
      const rawBids = seatBots.map((bot, seat) =>
        bot.bid(visibleStateForBot(bot, seat, order, leg, capacity, score, history, seed)));
      const bids = rawBids.map((bid, seat) => ({
        botId: seatBots[seat].id, seat, bid: bid ?? null,
        verdict: validateBidAgainstRules(bid, order, capacity[seat]),
      }));
      const valid = bids.filter((entry) => entry.verdict.valid);
      let winnerSeat = null;
      if (valid.length) {
        const lowest = Math.min(...valid.map((entry) => entry.bid));
        const tied = valid.filter((entry) => entry.bid === lowest);
        winnerSeat = tied.some((entry) => entry.seat === DUEL_RULES.tiePrioritySeat)
          ? DUEL_RULES.tiePrioritySeat : tied[0].seat;
      }
      const cost = DUEL_RULES.costPerUnit * order.size;
      const profit = winnerSeat === null ? 0 : bids[winnerSeat].bid - cost;
      if (winnerSeat !== null) {
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
        ordersWon[seatBots[winnerSeat].id]++;
      }
      const event = {
        leg, index: order.index, size: order.size, ceiling: order.ceiling, cost,
        bids, winnerSeat, winnerBotId: winnerSeat === null ? null : seatBots[winnerSeat].id,
        profit, capacityAfter: capacity.slice(), scoreAfter: score.slice(),
      };
      event.why = explainOrderOutcome(event, seatBots.map((bot) => bot.name));
      events.push(event);
      history.push(Object.freeze({
        leg, index: order.index, size: order.size, ceiling: order.ceiling,
        bids: bids.map((entry) => entry.bid), winnerSeat,
      }));
    }
    seatBots.forEach((bot, seat) => { totals[bot.id] += score[seat]; });
    legs.push({ leg, seatBotIds: seatBots.map((bot) => bot.id), events, score: score.slice(), capacityLeft: capacity.slice() });
  }
  const winnerBotId = totals[botA.id] === totals[botB.id] ? null
    : (totals[botA.id] > totals[botB.id] ? botA.id : botB.id);
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    bots: [{ id: botA.id, name: botA.name }, { id: botB.id, name: botB.name }],
    rules: { ...DUEL_RULES }, orders, legs, totals, ordersWon, winnerBotId,
  };
  log.hash = shortHashOfDuelLog(log);
  return log;
}

export function canonicalDuelLogJson(log) {
  const { hash, ...withoutHash } = log;
  return JSON.stringify(withoutHash);
}

export function shortHashOfDuelLog(log) {
  const text = canonicalDuelLogJson(log);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 8).toUpperCase();
}

export function flattenDuelEvents(log) {
  return log.legs.flatMap((leg) => leg.events);
}

export function stateAtDuelStep(log, step) {
  // step = number of orders already revealed, 0..60 across both legs.
  const events = flattenDuelEvents(log);
  const shown = events.slice(0, Math.max(0, Math.min(step, events.length)));
  const current = shown.length ? shown[shown.length - 1] : null;
  const legIndex = current ? current.leg : 0;
  const leg = log.legs[legIndex];
  const totals = { [log.bots[0].id]: 0, [log.bots[1].id]: 0 };
  for (const event of shown) if (event.winnerBotId) totals[event.winnerBotId] += event.profit;
  return { shown, current, leg, legIndex, totals, finished: step >= events.length };
}
