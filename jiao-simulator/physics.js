import * as CANNON from './vendor/cannon-es.js';

// A convex half-moon: flat cap y=0, domed underside y=-0.6.
// The flat face's outward normal is +Y. Translate render geometry by
// -centerOfMass before copying the body's position and quaternion.
export function createBlockData(segments = 32) {
  const count = Math.max(8, Math.round(segments));
  const layers = Math.max(4, Math.round(count / 4));
  const centerOfMass = [0, -0.225, 0];
  const vertices = [];
  const faces = [];
  const width = 1.1;
  const zCenter = 4 * width / (3 * Math.PI);
  const ringSize = count + 1;

  for (let layer = 0; layer < layers; layer++) {
    const angle = layer / layers * Math.PI / 2;
    for (let j = 0; j <= count; j++) {
      const theta = j / count * Math.PI;
      vertices.push([
        1.4 * Math.cos(theta) * Math.cos(angle),
        -0.6 * Math.sin(angle),
        (width * Math.sin(theta) - zCenter) * Math.cos(angle),
      ]);
    }
  }
  faces.push(Array.from({ length: ringSize }, (_, j) => j));
  for (let layer = 0; layer < layers - 1; layer++) {
    for (let j = 0; j < ringSize; j++) {
      const next = (j + 1) % ringSize;
      faces.push([
        layer * ringSize + j,
        layer * ringSize + next,
        (layer + 1) * ringSize + next,
        (layer + 1) * ringSize + j,
      ]);
    }
  }
  const tip = vertices.push([0, -0.6, 0]) - 1;
  for (let j = 0; j < ringSize; j++) {
    faces.push([(layers - 1) * ringSize + j, (layers - 1) * ringSize + (j + 1) % ringSize, tip]);
  }

  // Use outward counterclockwise winding for both Three and Cannon.
  for (const face of faces) {
    const a = new CANNON.Vec3(...vertices[face[0]]);
    const ab = new CANNON.Vec3(...vertices[face[1]]).vsub(a);
    const ac = new CANNON.Vec3(...vertices[face[2]]).vsub(a);
    const outward = a.vsub(new CANNON.Vec3(...centerOfMass));
    if (ab.cross(ac).dot(outward) < 0) face.reverse();
  }
  return { vertices, faces, flatFaces: [0], centerOfMass };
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

  // ponytail: A coarse version of the visible convex mesh keeps mobile SAT
  // collision costs small; increase these 12 segments if close-ups need it.
  const data = createBlockData(12);
  const shape = new CANNON.ConvexPolyhedron({
    vertices: data.vertices.map(([x, y, z]) => new CANNON.Vec3(x, y - data.centerOfMass[1], z)),
    faces: data.faces,
  });
  let lastImpact = -1;
  const bodies = [0, 1].map(() => {
    const body = new CANNON.Body({
      mass: 0.18, material: wood, shape,
      linearDamping: 0.15, angularDamping: 0.5,
      allowSleep: true, sleepSpeedLimit: 0.2, sleepTimeLimit: 0.55,
    });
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
      body.position.set(i ? 1.65 : -1.65, i ? 0.23 : 0.38, 0);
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
