import * as THREE from 'three';

const validColor = value => /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#f47b43';
const makeMaterial = (color, roughness = 0.48, metalness = 0.12) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const box = (group, size, material, position, bevel = 0) => {
  const geometry = new THREE.BoxGeometry(...size);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
};
const wheel = (group, x, y, z, radius, material, rotation = Math.PI / 2) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.12, 20), material);
  mesh.rotation.x = rotation;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * .36, radius * .36, .126, 16), makeMaterial('#c7d1d8', .25, .75));
  hub.rotation.x = rotation;
  hub.position.copy(mesh.position);
  group.add(hub);
};
const rod = (group, a, b, radius, material) => {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const direction = new THREE.Vector3().subVectors(end, start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material);
  mesh.position.copy(start).add(end).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  group.add(mesh);
};
function buildBike(group, paint, dark, glass, style = 'Motorcycle') {
  wheel(group, -.9, -.34, 0, .34, dark);
  wheel(group, .9, -.34, 0, .34, dark);
  rod(group, [-.9,-.34,0],[-.25,.05,0],.055,dark);
  rod(group, [-.25,.05,0],[.9,-.34,0],.055,dark);
  rod(group, [.45,.03,0],[.9,-.34,0],.045,dark);
  box(group,[.72,.3,.42],paint,[-.05,.26,0]);
  box(group,[.46,.12,.46],dark,[-.12,.47,0]);
  rod(group,[.72,.3,0],[.94,.66,0],.045,dark);
  rod(group,[.94,.66,0],[1.18,.66,0],.045,dark);
  box(group,[.16,.1,.22],glass,[1.08,.48,0]);
  box(group,[.5,.12,.38],dark,[-.62,.18,0]);
  // Seat, fuel tank, exhaust, mirrors and front lamp add recognizable bike detail.
  box(group,[.54,.12,.34],dark,[-.35,.43,0]);
  box(group,[.42,.24,.38],paint,[.12,.32,0]);
  if (/scooter/i.test(style)) { box(group,[.48,.46,.48],paint,[.12,.02,0]); box(group,[.3,.12,.5],dark,[.12,-.2,0]); }
  rod(group,[-.72,-.08,.18],[-.12,-.08,.18],.045,makeMaterial('#89949b',.35,.72));
  rod(group,[.94,.66,0],[1.02,.88,0],.025,dark);
  rod(group,[1.02,.88,0],[1.18,.88,.16],.025,dark);
  rod(group,[1.02,.88,0],[1.18,.88,-.16],.025,dark);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12,12,10), new THREE.MeshStandardMaterial({color:'#fff1b8',emissive:'#ffcc66',emissiveIntensity:.55}));
  lamp.position.set(1.13,.48,0); group.add(lamp);
}
function buildAuto(group, paint, dark, glass, style = 'Auto Rickshaw') {
  wheel(group,-.72,-.38,.32,.3,dark);
  wheel(group,.82,-.38,.32,.3,dark);
  wheel(group,.05,-.38,-.48,.3,dark);
  box(group,[1.72,.38,.9],paint,[.02,-.02,0]);
  box(group,[1.18,.58,.78],paint,[-.12,.43,0]);
  box(group,[.96,.43,.035],glass,[-.12,.46,.407]);
  box(group,[.96,.43,.035],glass,[-.12,.46,-.407]);
  box(group,[.08,.66,.82],dark,[.48,.4,0]);
  box(group,[.18,.12,.9],dark,[.05,-.23,0]);
  box(group,[.16,.13,.14],glass,[.91,.03,.42]);
  // Three-wheeler canopy, passenger bench, bumper and lighting.
  box(group,[1.28,.1,.84],dark,[-.12,.76,0]);
  box(group,[.92,.12,.68],dark,[-.18,.08,0]);
  box(group,[1.78,.1,.96],dark,[.02,-.28,0]);
  if (/cargo/i.test(style)) { box(group,[.9,.42,.86],paint,[-.42,.32,0]); box(group,[.96,.08,.92],dark,[-.42,.08,0]); }
  box(group,[.12,.12,.18],glass,[.91,.04,-.42]);
  box(group,[.12,.12,.18],new THREE.MeshStandardMaterial({color:'#fff0b2',emissive:'#ffca58',emissiveIntensity:.4}),[.91,.04,.42]);
}
function buildCar(group, paint, dark, glass, style = 'Car') {
  wheel(group,-.72,-.38,.48,.28,dark);
  wheel(group,.72,-.38,.48,.28,dark);
  wheel(group,-.72,-.38,-.48,.28,dark);
  wheel(group,.72,-.38,-.48,.28,dark);
  box(group,[1.9,.38,1.08],paint,[0,-.04,0]);
  box(group,[1.12,.55,.9],paint,[-.08,.39,0]);
  if (/suv/i.test(style)) box(group,[1.28,.68,.96],paint,[-.08,.43,0]);
  if (/van/i.test(style)) { box(group,[1.42,.82,.96],paint,[-.12,.48,0]); box(group,[.62,.52,.035],glass,[-.12,.54,.49]); box(group,[.62,.52,.035],glass,[-.12,.54,-.49]); }
  if (/pickup/i.test(style) || /truck/i.test(style)) { box(group,[.72,.36,1.02],paint,[-.58,.22,0]); box(group,[.78,.08,1.08],dark,[-.58,.03,0]); }
  box(group,[.78,.39,.035],glass,[-.08,.43,.466]);
  box(group,[.78,.39,.035],glass,[-.08,.43,-.466]);
  box(group,[.08,.47,.98],dark,[.47,.37,0]);
  box(group,[.16,.12,.12],glass,[.96,-.02,.36]);
  box(group,[.16,.12,.12],glass,[.96,-.02,-.36]);
  // Side glazing, front grille, bumpers, mirrors and front/rear lamps.
  box(group,[.48,.34,.035],glass,[-.08,.42,.47]);
  box(group,[.48,.34,.035],glass,[-.08,.42,-.47]);
  box(group,[.34,.16,.035],dark,[.48,.39,.47]);
  box(group,[1.72,.1,1.12],dark,[0,-.27,0]);
  const headlamp = new THREE.MeshStandardMaterial({color:'#fff0b2',emissive:'#ffcc66',emissiveIntensity:.5});
  box(group,[.12,.1,.08],headlamp,[.98,.02,.36]);
  box(group,[.12,.1,.08],headlamp,[.98,.02,-.36]);
  const tail = new THREE.MeshStandardMaterial({color:'#d83b36',emissive:'#a51f1b',emissiveIntensity:.35});
  box(group,[.1,.12,.08],tail,[-.98,.02,.36]);
  box(group,[.1,.12,.08],tail,[-.98,.02,-.36]);
  rod(group,[.55,.55,.42],[.68,.68,.62],.025,dark);
  rod(group,[.55,.55,-.42],[.68,.68,-.62],.025,dark);
}
export function mountVehicle3D(canvas, type, color, bodyStyle) {
  if (!canvas || canvas.dataset.rendered === 'yes') return () => {};
  let renderer;
  let contextLost = false;
  const handleContextLost = event => {
    event.preventDefault();
    contextLost = true;
    canvas.parentElement?.classList.remove('webgl-ready');
    delete canvas.dataset.rendered;
    canvas.dataset.renderFailed = 'yes';
    renderer?.dispose();
  };
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(88, 62, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 88 / 62, .1, 50);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x64717b, 2.0));
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb8d8ff, .8);
    fill.position.set(-4, 2, -3);
    scene.add(fill);
    const group = new THREE.Group();
    scene.add(group);
    const paint = makeMaterial(validColor(color), .3, .22);
    const dark = makeMaterial('#202b34', .72, .08);
    const glass = new THREE.MeshStandardMaterial({ color: '#a8d8e8', roughness: .18, metalness: .18, transparent: true, opacity: .82 });
    const kind = String(type || '4 Wheeler').toLowerCase();
    if (/2\s*-?wheeler|two|bike|scooter|motorcycle/.test(kind)) buildBike(group, paint, dark, glass, bodyStyle);
    else if (/3\s*-?wheeler|three|auto|rickshaw/.test(kind)) buildAuto(group, paint, dark, glass, bodyStyle);
    else buildCar(group, paint, dark, glass, bodyStyle);
    group.rotation.y = -.35;
    group.rotation.x = .05;
    // Frame every body style from its real geometry bounds so tall vans, pickups,
    // scooters and three-wheelers stay fully visible in the same map marker.
    const bounds = new THREE.Box3().setFromObject(group);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    group.position.sub(center);
    const maxDimension = Math.max(size.x, size.y, size.z, .5);
    const distance = maxDimension / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.38;
    camera.position.set(distance * .68, distance * .48, distance * 1.02);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    const ground = new THREE.Mesh(new THREE.CircleGeometry(Math.max(size.x, size.z) * .78, 32), new THREE.MeshBasicMaterial({ color: 0x243746, transparent: true, opacity: .12 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = bounds.min.y - center.y - .025;
    scene.add(ground);
    renderer.render(scene, camera);
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.dataset.rendered = 'yes';
    canvas.parentElement?.classList.add('webgl-ready');
    return () => { canvas.removeEventListener('webglcontextlost', handleContextLost, false); if (!contextLost) renderer.dispose(); scene.traverse(obj => { obj.geometry?.dispose?.(); if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose()); else obj.material?.dispose?.(); }); delete canvas.dataset.rendered; delete canvas.dataset.renderFailed; canvas.parentElement?.classList.remove('webgl-ready'); };
  } catch {
    renderer?.dispose?.();
    canvas.dataset.renderFailed = 'yes';
    return () => {};
  }
}
