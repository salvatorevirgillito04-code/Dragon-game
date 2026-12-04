// Costruzione del mondo: cielo, terreno, acqua, alberi, isole volanti, nuvole, villaggio, nave, torri.
import * as THREE from 'three';
import { heightAt, riverX, WORLD } from './terrain.js';
import { createNoise2D, mulberry32, smoothstep } from './noise.js';
import { FLOATING_ISLANDS, ISLAND_TOP, GALLEON, TOWERS, EGGS } from './data/layout.js';

export const SUN_DIR = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();
const SKY_TOP = new THREE.Color(0x2f6fc4);
const SKY_HORIZON = new THREE.Color(0xbcd6ec);

export function buildWorld(scene, quality = 1) {
  const world = { targets: [], eggs: [], updaters: [], islands: FLOATING_ISLANDS };
  const rnd = mulberry32(99);

  // --- Luci e nebbia -----------------------------------------------------
  scene.fog = new THREE.FogExp2(SKY_HORIZON.clone(), 0.00023);
  scene.background = SKY_HORIZON.clone();
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x4a5a3a, 1.1));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
  sun.position.copy(SUN_DIR).multiplyScalar(1000);
  scene.add(sun);

  // --- Cielo -------------------------------------------------------------
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: SKY_TOP }, horizon: { value: SKY_HORIZON }, sunDir: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = clamp(vDir.y*1.6,0.,1.); vec3 c = mix(horizon, top, pow(h,0.7));
        float s = max(dot(normalize(vDir), sunDir),0.); c += vec3(1.,.95,.8)*(pow(s,800.)*4.+pow(s,12.)*.25);
        if(vDir.y<0.) c = mix(horizon, horizon*0.9, clamp(-vDir.y*4.,0.,1.));
        gl_FragColor = vec4(c,1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);
  world.updaters.push((dt, cam) => sky.position.copy(cam.position));

  // --- Terreno -----------------------------------------------------------
  const seg = quality > 0.7 ? 360 : 220;
  const tg = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  tg.computeVertexNormals();
  const nrm = tg.attributes.normal;
  const cols = new Float32Array(pos.count * 3);
  const cn = createNoise2D(5);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ny = nrm.getY(i);
    const v = cn(x * 0.01, z * 0.01) * 0.5 + 0.5;
    const dv = Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z);
    const dr = Math.abs(x - riverX(z));
    const big = cn(x * 0.0011 + 40, z * 0.0011) * 0.5 + 0.5; // macchie di prato, brughiera, bosco
    if (y < 2.5) c.setRGB(0.72, 0.67, 0.5);
    else {
      c.setRGB(0.24 + v * 0.07, 0.40 + v * 0.09, 0.16);
      c.lerp(new THREE.Color(0.47, 0.5, 0.24), smoothstep(0.62, 0.85, big) * 0.7);   // prati dorati
      c.lerp(new THREE.Color(0.12, 0.24, 0.12), smoothstep(0.35, 0.12, big) * 0.6);  // sottobosco scuro
      if (x > 300 && z > -1800) c.lerp(new THREE.Color(0.42, 0.36, 0.26), smoothstep(0.5, 0.8, big) * 0.45); // brughiere
    }
    if (x < 300 && y > 3) c.lerp(new THREE.Color(0.17, 0.3, 0.14), 0.5); // Selvafonda più scura
    if (z > WORLD.riverStart && dr < 75 && y > -8 && y < 20) c.setRGB(0.55 + v * 0.08, 0.53 + v * 0.06, 0.47); // ghiaia
    if (ny < 0.78) c.lerp(new THREE.Color(0.43, 0.41, 0.39), smoothstep(0.78, 0.6, ny));
    if (y > 330 + v * 90 && ny > 0.55) c.setRGB(0.93, 0.95, 0.98);
    if (dv < WORLD.volcano.r) {
      const t = smoothstep(WORLD.volcano.r, WORLD.volcano.r * 0.7, dv);
      c.lerp(new THREE.Color(0.16, 0.14, 0.13), t);
      if (dv < 200 && y > 300) c.setRGB(0.55, 0.18, 0.06);
    }
    if (y < -3) c.setRGB(0.32, 0.34, 0.3);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(terrain);

  // --- Acqua -------------------------------------------------------------
  const waterMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, sunDir: { value: SUN_DIR }, deep: { value: new THREE.Color(0x1d4a63) },
      sky: { value: SKY_HORIZON.clone() },
    }]),
    vertexShader: `varying vec3 wPos;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix*vec4(position,1.); wPos = wp.xyz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float time; uniform vec3 sunDir; uniform vec3 deep; uniform vec3 sky; varying vec3 wPos;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = wPos.xz;
        float dx = cos(p.x*.035+time*1.3)*.5 + cos((p.x+p.y)*.05+time*1.9)*.35 + cos(p.x*.21-time*2.7)*.12;
        float dz = cos(p.y*.03+time*1.1)*.5 + cos((p.y-p.x)*.06+time*1.6)*.35 + cos(p.y*.19+time*3.1)*.12;
        vec3 n = normalize(vec3(-dx*.12, 1., -dz*.12));
        vec3 v = normalize(cameraPosition - wPos);
        float fres = pow(1. - max(dot(n, v), 0.), 4.);
        vec3 col = mix(deep, sky, .25 + fres*.7);
        vec3 r = reflect(-sunDir, n);
        col += vec3(1.,.95,.85) * pow(max(dot(r, v), 0.), 180.) * 2.5;
        gl_FragColor = vec4(col, 1.);
        #include <fog_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000, 1, 1).rotateX(-Math.PI / 2), waterMat);
  water.position.y = WORLD.water;
  scene.add(water);
  world.updaters.push((dt) => { waterMat.uniforms.time.value += dt; });

  // --- Alberi (instanced) ------------------------------------------------
  const treeCount = Math.round(7000 * quality);
  const foliageGeo = new THREE.ConeGeometry(3.2, 11, 7).translate(0, 9, 0);
  const foliage2 = new THREE.ConeGeometry(2.4, 7, 7).translate(0, 14, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 5, 5).translate(0, 2.5, 0);
  const folMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const fol = new THREE.InstancedMesh(foliageGeo, folMat, treeCount);
  const fol2 = new THREE.InstancedMesh(foliage2, folMat, treeCount);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x4a3626 }), treeCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p3 = new THREE.Vector3();
  const tn = createNoise2D(21);
  let placed = 0, tries = 0;
  while (placed < treeCount && tries < treeCount * 12) {
    tries++;
    const x = (rnd() - 0.5) * WORLD.size * 0.95, z = (rnd() - 0.5) * WORLD.size * 0.95;
    const h = heightAt(x, z);
    if (h < 5 || h > 360) continue;
    const dens = tn(x * 0.0012, z * 0.0012) * 0.5 + 0.5 + (x < 300 ? 0.35 : -0.1);
    if (rnd() > dens) continue;
    if (Math.hypot(x - WORLD.village.x, z - WORLD.village.z) < 330) continue;
    if (Math.hypot(x - WORLD.volcano.x, z - WORLD.volcano.z) < 750) continue;
    if (z > WORLD.riverStart && Math.abs(x - riverX(z)) < 60) continue;
    const e = 5, slope = Math.abs(heightAt(x + e, z) - h) + Math.abs(heightAt(x, z + e) - h);
    if (slope > 5) continue;
    const s = 0.8 + rnd() * 1.1;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
    m4.compose(p3.set(x, h - 0.5, z), q, sc.set(s, s * (0.9 + rnd() * 0.4), s));
    fol.setMatrixAt(placed, m4); fol2.setMatrixAt(placed, m4); trunks.setMatrixAt(placed, m4);
    const autumn = x < 300 && rnd() < 0.12; // larici dorati come nel bosco di Selvafonda
    c.setRGB(autumn ? 0.75 : 0.16 + rnd() * 0.06, autumn ? 0.6 : 0.33 + rnd() * 0.1, autumn ? 0.2 : 0.16);
    fol.setColorAt(placed, c); fol2.setColorAt(placed, c);
    placed++;
  }
  for (const im of [fol, fol2, trunks]) { im.count = placed; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; scene.add(im); }
  world.treeCount = placed;

  // --- Isole volanti -----------------------------------------------------
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x6d655c, flatShading: true });
  const grassMat = new THREE.MeshLambertMaterial({ color: 0x4e7a32, flatShading: true });
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0xbfb8aa, flatShading: true });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x3a4a6a, flatShading: true });
  for (const isl of FLOATING_ISLANDS) {
    const g = new THREE.Group();
    g.position.set(isl.x, isl.y, isl.z);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(isl.r, isl.r * 0.92, ISLAND_TOP, 18, 1), grassMat);
    top.position.y = ISLAND_TOP / 2 - 2;
    const under = new THREE.ConeGeometry(isl.r * 0.92, isl.r * 1.6, 16, 6);
    under.rotateX(Math.PI);
    const up = under.attributes.position, isr = mulberry32(Math.round(isl.x));
    for (let i = 0; i < up.count; i++) {
      const yy = up.getY(i);
      if (yy > isl.r * 0.79) continue;
      up.setX(i, up.getX(i) * (0.8 + isr() * 0.45)); up.setZ(i, up.getZ(i) * (0.8 + isr() * 0.45));
    }
    under.computeVertexNormals();
    const u = new THREE.Mesh(under, rockMat);
    u.position.y = -isl.r * 0.8 - 2;
    g.add(top, u);
    // alberelli
    const nT = Math.round(isl.r / 9);
    for (let i = 0; i < nT; i++) {
      const a = isr() * 6.28, rr = isr() * isl.r * 0.8;
      if (isl.castle && rr < isl.r * 0.55) continue;
      const t = new THREE.Mesh(foliageGeo, new THREE.MeshLambertMaterial({ color: 0x2c5a26 }));
      t.position.set(Math.cos(a) * rr, ISLAND_TOP - 3, Math.sin(a) * rr);
      t.scale.setScalar(0.7 + isr() * 0.6);
      g.add(t);
    }
    if (isl.castle) addCastle(g, stoneMat, roofMat);
    scene.add(g);
  }

  // --- Nuvole (billboard instanziati) -------------------------------------
  const cloudTex = makePuffTexture();
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, sunDir: { value: SUN_DIR } }]),
    vertexShader: `varying vec2 vUv; varying float vShade;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec3 c = (instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float s = length(instanceMatrix[0].xyz);
        vec4 mvPosition = modelViewMatrix*vec4(c,1.); mvPosition.xy += position.xy*s; vShade = position.y*.5+.5;
        gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vShade;
      #include <fog_pars_fragment>
      void main(){ vec4 t = texture2D(map, vUv); vec3 col = mix(vec3(.74,.78,.85), vec3(1.), vShade); gl_FragColor = vec4(col, t.a*.92);
        if(gl_FragColor.a < .01) discard;
        #include <fog_fragment>
      }`,
  });
  cloudMat.uniforms.map.value = cloudTex;
  const nClusters = Math.round(170 * quality), puffs = 7;
  const clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), cloudMat, nClusters * puffs);
  clouds.frustumCulled = false;
  let ci = 0;
  for (let k = 0; k < nClusters; k++) {
    const cx = (rnd() - 0.5) * 9000, cz = (rnd() - 0.5) * 9000, cy = 520 + rnd() * 300;
    const base = 120 + rnd() * 160;
    for (let j = 0; j < puffs; j++) {
      const s = base * (0.6 + rnd() * 0.7);
      m4.compose(p3.set(cx + (rnd() - 0.5) * base * 2.2, cy + (rnd() - 0.3) * base * 0.5, cz + (rnd() - 0.5) * base * 1.6),
        q.identity(), sc.set(s, s, s));
      clouds.setMatrixAt(ci++, m4);
    }
  }
  scene.add(clouds);

  // Mare di nubi
  const seaTex = makeCloudSeaTexture();
  seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping;
  seaTex.repeat.set(10, 10);
  // visibile solo dall'alto: da sotto si vedono i cumuli e il cielo, come nel volo reale
  const seaMat = new THREE.MeshBasicMaterial({ map: seaTex, transparent: true, depthWrite: false, side: THREE.FrontSide, fog: true, color: 0xffffff });
  const sea1 = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000).rotateX(-Math.PI / 2), seaMat);
  sea1.position.y = WORLD.cloudSea;
  const seaMat2 = seaMat.clone(); seaMat2.map = seaTex.clone(); seaMat2.map.repeat.set(7, 7); seaMat2.color = new THREE.Color(0xdfe7f2);
  const sea2 = new THREE.Mesh(sea1.geometry, seaMat2);
  sea2.position.y = WORLD.cloudSea - 25;
  scene.add(sea1, sea2);
  world.updaters.push((dt, cam) => {
    seaTex.offset.x += dt * 0.0016; seaMat2.map.offset.y += dt * 0.0011;
    sea1.position.x = sea2.position.x = Math.round(cam.position.x / 2600) * 2600;
    sea1.position.z = sea2.position.z = Math.round(cam.position.z / 2600) * 2600;
  });

  // --- Villaggio di Corvaldo ---------------------------------------------
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x7a5a3a, flatShading: true });
  const thatch = new THREE.MeshLambertMaterial({ color: 0x8a6b3e, flatShading: true });
  const vr = mulberry32(7);
  for (let i = 0; i < 38; i++) {
    const a = vr() * 6.28, r = 90 + vr() * 300;
    const x = WORLD.village.x + Math.cos(a) * r, z = WORLD.village.z + Math.sin(a) * r;
    const h = heightAt(x, z);
    if (h < 6) continue;
    const house = makeHouse(woodMat, thatch, 8 + vr() * 6, 6 + vr() * 4);
    house.position.set(x, h, z); house.rotation.y = a + Math.PI / 2;
    scene.add(house);
  }
  // Faro
  const lh = new THREE.Group();
  const lhX = WORLD.village.x - 60, lhZ = WORLD.village.z + 520;
  const lhY = Math.max(heightAt(lhX, lhZ), 0);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 46, 12), new THREE.MeshLambertMaterial({ color: 0xe8e2d4 }));
  tower.position.y = 23;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.9, 6, 12), new THREE.MeshLambertMaterial({ color: 0xa8231c }));
  band.position.y = 30;
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(4, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
  lamp.position.y = 50;
  lh.add(tower, band, lamp); lh.position.set(lhX, lhY, lhZ);
  scene.add(lh);
  world.lighthouse = [lhX, lhY + 50, lhZ];

  // --- Galeone dell'Ordine ------------------------------------------------
  const ship = makeGalleon();
  ship.position.set(GALLEON.x, 0, GALLEON.z); ship.rotation.y = GALLEON.heading;
  scene.add(ship);
  ship.updateMatrixWorld(true);
  for (const b of ship.userData.ballistae) {
    const wp = new THREE.Vector3(); b.getWorldPosition(wp);
    world.targets.push({ group: 'galleon', mesh: b, pos: wp, radius: 9, hp: 30, maxHp: 30, alive: true });
  }
  world.updaters.push((dt, cam, t) => { ship.position.y = Math.sin(t * 0.8) * 0.6; ship.rotation.z = Math.sin(t * 0.6) * 0.03; });
  world.ship = ship;

  // --- Torri della Catena -------------------------------------------------
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x4a4440, flatShading: true });
  const bannerMat = new THREE.MeshLambertMaterial({ color: 0x8a1a1a, side: THREE.DoubleSide });
  for (const [x, y, z] of TOWERS) {
    const tw = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(6, 9, 44, 8), towerMat); body.position.y = 22;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(11, 8, 6, 8), towerMat); plat.position.y = 46;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(10, 14), bannerMat); flag.position.set(0, 60, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 20), woodMat); pole.position.y = 56;
    tw.add(body, plat, flag, pole);
    tw.position.set(x, y, z);
    scene.add(tw);
    world.targets.push({ group: 'towers', mesh: tw, pos: new THREE.Vector3(x, y + 30, z), radius: 16, hp: 60, maxHp: 60, alive: true });
  }

  // --- Uova perdute --------------------------------------------------------
  const eggMat = new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: 0xff8a2a, emissiveIntensity: 0.6, roughness: 0.4 });
  for (const [x, y, z] of EGGS) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(2.2, 14, 10), eggMat);
    e.scale.set(1, 1.35, 1); e.position.set(x, y + 2, z);
    scene.add(e);
    world.eggs.push(e);
  }

  world.terrain = terrain;
  world.update = (dt, cam, t) => { for (const u of world.updaters) u(dt, cam, t); };
  return world;
}

function addCastle(g, stoneMat, roofMat) {
  const keep = new THREE.Mesh(new THREE.BoxGeometry(46, 60, 46), stoneMat); keep.position.y = 38;
  g.add(keep);
  const kr = new THREE.Mesh(new THREE.ConeGeometry(36, 30, 4), roofMat); kr.position.y = 83; kr.rotation.y = Math.PI / 4;
  g.add(kr);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(8, 9, 80, 10), stoneMat);
    t.position.set(Math.cos(a) * 52, 48, Math.sin(a) * 52);
    const r = new THREE.Mesh(new THREE.ConeGeometry(11, 26, 10), roofMat);
    r.position.set(t.position.x, 101, t.position.z);
    g.add(t, r);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(4, 6, 70, 8), stoneMat); spire.position.set(10, 100, -6);
  const sr = new THREE.Mesh(new THREE.ConeGeometry(7, 30, 8), roofMat); sr.position.set(10, 150, -6);
  g.add(spire, sr);
}

function makeHouse(wood, thatch, w, d) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, 5, d), wood); body.position.y = 2.5;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, w * 0.72, 5, 4, 1), thatch);
  roof.position.y = 7.5; roof.rotation.y = Math.PI / 4; roof.scale.z = d / w;
  g.add(body, roof);
  return g;
}

function makeGalleon() {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshLambertMaterial({ color: 0x4a2e1c, flatShading: true });
  const sailMat = new THREE.MeshLambertMaterial({ color: 0x9a1e1e, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 60), hullMat); hull.position.y = 3;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(8, 16, 4), hullMat); bow.rotation.x = Math.PI / 2; bow.position.set(0, 4, 37); bow.rotation.z = Math.PI / 4; bow.scale.set(1, 1, 0.8);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 12), hullMat); stern.position.set(0, 11, -24);
  g.add(hull, bow, stern);
  g.userData.ballistae = [];
  for (const [mz, mh] of [[16, 34], [-4, 40], [-20, 28]]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, mh), hullMat); mast.position.set(0, 7 + mh / 2, mz);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(18, mh * 0.55, 4, 4), sailMat); sail.position.set(0, 9 + mh * 0.55, mz + 0.8);
    const sp = sail.geometry.attributes.position; for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.cos(sp.getX(i) / 9) * 2.2);
    g.add(mast, sail);
  }
  const bMat = new THREE.MeshLambertMaterial({ color: 0x2b2b2b });
  for (const [bx, bz] of [[6, 22], [-6, 22], [6, -10], [-6, -30]]) {
    const b = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), bMat);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 0.8), bMat); arm.position.y = 2;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 6), new THREE.MeshLambertMaterial({ color: 0xc8a060 })); bolt.rotation.x = Math.PI / 3; bolt.position.y = 2.5;
    b.add(base, arm, bolt); b.position.set(bx, bz < -20 ? 15.5 : 8, bz);
    g.add(b); g.userData.ballistae.push(b);
  }
  return g;
}

function makePuffTexture() {
  const s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const ctx = cv.getContext('2d');
  const r = mulberry32(3);
  for (let i = 0; i < 14; i++) {
    const x = s / 2 + (r() - 0.5) * s * 0.45, y = s / 2 + (r() - 0.5) * s * 0.3, rad = s * (0.16 + r() * 0.16);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.28); ctx.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeCloudSeaTexture() {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(s, s);
  const n = createNoise2D(11);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    // rumore periodico per tassellare senza giunture
    const a = (x / s) * Math.PI * 2, b = (y / s) * Math.PI * 2;
    let v = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < 5; o++) { v += amp * n(Math.cos(a) * f * 1.2 + Math.sin(b) * 0.3 * f + o * 10, Math.sin(a) * f * 1.2 + Math.cos(b) * f * 1.2); norm += amp; amp *= 0.5; f *= 2; }
    v = v / norm * 0.5 + 0.5;
    const al = smoothstep(0.35, 0.62, v);
    const i = (y * s + x) * 4;
    const sh = 215 + v * 40;
    img.data[i] = sh; img.data[i + 1] = sh + 4; img.data[i + 2] = Math.min(255, sh + 14); img.data[i + 3] = al * 245;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
