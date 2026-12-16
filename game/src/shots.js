// The four screenshot scenes behind ?shot=cover|tools|atlas|finale. Each one plays the real rules
// forward (clicks judged by the engine, the clock ticked, tools used) so the frame is what the game
// really looks like at that moment, and the same seed always gives the same frame.

/** Click the first `count` hidden records of a scene, alternating sides like a player would. */
function findSome(run, count, side = 0) {
  const sc = run.state.scene;
  let done = 0;
  for (const record of sc.records) {
    if (done >= count) break;
    if (record.found) continue;
    run.click(side % 2 === 0 ? 0 : 1, record.x, record.y);
    done += 1;
    side += 1;
  }
}

export function stageShot(name, run) {
  const s = run.state;
  s.screen = 'play';
  run.startRun();
  if (name === 'cover') {
    // set 1, dawn camp: 14 of 29 found, a wrong click just landed, the fork card is up
    run.chooseRoute(0);
    findSome(run, 14);
    const sc = s.scene;
    const hidden = sc.records.find((record) => !record.found);
    if (hidden) run.click(0, hidden.x + hidden.radius + 6, hidden.y);
    s.overlay = null;
    s.pop = null;
    s.message = 'Dune Pass signed. The rival scout is out there too.';
    return;
  }
  if (name === 'tools') {
    // set 6, night lantern wells: a hint is out, the rival is ahead
    run.chooseRoute(1);
    run.goTo(5, 0);
    findSome(run, 9);
    run.useTool('hint');
    s.rivalFound = s.found + 3;
    s.rivalAhead = true;
    s.timeLeft = 61;
    return;
  }
  if (name === 'atlas') {
    run.chooseRoute(1);
    findSome(run, 5);
    s.screen = 'atlas';
    return;
  }
  // finale: every difference of the set's first scene found, the bank-or-accuse card with its numbers
  run.chooseRoute(0);
  findSome(run, s.scene.records.length);
  s.overlay = 'finale';
  s.stamp = null;
  // the validator's own last line, read from its report (fetched by main.js before staging)
  const report = globalThis.__validatorReport;
  if (report) s.stamp = `VALIDATED: ${report.measured} difference records, ${report.pixelProven} pixel-proven, ${report.failures} failures · ${report.sets} sets / ${report.scenes} scenes / ${report.differences} differences`;
  s.message = 'Set cleared: bank or accuse.';
}
