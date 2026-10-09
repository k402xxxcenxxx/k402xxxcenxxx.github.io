import * as CANNON from './vendor/cannon-es.js';

const HALF_LENGTH = 1.45;
const DEPTH = 0.42;

// The same cross-section defines the visible crescent and its convex pieces.
// Integrate its uniform-volume center so rocking uses a physical pivot.
const center = (() => {
  let volume = 0, yMoment = 0, zMoment = 0;
  for (let i = 0; i < 512; i++) {
    const u = -1 + (i + 0.5) / 256;
    const root = Math.sqrt(1 - u * u);
    const inner = 0.28 * (1 - u * u);
    const outer = 1.12 * root;
    const height = DEPTH * root;
    const width = outer - inner;
    const area = 2 / Math.PI * height * width;
    volume += area;
    yMoment -= height * height * width / 4;
    zMoment += area * (inner + outer) / 2;
  }
  return { y: yMoment / volume, z: zMoment / volume };
})();

function surfacePoint(u, v) {
  const root = Math.sqrt(Math.max(0, 1 - u * u));
  const inner = 0.28 * (1 - u * u);
  const outer = 1.12 * root;
  return [
    HALF_LENGTH * u,
    v === 0 || v === 1 ? 0 : -DEPTH * root * Math.sin(Math.PI * v),
    inner + (outer - inner) * v - center.z,
  ];
}

// A closed crescent with a genuinely concave inner arc and two pointed tips.
// All faces are triangles. flatFaces lists EVERY flat-cap triangle; its
// outward normal is +Y. Translate render geometry by -centerOfMass before
// copying the body's position and quaternion.
export function createBlockData(segments = 32) {
  const count = Math.max(8, Math.round(segments / 2) * 2);
  const crossSteps = Math.max(8, Math.round(count / 4) * 2);
  const vertices = [surfacePoint(-1, 0)];
  const faces = [];
  const flatFaces = [];
  const rings = [[0]];
  for (let i = 1; i < count; i++) {
    const u = -Math.cos(i / count * Math.PI);
    const ring = [];
    for (let j = 0; j <= crossSteps; j++) {
      ring.push(vertices.push(surfacePoint(u, j / crossSteps)) - 1);
    }
    rings.push(ring);
  }
  rings.push([vertices.push(surfacePoint(1, 0)) - 1]);
  const cap = triangle => { flatFaces.push(faces.length); faces.push(triangle); };
  for (let i = 0; i < count; i++) {
    const left = rings[i];
    const right = rings[i + 1];
    if (left.length === 1) {
      cap([left[0], right[crossSteps], right[0]]);
      for (let j = 0; j < crossSteps; j++) faces.push([left[0], right[j], right[j + 1]]);
    } else if (right.length === 1) {
      cap([left[0], left[crossSteps], right[0]]);
      for (let j = 0; j < crossSteps; j++) faces.push([left[j], right[0], left[j + 1]]);
    } else {
      cap([left[0], left[crossSteps], right[crossSteps]]);
      cap([left[0], right[crossSteps], right[0]]);
      for (let j = 0; j < crossSteps; j++) {
        faces.push([left[j], right[j], right[j + 1]], [left[j], right[j + 1], left[j + 1]]);
      }
    }
  }
  return { vertices, faces, flatFaces, centerOfMass: [0, center.y, 0] };
}

// Only a small slice is convex, never the complete crescent. With at most 14
// points per slice, enumerating supporting planes is small and avoids another
// geometry dependency. Coplanar triples become one outward polygon face.
function convexSlice(points) {
  const offset = points.reduce((sum, point) => sum.vadd(new CANNON.Vec3(...point)), new CANNON.Vec3());
  offset.scale(1 / points.length, offset);
  const vertices = points.map(point => new CANNON.Vec3(...point).vsub(offset));
  const faces = [];
  const planes = new Set();
  for (let a = 0; a < vertices.length - 2; a++) {
    for (let b = a + 1; b < vertices.length - 1; b++) {
      for (let c = b + 1; c < vertices.length; c++) {
        const normal = vertices[b].vsub(vertices[a]).cross(vertices[c].vsub(vertices[a]));
        if (normal.lengthSquared() < 1e-14) continue;
        normal.normalize();
        const distance = normal.dot(vertices[a]);
        const sides = vertices.map(vertex => normal.dot(vertex) - distance);
        if (Math.min(...sides) < -1e-7 && Math.max(...sides) > 1e-7) continue;
        if (Math.max(...sides) > 1e-7) normal.negate(normal);
        const face = vertices.map((_, index) => index).filter(index => Math.abs(sides[index]) < 1e-7);
        const key = face.join(',');
        if (planes.has(key)) continue;
        planes.add(key);
        const midpoint = face.reduce((sum, index) => sum.vadd(vertices[index]), new CANNON.Vec3());
        midpoint.scale(1 / face.length, midpoint);
        const axis = vertices[face[0]].vsub(midpoint);
        axis.normalize();
        const perpendicular = normal.cross(axis);
        face.sort((i, j) => {
          const vi = vertices[i].vsub(midpoint), vj = vertices[j].vsub(midpoint);
          return Math.atan2(vi.dot(perpendicular), vi.dot(axis)) - Math.atan2(vj.dot(perpendicular), vj.dot(axis));
        });
        faces.push(face);
      }
    }
  }
  offset.y -= center.y;
  return { shape: new CANNON.ConvexPolyhedron({ vertices, faces }), offset };
}

