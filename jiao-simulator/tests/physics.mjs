import assert from 'node:assert/strict';
import { createSimulation, createBlockData } from '../physics.js';

const mesh = createBlockData();
assert.equal(mesh.faces[0].length, 33);
assert(mesh.vertices.every(vertex => vertex.every(Number.isFinite)));
let impacts = 0;
const sim = createSimulation({ onImpact: () => impacts++ });
assert.deepEqual(sim.step(0).faces, [true, false]);
const counts = { sheng: 0, xiao: 0, yin: 0, edge: 0 };
let totalTime = 0;
for (let trial = 0; trial < 80; trial++) {
  sim.toss(trial % 3 / 2);
  let state;
  let frames = 0;
  do {
    state = sim.step(1 / 60);
    frames++;
    assert(frames < 750, 'Every toss should finish within 12.5 seconds');
    for (const body of sim.bodies) {
      assert([body.position.x, body.position.y, body.position.z].every(Number.isFinite));
      assert(body.position.y > -0.1, 'Block must remain above the floor');
      assert(Math.abs(body.position.x) < 4.9 && Math.abs(body.position.z) < 3.3, 'Block must remain in tray');
    }
  } while (!state.settled);
  counts[state.result]++;
  totalTime += frames / 60;
  if (state.result !== 'edge') {
    assert(!state.faces.includes(null));
    const flats = state.faces.filter(Boolean).length;
    assert.equal(state.result, flats === 1 ? 'sheng' : flats === 2 ? 'xiao' : 'yin');
  }
}
assert(impacts > 80, 'Tosses should produce physical impacts');
sim.toss(1);
let slowState;
for(let frame=0;frame<65;frame++){
  slowState=sim.step(.2);
  if(slowState.settled)break;
}
assert(slowState.settled, 'Low frame rates must still finish a throw');
sim.reset();
assert.equal(sim.step(1 / 60).result, null);
assert.deepEqual(sim.step(0).faces, [true, false]);
console.log(JSON.stringify({ trials: 80, counts, averageSeconds: totalTime / 80, impacts }, null, 2));
