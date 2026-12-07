// Harbor Cup — team AI: support runs, pressing, goalkeeper positioning and
// dives, plus the opponent carrier's decisions (dribble, pass, shoot).

const AI = {
  /** Where a player stands at kickoff (home attacks right; away mirrors). */
  formationSpot(p, pitch) {
    const f = CFG.FORMATION[p.index];
    const fx = p.team === 0 ? f.fx : 1 - f.fx;
    return {
      x: pitch.x + pitch.w * fx,
      y: pitch.y + pitch.h * f.fy,
    };
  },

  /** The goal this player attacks (its x and centre y). */
  attackGoal(p) {
    const P = CFG.PITCH;
    return p.team === 0 ? { x: P.x + P.w, y: PITCH_CY } : { x: P.x, y: PITCH_CY };
  },

  /** The goal this player defends. */
  ownGoal(p) {
    const P = CFG.PITCH;
    return p.team === 0 ? { x: P.x, y: PITCH_CY } : { x: P.x + P.w, y: PITCH_CY };
  },

  /** Pick the best pass target: most aligned with the passer's facing, not too far. */
  bestPassTarget(passer, teammates) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of teammates) {
      if (mate === passer || mate.role === 'GK') continue;
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 40) continue;
      const align = (dx * passer.faceX + dy * passer.faceY) / d; // -1..1
      const forward = passer.team === 0 ? dx / d : -dx / d; // +1 toward the goal
      const score = align * 1.6 + forward * 1.0 - d / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  },

  /** Support spot for a teammate when their side has the ball: push up and spread. */
  supportSpot(p, ball) {
    const base = this.formationSpot(p, CFG.PITCH);
    const dir = p.team === 0 ? 1 : -1;
    const push = clamp((ball.x - PITCH_CX) * 0.35 * dir, -70, 170);
    // Wingers drift wide, midfielders stay central.
    const wide = p.role === 'DF' ? 0 : (p.index % 2 === 0 ? -46 : 46);
    return {
      x: clamp(base.x + push * dir, CFG.PITCH.x + 30, CFG.PITCH.x + CFG.PITCH.w - 30),
      y: clamp(base.y + wide * 0.4, CFG.PITCH.y + 40, CFG.PITCH.y + CFG.PITCH.h - 40),
    };
  },

  /** Goalside spot for a defender when their side is defending. */
  goalsideSpot(p, ball) {
    const goal = this.ownGoal(p);
    const base = this.formationSpot(p, CFG.PITCH);
    // Stand between the ball and our goal, a step toward the ball.
    const t = 0.35;
    return {
      x: clamp(base.x + (ball.x - base.x) * t, CFG.PITCH.x + 30, CFG.PITCH.x + CFG.PITCH.w - 30),
      y: clamp(base.y + (ball.y - base.y) * t, CFG.PITCH.y + 40, CFG.PITCH.y + CFG.PITCH.h - 40),
    };
  },

  /** Goalkeeper spot: on the line, tracking the ball's height, inside the mouth. */
  keeperSpot(p, ball) {
    const goal = this.ownGoal(p);
    const lineX = goal.x + (p.team === 0 ? 14 : -14);
    const y = clamp(ball.y, GOAL_TOP + 18, GOAL_BOTTOM - 18);
    return { x: lineX, y };
  },

  /** Is this player the closest of their team to the ball? */
  isClosestToBall(p, teammates, ball) {
    let best = Infinity;
    for (const mate of teammates) {
      if (mate.role === 'GK') continue;
      best = Math.min(best, dist(mate.x, mate.y, ball.x, ball.y));
    }
    return dist(p.x, p.y, ball.x, ball.y) <= best + 1;
  },

  /**
   * One AI tick for a single non-controlled player.
   * game is the shared state (ball, teams, timers); dt is seconds.
   */
  updatePlayer(p, game, dt) {
    const ball = game.ball;
    const teammates = game.players.filter((q) => q.team === p.team);
    const opponents = game.players.filter((q) => q.team !== p.team);
    const myTeamHasBall = ball.owner && ball.owner.team === p.team;
    const ballLoose = !ball.owner;

    if (p.role === 'GK') {
      this.updateKeeper(p, game, dt);
      return;
    }

    if (ball.owner === p) {
      // This player carries the ball (opponent carrier: the human carrier is
      // driven by input, never by this function).
      this.updateCarrier(p, game, dt);
      return;
    }

    if (ballLoose) {
      // Chase the loose ball if closest, otherwise hold a goalside shape.
      if (this.isClosestToBall(p, teammates, ball)) {
        Physics.steerPlayer(p, ball.x, ball.y, CFG.AI_RUN, dt);
      } else {
        const spot = this.goalsideSpot(p, ball);
        Physics.steerPlayer(p, spot.x, spot.y, CFG.AI_RUN * 0.7, dt);
      }
      return;
    }

    if (myTeamHasBall) {
      // Make a forward run: push up, spread wide, stay available for a pass.
      const spot = this.supportSpot(p, ball);
      Physics.steerPlayer(p, spot.x, spot.y, CFG.AI_RUN * 0.85, dt);
      return;
    }

    // Defending: the two closest press the carrier, the rest stay goalside.
    const sorted = teammates
      .filter((q) => q.role !== 'GK')
      .map((q) => ({ q, d: dist(q.x, q.y, ball.x, ball.y) }))
      .sort((a, b) => a.d - b.d);
    const pressers = sorted.slice(0, 2).map((s) => s.q);
    if (pressers.includes(p)) {
      // Press: run at the carrier, cutting off the lane to our goal.
      const carrier = ball.owner;
      const goal = this.ownGoal(p);
      const tx = carrier.x + (goal.x - carrier.x) * 0.08;
      const ty = carrier.y + (goal.y - carrier.y) * 0.08;
      Physics.steerPlayer(p, tx, ty, CFG.AI_RUN, dt);
    } else {
      const spot = this.goalsideSpot(p, ball);
      Physics.steerPlayer(p, spot.x, spot.y, CFG.AI_RUN * 0.75, dt);
    }
  },

  /** Goalkeeper: hold the line, track the ball, dive at shots. */
  updateKeeper(p, game, dt) {
    const ball = game.ball;
    const goal = this.ownGoal(p);
    const spot = this.keeperSpot(p, ball);
    const ballToGoal = ball.owner ? null : ball;
    // A shot is a fast loose ball heading at our goal.
    let diving = false;
    if (ballToGoal) {
      const toward = p.team === 0 ? ball.vx < -380 : ball.vx > 380;
      const close = dist(ball.x, ball.y, goal.x, goal.y) < 330;
      if (toward && close) {
        diving = true;
        // Dive at the ball's line: intercept where it will cross our line.
        const t = Math.abs((goal.x - ball.x) / Math.max(1, Math.abs(ball.vx)));
        const iy = clamp(ball.y + ball.vy * t, GOAL_TOP - 10, GOAL_BOTTOM + 10);
        Physics.steerPlayer(p, goal.x + (p.team === 0 ? 8 : -8), iy, CFG.GK_DIVE, dt);
      }
    }
    if (!diving) {
      // Shuffle along the line; step out a little when the ball is far away.
      const out = clamp(26 - Math.abs(ball.x - goal.x) / 26, 0, 26);
      const tx = spot.x + (p.team === 0 ? out : -out);
      Physics.steerPlayer(p, tx, spot.y, CFG.AI_RUN * 0.9, dt);
    }
  },

  /** Opponent carrier decisions: dribble upfield, pass when pressed, shoot in range. */
  updateCarrier(p, game, dt) {
    const ball = game.ball;
    const goal = this.attackGoal(p);
    const opponents = game.players.filter((q) => q.team !== p.team);
    const nearestDef = Math.min(...opponents.map((q) => dist(q.x, q.y, p.x, p.y)));
    const goalDist = dist(p.x, p.y, goal.x, goal.y);

    // Decide every so often, not every frame, so the carrier commits.
    p.decideTimer = (p.decideTimer || 0) - dt;
    if (p.decideTimer <= 0) {
      p.decideTimer = 0.22;
      if (goalDist < 250 && Math.abs(p.y - PITCH_CY) < 190) {
        Physics.shootAtGoal(ball, p.team, 0.55 + Math.random() * 0.35);
        AudioSys.kick(true);
        game.lastTouch = p.team;
        return;
      }
      if (nearestDef < 62) {
        const mates = game.players.filter((q) => q.team === p.team);
        const target = this.bestPassTarget(p, mates);
        if (target) {
          Physics.passTo(ball, target);
          AudioSys.pass();
          game.lastTouch = p.team;
          return;
        }
      }
    }

    // Dribble toward goal, veering away from the nearest defender.
    let dx = goal.x - p.x;
    let dy = goal.y - p.y;
    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    dx /= d;
    dy /= d;
    const closest = opponents.reduce((a, b) => (dist(a.x, a.y, p.x, p.y) < dist(b.x, b.y, p.x, p.y) ? a : b));
    const dd = dist(closest.x, closest.y, p.x, p.y);
    if (dd < 90) {
      // Swerve away from the defender.
      const ax = (p.x - closest.x) / dd;
      const ay = (p.y - closest.y) / dd;
      dx = (dx + ax * 0.9) / 1.4;
      dy = (dy + ay * 0.9) / 1.4;
    }
    // Keep some width: don't dribble straight down the middle every time.
    Physics.movePlayer(p, dx, dy, CFG.AI_RUN * 0.92, dt);
  },
};
