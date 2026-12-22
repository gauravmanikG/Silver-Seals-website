// Enquiry page header: a 3D cutaway oil seal on a turning shaft.
// The parts come apart to show what is inside, then assemble, and the three
// sizes we ask for (d, D, B) are marked on it. The visitor can drag to turn it.
// If 3D is not available the drawing already in the page stays visible.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const figure = document.querySelector('.enq-hero-art');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function init() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const stage = document.createElement('div');
  stage.className = 'seal3d';
  stage.setAttribute('role', 'img');
  stage.setAttribute('aria-label', '3D cutaway of an oil seal on a shaft, showing the metal case, sealing lip and garter spring, with shaft diameter d, housing bore D and width B marked. Drag to turn it.');
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.1, 60);
  camera.position.set(0, 1.1, 11.2);
  camera.lookAt(0, -0.05, 0);

  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.15;
  floor.receiveShadow = true;
  scene.add(floor);

  const rig = new THREE.Group(); // everything that turns when dragged; its z axis is the shaft
  scene.add(rig);

  // ---------- materials ----------
  const steel = new THREE.MeshStandardMaterial({ color: 0xc3c7cc, metalness: 1, roughness: 0.32, side: THREE.DoubleSide });
  const rubber = new THREE.MeshPhysicalMaterial({ color: 0x8f1d24, roughness: 0.48, clearcoat: 0.35, clearcoatRoughness: 0.45, side: THREE.DoubleSide });
  const springSteel = new THREE.MeshStandardMaterial({ color: 0xd9b25c, metalness: 1, roughness: 0.28 });
  const section = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide });

  // fine turning marks, so the shaft is seen to rotate
  const marks = document.createElement('canvas');
  marks.width = 512;
  marks.height = 512;
  const g = marks.getContext('2d');
  g.fillStyle = '#b9bdc2';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i += 1) {
    const shade = 140 + Math.random() * 110;
    g.fillStyle = `rgba(${shade},${shade},${shade + 6},0.35)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 200, 1);
  }
  const brushed = new THREE.CanvasTexture(marks);
  brushed.colorSpace = THREE.SRGBColorSpace;

  // ---------- the seal, built from its cross-section (radius, depth) ----------
  const START = Math.PI * 0.2; // the quarter that is cut away faces the viewer, upper right
  const ARC = Math.PI * 1.55;
  const onCircle = (r, a, z) => new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z);

  function revolve(points, material, faceColor) {
    const part = new THREE.Group();
    points.forEach((p, i) => { // one band per edge keeps the corners crisp
      const q = points[(i + 1) % points.length];
      const band = [];
      const faces = [];
      const steps = 120;
      for (let s = 0; s <= steps; s += 1) {
        const a = START + (ARC * s) / steps;
        band.push(onCircle(p[0], a, p[1]), onCircle(q[0], a, q[1]));
        if (s < steps) {
          const k = s * 2;
          faces.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(band);
      geometry.setIndex(faces);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      part.add(mesh);
    });
    // the two flat faces where it is cut
    const shape = new THREE.Shape(points.map(([r, z]) => new THREE.Vector2(r, z)));
    [START, START + ARC].forEach((a) => {
      const flat = new THREE.ShapeGeometry(shape);
      const pos = flat.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const v = onCircle(pos.getX(i), a, pos.getY(i));
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      flat.computeVertexNormals();
      part.add(new THREE.Mesh(flat, section(faceColor)));
    });
    return part;
  }

  const metalCase = revolve([
    [1.75, 0.25], [1.72, 0.28], [1.64, 0.28], [1.64, -0.19], [1.24, -0.19], [1.24, -0.28], [1.69, -0.28], [1.75, -0.22]
  ], steel, 0x8d939b);
  const lip = revolve([
    [1.64, -0.19], [1.64, -0.08], [1.46, -0.08], [1.4, 0.02], [1.38, 0.26], [1.29, 0.28], [1.25, 0.2], [1.17, 0.18],
    [1.11, 0.26], [1.07, 0.22], [1.0, 0.07], [1.07, -0.02], [1.2, -0.1], [1.2, -0.17], [1.02, -0.27], [1.1, -0.3], [1.24, -0.24], [1.24, -0.19]
  ], rubber, 0x5f1117);

  class Coil extends THREE.Curve {
    getPoint(t, out = new THREE.Vector3()) {
      const a = START + ARC * t;
      const turn = t * Math.PI * 2 * 118;
      const r = 1.19 + 0.048 * Math.cos(turn);
      return out.set(r * Math.cos(a), r * Math.sin(a), 0.245 + 0.048 * Math.sin(turn));
    }
  }
  const spring = new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 1900, 0.014, 6, false), springSteel);
  spring.castShadow = true;

  const seal = new THREE.Group();
  seal.add(metalCase, lip, spring);
  rig.add(seal);

  // ---------- the shaft ----------
  const shaft = new THREE.Group();
  const bar = new THREE.Mesh(
    new THREE.LatheGeometry([[0, -2.1], [0.9, -2.1], [0.995, -2.0], [0.995, 0.85], [0.9, 0.95], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)), 96),
    new THREE.MeshStandardMaterial({ map: brushed, metalness: 1, roughness: 0.3 })
  );
  bar.rotation.x = Math.PI / 2;
  bar.castShadow = true;
  bar.receiveShadow = true;
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3f45, metalness: 0.8, roughness: 0.45 });
  const keyway = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.45), dark);
  keyway.position.set(0, 0.975, 0.62);
  const centreHole = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), dark);
  centreHole.position.z = 0.952;
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.3), dark);
  slot.position.set(0, 0.76, 0.953);
  shaft.add(bar, keyway, centreHole, slot);
  rig.add(shaft);

  // ---------- size lines ----------
  const ink = new THREE.LineBasicMaterial({ color: 0x8f1d24, transparent: true });
  const sizes = new THREE.Group();
  const line = (...pts) => sizes.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), ink));
  const head = (at, dir) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 16), new THREE.MeshBasicMaterial({ color: 0x8f1d24, transparent: true }));
    const d = new THREE.Vector3(...dir);
    cone.position.set(...at).addScaledVector(d, -0.08);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    sizes.add(cone);
  };
  const dimension = (a, b) => {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    line(a, b);
    head(b, dir.toArray());
    head(a, dir.clone().negate().toArray());
  };
  dimension([0, -0.995, 1.06], [0, 0.995, 1.06]); // d: across the end of the shaft
  line([0, 1.75, 0.28], [0, 2.22, 0.28]);
  line([0, 1.75, -0.28], [0, 2.22, -0.28]);
  dimension([0, 2.1, -0.28], [0, 2.1, 0.28]); // B: depth of the seal
  line([0, -1.75, 0.3], [2.45, -1.75, 0.3]);
  line([0, 1.75, 0.3], [2.45, 1.75, 0.3]);
  dimension([2.3, -1.75, 0.3], [2.3, 1.75, 0.3]); // D: outside, i.e. the housing bore
  rig.add(sizes);

  // ---------- labels drawn over the 3D view ----------
  const label = (text, className, anchor) => {
    const el = document.createElement('span');
    el.className = `seal3d-tag ${className}`;
    el.innerHTML = text;
    el.setAttribute('aria-hidden', 'true');
    stage.append(el);
    return { el, anchor };
  };
  const sizeTags = [
    label('<b>d</b> Shaft diameter', 'is-size', () => rig.localToWorld(new THREE.Vector3(0, -0.45, 1.08))),
    label('<b>D</b> Housing bore', 'is-size', () => rig.localToWorld(new THREE.Vector3(2.3, 0.9, 0.3))),
    label('<b>B</b> Width', 'is-size', () => rig.localToWorld(new THREE.Vector3(-0.55, 2.2, 0)))
  ];
  const partTags = [
    label('Metal case', 'is-part', () => metalCase.localToWorld(onCircle(1.75, Math.PI * 1.15, 0))),
    label('Sealing lip', 'is-part', () => lip.localToWorld(onCircle(1.35, Math.PI * 0.82, 0.26))),
    label('Garter spring', 'is-part', () => spring.localToWorld(onCircle(1.2, START + ARC, 0.25)))
  ];

  // hovering one of the first three "Help us find your seal" cards lights up its size
  document.querySelectorAll('.enq-steps li').forEach((card, i) => {
    if (!sizeTags[i]) return;
    card.addEventListener('pointerenter', () => sizeTags[i].el.classList.add('is-on'));
    card.addEventListener('pointerleave', () => sizeTags[i].el.classList.remove('is-on'));
  });

  figure.append(stage);
  figure.classList.add('has-3d');

  // ---------- drag to turn ----------
  let yaw = -0.62;
  let pitch = 0.08;
  let from = null;
  stage.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY, yaw, pitch]; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!from) return;
    yaw = THREE.MathUtils.clamp(from[2] + (e.clientX - from[0]) * 0.008, -1.5, 1.0);
    pitch = THREE.MathUtils.clamp(from[3] + (e.clientY - from[1]) * 0.006, -0.35, 0.6);
    if (calm) draw(0);
  });
  ['pointerup', 'pointercancel'].forEach((type) => stage.addEventListener(type, () => { from = null; }));

  // ---------- animation ----------
  const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
  const LOOP = 13; // seconds
  const project = new THREE.Vector3();

  function draw(time) {
    const t = time % LOOP;
    // 0-2.2s apart, 2.2-4.4s come together, hold, last 2s come apart again
    const apart = calm ? 0 : 1 - ease((t - 2.2) / 2.2) + ease((t - (LOOP - 2)) / 2);
    metalCase.position.z = -1.25 * apart;
    lip.position.z = 0.15 * apart;
    spring.position.z = 1.3 * apart;
    seal.rotation.z = 0;
    shaft.position.z = -0.35 * apart;
    shaft.visible = true;
    if (!calm) shaft.rotation.z = -time * 2.4;

    rig.rotation.set(pitch, yaw + (from || calm ? 0 : Math.sin(time * 0.35) * 0.07), 0);
    rig.updateMatrixWorld(true);

    const show = calm ? 1 : ease((0.12 - apart) / 0.12);
    ink.opacity = show;
    sizes.children.forEach((c) => { c.material.opacity = show; });
    sizes.visible = show > 0.01;

    const place = (tag, opacity) => {
      project.copy(tag.anchor()).project(camera);
      const half = tag.el.offsetWidth / 2 + 4;
      const x = THREE.MathUtils.clamp((project.x * 0.5 + 0.5) * stage.clientWidth, half, stage.clientWidth - half);
      tag.el.style.transform = `translate(-50%, -50%) translate(${x}px, ${(-project.y * 0.5 + 0.5) * stage.clientHeight}px)`;
      tag.el.style.opacity = opacity;
    };
    sizeTags.forEach((tag) => place(tag, show));
    partTags.forEach((tag) => place(tag, ease((apart - 0.7) / 0.3)));
    renderer.render(scene, camera);
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = stage;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.2 ? 36 : 30;
    camera.updateProjectionMatrix();
    if (calm) draw(0);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  if (calm) { draw(0); return; }
  let frame = null;
  let last = null;
  let time = 0;
  const tick = (now) => {
    time += last === null ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    draw(time);
    frame = requestAnimationFrame(tick);
  };
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = null;
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(stage);
}

if (figure) {
  try {
    init();
  } catch (error) {
    console.warn('3D seal not available, keeping the drawing', error);
  }
}
