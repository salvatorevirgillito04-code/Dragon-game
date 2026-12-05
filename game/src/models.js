// Modelli 3D (generati con Tripo 3D, texture ridotte per il telefono) caricati da assets/models.
// Ogni modello sostituisce la versione semplice quando ha finito di caricare: se un file manca, resta quella.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
// In qualità alta drago e cavaliere usano la versione con texture di colore a 2048 px
export const modelCfg = { hd: false };
const HD = new Set(['dragon', 'rider', 'rider_walk', 'dragon_walk']);
const file = (name) => './assets/models/' + name + (modelCfg.hd && HD.has(name) ? '_hd' : '') + '.glb';
const cache = new Map();

export function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, loader.loadAsync(file(name)).then((g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material;
        // con la mappa d'ambiente del cielo i materiali PBR restano quasi come escono da Tripo
        if (m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.7); m.roughness = Math.max(m.roughness, 0.3); if (m.map) m.map.anisotropy = 8; }
      });
      return g.scene;
    }).catch((e) => { console.warn('Modello non caricato:', name, e.message); return null; }));
  }
  return cache.get(name);
}

// Copia del modello scalata: `fit` = { height } oppure { width } (lato maggiore in pianta) oppure { length } (asse Z).
// La base poggia su y=0 ed è centrata in X/Z. `rotY` ruota il modello prima di misurarlo.
export function fitted(src, fit, rotY = 0) {
  const inner = src.clone();
  inner.rotation.y = rotY;
  const holder = new THREE.Group(); holder.add(inner);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
  const k = fit.height ? fit.height / size.y : fit.length ? fit.length / size.z : fit.width / Math.max(size.x, size.z);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  inner.scale.setScalar(k);
  return holder;
}

// Sostituisce i figli visibili di `group` con il modello (gli oggetti in `keep` restano).
export function swapIn(group, name, fit, rotY = 0, keep = []) {
  return loadModel(name).then((src) => {
    if (!src) return null;
    const m = fitted(src, fit, rotY);
    for (const ch of [...group.children]) if (!keep.includes(ch)) group.remove(ch);
    group.add(m);
    return m;
  });
}

// Modello animato (con scheletro): restituisce una copia indipendente e le sue animazioni.
const animCache = new Map();
export function loadAnimated(name) {
  if (!animCache.has(name)) {
    animCache.set(name, loader.loadAsync(file(name)).then((g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        const m = o.material;
        if (m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.7); m.roughness = Math.max(m.roughness, 0.3); if (m.map) m.map.anisotropy = 8; }
      });
      return g;
    }).catch((e) => { console.warn('Modello animato non caricato:', name, e.message); return null; }));
  }
  return animCache.get(name).then((g) => g && { scene: SkeletonUtils.clone(g.scene), animations: g.animations });
}

// Come fitted(), ma per modelli con scheletro (misura senza clonare di nuovo).
export function fitAnimated(scene, fit, rotY = 0) {
  scene.rotation.y = rotY;
  const holder = new THREE.Group(); holder.add(scene);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
  const k = fit.height ? fit.height / size.y : fit.length ? fit.length / Math.max(size.x, size.z) : fit.width / Math.max(size.x, size.z);
  const c = box.getCenter(new THREE.Vector3());
  scene.position.set(-c.x * k, -box.min.y * k, -c.z * k);
  scene.scale.setScalar(k);
  return holder;
}
