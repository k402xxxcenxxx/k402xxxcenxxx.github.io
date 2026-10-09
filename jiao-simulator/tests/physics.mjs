import assert from 'node:assert/strict';
import { createSimulation, createBlockData } from '../physics.js';
import * as CANNON from '../vendor/cannon-es.js';

const mesh = createBlockData();
assert(mesh.vertices.every(vertex => vertex.every(Number.isFinite)));
assert(mesh.faces.every(face => face.length === 3), 'Render geometry is explicitly triangulated');
assert(mesh.flatFaces.length > 2, 'Concave cap uses strips instead of an invalid triangle fan');
const flatFaces = new Set(mesh.flatFaces);
const edges = new Map();
let volume = 0;
mesh.faces.forEach((face, index) => {
  const [a, b, c] = face.map(vertex => new CANNON.Vec3(...mesh.vertices[vertex]));
  const normal = b.vsub(a).cross(c.vsub(a));
  assert(normal.lengthSquared() > 1e-12, 'No degenerate triangles, including at the tips');
  if (flatFaces.has(index)) {
    assert(face.every(vertex => mesh.vertices[vertex][1] === 0));
    assert(normal.y > 0, 'Every cap triangle points up');
  } else assert(normal.y < 0, 'Every domed-back triangle faces down/outward');
  volume += a.dot(b.cross(c)) / 6;
  for (let j = 0; j < 3; j++) {
    const start = face[j], end = face[(j + 1) % 3];
    const key = [Math.min(start, end), Math.max(start, end)].join(',');
    const edge = edges.get(key) || { count: 0, direction: 0 };
    edge.count++;
    edge.direction += start < end ? 1 : -1;
    edges.set(key, edge);
  }
});
assert(volume > 0, 'The closed mesh has outward winding');
assert([...edges.values()].every(edge => edge.count === 2 && edge.direction === 0), 'Closed manifold without seams or duplicate tip vertices');
assert(Math.abs(Math.min(...mesh.vertices.map(vertex => vertex[1])) + 0.42) < 1e-8);
const tips = mesh.vertices.filter(vertex => Math.abs(vertex[0]) > 1.449999);
assert.equal(tips.length, 2, 'The crescent has two single pointed tips');
assert(tips.every(vertex => vertex[1] === 0));
const middleCap = mesh.vertices.filter(vertex => Math.abs(vertex[0]) < 1e-8 && vertex[1] === 0);
assert.equal(middleCap.length, 2);
assert(Math.min(...middleCap.map(vertex => vertex[2])) > tips[0][2] + 0.27, 'Inner arc curves into the body to make a crescent');

let impacts = 0;
const sim = createSimulation({ onImpact: () => impacts++ });
assert.deepEqual(sim.step(0).faces, [true, false]);
for (const body of sim.bodies) {
  assert.equal(body.shapes.length, 8, 'A crescent uses eight convex collider pieces');
  let lowest = Infinity;
  body.shapes.forEach((shape, index) => {
    shape.faces.forEach((face, faceIndex) => {
      const normal = shape.faceNormals[faceIndex];
      const distance = normal.dot(shape.vertices[face[0]]);
      assert(shape.vertices.every(vertex => normal.dot(vertex) <= distance + 1e-7), 'Every collider piece is convex');
    });
    for (const vertex of shape.vertices) {
      const local = vertex.vadd(body.shapeOffsets[index]);
      const world = body.quaternion.vmult(local).vadd(body.position);
      lowest = Math.min(lowest, world.y);
    }
  });
  assert(lowest >= 0 && lowest < 0.01, 'Initial blocks sit on the floor without penetration');
}
const cavityPoint = new CANNON.Vec3(0, -0.03 - mesh.centerOfMass[1], tips[0][2] + 0.2);
assert(!sim.bodies[0].shapes.some((shape, index) => {
  const local = cavityPoint.vsub(sim.bodies[0].shapeOffsets[index]);
  return shape.faces.every((face, faceIndex) => shape.faceNormals[faceIndex].dot(local.vsub(shape.vertices[face[0]])) <= 1e-7);
}), 'Compound colliders leave the crescent cavity open');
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
