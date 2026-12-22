// BotArena app: Arena live duel, Replay from seed, Leaderboard, Version comparison, Developer export/import.
import { runSealedBidDuel, stateAtDuelStep, flattenDuelEvents } from './duel-engine-sealed-bid.js';
import { BUILT_IN_BOTS, botById } from './built-in-bots-strategies.js';
import { runRoundRobinLeaderboard, compareBotVersionsAgainstOpponents, LEAGUE_SEEDS } from './league-leaderboard-version-comparison.js';
import { BOT_INTERFACE_SPEC, exportDuelLogJson, importDuelLogJson, downloadDuelLogJson } from './bot-interface-export-import-log.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const state = {
  screen: shot && ['arena', 'replay', 'leaderboard', 'comparison', 'developer'].includes(shot) ? shot : 'arena',
  botAId: 'marge', botBId: 'konter', seed: '777',
  step: shot === 'arena' ? 19 : shot === 'replay' ? 46 : 0,
  playing: false, timer: null,
  log: null, importedLog: null,
  compareX: 'taktik-v1', compareY: 'taktik-v2',
  opponents: ['marge', 'sparfuchs', 'endspurt'], compareSeed: '777',
  devStatus: '', devStatusKind: '',
};
state.log = runSealedBidDuel(botById(state.botAId), botById(state.botBId), state.seed);

