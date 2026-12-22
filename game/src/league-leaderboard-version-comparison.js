// Round-robin leaderboard (both seat orders) and version comparison X vs Y on identical seeds.
import { runSealedBidDuel } from './duel-engine-sealed-bid.js';

export const LEAGUE_SEEDS = [11, 222, 3333];

export function runRoundRobinLeaderboard(bots, seeds = LEAGUE_SEEDS) {
  const table = new Map(bots.map((bot) => [bot.id, {
    bot, wins: 0, draws: 0, losses: 0, points: 0, score: 0, conceded: 0, duels: 0, ordersWon: 0,
  }]));
  const matrix = {};
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      let iPoints = 0, jPoints = 0, iScore = 0, jScore = 0;
      // Both seat orders: A-vs-B and B-vs-A, each a full 30x2 seat-swapped duel, on every seed.
      for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
        for (const seed of seeds) {
          const log = runSealedBidDuel(x, y, seed);
          for (const bot of [x, y]) {
            const row = table.get(bot.id);
            row.duels++; row.score += log.totals[bot.id]; row.ordersWon += log.ordersWon[bot.id];
            row.conceded += log.totals[bot.id === x.id ? y.id : x.id];
          }
          if (log.winnerBotId === null) {
            for (const bot of [x, y]) { table.get(bot.id).draws++; table.get(bot.id).points += 1; }
            iPoints += 1; jPoints += 1;
          } else {
            const loserId = log.winnerBotId === x.id ? y.id : x.id;
            table.get(log.winnerBotId).wins++; table.get(log.winnerBotId).points += 3;
            table.get(loserId).losses++;
            if (log.winnerBotId === bots[i].id) iPoints += 3; else jPoints += 3;
          }
          iScore += log.totals[bots[i].id]; jScore += log.totals[bots[j].id];
        }
      }
      matrix[bots[i].id + '|' + bots[j].id] = { points: [iPoints, jPoints], score: [iScore, jScore] };
    }
  }
  const rows = [...table.values()].sort((a, b) =>
    b.points - a.points || (b.score / b.duels) - (a.score / a.duels) || b.wins - a.wins);
  rows.forEach((row, index) => { row.rank = index + 1; row.avgScore = row.score / row.duels; });
  return { rows, matrix, seeds, duelsPerBot: rows[0]?.duels ?? 0 };
}

export function compareBotVersionsAgainstOpponents(botX, botY, opponents, seeds) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, draws = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0;
    for (const seed of seeds) {
      const logX = runSealedBidDuel(botX, opponent, seed);
      const logY = runSealedBidDuel(botY, opponent, seed);
      scoreX += logX.totals[botX.id]; scoreY += logY.totals[botY.id];
      for (const [log, focal] of [[logX, botX], [logY, botY]]) {
        if (log.winnerBotId === focal.id) { if (focal === botX) winsX++; else winsY++; }
        else if (log.winnerBotId === null) draws++;
      }
      // Same opponent, same seed, same orders: list every order whose focal outcome changed.
      for (let leg = 0; leg < 2; leg++) {
        for (let index = 0; index < 30; index++) {
          const eventX = logX.legs[leg].events[index];
          const eventY = logY.legs[leg].events[index];
          const focalX = eventX.winnerBotId === botX.id ? eventX.profit : 0;
          const focalY = eventY.winnerBotId === botY.id ? eventY.profit : 0;
          const bidX = eventX.bids.find((entry) => entry.botId === botX.id).bid;
          const bidY = eventY.bids.find((entry) => entry.botId === botY.id).bid;
          if (focalX !== focalY || (eventX.winnerBotId === botX.id) !== (eventY.winnerBotId === botY.id)) {
            changedOrders.push({
              opponent: opponent.name, seed, leg, index, size: eventX.size, ceiling: eventX.ceiling,
              bidX, bidY, profitX: focalX, profitY: focalY, delta: focalY - focalX,
            });
          }
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opponent, scoreX, scoreY, diff: scoreY - scoreX });
  }
  changedOrders.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  return { botX, botY, opponents, seeds, perOpponent, totalX, totalY, diff: totalY - totalX, winsX, winsY, draws, changedOrders };
}
