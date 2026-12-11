const $ = id => document.getElementById(id);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 20000);
const dibujo = new THREE.WebGLRenderer({ antialias: true });
dibujo.setSize(innerWidth, innerHeight);
$('mesa').appendChild(dibujo.domElement);
const orbita = new THREE.OrbitControls(camara, dibujo.domElement);
camara.position.set(180, 150, 220);

escena.add(new THREE.HemisphereLight(0xffffff, 0x113355, 1));
escena.add(new THREE.GridHelper(600, 30, 0x00f0ff, 0x0a3a4a));
const modelo = new THREE.Group();
escena.add(modelo);

let actual = null;
const historial = [];
let separado = 0, meta = 0, elegida = -1;

function geometria(p) {
  const [x, y, z] = p.medidas;
  if (p.tipo === 'caja') return new THREE.BoxGeometry(x, y, z);
  if (p.tipo === 'cilindro') return new THREE.CylinderGeometry(x / 2, x / 2, y, 48);
  if (p.tipo === 'cono') return new THREE.ConeGeometry(x / 2, y, 48);
  return new THREE.SphereGeometry(x / 2, 40, 24);
}

function pintar(diseno, encuadrar = true) {
  actual = diseno;
  modelo.clear();
  $('piezas').textContent = '';
  $('titulo').textContent = diseno ? diseno.nombre : 'Mesa vacía';
  $('editor').hidden = true;
  if (!diseno) return;
  for (const p of diseno.piezas) {
    const forma = geometria(p);
    const malla = new THREE.Mesh(forma, new THREE.MeshStandardMaterial({ color: p.color, transparent: true, opacity: 0.75 }));
    malla.add(new THREE.LineSegments(new THREE.EdgesGeometry(forma), new THREE.LineBasicMaterial({ color: 0xbff9ff })));
    malla.position.set(...p.posicion);
    malla.rotation.set(...p.rotacion.map(THREE.MathUtils.degToRad));
    malla.userData.base = malla.position.clone();
    modelo.add(malla);
    const li = document.createElement('li');
    li.textContent = `${p.nombre} · ${p.medidas.map(Math.round).join(' × ')} mm`;
    const i = modelo.children.length - 1;
    li.onclick = () => elegir(i);
    $('piezas').appendChild(li);
  }
  if (!encuadrar) return;
  const caja = new THREE.Box3().setFromObject(modelo);
  const centro = caja.getCenter(new THREE.Vector3());
  const tam = Math.max(...caja.getSize(new THREE.Vector3()).toArray(), 60);
  orbita.target.copy(centro);
  camara.position.set(centro.x + tam, centro.y + tam * 0.8, centro.z + tam * 1.4);
}

async function forjar() {
  const orden = $('orden').value.trim();
  if (!orden || $('crear').disabled) return;
  $('crear').disabled = true;
  $('titulo').textContent = 'Forjando...';
  try {
    const r = await fetch('/api/taller', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Revan': '1' },
      body: JSON.stringify({ orden, actual })
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail);
    historial.push(actual);
    elegida = -1;
    pintar(d);
    $('orden').value = '';
  } catch (e) {
    $('titulo').textContent = e.message || 'No se pudo conectar';
  }
  $('crear').disabled = false;
}

// Edición manual: no gasta llamadas al modelo
function elegir(i) {
  elegida = i;
  const p = actual.piezas[i];
  [...$('piezas').children].forEach((li, n) => li.classList.toggle('activa', n === i));
  modelo.children.forEach((m, n) => m.material.emissive.set(n === i ? 0x335577 : 0x000000));
  $('editor').hidden = false;
  document.querySelectorAll('#editor input').forEach(c => {
    c.value = c.dataset.k === 'color' ? p.color : Math.round(p[c.dataset.k][c.dataset.i] * 10) / 10;
  });
}

function modificar(cambio) {
  historial.push(actual);
  const copia = structuredClone(actual);
  cambio(copia);
  pintar(copia, false);
}

document.querySelectorAll('#editor input').forEach(c => c.onchange = () => {
  const i = elegida, k = c.dataset.k;
  modificar(d => {
    if (k === 'color') d.piezas[i].color = c.value;
    else d.piezas[i][k][c.dataset.i] = k === 'medidas' ? Math.max(0.5, +c.value) : +c.value;
  });
  elegir(i);
});
$('quitar').onclick = () => { if (actual.piezas.length > 1) modificar(d => d.piezas.splice(elegida, 1)); };

async function api(ruta, cuerpo) {
  const r = await fetch('/api/taller' + ruta, {
    method: cuerpo ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Revan': '1' },
    body: cuerpo && JSON.stringify(cuerpo)
  });
  if (!r.ok) throw new Error('Error ' + r.status);
  return r;
}

async function cargarLista() {
  const nombres = await (await api('/guardados')).json();
  $('guardados').length = 1;
  nombres.forEach(n => $('guardados').add(new Option(n, n)));
}

$('guardar').onclick = async () => {
  if (!actual) return;
  const { nombre } = await (await api('/guardados', actual)).json();
  $('titulo').textContent = 'Guardado: ' + nombre;
  cargarLista();
};
$('guardados').onchange = async e => {
  if (!e.target.value) return;
  const diseno = await (await api('/guardados/' + encodeURIComponent(e.target.value))).json();
  historial.push(actual);
  pintar(diseno);
  e.target.value = '';
};
$('stl').onclick = async () => {
  if (!actual) return;
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(await (await api('/stl', actual)).blob());
  enlace.download = actual.nombre + '.stl';
  enlace.click();
  URL.revokeObjectURL(enlace.href);
};
cargarLista();

$('crear').onclick = forjar;
$('orden').onkeydown = e => { if (e.key === 'Enter') forjar(); };
$('despiece').onclick = () => { meta = meta ? 0 : 1; };
$('deshacer').onclick = () => { if (historial.length) pintar(historial.pop()); };
$('nuevo').onclick = () => { historial.push(actual); pintar(null); };

addEventListener('resize', () => {
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
  dibujo.setSize(innerWidth, innerHeight);
});

(function animar() {
  requestAnimationFrame(animar);
  separado += (meta - separado) * 0.08;
  // Despiece: cada pieza se aleja del centro de la mesa
  modelo.children.forEach(m => m.position.copy(m.userData.base).multiplyScalar(1 + separado * 0.8));
  orbita.update();
  dibujo.render(escena, camara);
})();