const app = document.getElementById('app');
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function botAvatarSvg(bot, size = 96) {
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${esc(bot.name)} robot">
    <line x1="50" y1="8" x2="50" y2="22" stroke="${bot.color}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="50" cy="8" r="6" fill="${bot.color}"/>
    <rect x="14" y="22" width="72" height="56" rx="16" fill="${bot.accent}" stroke="${bot.color}" stroke-width="5"/>
    <rect x="4" y="42" width="10" height="22" rx="5" fill="${bot.color}"/>
    <rect x="86" y="42" width="10" height="22" rx="5" fill="${bot.color}"/>
    <circle cx="36" cy="46" r="7" fill="#173042"/><circle cx="64" cy="46" r="7" fill="#173042"/>
    <circle cx="38.5" cy="43.5" r="2.4" fill="#fff"/><circle cx="66.5" cy="43.5" r="2.4" fill="#fff"/>
    <rect x="36" y="62" width="28" height="7" rx="3.5" fill="${bot.color}"/>
    <text x="50" y="95" text-anchor="middle" font-size="17" font-weight="900" fill="${bot.color}">${esc(bot.icon)}</text>
  </svg>`;
}

function botOptions(selectedId) {
  return BUILT_IN_BOTS.map((bot) =>
    `<option value="${bot.id}" ${bot.id === selectedId ? 'selected' : ''}>${esc(bot.name)} — ${esc(bot.tagline)}</option>`).join('');
}

function renderSeedStrip() {
  const strip = document.getElementById('seedStrip');
  if (state.screen === 'arena' || state.screen === 'replay') {
    strip.innerHTML = `<span class="big">SEED <b>${esc(state.log.seed)}</b></span>
      <span class="big">LOG <span class="hash">#${state.log.hash}</span></span>
      <span class="note">same seed + same bots = identical log, every time</span>`;
  } else if (state.screen === 'leaderboard') {
    strip.innerHTML = `<span class="big">ROUND-ROBIN · SEEDS <b>${LEAGUE_SEEDS.join(' · ')}</b></span>
      <span class="note">every pair, both seat orders · 3 pts win · 1 draw</span>`;
  } else if (state.screen === 'comparison') {
    strip.innerHTML = `<span class="big">${esc(botById(state.compareX).name)} → <b>${esc(botById(state.compareY).name)}</b></span>
      <span class="note">same 3 opponents · same seeds ${esc(state.compareSeed)} + ${Number(state.compareSeed) + 1 || ''}</span>`;
  } else {
    strip.innerHTML = `<span class="big">BOT INTERFACE <span class="hash">bid(state) → bid | pass</span></span>
      <span class="note">export / import a full duel log as JSON, hash-verified</span>`;
  }
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function newDuel(botAId, botBId, seed, step = 0) {
  stopPlaying();
  state.botAId = botAId; state.botBId = botBId; state.seed = String(seed);
  state.importedLog = null;
  state.log = runSealedBidDuel(botById(botAId), botById(botBId), state.seed);
  state.step = Math.max(0, Math.min(60, step));
}

function duelControls(prefix) {
  return `<div class="controls"><div class="card transport" style="flex:1">
    <label class="field">Bot A (Seat ① first)<select id="${prefix}A">${botOptions(state.botAId)}</select></label>
    <label class="field">Bot B<select id="${prefix}B">${botOptions(state.botBId)}</select></label>
    <label class="field">Seed<input class="seed-input" id="${prefix}Seed" type="text" value="${esc(state.seed)}"></label>
    <button class="btn primary" id="${prefix}Open">${prefix === 'replay' ? '↺ Open replay' : '⚔ New duel'}</button>
    <button class="btn" id="${prefix}RandomSeed">🎲 Random</button>
    <span style="flex:1"></span>
    <button class="btn" id="${prefix}Back" title="Step back">⏮</button>
    <button class="btn teal" id="${prefix}Play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="${prefix}Fwd" title="Step forward">⏭</button>
    <span class="step-label" id="${prefix}StepLabel"></span>
  </div></div>`;
}

function bindDuelControls(prefix) {
  const read = () => [document.getElementById(prefix + 'A').value,
    document.getElementById(prefix + 'B').value, document.getElementById(prefix + 'Seed').value.trim() || '0'];
  document.getElementById(prefix + 'Open').onclick = () => { newDuel(...read(), 0); render(); };
  document.getElementById(prefix + 'RandomSeed').onclick = () => {
    const [a, b] = read(); newDuel(a, b, String(Math.floor(Math.random() * 900000) + 1000), 0); render();
  };
  document.getElementById(prefix + 'Back').onclick = () => { stopPlaying(); state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById(prefix + 'Fwd').onclick = () => { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById(prefix + 'Play').onclick = () => {
    if (state.playing) { stopPlaying(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.step = Math.min(60, state.step + 1);
      if (state.step >= 60) stopPlaying();
      render();
    }, 850);
    render();
  };
  const label = document.getElementById(prefix + 'StepLabel');
  if (label) label.textContent = state.step === 0 ? 'ready · 0/60 orders'
    : state.step >= 60 ? 'finished · 60/60' : `order ${((state.step - 1) % 30) + 1}/30 · leg ${state.step > 30 ? 2 : 1} · ${state.step}/60`;
}

function capacityPips(bot, left) {
  return `<div class="pips">${Array.from({ length: 24 }, (_, i) =>
    `<span class="pip ${i < left ? 'full' : ''}"></span>`).join('')}</div>`;
}

function botCard(bot, seat, log, at) {
  const event = at.current;
  const entry = event ? event.bids[seat] : null;
  const isWinner = event && event.winnerSeat === seat;
  const capacityLeft = event && event.leg === at.legIndex ? event.capacityAfter[seat]
    : (at.stepInLeg === 0 ? 24 : 24);
  const wonSoFar = at.shown.filter((e) => e.winnerBotId === bot.id).length;
  const bidHtml = !event ? '<span class="bid-num">—</span><span class="bid-verdict">sealed bids reveal<br>order by order</span>'
    : entry.bid === null ? `<span class="bid-num">pass</span><span class="bid-verdict">${esc(entry.verdict.reason)}</span>`
    : `<span class="bid-num">${entry.bid}</span><span class="bid-verdict">${isWinner ? '★ wins · +' + event.profit + ' profit' : esc(entry.verdict.reason)}</span>`;
  return `<section class="card bot-card ${isWinner ? 'winner' : ''}" style="--bot:${bot.color}">
    <span class="seat-tag ${seat === 0 ? 'priority' : ''}">SEAT ${seat === 0 ? '① · TIE PRIORITY' : '②'}</span>
    <div class="bot-head">${botAvatarSvg(bot)}
      <div><div class="bot-name">${esc(bot.name)}</div><div class="bot-tag">${esc(bot.tagline)}</div>
      <div class="score-row"><span class="score-num">${at.totals[bot.id]}</span><span class="score-lab">points<br>${wonSoFar} orders won</span>
      ${isWinner ? `<span class="score-delta">+${event.profit}</span>` : ''}</div></div>
    </div>
    <div class="cap-row"><span class="cap-lab">Capacity</span>${capacityPips(bot, capacityLeft)}<span class="cap-num">${capacityLeft}/24</span></div>
    <div class="bid-box ${isWinner ? 'win' : entry && !entry.verdict.valid && entry.bid !== null ? 'invalid' : ''}">
      <span class="bid-lab">Sealed bid<br>revealed</span>${bidHtml}
    </div>
  </section>`;
}

function timelineHtml(log, step) {
  const bots = log.bots.map((b) => botById(b.id));
  const legRow = (leg) => `<div class="timeline-leg"><span class="leg-lab">LEG ${leg + 1}${leg ? ' ⇄' : ''}</span><div class="chips">${
    log.legs[leg].events.map((event, i) => {
      const globalIndex = leg * 30 + i;
      const revealed = globalIndex < step;
      const winner = event.winnerBotId ? botById(event.winnerBotId) : null;
      const style = revealed && winner ? `background:${winner.color}` : '';
      const cls = revealed ? (winner ? 'won' : 'nobody') : '';
      return `<span class="chip ${cls} ${globalIndex === step - 1 ? 'current' : ''}" style="${style}" title="Order ${i + 1}: size ${event.size}, ceiling ${event.ceiling}">${event.size}</span>`;
    }).join('')}</div></div>`;
  return `<h3>30 orders × 2 legs — chip = size, colour = winner</h3>${legRow(0)}${legRow(1)}
    <div class="legend">${bots.map((b) => `<span><span class="sw" style="background:${b.color}"></span>${esc(b.name)}</span>`).join('')}
    <span><span class="sw" style="background:#efe7d3;border:1.5px solid #d8c69c"></span>nobody</span><span>leg 2 ⇄ seats swapped, capacity 24</span></div>`;
}

function scoreChartSvg(log, step) {
  const events = flattenDuelEvents(log);
  const [botA, botB] = log.bots.map((b) => botById(b.id));
  const series = { [botA.id]: [0], [botB.id]: [0] };
  const running = { [botA.id]: 0, [botB.id]: 0 };
  events.forEach((event, i) => {
    if (i < step && event.winnerBotId) running[event.winnerBotId] += event.profit;
    series[botA.id].push(running[botA.id]); series[botB.id].push(running[botB.id]);
  });
  const max = Math.max(20, ...series[botA.id], ...series[botB.id]);
  const line = (bot) => series[bot.id].map((value, i) =>
    `${(i / 60 * 300).toFixed(1)},${(108 - value / max * 98).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 300 118" preserveAspectRatio="none" aria-label="Running score chart">
    <line x1="150" y1="4" x2="150" y2="112" stroke="#d8c69c" stroke-dasharray="4 4"/>
    <polyline points="${line(botA)}" fill="none" stroke="${botA.color}" stroke-width="3.5" stroke-linejoin="round"/>
    <polyline points="${line(botB)}" fill="none" stroke="${botB.color}" stroke-width="3.5" stroke-linejoin="round"/>
  </svg><div class="legend"><span><span class="sw" style="background:${botA.color}"></span>${esc(botA.name)}</span>
  <span><span class="sw" style="background:${botB.color}"></span>${esc(botB.name)}</span><span>dashed = leg 2, seats swap</span></div>`;
}

export function renderArenaLiveDuel() {
  const log = state.log;
  const at = stateAtDuelStep(log, state.step);
  at.stepInLeg = state.step === 0 ? 0 : ((state.step - 1) % 30) + 1;
  const seatBots = at.leg.seatBotIds.map(botById);
  const event = at.current;
  const nextOrder = state.step < 60 ? flattenDuelEvents(log)[state.step] : null;
  const shownOrder = event ?? nextOrder;
  const finished = state.step >= 60;
  const winnerBot = log.winnerBotId ? botById(log.winnerBotId) : null;
  const recent = at.shown.slice(-4).reverse();
  app.innerHTML = `${duelControls('arena')}
  <div class="stage">
    ${botCard(seatBots[0], 0, log, at)}
    <section class="card order-card">
      <div class="order-kicker">${finished ? 'Duel finished' : event ? `Leg ${event.leg + 1} of 2 ${event.leg ? '· seats swapped ⇄' : ''}` : 'Ready when you are'}</div>
      <div class="order-title">${finished ? (winnerBot ? esc(winnerBot.name) + ' wins ' + log.totals[log.bots[0].id] + '–' + log.totals[log.bots[1].id] : 'Draw ' + log.totals[log.bots[0].id] + '–' + log.totals[log.bots[1].id])
        : `Order ${(shownOrder.index + 1)} <span style="color:var(--muted);font-size:28px">/ 30</span>`}</div>
      <div class="parcels">${Array.from({ length: shownOrder.size }, () => '<span class="parcel"></span>').join('')}</div>
      <div class="order-facts">
        <div class="fact"><div class="v">${shownOrder.size}</div><div class="k">capacity units</div></div>
        <div class="fact"><div class="v">${shownOrder.ceiling}</div><div class="k">price ceiling</div></div>
        <div class="fact"><div class="v">${shownOrder.cost}</div><div class="k">cost · 3/unit</div></div>
        <div class="fact"><div class="v">${shownOrder.cost + 1}–${shownOrder.ceiling}</div><div class="k">valid bid range</div></div>
      </div>
      <div class="versus">${event ? `${esc(seatBots[0].name)} <b>${event.bids[0].bid ?? 'pass'}</b><span class="vs">VS</span><b>${event.bids[1].bid ?? 'pass'}</b> ${esc(seatBots[1].name)}`
        : `${esc(seatBots[0].name)}<span class="vs">VS</span>${esc(seatBots[1].name)} — press ▶ Play`}</div>
      <div class="why-banner">${event ? esc(event.why) : 'Both bots hand in one hidden bid per order. Lowest valid bid wins; equal bids go to Seat ①.'}</div>
    </section>
    ${botCard(seatBots[1], 1, log, at)}
  </div>
  <div class="bottom-grid">
    <section class="card panel">${timelineHtml(log, state.step)}</section>
    <section class="card panel"><h3>Latest orders</h3><table class="mini-log"><tr><th>#</th><th>Size/Ceil</th><th>Bids</th><th>Winner</th><th>+</th></tr>
      ${recent.length ? recent.map((e) => `<tr><td>L${e.leg + 1}·${e.index + 1}</td><td>${e.size} / ${e.ceiling}</td>
        <td>${e.bids.map((b) => b.bid ?? 'pass').join(' vs ')}</td>
        <td>${e.winnerBotId ? `<span class="dot" style="background:${botById(e.winnerBotId).color}"></span>${esc(botById(e.winnerBotId).name)}` : 'nobody'}</td>
        <td>${e.profit || '—'}</td></tr>`).join('') : '<tr><td colspan="5">No orders revealed yet — step forward.</td></tr>'}
      </table></section>
    <section class="card panel chart-wrap"><h3>Running score</h3>${scoreChartSvg(log, state.step)}</section>
  </div>`;
  bindDuelControls('arena');
}

export function renderReplayFromSeed() {
  const log = state.log;
  const at = stateAtDuelStep(log, Math.max(1, state.step));
  const event = at.current;
  const seatBots = at.leg.seatBotIds.map(botById);
  const rows = flattenDuelEvents(log).map((e, i) => {
    const winner = e.winnerBotId ? botById(e.winnerBotId) : null;
    return `<tr class="${i === state.step - 1 ? 'current' : ''}" data-step="${i + 1}">
      <td>L${e.leg + 1}·${e.index + 1}</td><td>${e.size}</td><td>${e.ceiling}</td><td>${e.cost}</td>
      <td>${esc(botById(e.bids[0].botId).name)} <b>${e.bids[0].bid ?? 'pass'}</b></td>
      <td>${esc(botById(e.bids[1].botId).name)} <b>${e.bids[1].bid ?? 'pass'}</b></td>
      <td>${winner ? `<span class="dot" style="background:${winner.color}"></span>${esc(winner.name)}` : 'nobody'}</td>
      <td>${e.profit ? '+' + e.profit : '—'}</td><td>${e.capacityAfter.join(' / ')}</td><td>${e.scoreAfter.join(' / ')}</td></tr>`;
  }).join('');
  app.innerHTML = `${duelControls('replay')}
  <div class="replay-grid">
    <section class="card panel">
      <h3>Replay · leg ${event.leg + 1}, order ${event.index + 1} of 30 ${event.leg ? '· seats swapped ⇄' : ''}</h3>
      <div class="why-big">${esc(event.why)}</div>
      <div class="kv-grid">
        <div class="kv"><div class="v">${event.size}</div><div class="k">units</div></div>
        <div class="kv"><div class="v">${event.ceiling}</div><div class="k">ceiling</div></div>
        <div class="kv"><div class="v">${event.cost}</div><div class="k">cost 3/unit</div></div>
        <div class="kv"><div class="v">${event.profit ? '+' + event.profit : '0'}</div><div class="k">profit</div></div>
        <div class="kv"><div class="v" style="color:${seatBots[0].color}">${event.bids[0].bid ?? 'pass'}</div><div class="k">${esc(seatBots[0].name)} bid ①</div></div>
        <div class="kv"><div class="v" style="color:${seatBots[1].color}">${event.bids[1].bid ?? 'pass'}</div><div class="k">${esc(seatBots[1].name)} bid ②</div></div>
        <div class="kv"><div class="v">${event.capacityAfter.join(' / ')}</div><div class="k">capacity left ①/②</div></div>
        <div class="kv"><div class="v">${at.totals[log.bots[0].id]}–${at.totals[log.bots[1].id]}</div><div class="k">duel total</div></div>
      </div>
      <label class="field">Step through every order (1–60)
        <input type="range" id="replaySlider" min="1" max="60" value="${Math.max(1, state.step)}" style="width:100%">
      </label>
      <p class="method-note">Rebuilt from <b>seed ${esc(log.seed)}</b> alone — no stored result.
      Log hash <b>#${log.hash}</b> fingerprints all 60 orders; change the seed and the hash changes.
      Final: <b>${esc(log.bots[0].name)} ${log.totals[log.bots[0].id]}–${log.totals[log.bots[1].id]} ${esc(log.bots[1].name)}</b>${log.winnerBotId ? '' : ' (draw)'}.</p>
      <button class="btn teal" id="replayExport">⬇ Export this duel log (JSON)</button>
    </section>
    <section class="card panel"><h3>Full duel log — click any order to jump there</h3>
      <div class="replay-table-wrap" id="replayTableWrap"><table>
      <tr><th>Order</th><th>Size</th><th>Ceil</th><th>Cost</th><th>Seat ① bid</th><th>Seat ② bid</th><th>Winner</th><th>Profit</th><th>Cap ①/②</th><th>Leg score</th></tr>
      ${rows}</table></div>
    </section>
  </div>`;
  bindDuelControls('replay');
  document.getElementById('replaySlider').oninput = (input) => { stopPlaying(); state.step = Number(input.target.value); render(); };
  document.getElementById('replayExport').onclick = () => downloadDuelLogJson(log);
  app.querySelectorAll('tr[data-step]').forEach((row) => {
    row.onclick = () => { stopPlaying(); state.step = Number(row.dataset.step); render(); };
  });
  const wrap = document.getElementById('replayTableWrap');
  const currentRow = wrap.querySelector('tr.current');
  if (currentRow) wrap.scrollTop = Math.max(0, currentRow.offsetTop - 150);
}

export function renderLeaderboardRoundRobin() {
  const league = runRoundRobinLeaderboard(BUILT_IN_BOTS);
  const short = (bot) => bot.name.replace(' v1', '¹').replace(' v2', '²').replace('Zufall-fix', 'Zufall').replace('Sparfuchs', 'Sparf.').replace('Endspurt', 'Endsp.');
  const matrixRows = BUILT_IN_BOTS.map((rowBot) => `<tr><th><span class="dot" style="background:${rowBot.color}"></span>${esc(short(rowBot))}</th>${
    BUILT_IN_BOTS.map((colBot) => {
      if (rowBot.id === colBot.id) return '<td class="cell-self">—</td>';
      const key = BUILT_IN_BOTS.indexOf(rowBot) < BUILT_IN_BOTS.indexOf(colBot)
        ? rowBot.id + '|' + colBot.id : colBot.id + '|' + rowBot.id;
      const cell = league.matrix[key];
      const mine = BUILT_IN_BOTS.indexOf(rowBot) < BUILT_IN_BOTS.indexOf(colBot) ? cell.points[0] : cell.points[1];
      const theirs = BUILT_IN_BOTS.indexOf(rowBot) < BUILT_IN_BOTS.indexOf(colBot) ? cell.points[1] : cell.points[0];
      return `<td class="${mine > theirs ? 'cell-win' : mine < theirs ? 'cell-lose' : ''}">${mine}–${theirs}</td>`;
    }).join('')}</tr>`).join('');
  app.innerHTML = `<h2 class="screen-title">🏆 Leaderboard <small>round-robin · every pair in both seat orders · seeds ${LEAGUE_SEEDS.join(', ')}</small></h2>
  <div class="league-grid">
    <section class="card panel"><table class="league-table">
      <tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>Points</th><th>Avg score</th><th>Orders won</th></tr>
      ${league.rows.map((row) => `<tr class="${row.rank === 1 ? 'champion' : ''}">
        <td><span class="rank-badge">${row.rank}</span></td>
        <td><span class="dot" style="background:${row.bot.color}"></span><b>${esc(row.bot.name)}</b><br><small style="color:var(--muted);font-weight:750">${esc(row.bot.tagline)}</small></td>
        <td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
        <td class="pts">${row.points}</td><td>${row.avgScore.toFixed(1)}</td><td>${row.ordersWon}</td></tr>`).join('')}
      </table>
      <p class="method-note">Each bot plays <b>${league.duelsPerBot} duels</b> (7 opponents × both seat orders × 3 seeds);
      every duel is 30 orders played twice with seats swapped. <b>3 pts</b> a win, <b>1</b> a draw.
      Avg score = mean duel total — a high bidder can score heavily even in a lost duel.</p>
    </section>
    <section class="card panel"><h3>Head-to-head league points</h3>
      <table class="matrix"><tr><th></th>${BUILT_IN_BOTS.map((b) => `<th>${esc(short(b))}</th>`).join('')}</tr>${matrixRows}</table>
      <p class="method-note" style="margin-top:10px">Read across: points won against each opponent over
      <b>6 duels</b> (both seat orders × 3 seeds). Green = won the pairing.</p>
      <div class="legend">${BUILT_IN_BOTS.map((b) => `<span><span class="sw" style="background:${b.color}"></span>${esc(b.name)}</span>`).join('')}</div>
    </section>
  </div>`;
}

export function renderVersionComparison() {
  const botX = botById(state.compareX), botY = botById(state.compareY);
  const opponents = state.opponents.map(botById);
  const seeds = [state.compareSeed, String((Number(state.compareSeed) || 0) + 1)];
  const result = compareBotVersionsAgainstOpponents(botX, botY, opponents, seeds);
  const maxScore = Math.max(...result.perOpponent.flatMap((p) => [p.scoreX, p.scoreY]), 1);
  const bar = (bot, score) => `<div class="bar-row"><span style="color:${bot.color}">${esc(bot.name)}</span>
    <div class="bar-track"><div class="bar-fill" style="width:${(score / maxScore * 100).toFixed(1)}%;background:${bot.color}"></div></div>
    <span>${score}</span></div>`;
  app.innerHTML = `<h2 class="screen-title">⇄ Version comparison <small>same opponents, same seeds — only the bot version changes</small></h2>
  <div class="controls"><div class="card" style="flex:1">
    <label class="field">Version X<select id="cmpX" style="max-width:186px">${botOptions(state.compareX)}</select></label>
    <label class="field">Version Y<select id="cmpY" style="max-width:186px">${botOptions(state.compareY)}</select></label>
    ${state.opponents.map((id, i) => `<label class="field">Opponent ${i + 1}<select id="cmpOpp${i}" style="max-width:186px">${botOptions(id)}</select></label>`).join('')}
    <label class="field">Seed<input class="seed-input" id="cmpSeed" type="text" value="${esc(state.compareSeed)}"></label>
    <button class="btn primary" id="cmpRun">⇄ Compare</button>
  </div>
  <div class="card" style="padding:10px 18px"><span class="total-diff">${esc(botX.name)} ${result.totalX} → ${esc(botY.name)} ${result.totalY}</span>
    <span class="diff-badge ${result.diff < 0 ? 'neg' : ''}">${result.diff >= 0 ? '+' : ''}${result.diff} pts</span>
    <div style="font-weight:800;color:var(--muted)">${result.changedOrders.length} orders changed outcome · seeds ${seeds.join(' + ')} · 12 duels per version</div>
  </div></div>
  <div class="opp-grid">${result.perOpponent.map((p) => `<section class="card opp-card">
    <div class="opp-name"><span class="dot" style="background:${p.opponent.color}"></span>vs ${esc(p.opponent.name)}</div>
    ${bar(botX, p.scoreX)}${bar(botY, p.scoreY)}
    <span class="diff-badge ${p.diff < 0 ? 'neg' : ''}">${p.diff >= 0 ? '+' : ''}${p.diff} for ${esc(botY.name)}</span>
  </section>`).join('')}</div>
  <section class="card panel" style="margin-top:10px"><h3>Orders where the result changed — biggest swings first (of ${result.changedOrders.length})</h3>
    <table><tr><th>Opponent</th><th>Seed</th><th>Order</th><th>Size/Ceil</th><th>${esc(botX.name)} bid → profit</th><th>${esc(botY.name)} bid → profit</th><th>Δ</th></tr>
    ${result.changedOrders.slice(0, 4).map((c) => `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td>
      <td>L${c.leg + 1}·${c.index + 1}</td><td>${c.size} / ${c.ceiling}</td>
      <td>${c.bidX ?? 'pass'} → +${c.profitX}</td><td>${c.bidY ?? 'pass'} → +${c.profitY}</td>
      <td><b style="color:${c.delta >= 0 ? 'var(--green)' : '#b91c1c'}">${c.delta >= 0 ? '+' : ''}${c.delta}</b></td></tr>`).join('')}
    </table></section>
  <section class="card dev-strip">
    <h3>&lt;/&gt; DEVELOPER</h3>
    <code>bid(state) → integer | null   // state: size, ceiling, cost, capacityLeft,
ordersLeft, history, random01  ·  valid: cost &lt; bid ≤ ceiling</code>
    <div style="display:flex;gap:9px"><button class="btn amber" id="cmpExport">⬇ Export log JSON</button>
    <button class="btn" id="cmpDeveloper">Bot interface →</button></div>
  </section>`;
  document.getElementById('cmpRun').onclick = () => {
    state.compareX = document.getElementById('cmpX').value;
    state.compareY = document.getElementById('cmpY').value;
    state.opponents = [0, 1, 2].map((i) => document.getElementById('cmpOpp' + i).value);
    state.compareSeed = document.getElementById('cmpSeed').value.trim() || '0';
    render();
  };
  document.getElementById('cmpExport').onclick = () => downloadDuelLogJson(state.log);
  document.getElementById('cmpDeveloper').onclick = () => switchScreen('developer');
}

export function renderDeveloperBotInterfaceExportImport() {
  app.innerHTML = `<h2 class="screen-title">&lt;/&gt; Developer <small>write a bot, export &amp; import duel logs</small></h2>
  <div class="dev-grid">
    <section class="card panel"><h3>Bot interface — ${esc(BOT_INTERFACE_SPEC.signature)}</h3>
      <table><tr><th>visibleState field</th><th>Meaning</th></tr>
      ${BOT_INTERFACE_SPEC.visibleState.map(([field, meaning]) => `<tr><td><code>${esc(field)}</code></td><td>${esc(meaning)}</td></tr>`).join('')}
      </table>
      <p class="method-note">Valid bid: <b>${esc(BOT_INTERFACE_SPEC.validBid)}</b>. Return <b>null</b> to pass.
      Add a bot by dropping a module like this beside <code>built-in-bots-strategies.js</code> and adding it to
      <code>BUILT_IN_BOTS</code> — it joins the Arena, Leaderboard and comparison automatically.</p>
      <pre class="code">${esc(BOT_INTERFACE_SPEC.example)}</pre>
    </section>
    <section class="card panel"><h3>Export / import a full duel log (JSON)</h3>
      <p class="method-note">Current duel: <b>${esc(state.log.bots[0].name)} vs ${esc(state.log.bots[1].name)}</b>,
      seed <b>${esc(state.log.seed)}</b>, log <b>#${state.log.hash}</b> — all 60 orders, both bids, winners, capacity and scores.</p>
      <div style="display:flex;gap:9px;flex-wrap:wrap;margin-bottom:10px">
        <button class="btn teal" id="devExport">⬇ Download log JSON</button>
        <button class="btn" id="devCopy">Copy to box below</button>
        <label class="btn" style="display:inline-flex;align-items:center">⬆ Import file
          <input type="file" id="devFile" accept="application/json,.json" hidden></label>
        <button class="btn amber" id="devImport">Import from box</button>
      </div>
      <textarea class="log-box" id="devLogBox" placeholder="Paste an exported botarena-duel-log/v1 JSON here, then Import. The hash is recomputed and must match."></textarea>
      <div class="status-line ${state.devStatusKind}">${esc(state.devStatus)}</div>
    </section>
  </div>`;
  const box = document.getElementById('devLogBox');
  const loadImported = (text) => {
    try {
      const log = importDuelLogJson(text);
      state.log = log; state.importedLog = log;
      state.botAId = log.bots[0].id; state.botBId = log.bots[1].id; state.seed = log.seed;
      state.step = 46; state.devStatus = `Imported ✓ seed ${log.seed}, hash #${log.hash} verified — opening in Replay.`;
      state.devStatusKind = 'ok'; switchScreen('replay');
    } catch (error) {
      state.devStatus = 'Import failed: ' + error.message; state.devStatusKind = 'err'; render();
    }
  };
  document.getElementById('devExport').onclick = () => downloadDuelLogJson(state.log);
  document.getElementById('devCopy').onclick = () => { box.value = exportDuelLogJson(state.log); };
  document.getElementById('devImport').onclick = () => loadImported(box.value);
  document.getElementById('devFile').onchange = async (input) => {
    const file = input.target.files[0];
    if (file) loadImported(await file.text());
  };
}

function switchScreen(screen) {
  stopPlaying();
  state.screen = screen;
  if (screen === 'replay' && state.step === 0) state.step = 1;
  render();
}

function render() {
  document.querySelectorAll('.tab').forEach((tab) =>
    tab.classList.toggle('active', tab.dataset.screen === state.screen));
  renderSeedStrip();
  ({ arena: renderArenaLiveDuel, replay: renderReplayFromSeed, leaderboard: renderLeaderboardRoundRobin,
     comparison: renderVersionComparison, developer: renderDeveloperBotInterfaceExportImport })[state.screen]();
}

document.querySelectorAll('.tab').forEach((tab) => { tab.onclick = () => switchScreen(tab.dataset.screen); });
document.addEventListener('keydown', (event) => {
  if (event.target.matches('input,select,textarea')) return;
  if (event.key === 'ArrowRight') { stopPlaying(); state.step = Math.min(60, state.step + 1); render(); }
  if (event.key === 'ArrowLeft') { stopPlaying(); state.step = Math.max(0, state.step - 1); render(); }
  if (event.key === ' ') { event.preventDefault(); document.querySelector('.transport .teal')?.click(); }
});
render();
