// Harbor Cup — the match itself: state machine (menu / play / goal / full time),
// scoring, the clock, stamina, kickoffs, auto-switching and the deterministic
// ?scene= snapshots used for screenshots.

const Game = {
  phase: 'menu', // menu | play | goal | fulltime | paused
  prevPhase: 'play',
  players: [],
  ball: null,
  score: [0, 0],
  clock: 0,
  goalTimer: 0,
  goalScorer: 0,
  shake: 0,
  crowdExcite: 0,
  confetti: [],
  ballTrail: [],
  controlled: null,
  charging: false,
  chargePower: 0,
  tackleTimer: 0,
  lastTouch: 0,
  mouseX: 0,
  mouseY: 0,
  /** When a ?scene= snapshot is active the simulation is frozen so the shot is deterministic. */
  frozen: false,
  scene: null,

  /** Build the two squads and put the ball at the centre spot. */
  init() {
    this.players = [];
    for (let team = 0; team < 2; team++) {
      for (let i = 0; i < 5; i++) {
        const f = CFG.FORMATION[i];
        const fx = team === 0 ? f.fx : 1 - f.fx;
        this.players.push({
          team,
          index: i,
          role: f.role,
          x: CFG.PITCH.x + CFG.PITCH.w * fx,
          y: CFG.PITCH.y + CFG.PITCH.h * f.fy,
          vx: 0,
          vy: 0,
          faceX: team === 0 ? 1 : -1,
          faceY: 0,
          stamina: CFG.STAMINA_MAX,
          moving: false,
          decideTimer: 0,
        });
      }
    }
    this.ball = { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, owner: null, passTarget: null, passTimer: 0 };
    this.controlled = this.players[4]; // home forward
    this.ball.owner = this.controlled;
    this.score = [0, 0];
    this.clock = 0;
    this.confetti = [];
    this.ballTrail = [];
  },

  /** Fresh match from the menu: score and clock reset, home kicks off. */
  startMatch() {
    this.init();
    this.phase = 'play';
    this.frozen = false;
    this.scene = null;
    AudioSys.unlock();
    AudioSys.startCrowdBed();
    AudioSys.whistle(1);
  },

  /** Reset to kickoff positions; `team` (0 home, 1 away) takes the kickoff. */
  kickoff(team) {
    for (const p of this.players) {
      const spot = AI.formationSpot(p, CFG.PITCH);
      p.x = spot.x;
      p.y = spot.y;
      p.faceX = p.team === 0 ? 1 : -1;
      p.faceY = 0;
      p.stamina = Math.max(p.stamina, 55);
      p.decideTimer = 0;
    }
    // The kicker stands on the centre spot with the ball; the opposing
    // forward waits outside the centre circle.
    const dir = team === 0 ? 1 : -1;
    const fw = this.players.find((p) => p.team === team && p.role === 'FW');
    fw.x = PITCH_CX - dir * 24;
    fw.y = PITCH_CY;
    fw.faceX = dir;
    const oppFw = this.players.find((p) => p.team === 1 - team && p.role === 'FW');
    oppFw.x = PITCH_CX + dir * 78;
    oppFw.y = PITCH_CY;
    this.ball.x = PITCH_CX;
    this.ball.y = PITCH_CY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.owner = fw;
    this.ball.passTarget = null;
    this.tackleTimer = 0;
    this.ballTrail = [];
    this.autoSwitch(true);
  },

  /** The controlled player: the carrier when we have the ball, else the outfield
   *  teammate nearest it. Hysteresis keeps the switch from flickering. */
  autoSwitch(force) {
    if (this.ball.owner && this.ball.owner.team === 0) {
      this.controlled = this.ball.owner;
      return;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of this.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (!best) return;
    if (force || !this.controlled) {
      this.controlled = best;
      return;
    }
    const curD = dist(this.controlled.x, this.controlled.y, this.ball.x, this.ball.y);
    if (bestD + 45 < curD) this.controlled = best;
  },

  /** A goal was scored by `team` (0 home, 1 away). */
  onGoal(team) {
    this.score[team] += 1;
    this.goalScorer = team;
    this.phase = 'goal';
    this.goalTimer = CFG.GOAL_CELEBRATION;
    this.shake = 14;
    this.crowdExcite = 1;
    this.charging = false;
    this.spawnConfetti();
    AudioSys.cheer();
    AudioSys.whistle(2);
  },

  spawnConfetti() {
    const colors = ['#ffd60a', '#e8491d', '#1d6fe8', '#7CFC66', '#ff9f1c', '#ffffff'];
    for (let i = 0; i < 170; i++) {
      this.confetti.push({
        x: CFG.PITCH.x + Math.random() * CFG.PITCH.w,
        y: CFG.PITCH.y - 20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 90,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 8,
        color: colors[i % colors.length],
        life: 2.5 + Math.random() * 1.5,
      });
    }
  },

  /** Pass to the best teammate in the direction the controlled player faces. */
  doPass() {
    const carrier = this.controlled;
    if (!this.ball.owner || this.ball.owner !== carrier) return;
    const mates = this.players.filter((p) => p.team === 0);
    const target = AI.bestPassTarget(carrier, mates);
    if (!target) return;
    Physics.passTo(this.ball, target);
    AudioSys.pass();
    this.lastTouch = 0;
  },

  /** Mouse click during play: pass toward the clicked spot. */
  clickPass(x, y) {
    if (!this.ball.owner || this.ball.owner !== this.controlled) return;
    const d = dist(this.ball.x, this.ball.y, x, y);
    const speed = clamp(360 + d * 0.55, 380, CFG.PASS_SPEED + 140);
    Physics.kickToward(this.ball, x, y, speed, 0);
    AudioSys.pass();
    this.lastTouch = 0;
  },

  /** Release a charged shot at the opponent's goal. */
  doShoot(power) {
    if (!this.ball.owner || this.ball.owner !== this.controlled) return;
    Physics.shootAtGoal(this.ball, 0, clamp(power, 0.15, 1));
    AudioSys.kick(true);
    this.lastTouch = 0;
  },

  /** Clicks on menu / full-time buttons, or a pass during play. */
  handleClick(x, y) {
    if (this.phase === 'menu') {
      const b = Render.buttons.start;
      if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        AudioSys.click();
        this.startMatch();
      }
      return;
    }
    if (this.phase === 'fulltime') {
      const b = Render.buttons.again;
      if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        AudioSys.click();
        this.startMatch();
      }
      return;
    }
    if (this.phase === 'play') this.clickPass(x, y);
  },

  /** Edge-triggered keys (Enter, R, P, pass). Called once per frame. */
  handleKeys() {
    if (Input.hit('Enter')) {
      if (this.phase === 'menu' || this.phase === 'fulltime') {
        AudioSys.click();
        this.startMatch();
      }
    }
    if (Input.hit('KeyR')) {
      if (this.phase === 'play' || this.phase === 'fulltime' || this.phase === 'paused') {
        this.startMatch();
      }
    }
    if (Input.hit('KeyP') || Input.hit('Escape')) {
      if (this.phase === 'play') {
        this.prevPhase = 'play';
        this.phase = 'paused';
      } else if (this.phase === 'paused') {
        this.phase = this.prevPhase;
      }
    }
    if (this.phase === 'play') {
      if (Input.hit('KeyJ') || Input.hit('KeyZ') || Input.hit('Space')) this.doPass();
    }
    if (Input.mouseClicked) this.handleClick(Input.mouseX, Input.mouseY);
  },

  /** Drive the controlled player from the keyboard, with sprint + stamina. */
  updateControlled(dt) {
    const p = this.controlled;
    if (!p) return;
    const mv = Input.moveVector();
    const wantSprint = Input.sprintHeld() && (mv.x !== 0 || mv.y !== 0);
    const canSprint = p.stamina > CFG.STAMINA_MIN_SPRINT;
    const sprinting = wantSprint && canSprint;
    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - CFG.STAMINA_DRAIN * dt);
    } else {
      p.stamina = Math.min(CFG.STAMINA_MAX, p.stamina + CFG.STAMINA_REGEN * dt);
    }
    const speed = sprinting ? CFG.PLAYER_SPRINT : CFG.PLAYER_RUN;
    Physics.movePlayer(p, mv.x, mv.y, speed, dt);
    p.vx = mv.x * speed;
    p.vy = mv.y * speed;

    // Shooting: hold K/X to charge, release to shoot.
    const shootHeld = Input.down('KeyK') || Input.down('KeyX');
    if (shootHeld && this.ball.owner === p && !this.charging) {
      this.charging = true;
      this.chargePower = 0;
    }
    if (this.charging) {
      if (shootHeld && this.ball.owner === p) {
        this.chargePower = Math.min(1, this.chargePower + dt / 0.9);
      } else {
        this.doShoot(this.chargePower);
        this.charging = false;
        this.chargePower = 0;
      }
    }
  },

  /** Visual-only updates: confetti, shake, crowd excitement, ball trail. */
  updateVisuals(dt) {
    this.shake = Math.max(0, this.shake - dt * 22);
    // A frozen goal snapshot keeps the crowd jumping and the confetti falling
    // so the celebration still reads in a screenshot taken seconds later.
    if (this.frozen && this.phase === 'goal') {
      this.crowdExcite = 1;
      if (this.confetti.length < 80) this.spawnConfetti();
    } else {
      this.crowdExcite = Math.max(0, this.crowdExcite - dt * 0.22);
    }
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 60 * dt;
      c.rot += c.vr * dt;
      c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < CFG.H + 20);
    // Ball trail: only when the ball is flying fast.
    if (this.ball && Physics.ballSpeed(this.ball) > 320 && this.ball.z < 60) {
      this.ballTrail.push({ x: this.ball.x, y: this.ball.y });
      if (this.ballTrail.length > 10) this.ballTrail.shift();
    } else if (this.ballTrail.length > 0) {
      this.ballTrail.shift();
    }
  },

  /** One simulation step. */
  update(dt) {
    this.mouseX = Input.mouseX;
    this.mouseY = Input.mouseY;
    this.handleKeys();
    this.updateVisuals(dt);
    if (this.frozen) return;
    if (this.phase === 'paused' || this.phase === 'menu' || this.phase === 'fulltime') return;

    if (this.phase === 'goal') {
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        // The team that conceded kicks off.
        this.kickoff(1 - this.goalScorer);
        this.phase = 'play';
      }
      return;
    }

    // Play.
    this.clock += dt;
    if (this.clock >= CFG.MATCH_SECONDS) {
      this.clock = CFG.MATCH_SECONDS;
      this.phase = 'fulltime';
      this.charging = false;
      AudioSys.whistleLong();
      AudioSys.cheer();
      return;
    }

    this.updateControlled(dt);
    for (const p of this.players) {
      if (p === this.controlled) continue;
      AI.updatePlayer(p, this, dt);
    }
    const scored = Physics.updateBall(this.ball, dt);
    if (scored) {
      this.onGoal(scored === 'home' ? 0 : 1);
      return;
    }
    Physics.tryCollect(this.ball, this.players);
    Physics.tryTackle(this.ball, this.players, dt, this);
    this.autoSwitch(false);
  },

  /**
   * Deterministic snapshot for screenshots: builds a real match state through
   * the same kickoff/formation code as normal play, then freezes the sim so
   * the render is stable. kickoff | attack | goal | fulltime.
   */
  applyScene(name) {
    this.scene = name;
    this.frozen = true;
    this.init();
    if (name === 'kickoff') {
      this.phase = 'play';
      this.clock = GameClock.fromMatchMinutes(12, 34);
      this.kickoff(0);
      this.autoSwitch(true);
    } else if (name === 'attack') {
      this.phase = 'play';
      this.score = [1, 0];
      this.clock = GameClock.fromMatchMinutes(67, 12);
      this.kickoff(0);
      // The home winger has just smashed a rising shot at the Azure goal.
      const fw = this.players[4];
      fw.x = 928;
      fw.y = 342;
      fw.faceX = 1;
      fw.faceY = -0.2;
      this.controlled = fw;
      this.ball.owner = null;
      this.ball.x = 972;
      this.ball.y = 330;
      this.ball.z = 16;
      this.ball.vx = 560;
      this.ball.vy = -46;
      this.ball.vz = 130;
      this.ballTrail = [
        { x: 928, y: 342 },
        { x: 938, y: 339 },
        { x: 948, y: 336 },
        { x: 958, y: 333 },
        { x: 968, y: 331 },
      ];
      // Azure keeper dives across; a defender chases back.
      const gk = this.players.find((p) => p.team === 1 && p.role === 'GK');
      gk.x = 1096;
      gk.y = 330;
      const df = this.players.find((p) => p.team === 1 && p.index === 2);
      df.x = 1010;
      df.y = 402;
      const mf = this.players.find((p) => p.team === 0 && p.index === 3);
      mf.x = 830;
      mf.y = 300;
    } else if (name === 'goal') {
      this.phase = 'goal';
      this.score = [1, 0];
      this.clock = GameClock.fromMatchMinutes(34, 5);
      this.goalScorer = 0;
      this.goalTimer = CFG.GOAL_CELEBRATION * 0.62;
      this.shake = 5;
      this.crowdExcite = 1;
      this.kickoff(0);
      // The ball is in the net; the scorer wheels away, the keeper is beaten.
      this.ball.owner = null;
      this.ball.x = CFG.PITCH.x + CFG.PITCH.w + 14;
      this.ball.y = 352;
      this.ball.z = 0;
      const fw = this.players[4];
      fw.x = 1000;
      fw.y = 300;
      const gk = this.players.find((p) => p.team === 1 && p.role === 'GK');
      gk.x = 1108;
      gk.y = 408;
      this.spawnConfetti();
      // Age the confetti a little so it is mid-fall in the shot.
      for (const c of this.confetti) c.y += 60 + Math.random() * 120;
    } else if (name === 'fulltime') {
      this.phase = 'fulltime';
      this.score = [2, 1];
      this.clock = CFG.MATCH_SECONDS;
      this.kickoff(0);
    }
  },
};
