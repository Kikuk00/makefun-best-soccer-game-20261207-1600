// Harbor Cup — ball and player physics: movement, friction, height/rise,
// goal detection and the arcade touchline bounce (play never stalls).

const Physics = {
  /** Move a player by a direction vector at a speed, clamped inside the pitch. */
  movePlayer(p, dx, dy, speed, dt) {
    p.x += dx * speed * dt;
    p.y += dy * speed * dt;
    const m = 14;
    p.x = clamp(p.x, CFG.PITCH.x - 26 + m, CFG.PITCH.x + CFG.PITCH.w + 26 - m);
    p.y = clamp(p.y, CFG.PITCH.y + m, CFG.PITCH.y + CFG.PITCH.h - m);
    // Remember the last movement direction: it aims passes and shots.
    if (dx !== 0 || dy !== 0) {
      const len = Math.sqrt(dx * dx + dy * dy);
      p.faceX = dx / len;
      p.faceY = dy / len;
    }
    p.moving = dx !== 0 || dy !== 0;
  },

  /** Steer a player toward a target point at a capped speed. Returns true when arrived. */
  steerPlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4) return true;
    const step = Math.min(d, speed * dt);
    this.movePlayer(p, dx / d, dy / d, step / dt, dt);
    return false;
  },

  /** Is the ball inside the goal mouth (vertically) right now? */
  inMouth(ball) {
    return ball.y > GOAL_TOP + 4 && ball.y < GOAL_BOTTOM - 4;
  },

  /** Advance the ball one frame. Returns 'home' | 'away' when a goal is scored. */
  updateBall(ball, dt) {
    if (ball.owner) {
      // Glued to its carrier's feet, just ahead of them.
      const o = ball.owner;
      ball.x = o.x + o.faceX * 15;
      ball.y = o.y + o.faceY * 15;
      ball.z = Math.max(0, ball.z - CFG.BALL_GRAVITY * dt * 0.02);
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      return null;
    }

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= CFG.BALL_GRAVITY * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = 0;
      }
    }
    // Rolling friction on the ground.
    const damp = Math.exp(-CFG.BALL_FRICTION * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (Math.abs(ball.vx) < CFG.BALL_STOP && Math.abs(ball.vy) < CFG.BALL_STOP && ball.z === 0) {
      ball.vx = 0;
      ball.vy = 0;
    }

    const P = CFG.PITCH;
    // Goal check first: crossing a goal line inside the mouth, under the bar.
    if (ball.x < P.x && this.inMouth(ball) && ball.z < CFG.CROSSBAR_Z) return 'away';
    if (ball.x > P.x + P.w && this.inMouth(ball) && ball.z < CFG.CROSSBAR_Z) return 'home';

    // Arcade touchlines: the ball bounces softly instead of going out, so play
    // never stalls on a throw-in. Same for the goal lines outside the posts.
    const R = CFG.BALL_R;
    if (ball.x < P.x - 4) {
      ball.x = P.x - 4;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > P.x + P.w + 4) {
      ball.x = P.x + P.w + 4;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < P.y + R) {
      ball.y = P.y + R;
      ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y > P.y + P.h - R) {
      ball.y = P.y + P.h - R;
      ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    return null;
  },

  /** Ball speed across the ground (for trails and shot feel). */
  ballSpeed(ball) {
    return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  },

  /** Kick the ball toward a point at a ground speed, optionally with lift. */
  kickToward(ball, tx, ty, speed, lift) {
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    ball.vx = (dx / d) * speed;
    ball.vy = (dy / d) * speed;
    ball.vz = lift || 0;
    ball.owner = null;
  },

  /** A ground pass to a moving receiver: aim at where they will be, not where they are. */
  passTo(ball, receiver) {
    const lead = 0.32;
    const tx = receiver.x + (receiver.vx || 0) * lead;
    const ty = receiver.y + (receiver.vy || 0) * lead;
    const d = dist(ball.x, ball.y, tx, ty);
    const speed = clamp(360 + d * 0.55, 380, CFG.PASS_SPEED + 140);
    this.kickToward(ball, tx, ty, speed, 0);
    ball.passTarget = receiver;
    ball.passTimer = 1.4;
  },

  /** A shot at the opponent's goal. power 0..1: harder = faster and higher. */
  shootAtGoal(ball, team, power) {
    const P = CFG.PITCH;
    const goalX = team === 0 ? P.x + P.w : P.x;
    // Aim at the far corner from the shooter's height on the pitch.
    const farY = ball.y < PITCH_CY ? GOAL_BOTTOM - 14 : GOAL_TOP + 14;
    const nearY = ball.y < PITCH_CY ? GOAL_TOP + 14 : GOAL_BOTTOM - 14;
    const aimY = power > 0.55 ? farY : (farY + nearY) / 2 + (Math.random() - 0.5) * 30;
    const speed = CFG.SHOT_BASE + CFG.SHOT_POWER * power;
    this.kickToward(ball, goalX, aimY, speed, 40 + CFG.SHOT_RISE * power);
    ball.passTarget = null;
  },

  /** Try to give a loose ball to a nearby player. Returns the new owner or null. */
  tryCollect(ball, players) {
    if (ball.owner || ball.z > 24) return null;
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      const radius = ball.passTarget === p ? CFG.RECEIVER_RADIUS : CFG.COLLECT_RADIUS;
      const d = dist(ball.x, ball.y, p.x, p.y);
      if (d < radius && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (best) {
      ball.owner = best;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.z = 0;
    }
    return best;
  },

  /** A defender glued to the carrier for a moment steals the ball loose. */
  tryTackle(ball, players, dt, state) {
    if (!ball.owner) return;
    const carrier = ball.owner;
    for (const p of players) {
      if (p.team === carrier.team) continue;
      if (dist(p.x, p.y, carrier.x, carrier.y) < CFG.TACKLE_RADIUS) {
        state.tackleTimer += dt;
        if (state.tackleTimer >= CFG.TACKLE_TIME) {
          // Pop the ball loose in a random direction.
          const a = Math.random() * Math.PI * 2;
          ball.owner = null;
          ball.vx = Math.cos(a) * 190;
          ball.vy = Math.sin(a) * 190;
          ball.vz = 30;
          state.tackleTimer = 0;
          state.lastTouch = p.team;
        }
        return;
      }
    }
    state.tackleTimer = 0;
  },
};
