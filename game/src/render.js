// Harbor Cup — everything drawn: the pitch and its markings, the goals and
// nets, the crowd stands, the players and ball, the scoreboard HUD, and the
// menu / goal / full-time screens. All art is drawn code; no image files.

const Render = {
  buttons: { start: null, again: null },
  crowd: null, // built once, deterministically, from a seeded RNG

  font(size, weight) {
    return `${weight || 'bold'} ${size}px Arial, Helvetica, sans-serif`;
  },

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  /** Build the crowd dots once: stands on all four sides of the pitch. */
  buildCrowd() {
    if (this.crowd) return this.crowd;
    const rng = mulberry32(20261207);
    const dots = [];
    const band = (x0, x1, y0, y1, n) => {
      for (let i = 0; i < n; i++) {
        dots.push({
          x: x0 + rng() * (x1 - x0),
          y: y0 + rng() * (y1 - y0),
          color: CFG.CROWD_COLORS[Math.floor(rng() * CFG.CROWD_COLORS.length)],
          phase: rng() * Math.PI * 2,
          r: 2.2 + rng() * 1.8,
        });
      }
    };
    band(8, 1272, 64, CFG.PITCH.y - 6, 560); // top stand, full width
    band(8, 1272, CFG.PITCH.y + CFG.PITCH.h + 6, 700, 560); // bottom stand, full width
    band(8, 142, CFG.PITCH.y + 6, CFG.PITCH.y + CFG.PITCH.h - 6, 150); // left stand
    band(1138, 1272, CFG.PITCH.y + 6, CFG.PITCH.y + CFG.PITCH.h - 6, 150); // right stand
    this.crowd = dots;
    return dots;
  },

  /** Whole frame. `time` is seconds since load (drives crowd bounce + pulses). */
  draw(ctx, game, time) {
    ctx.save();
    // Screen shake on goals.
    if (game.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    }
    this.drawSurround(ctx, game, time);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawBallTrail(ctx, game);
    this.drawPlayers(ctx, game, time);
    this.drawBall(ctx, game, time);
    this.drawConfetti(ctx, game);
    ctx.restore();
    this.drawHUD(ctx, game);
    this.drawHelpLine(ctx);
    if (game.phase === 'menu') this.drawMenu(ctx, game, time);
    if (game.phase === 'goal') this.drawGoalBanner(ctx, game, time);
    if (game.phase === 'fulltime') this.drawFullTime(ctx, game, time);
    if (game.phase === 'paused') this.drawPaused(ctx);
  },

  drawSurround(ctx, game, time) {
    // Dark green arena floor.
    ctx.fillStyle = '#0e3d20';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    // Stands: slightly lighter bands hugging the pitch.
    ctx.fillStyle = '#175c31';
    ctx.fillRect(0, 60, CFG.W, CFG.PITCH.y - 60 + 6);
    ctx.fillRect(0, CFG.PITCH.y + CFG.PITCH.h - 6, CFG.W, CFG.H - (CFG.PITCH.y + CFG.PITCH.h) + 6);
    ctx.fillRect(0, CFG.PITCH.y, CFG.PITCH.x - 6, CFG.PITCH.h);
    ctx.fillRect(CFG.PITCH.x + CFG.PITCH.w + 6, CFG.PITCH.y, CFG.W - (CFG.PITCH.x + CFG.PITCH.w), CFG.PITCH.h);
    // The crowd: coloured dots that jump when a goal goes in.
    const excite = game.crowdExcite || 0;
    for (const d of this.buildCrowd()) {
      const jump = excite > 0.02 ? Math.abs(Math.sin(time * 9 + d.phase)) * excite * 9 : 0;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawPitch(ctx) {
    const P = CFG.PITCH;
    // Mow stripes.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2fa04a' : '#2a9443';
      ctx.fillRect(P.x + (P.w / 10) * i, P.y, P.w / 10, P.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(P.x, P.y, P.w, P.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, P.y);
    ctx.lineTo(PITCH_CX, P.y + P.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal boxes, spots and corner arcs on both ends.
    for (const s of [1, -1]) {
      const bx = s === 1 ? P.x : P.x + P.w;
      const dir = s === 1 ? 1 : -1;
      ctx.strokeRect(Math.min(bx, bx + dir * 132), PITCH_CY - 150, 132, 300);
      ctx.strokeRect(Math.min(bx, bx + dir * 56), PITCH_CY - 92, 56, 184);
      ctx.beginPath();
      ctx.arc(bx + dir * 92, PITCH_CY, 4, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      const cx = s === 1 ? P.x : P.x + P.w;
      ctx.beginPath();
      ctx.arc(cx, P.y, 18, s === 1 ? 0 : Math.PI / 2, s === 1 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, P.y + P.h, 18, s === 1 ? -Math.PI / 2 : Math.PI, s === 1 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
  },

  drawGoals(ctx) {
    const P = CFG.PITCH;
    for (const s of [1, -1]) {
      const gx0 = s === 1 ? P.x - CFG.GOAL_DEPTH : P.x + P.w;
      const gx1 = s === 1 ? P.x : P.x + P.w + CFG.GOAL_DEPTH;
      // Net: light mesh.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(gx0, GOAL_TOP, CFG.GOAL_DEPTH, GOAL_BOTTOM - GOAL_TOP);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let x = gx0; x <= gx1; x += 7) {
        ctx.beginPath();
        ctx.moveTo(x, GOAL_TOP);
        ctx.lineTo(x, GOAL_BOTTOM);
        ctx.stroke();
      }
      for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 7) {
        ctx.beginPath();
        ctx.moveTo(gx0, y);
        ctx.lineTo(gx1, y);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      const px = s === 1 ? P.x : P.x + P.w;
      ctx.beginPath();
      ctx.moveTo(px, GOAL_TOP);
      ctx.lineTo(px, GOAL_BOTTOM);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, GOAL_TOP, 4, 0, Math.PI * 2);
      ctx.arc(px, GOAL_BOTTOM, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawBallTrail(ctx, game) {
    const trail = game.ballTrail;
    if (!trail || trail.length < 2) return;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const a = (i / trail.length) * 0.35;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3 + i * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawPlayers(ctx, game, time) {
    for (const p of game.players) {
      const team = CFG.TEAMS[p.team];
      const kit = p.role === 'GK' ? team.gkKit : team.kit;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 13, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring.
      if (game.controlled === p && (game.phase === 'play' || game.phase === 'goal')) {
        const pulse = 19 + Math.sin(time * 6) * 1.6;
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd60a';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 27);
        ctx.lineTo(p.x - 6, p.y - 36);
        ctx.lineTo(p.x + 6, p.y - 36);
        ctx.closePath();
        ctx.fill();
      }
      // Body.
      ctx.fillStyle = kit;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.faceX * 15, p.y + p.faceY * 15);
      ctx.stroke();
      // Shirt number.
      ctx.fillStyle = '#ffffff';
      ctx.font = this.font(12, 'bold');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(team.numbers[p.index]), p.x, p.y + 0.5);
      // Stamina bar under the controlled player; power bar while charging a shot.
      if (game.controlled === p && (game.phase === 'play' || game.phase === 'goal')) {
        const bw = 40;
        const bx = p.x - bw / 2;
        const by = p.y + 21;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        this.roundRect(ctx, bx - 1, by - 1, bw + 2, 7, 3);
        ctx.fill();
        const frac = clamp(p.stamina / CFG.STAMINA_MAX, 0, 1);
        ctx.fillStyle = frac > 0.5 ? '#7CFC66' : frac > 0.25 ? '#ffd60a' : '#ff5a3c';
        ctx.fillRect(bx, by, bw * frac, 5);
        if (game.charging) {
          const pw = 46;
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          this.roundRect(ctx, p.x - pw / 2 - 1, by + 9, pw + 2, 8, 3);
          ctx.fill();
          ctx.fillStyle = game.chargePower > 0.75 ? '#ff5a3c' : '#ffd60a';
          ctx.fillRect(p.x - pw / 2, by + 10, pw * game.chargePower, 6);
          ctx.fillStyle = '#ffffff';
          ctx.font = this.font(10, 'bold');
          ctx.fillText('POWER', p.x, by + 26);
        }
      }
    }
  },

  drawBall(ctx, game) {
    const b = game.ball;
    // Shadow stays on the ground; the ball lifts away from it as it rises.
    const shadowScale = clamp(1 - b.z / 220, 0.45, 1);
    ctx.fillStyle = `rgba(0,0,0,${(0.32 * shadowScale).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 6, 10 * shadowScale + 2, 4 * shadowScale + 1, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - b.z;
    const r = CFG.BALL_R + b.z * 0.045;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon patches so the ball reads at speed.
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(b.x, by, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * r * 0.68, by + Math.sin(a) * r * 0.68, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  drawConfetti(ctx, game) {
    for (const c of game.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
  },

  /** Scoreboard: team names, score, clock — always visible during play. */
  drawHUD(ctx, game) {
    const W = 620;
    const x = (CFG.W - W) / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(8,20,12,0.82)';
    this.roundRect(ctx, x, y, W, 46, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Home side.
    ctx.fillStyle = CFG.TEAMS[0].kit;
    this.roundRect(ctx, x + 10, y + 8, 118, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(15, 'bold');
    ctx.fillText('EMBER FOXES', x + 69, y + 24);
    // Away side.
    ctx.fillStyle = CFG.TEAMS[1].kit;
    this.roundRect(ctx, x + W - 128, y + 8, 118, 30, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('AZURE TIDE', x + W - 69, y + 24);
    // Score.
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(26, 'bold');
    ctx.fillText(`${game.score[0]}  :  ${game.score[1]}`, x + W / 2, y + 20);
    // Clock + half.
    ctx.font = this.font(13, 'bold');
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(`${GameClock.format(game.clock)}  ·  ${GameClock.halfLabel(game.clock)}`, x + W / 2, y + 40);
    // Small title at the left of the bar.
    ctx.textAlign = 'left';
    ctx.font = this.font(12, 'bold');
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('HARBOR CUP', 14, y + 24);
    // Phase tag at the right.
    ctx.textAlign = 'right';
    ctx.fillText(game.phase === 'play' ? 'LIVE' : game.phase.toUpperCase(), CFG.W - 14, y + 24);
  },

  drawHelpLine(ctx) {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = this.font(12, 'normal');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'WASD / arrows move  ·  J pass  ·  K shoot (hold to charge)  ·  L sprint  ·  Click to pass there  ·  P pause  ·  Ball bounces off the touchlines — play never stops',
      CFG.W / 2,
      CFG.H - 8,
    );
  },

  drawMenu(ctx, game, time) {
    ctx.fillStyle = 'rgba(4,18,10,0.72)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    const pw = 660;
    const ph = 520;
    const px = (CFG.W - pw) / 2;
    const py = (CFG.H - ph) / 2;
    ctx.fillStyle = '#0f2a18';
    this.roundRect(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd60a';
    ctx.font = this.font(54, 'bold');
    ctx.fillText('HARBOR CUP', CFG.W / 2, py + 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(22, 'bold');
    ctx.fillText('Ember Foxes  vs  Azure Tide', CFG.W / 2, py + 104);
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(15, 'normal');
    ctx.fillText('5-a-side arcade soccer  ·  2-minute match  ·  90 match minutes on the clock', CFG.W / 2, py + 134);
    // Controls.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(16, 'normal');
    const lines = [
      ['Move', 'WASD or arrow keys — you auto-switch to the teammate nearest the ball'],
      ['Pass', 'J / Z / Space, or click anywhere to pass toward that spot'],
      ['Shoot', 'K / X — hold to charge the power bar, release to shoot'],
      ['Sprint', 'L / C / Shift — drains stamina, it regens when you ease off'],
      ['Tackle', 'Run into the ball carrier and stay close to win it back'],
      ['Pause', 'P or Esc'],
    ];
    let ly = py + 172;
    for (const [key, desc] of lines) {
      ctx.fillStyle = '#ffd60a';
      ctx.font = this.font(16, 'bold');
      ctx.fillText(key, px + 56, ly);
      ctx.fillStyle = '#e8f5ec';
      ctx.font = this.font(15, 'normal');
      ctx.fillText(desc, px + 150, ly);
      ly += 30;
    }
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(13, 'normal');
    ctx.textAlign = 'center';
    ctx.fillText('Arcade touchlines: the ball bounces softly off the lines, so play never stalls.', CFG.W / 2, py + 372);
    // Start button.
    const bw = 260;
    const bh = 58;
    const bx = (CFG.W - bw) / 2;
    const by = py + 396;
    const hover = game.mouseX >= bx && game.mouseX <= bx + bw && game.mouseY >= by && game.mouseY <= by + bh;
    ctx.fillStyle = hover ? '#ff7a1a' : '#e8491d';
    this.roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(24, 'bold');
    ctx.fillText('▶  KICK OFF', CFG.W / 2, by + 30);
    this.buttons.start = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(13, 'normal');
    ctx.fillText('or press Enter', CFG.W / 2, by + 78);
  },

  drawGoalBanner(ctx, game, time) {
    const t = clamp(1 - game.goalTimer / CFG.GOAL_CELEBRATION, 0, 1);
    const pop = t < 0.18 ? 0.6 + (t / 0.18) * 0.4 : 1;
    const scorer = CFG.TEAMS[game.goalScorer];
    ctx.save();
    ctx.translate(CFG.W / 2, 250);
    ctx.scale(pop, pop);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = this.font(84, 'bold');
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = scorer.kit;
    ctx.fillText('GOAL!', 0, 0);
    ctx.font = this.font(26, 'bold');
    ctx.lineWidth = 6;
    ctx.strokeText(scorer.name, 0, 62);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(scorer.name, 0, 62);
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(20, 'bold');
    ctx.textAlign = 'center';
    ctx.fillText(`${game.score[0]}  —  ${game.score[1]}`, CFG.W / 2, 348);
  },

  drawFullTime(ctx, game, time) {
    ctx.fillStyle = 'rgba(4,18,10,0.78)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    const pw = 620;
    const ph = 420;
    const px = (CFG.W - pw) / 2;
    const py = (CFG.H - ph) / 2;
    ctx.fillStyle = '#0f2a18';
    this.roundRect(ctx, px, py, pw, ph, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd60a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd60a';
    ctx.font = this.font(52, 'bold');
    ctx.fillText('FULL TIME', CFG.W / 2, py + 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(64, 'bold');
    ctx.fillText(`${game.score[0]}  —  ${game.score[1]}`, CFG.W / 2, py + 150);
    ctx.font = this.font(20, 'bold');
    ctx.fillStyle = '#e8f5ec';
    ctx.fillText('Ember Foxes  vs  Azure Tide', CFG.W / 2, py + 206);
    const winner =
      game.score[0] > game.score[1]
        ? 'Ember Foxes take the Harbor Cup!'
        : game.score[1] > game.score[0]
          ? 'Azure Tide take the Harbor Cup!'
          : 'Dead level — a Harbor Cup classic ends all square!';
    ctx.fillStyle = '#ffd60a';
    ctx.font = this.font(22, 'bold');
    ctx.fillText(winner, CFG.W / 2, py + 248);
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(14, 'normal');
    ctx.fillText('90 minutes played  ·  Thanks for playing Harbor Cup', CFG.W / 2, py + 282);
    const bw = 260;
    const bh = 58;
    const bx = (CFG.W - bw) / 2;
    const by = py + 312;
    const hover = game.mouseX >= bx && game.mouseX <= bx + bw && game.mouseY >= by && game.mouseY <= by + bh;
    ctx.fillStyle = hover ? '#ff7a1a' : '#e8491d';
    this.roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(22, 'bold');
    ctx.fillText('↻  PLAY AGAIN', CFG.W / 2, by + 30);
    this.buttons.again = { x: bx, y: by, w: bw, h: bh };
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(13, 'normal');
    ctx.fillText('or press R', CFG.W / 2, by + 78);
  },

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(4,18,10,0.6)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = this.font(48, 'bold');
    ctx.fillText('PAUSED', CFG.W / 2, CFG.H / 2 - 10);
    ctx.fillStyle = '#9fd8ae';
    ctx.font = this.font(18, 'normal');
    ctx.fillText('Press P or Esc to resume', CFG.W / 2, CFG.H / 2 + 34);
  },
};

/** Match clock helpers: real seconds -> 90-minute display. */
const GameClock = {
  /** Real elapsed seconds (0..MATCH_SECONDS) as "MM:SS" of 90 match minutes. */
  format(clockSeconds) {
    // Round to whole match seconds: 12:34 must read 12:34, not 12:33.
    const total = Math.round((clamp(clockSeconds, 0, CFG.MATCH_SECONDS) / CFG.MATCH_SECONDS) * 5400);
    const mm = Math.floor(total / 60);
    const ss = total % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  },

  halfLabel(clockSeconds) {
    return clockSeconds < CFG.MATCH_SECONDS / 2 ? '1ST HALF' : '2ND HALF';
  },

  /** Real seconds for a given match-minute display, e.g. setClock(12, 34). */
  fromMatchMinutes(mm, ss) {
    return ((mm + ss / 60) / 90) * CFG.MATCH_SECONDS;
  },
};
