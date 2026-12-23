import * as THREE from "three";

/* One coffee-bean geometry: an ellipsoid with a crease down the middle. */
function beanGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 20);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const w = Math.exp(-Math.pow(y - 0.08 * Math.sin(x * 3), 2) / 0.02); // crease weight
    const nz = z > 0 ? z * 0.7 * (1 - 0.42 * w) : z * 0.7;
    p.setXYZ(i, x, y * 0.62, nz);
  }
  g.computeVertexNormals();
  return g;
}

function softSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function initScene(canvas, { reduced = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    canvas.style.display = "none"; // WebGL not available: the CSS background still looks fine
    return null;
  }

  const small = innerWidth < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
  camera.position.set(0, 0, 9);

  scene.add(new THREE.AmbientLight(0xffe8cf, 0.55));
  const key = new THREE.DirectionalLight(0xffd2a0, 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xc8864f, 1.6); rim.position.set(-4, -2, -3); scene.add(rim);
  const glow = new THREE.PointLight(0xffa860, 14, 14); scene.add(glow);

  /* beans */
  const COUNT = small ? 26 : 46;
  const mesh = new THREE.InstancedMesh(
    beanGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.05 }),
    COUNT
  );
  const rig = new THREE.Group();
  rig.add(mesh);
  scene.add(rig);

  const data = [];
  const color = new THREE.Color();
  const browns = [0x4a2a17, 0x5a3520, 0x6b4128, 0x3b2113, 0x7a4b2d];
  for (let i = 0; i < COUNT; i++) {
    let x = (Math.random() - 0.5) * 20, y = (Math.random() - 0.5) * 11, z = -9 + Math.random() * 11;
    // the text sits on the left, so beans in front go to the right; on phones everything stays behind the text
    if (small) z = -10 + Math.random() * 6.5;
    else if (z > -3 && x < 3.5) x = 3.5 + Math.random() * 6;
    data.push({
      x, y, z, s: 0.35 + Math.random() * 0.6,
      rx: Math.random() * 6.28, ry: Math.random() * 6.28, rz: Math.random() * 6.28,
      vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, bob: Math.random() * 6.28
    });
    mesh.setColorAt(i, color.setHex(browns[i % browns.length]));
  }
  mesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  function place(t) {
    for (let i = 0; i < COUNT; i++) {
      const d = data[i];
      dummy.position.set(d.x, d.y + Math.sin(t * 0.6 + d.bob) * 0.25, d.z);
      dummy.rotation.set(d.rx + t * d.vx, d.ry + t * d.vy, d.rz);
      dummy.scale.setScalar(d.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  /* steam */
  const SN = small ? 40 : 90;
  const sp = new Float32Array(SN * 3), sv = [];
  for (let i = 0; i < SN; i++) {
    sp[i * 3] = (Math.random() - 0.5) * 7;
    sp[i * 3 + 1] = -5 + Math.random() * 10;
    sp[i * 3 + 2] = -2 + Math.random() * 3;
    sv.push(0.25 + Math.random() * 0.5);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  const steam = new THREE.Points(sg, new THREE.PointsMaterial({
    map: softSprite(), size: 1.9, transparent: true, opacity: 0.1, depthWrite: false, color: 0xf3e3cd
  }));
  steam.visible = !reduced;
  scene.add(steam);

  /* state controlled from outside */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let progress = 0, time = 0;

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);

  function render(_, delta) {
    const dt = Math.min(delta || 16, 50) / 1000;
    time += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    place(time);
    rig.rotation.y = pointer.x * 0.25 + progress * 1.4;
    rig.rotation.x = -pointer.y * 0.18;
    camera.position.z = 9 - progress * 4;
    glow.position.set(pointer.x * 5, -pointer.y * 3, 3);
    const a = sg.attributes.position.array;
    for (let i = 0; i < SN; i++) {
      a[i * 3 + 1] += sv[i] * dt;
      a[i * 3] += Math.sin(time + i) * 0.002;
      if (a[i * 3 + 1] > 5) a[i * 3 + 1] = -5;
    }
    sg.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }

  place(0);
  renderer.render(scene, camera); // always paint one frame, even with reduced motion

  return {
    render,
    setPointer(nx, ny) { pointer.tx = nx; pointer.ty = ny; },
    setProgress(p) { progress = p; },
    dispose() {
      removeEventListener("resize", resize);
      mesh.geometry.dispose(); mesh.material.dispose(); sg.dispose(); steam.material.dispose(); renderer.dispose();
    }
  };
}