function createColliderPieces() {
  // ponytail: Eight convex slices approximate the curved inner edge without
  // filling its concavity; use more slices only if close-up collisions need it.
  const pieces = [];
  for (let i = 0; i < 8; i++) {
    const points = [];
    for (const endpoint of [i, i + 1]) {
      const u = -Math.cos(endpoint / 8 * Math.PI);
      if (endpoint === 0 || endpoint === 8) points.push(surfacePoint(u, 0));
      else for (let j = 0; j <= 6; j++) points.push(surfacePoint(u, j / 6));
    }
    pieces.push(convexSlice(points));
  }
  return pieces;
}

export function createSimulation({ onImpact = () => {} } = {}) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0), allowSleep: true });
  world.solver.iterations = 16;
  world.solver.tolerance = 0.0001;
  const wood = new CANNON.Material('wood');
  const stone = new CANNON.Material('stone');
  world.addContactMaterial(new CANNON.ContactMaterial(wood, stone, { friction: 0.48, restitution: 0.3 }));
  world.addContactMaterial(new CANNON.ContactMaterial(wood, wood, { friction: 0.4, restitution: 0.22 }));

  // Plane normals point into the tray. The bounds also catch energetic throws.
  for (const [position, normal] of [
    [[0, 0, 0], [0, 1, 0]],
    [[-4.8, 0, 0], [1, 0, 0]], [[4.8, 0, 0], [-1, 0, 0]],
    [[0, 0, -3.2], [0, 0, 1]], [[0, 0, 3.2], [0, 0, -1]],
  ]) {
    const wall = new CANNON.Body({ mass: 0, material: stone, shape: new CANNON.Plane() });
    wall.position.set(...position);
    wall.quaternion.setFromVectors(new CANNON.Vec3(0, 0, 1), new CANNON.Vec3(...normal));
    world.addBody(wall);
  }

  const pieces = createColliderPieces();
  let lastImpact = -1;
  const bodies = [0, 1].map(() => {
    const body = new CANNON.Body({
      mass: 0.18, material: wood,
      linearDamping: 0.15, angularDamping: 0.5,
      allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.55,
    });
    for (const { shape, offset } of pieces) body.addShape(shape, offset);
    body.addEventListener('collide', ({ contact }) => {
      const speed = Math.abs(contact.getImpactVelocityAlongNormal());
      if (speed > 0.65 && world.time - lastImpact > 0.065) {
        lastImpact = world.time;
        onImpact(speed);
      }
    });
    world.addBody(body);
    return body;
  });

  const up = new CANNON.Vec3(0, 1, 0);
  const normal = new CANNON.Vec3();
  let elapsed = 0;
  let running = false;
  let result = null;
  const random = (min, max) => min + Math.random() * (max - min);

  function faces() {
    return bodies.map(body => {
      body.quaternion.vmult(up, normal);
      return Math.abs(normal.y) > 0.6 ? normal.y > 0 : null;
    });
  }

  function reset() {
    running = false;
    elapsed = 0;
    result = null;
    world.accumulator = 0;
    bodies.forEach((body, i) => {
      body.position.set(i ? 1.65 : -1.65, (i ? -center.y : DEPTH + center.y) + 0.005, 0);
      body.quaternion.setFromEuler(i ? Math.PI : 0, i ? -0.28 : 0.28, 0, 'XYZ');
      body.force.setZero();
      body.torque.setZero();
      body.aabbNeedsUpdate = true;
      body.previousPosition.copy(body.position);
      body.interpolatedPosition.copy(body.position);
      body.previousQuaternion.copy(body.quaternion);
      body.interpolatedQuaternion.copy(body.quaternion);
      body.sleep();
    });
  }

  function toss(power = 0.5) {
    power = Math.max(0, Math.min(1, Number.isFinite(power) ? power : 0.5));
    elapsed = 0;
    result = null;
    running = true;
    world.accumulator = 0;
    lastImpact = -1;
    bodies.forEach((body, i) => {
      body.wakeUp();
      body.position.set(i ? 1.15 : -1.15, 1.85 + i * 0.14, random(-0.35, 0.35));
      body.quaternion.setFromEuler(random(-Math.PI, Math.PI), random(-Math.PI, Math.PI), random(-0.6, 0.6), 'XYZ');
      body.velocity.set((i ? 1 : -1) * random(0.25, 0.65), 2.7 + power * 2.2 + random(-0.25, 0.25), random(-0.8, 0.8));
      body.angularVelocity.set(random(6, 10) * (Math.random() < 0.5 ? -1 : 1), random(-4, 4), random(-5, 5));
      body.force.setZero();
      body.torque.setZero();
      body.aabbNeedsUpdate = true;
      body.previousPosition.copy(body.position);
      body.interpolatedPosition.copy(body.position);
      body.previousQuaternion.copy(body.quaternion);
      body.interpolatedQuaternion.copy(body.quaternion);
    });
  }

  function step(dt) {
    const delta = Math.max(0, Math.min(0.25, Number.isFinite(dt) ? dt : 0));
    world.step(1 / 120, delta, 30);
    if (running) {
      elapsed += delta;
      const sleeping = elapsed > 0.5 && bodies.every(body => body.sleepState === CANNON.Body.SLEEPING);
      const invalid = bodies.some(body => !Number.isFinite(body.position.y) || body.position.y < -1);
      if (sleeping || elapsed >= 12 || invalid) {
        running = false;
        const finalFaces = faces();
        const flatCount = finalFaces.filter(face => face === true).length;
        // Classify the measured pose only, never steer a block to an answer.
        result = !sleeping || finalFaces.includes(null) ? 'edge'
          : flatCount === 1 ? 'sheng' : flatCount === 2 ? 'xiao' : 'yin';
      }
    }
    return { settled: result !== null, result, faces: faces() };
  }

  reset();
  return { bodies, toss, step, reset };
}
