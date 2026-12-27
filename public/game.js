// Backgammon rules engine. Point indices: 0..23. White (+1) moves 23 -> 0;
// Black (-1) moves 0 -> 23. Bar pieces must enter before other pieces move.
export function createInitialState() {
  const points = Array(24).fill(0);
  points[23] = 2; points[12] = 5; points[7] = 3; points[5] = 5;
  points[0] = -2; points[11] = -5; points[16] = -3; points[18] = -5;
  return { points, bar: { "1": 0, "-1": 0 }, off: { "1": 0, "-1": 0 }, turn: 1, dice: [] };
}
export function rollOpening(random = Math.random) {
  let w, b;
  do { w = 1 + Math.floor(random() * 6); b = 1 + Math.floor(random() * 6); } while (w === b);
  return { white: w, black: b };
}
export function rollDice(random = Math.random) {
  const a = 1 + Math.floor(random() * 6), b = 1 + Math.floor(random() * 6);
  return a === b ? [a, a, a, a] : [a, b];
}
function destination(from, die, player) {
  if (from === "bar") return player === 1 ? 24 - die : die - 1;
  return from + (player === 1 ? -die : die);
}
function isHome(from, player) { return player === 1 ? from >= 0 && from <= 5 : from >= 18 && from <= 23; }
function allHome(state, player) {
  if (state.bar[String(player)] > 0) return false;
  return state.points.every((n, i) => n * player <= 0 || isHome(i, player));
}
function canBearOff(state, from, die, player) {
  if (!isHome(from, player)) return false;
  const target = from + (player === 1 ? -die : die);
  if (target === -1 || target === 24) return true;
  if (player === 1 && target < 0) {
    for (let i = from + 1; i <= 5; i++) if (state.points[i] > 0) return false;
    return true;
  }
  if (player === -1 && target > 23) {
    for (let i = 18; i < from; i++) if (state.points[i] < 0) return false;
    return true;
  }
  return false;
}
export function applyOne(state, move, player) {
  const next = {
    points: [...state.points],
    bar: { ...state.bar },
    off: { ...state.off },
    turn: state.turn,
    dice: [...state.dice]
  };
  if (move.from === "bar") next.bar[String(player)]--;
  else next.points[move.from] -= player;
  if (move.to === "off") next.off[String(player)]++;
  else {
    if (next.points[move.to] === -player) {
      next.points[move.to] = 0;
      next.bar[String(-player)]++;
    }
    next.points[move.to] += player;
  }
  return next;
}
function movesForDie(state, player, die, restricted = null, style = 1) {
  const moves = [];
  if (state.bar[String(player)] > 0) {
    const to = destination("bar", die, player);
    if (to >= 0 && to < 24 && state.points[to] * player >= -1)
      moves.push({ from: "bar", to, die });
    return moves;
  }
  for (let from = 0; from < 24; from++) {
    if (state.points[from] * player <= 0) continue;
    // restriction on the checker that hit in home board
    if (restricted !== null && from === restricted) {
      const count = state.points[from] * player;
      if (count <= 1) {
        if (style === 2) continue;
        // style 3: allow only if this move hits a single opponent blot
      }
    }
    const to = destination(from, die, player);
    if (to >= 0 && to < 24) {
      if (state.points[to] * player >= -1) {
        if (restricted !== null && from === restricted) {
          const count = state.points[from] * player;
          if (count <= 1 && style === 3) {
            if (!(state.points[to] === -player)) continue;
          }
        }
        moves.push({ from, to, die });
      }
    } else if (allHome(state, player) && canBearOff(state, from, die, player)) {
      // bearing off never hits; restricted checker cannot bear off in style 2/3
      if (restricted !== null && from === restricted) {
        const count = state.points[from] * player;
        if (count <= 1 && style >= 2) continue;
      }
      moves.push({ from, to: "off", die });
    }
  }
  return moves;
}
function uniquePermutations(values) {
  if (values.length <= 1) return [values];
  const out = [];
  values.forEach((v, i) => {
    if (i && values[i - 1] === v) return;
    uniquePermutations([...values.slice(0, i), ...values.slice(i + 1)]).forEach(p => out.push([v, ...p]));
  });
  return out;
}
export function legalTurns(state, player = state.turn, style = state?.gameStyle ?? state?.style ?? 1) {
  const dice = state.dice || [];
  if (!dice.length) return [];
  const st = Number(style) || 1;
  const all = [];
  for (const order of uniquePermutations([...dice].sort((a,b) => b-a))) {
    function walk(current, remaining, seq, restricted) {
      if (!remaining.length) { all.push(seq); return; }
      const die = remaining[0];
      const moves = movesForDie(current, player, die, restricted, st);
      if (!moves.length) { walk(current, remaining.slice(1), seq, restricted); return; }
      for (const move of moves) {
        const next = applyOne(current, move, player);
        let nextRestricted = restricted;
        if (st >= 2 && move.to !== "off") {
          const home = isHome(move.to, player);
          const wasBlot = current.points[move.to] === -player;
          if (home && wasBlot) nextRestricted = move.to;
        }
        walk(next, remaining.slice(1), [...seq, move], nextRestricted);
      }
    }
    walk(state, order, [], null);
  }
  if (!all.length) return [];
  const max = Math.max(...all.map(x => x.length));
  if (max === 0) return [];
  let best = all.filter(x => x.length === max);
  if (max === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const high = Math.max(...dice);
    const canUseHigh = best.some(x => x[0].die === high);
    if (canUseHigh) best = best.filter(x => x[0].die === high);
  }
  const seen = new Set();
  return best.filter(seq => {
    const key = JSON.stringify(seq);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
export function applyTurn(state, sequence, player = state.turn) {
  let next = { ...state, points: [...state.points], bar: {...state.bar}, off: {...state.off}, dice: [...state.dice] };
  for (const move of sequence) next = applyOne(next, move, player);
  next.dice = [];
  next.turn = -player;
  return next;
}
export function getWinner(state) {
  if (state.off["1"] >= 15) return 1;
  if (state.off["-1"] >= 15) return -1;
  return null;
}
export function chooseAiTurn(state, difficulty = "medium", style = state?.gameStyle ?? state?.style ?? 1) {
  const turns = legalTurns(state, state.turn, style);
  if (!turns.length) return [];
  const player = state.turn;
  const opp = -player;
  function evaluate(temp) {
    // pip count (lower is better for player)
    let pip = 0;
    for (let i = 0; i < 24; i++) {
      if (temp.points[i] * player > 0) pip += temp.points[i] * player * (player === 1 ? i + 1 : 24 - i);
    }
    pip += temp.bar[String(player)] * 25;
    // blots and made points
    let blots = 0, made = 0, homeMade = 0;
    for (let i = 0; i < 24; i++) {
      const n = temp.points[i];
      if (n * player === 1) blots++;
      if (n * player >= 2) made++;
      if (n * player >= 2 && ((player === 1 && i <= 5) || (player === -1 && i >= 18))) homeMade++;
    }
    const off = temp.off[String(player)] || 0;
    const oppBar = temp.bar[String(opp)] || 0;
    let score = 0;
    score += off * 12;
    score += oppBar * 6;
    score += made * 2.5;
    score += homeMade * 3;
    score -= blots * 4;
    score -= pip * 0.02;
    // penalty for leaving opponent direct hits? simple: if a blot is in range of one die, penalty
    return score;
  }
  if (difficulty === "easy") return turns[Math.floor(Math.random() * turns.length)];
  function scoreSeq(seq) {
    let temp = state;
    let bonus = 0;
    for (const m of seq) {
      const before = temp;
      temp = applyOne(temp, m, player);
      if (m.to === "off") bonus += 8;
      if (m.from === "bar") bonus += 5;
      if (m.to !== "off" && before.points[m.to] === opp) bonus += 7; // hit
    }
    return bonus + evaluate(temp);
  }
  const scored = turns.map(t => ({ t, s: scoreSeq(t) }));
  if (difficulty === "medium") {
    scored.sort((a,b) => b.s - a.s);
    // pick among top 3 with slight randomness
    const top = scored.slice(0, Math.min(3, scored.length));
    return top[Math.floor(Math.random() * top.length)].t;
  }
  // hard: best, tie-break by higher score then lower pip
  let best = scored[0];
  for (let i = 1; i < scored.length; i++) {
    if (scored[i].s > best.s) best = scored[i];
  }
  return best.t;
}
