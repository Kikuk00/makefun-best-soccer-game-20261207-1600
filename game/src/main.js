// Harbor Cup — bootstrap: canvas setup, the game loop, and the ?scene=
// snapshots (kickoff | attack | goal | fulltime) used for screenshots.

(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  Game.init();
  Input.init(canvas, () => {
    AudioSys.unlock();
    AudioSys.startCrowdBed();
  });

  // Screenshot scenes: ?scene=kickoff|attack|goal|fulltime builds a real match
  // state through the same code as normal play, then freezes the simulation
  // so the render is a stable, deterministic snapshot.
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('scene');
  if (scene === 'kickoff' || scene === 'attack' || scene === 'goal' || scene === 'fulltime') {
    Game.applyScene(scene);
  }

  let last = performance.now();
  const startTime = last;

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05; // clamp tab-switch jumps
    const time = (now - startTime) / 1000;
    Game.update(dt);
    Render.draw(ctx, Game, time);
    Input.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
