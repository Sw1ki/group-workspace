const test = require('node:test');
const assert = require('node:assert/strict');
const {MarbleRace, seededRandom, validateChoices, FINISH_Y} = require('../src/physics.js');
function simulate(choices, seed) {
  const race = new MarbleRace(); race.start(choices, seed);
  for (let tick = 0; tick < 3601 && race.mode === 'running'; tick++) {
    race.step(1 / 120);
    for (const b of race.balls) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'finite positions');
      assert.ok(b.x >= 55 && b.x <= 845, 'balls stay inside side walls');
    }
  }
  assert.equal(race.mode, 'finished', `seed ${seed} must reach the finish line`);
  assert.ok(choices.includes(race.winner.label)); assert.ok(race.time > 0 && race.time <= 30);
  return race;
}
test('rejects empty, duplicate, oversized, non-string and unsupported choice sets', () => {
  for (const choices of [[], ['one'], Array(13).fill('a'), ['a',' a '], ['a',' '], ['a',null], ['a','x'.repeat(25)]]) assert.notEqual(validateChoices(choices), '');
  assert.equal(validateChoices(['吃火锅', '看电影']), '');
  assert.equal(validateChoices(['😀'.repeat(24), 'other']), '');
});
test('seeded random is reproducible and stays in [0, 1)', () => {
  const a = seededRandom(0), b = seededRandom(0);
  for (let i = 0; i < 100; i++) { const n = a(); assert.equal(n, b()); assert.ok(n >= 0 && n < 1); }
});
test('each supported choice count finishes across varied starts', () => {
  for (let count = 2; count <= 12; count++) {
    const choices = Array.from({length:count}, (_, i) => `choice ${i}`);
    for (const seed of [0, 1, 7, 42, 2026, 0xffffffff]) simulate(choices, seed);
  }
});
test('same seed and inputs give identical physical results', () => {
  const choices = ['火锅','烧烤','日料','汉堡','面条','披萨'];
  const a = simulate(choices, 12345), b = simulate(choices, 12345);
  assert.equal(a.winner.id, b.winner.id); assert.equal(a.time, b.time); assert.deepEqual(a.balls, b.balls);
});
test('an earlier finish beats array order even inside the same simulation tick', () => {
  const race = new MarbleRace(); race.start(['late','early'], 1); race.pegs = [];
  Object.assign(race.balls[0], {x:200,y:FINISH_Y - 2,vy:400});
  Object.assign(race.balls[1], {x:700,y:FINISH_Y - .5,vy:400});
  race.step(1 / 120); assert.equal(race.winner.label, 'early');
});
test('peg collision changes velocity and separates the marble', () => {
  const race = new MarbleRace(); race.start(['a','b'], 2); race.pegs = [{x:200,y:200,r:4.5,hit:-10}];
  Object.assign(race.balls[0], {x:194,y:184,vy:160,vx:0});
  race.balls[1].x = 700; race.step(1 / 120);
  assert.ok(race.balls[0].vx < 0); assert.ok(race.balls[0].vy < 160);
  assert.ok(Math.hypot(race.balls[0].x - 200,race.balls[0].y - 200) >= 16.5);
});
test('preview resets a race and does not run the simulation', () => {
  const race = simulate(['one','two'], 5); race.preview(['new','choices']);
  race.step(1 / 120); assert.equal(race.mode,'idle'); assert.equal(race.winner,null); assert.equal(race.time,0);
});
