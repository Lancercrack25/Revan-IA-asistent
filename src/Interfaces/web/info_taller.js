const $ = (id) => document.getElementById(id);

// --- MOTION (FRAMER MOTION JS) + RESPALDO NATIVO ---
let motionLib = null;
try {
  motionLib = await import("https://cdn.jsdelivr.net/npm/motion@12/+esm");
} catch {
  motionLib = null;
}

function springAnimate(target, keyframes, options = {}) {
  if (!target) return;
  const elements =
    typeof target === "string"
      ? Array.from(document.querySelectorAll(target))
      : target instanceof Element
        ? [target]
        : Array.from(target);

  if (!elements.length) return;

  if (motionLib?.animate) {
    const delayOpt =
      typeof options.stagger === "number" && motionLib.stagger
        ? motionLib.stagger(options.stagger, { startDelay: options.delay || 0 })
        : options.delay || 0;

    return motionLib.animate(elements, keyframes, {
      type: options.type || "spring",
      stiffness: options.stiffness || 340,
      damping: options.damping || 26,
      duration: options.duration,
      delay: delayOpt,
    });
  }

  elements.forEach((el, idx) => {
    const delayMs = ((options.delay || 0) + (options.stagger || 0) * idx) * 1000;
    const kf = {};
    for (const [prop, val] of Object.entries(keyframes)) {
      if (prop === "x" || prop === "y" || prop === "scale") continue;
      kf[prop] = Array.isArray(val) ? val : [val];
    }
    const transforms = [];
    if (keyframes.x !== undefined) {
      const v = Array.isArray(keyframes.x) ? keyframes.x : [0, keyframes.x];
      transforms.push(v.map((n) => `translateX(${n}px)`));
    }
    if (keyframes.y !== undefined) {
      const v = Array.isArray(keyframes.y) ? keyframes.y : [0, keyframes.y];
      transforms.push(v.map((n) => `translateY(${n}px)`));
    }
    if (keyframes.scale !== undefined) {
      const v = Array.isArray(keyframes.scale) ? keyframes.scale : [1, keyframes.scale];
      transforms.push(v.map((n) => `scale(${n})`));
    }
    if (transforms.length) {
      const frames = transforms[0].length;
      kf.transform = Array.from({ length: frames }, (_, f) =>
        transforms.map((t) => t[Math.min(f, t.length - 1)]).join(" ")
      );
    }

    el.animate(kf, {
      duration: (options.duration || 0.4) * 1000,
      delay: delayMs,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    });
  });
}

function iniciarMotionHUD() {
  springAnimate('[data-motion="header"]', { opacity: [0, 1], y: [-16, 0] }, { duration: 0.45 });
  springAnimate('[data-motion="aside"]', { opacity: [0, 1], x: [20, 0] }, { delay: 0.1 });
  springAnimate('[data-motion="footer"]', { opacity: [0, 1], y: [20, 0] }, { delay: 0.14 });
  springAnimate(".quick-chip", { opacity: [0, 1], scale: [0.9, 1] }, { stagger: 0.05, delay: 0.2 });

  document.querySelectorAll("[data-tactile]").forEach((el) => {
    el.addEventListener("pointerdown", () => {
      if (el.disabled) return;
      springAnimate(el, { scale: 0.95 }, { stiffness: 520, damping: 28 });
    });
    const soltar = () => springAnimate(el, { scale: 1 }, { stiffness: 420, damping: 22 });
    el.addEventListener("pointerup", soltar);
    el.addEventListener("pointerleave", soltar);
  });
}

let toastTimer = null;
function notificar(texto) {
  const toast = $("hudToast");
  $("hudToastText").textContent = texto;
  toast.hidden = false;
  toast.classList.remove("hidden");
  springAnimate(toast, { opacity: [0, 1], y: [-10, 0], scale: [0.94, 1] }, { stiffness: 400, damping: 24 });

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
    toast.classList.add("hidden");
  }, 2600);
}

// --- ESCENA HOLOGRÁFICA THREE.JS ---
const escena = new THREE.Scene();
escena.background = new THREE.Color(0x0b0a0e);
escena.fog = new THREE.FogExp2(0x0b0a0e, 0.00115);

const camara = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 1, 20000);
const dibujo = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
dibujo.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
dibujo.setSize(innerWidth, innerHeight);
$("mesa").appendChild(dibujo.domElement);

const orbita = new THREE.OrbitControls(camara, dibujo.domElement);
orbita.enableDamping = true;
orbita.dampingFactor = 0.07;
orbita.maxPolarAngle = Math.PI * 0.495;

const camTargetPos = new THREE.Vector3(190, 155, 230);
const camTargetLook = new THREE.Vector3(0, 20, 0);
let camAnimando = false;
camara.position.copy(camTargetPos);
orbita.target.copy(camTargetLook);

// Iluminación de estudio cálido-frío + luz dinámica de forja
escena.add(new THREE.HemisphereLight(0xf6efe6, 0x1a1626, 1.0));

const luzPrincipal = new THREE.DirectionalLight(0xfff5e8, 0.9);
luzPrincipal.position.set(240, 380, 220);
escena.add(luzPrincipal);

const luzBorde = new THREE.PointLight(0x7c83ff, 1.25, 900);
luzBorde.position.set(-220, 180, -220);
escena.add(luzBorde);

const luzForja = new THREE.PointLight(0xe8a864, 0, 650);
luzForja.position.set(0, 120, 0);
escena.add(luzForja);

// Mesa de trabajo: doble retícula cobre/iris + anillo perimetral
const gridMayor = new THREE.GridHelper(640, 32, 0xe8a864, 0x1e1c29);
gridMayor.material.transparent = true;
gridMayor.material.opacity = 0.55;
escena.add(gridMayor);

const gridFino = new THREE.GridHelper(200, 20, 0x7c83ff, 0x262336);
gridFino.position.y = 0.15;
gridFino.material.transparent = true;
gridFino.material.opacity = 0.42;
escena.add(gridFino);

const anilloGeo = new THREE.RingGeometry(245, 247.5, 96);
anilloGeo.rotateX(-Math.PI / 2);
const anilloMat = new THREE.MeshBasicMaterial({
  color: 0xe8a864,
  transparent: true,
  opacity: 0.28,
  side: THREE.DoubleSide,
});
escena.add(new THREE.Mesh(anilloGeo, anilloMat));

// Láser vertical de escaneo al forjar
const scanGeo = new THREE.RingGeometry(1, 130, 64);
scanGeo.rotateX(-Math.PI / 2);
const scanMat = new THREE.MeshBasicMaterial({
  color: 0x7c83ff,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
});
const planoEscaneo = new THREE.Mesh(scanGeo, scanMat);
escena.add(planoEscaneo);

let scanProgreso = 1;
let scanAlturaMax = 120;

const modelo = new THREE.Group();
escena.add(modelo);

// --- ESTADO DEL TALLER ---
let actual = null;
const historial = [];
let separado = 0;
let meta = 0;
let elegida = -1;
let centroModelo = new THREE.Vector3(0, 20, 0);
let tamModelo = 140;

function geometria(p) {
  const [x, y, z] = p.medidas;
  if (p.tipo === "caja") return new THREE.BoxGeometry(x, y, z);
  if (p.tipo === "cilindro") return new THREE.CylinderGeometry(x / 2, x / 2, y, 48);
  if (p.tipo === "cono") return new THREE.ConeGeometry(x / 2, y, 48);
  return new THREE.SphereGeometry(x / 2, 40, 24);
}

function resolverColorPieza(colorCrudo) {
  // Si el backend devuelve el cian heredado por defecto, lo eleva a cobre anodizado
  if (!colorCrudo || colorCrudo.toLowerCase() === "#00f0ff") {
    return "#e8a864";
  }
  return colorCrudo;
}

function actualizarTelemetria(diseno) {
  if (!diseno || !diseno.piezas?.length) {
    $("telemetryPieces").textContent = "0 PIEZAS";
    $("telemetryDims").textContent = "0 × 0 × 0 mm";
    $("pieceCounter").textContent = "0";
    $("emptyReticle").hidden = false;
    $("emptyReticle").classList.remove("hidden");
    return;
  }

  $("emptyReticle").hidden = true;
  $("emptyReticle").classList.add("hidden");

  const caja = new THREE.Box3().setFromObject(modelo);
  const size = caja.getSize(new THREE.Vector3());
  $("telemetryPieces").textContent = `${diseno.piezas.length} ${diseno.piezas.length === 1 ? "PIEZA" : "PIEZAS"}`;
  $("telemetryDims").textContent = `${Math.round(size.x)} × ${Math.round(size.y)} × ${Math.round(size.z)} mm`;
  $("pieceCounter").textContent = String(diseno.piezas.length);
}

function enfocarVista(modo) {
  document.querySelectorAll(".cam-btn[data-cam]").forEach((b) => {
    b.classList.toggle("active", b.dataset.cam === modo);
  });

  const c = centroModelo;
  const d = Math.max(tamModelo, 70);
  camTargetLook.copy(c);

  if (modo === "front") {
    camTargetPos.set(c.x, c.y + d * 0.15, c.z + d * 1.9);
  } else if (modo === "top") {
    camTargetPos.set(c.x, c.y + d * 2.1, c.z + 0.01);
  } else {
    camTargetPos.set(c.x + d * 1.15, c.y + d * 0.85, c.z + d * 1.45);
  }
  camAnimando = true;
}

function pintar(diseno, encuadrar = true, animarForja = false) {
  actual = diseno;
  modelo.clear();
  $("piezas").textContent = "";
  $("titulo").textContent = diseno ? diseno.nombre : "Mesa vacía";
  $("editor").hidden = true;
  $("editor").classList.add("hidden");

  if (!diseno) {
    elegida = -1;
    actualizarTelemetria(null);
    return;
  }

  diseno.piezas.forEach((p, idx) => {
    p.color = resolverColorPieza(p.color);
    const forma = geometria(p);
    const material = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: 0.3,
      metalness: 0.32,
      transparent: true,
      opacity: 0.86,
    });

    const malla = new THREE.Mesh(forma, material);
    const bordes = new THREE.LineSegments(
      new THREE.EdgesGeometry(forma),
      new THREE.LineBasicMaterial({ color: 0xf5e6d3, transparent: true, opacity: 0.65 })
    );
    malla.add(bordes);

    malla.position.set(...p.posicion);
    malla.rotation.set(...p.rotacion.map(THREE.MathUtils.degToRad));
    malla.userData.base = malla.position.clone();
    malla.userData.targetScale = 1;
    malla.userData.spawnDelay = animarForja ? idx * 0.045 : 0;
    malla.userData.spawnProgress = animarForja ? 0 : 1;

    if (animarForja) {
      malla.scale.setScalar(0.01);
    }

    modelo.add(malla);

    // Elemento en lista HUD
    const li = document.createElement("li");
    li.style.setProperty("--piece-color", p.color);
    li.innerHTML = `
      <span class="piece-item-name">${p.nombre}</span>
      <span class="piece-item-dims">${p.medidas.map(Math.round).join("×")}</span>
    `;
    li.onclick = () => elegir(idx);
    $("piezas").appendChild(li);
  });

  if (animarForja) {
    springAnimate("#piezas li", { opacity: [0, 1], x: [14, 0] }, { stagger: 0.035 });
  }

  const escalasGuardadas = modelo.children.map((m) => m.scale.clone());
  modelo.children.forEach((m) => m.scale.setScalar(1));

  const caja = new THREE.Box3().setFromObject(modelo);
  centroModelo = caja.getCenter(new THREE.Vector3());
  const tamVec = caja.getSize(new THREE.Vector3());
  tamModelo = Math.max(...tamVec.toArray(), 65);
  scanAlturaMax = Math.max(caja.max.y + 15, 60);

  actualizarTelemetria(diseno);

  modelo.children.forEach((m, i) => m.scale.copy(escalasGuardadas[i]));

  if (animarForja) {
    scanProgreso = 0;
    luzForja.intensity = 2.8;
  }

  if (encuadrar) {
    enfocarVista("iso");
  }
}

// --- COMUNICACIÓN CON BACKEND ---
async function forjar() {
  const orden = $("orden").value.trim();
  if (!orden || $("crear").disabled) return;

  $("crear").disabled = true;
  $("crearTexto").textContent = "FORJANDO...";
  $("statusLed").classList.add("forging");
  $("titulo").textContent = "Forjando geometría...";
  luzForja.intensity = 2.0;

  try {
    const r = await fetch("/api/taller", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Revan": "1" },
      body: JSON.stringify({ orden, actual }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.detail || "No se pudo forjar el modelo");

    historial.push(actual);
    elegida = -1;
    pintar(d, true, true);
    $("orden").value = "";
    notificar(`Modelo forjado: ${d.nombre}`);
  } catch (e) {
    $("titulo").textContent = e.message || "Error de conexión";
    notificar(e.message || "Error al conectar con El Taller");
    luzForja.intensity = 0;
  } finally {
    $("crear").disabled = false;
    $("crearTexto").textContent = "FORJAR";
    $("statusLed").classList.remove("forging");
  }
}

// --- SELECCIÓN Y EDICIÓN MANUAL ---
function elegir(i) {
  if (!actual || !actual.piezas[i]) return;
  elegida = i;
  const p = actual.piezas[i];

  [...$("piezas").children].forEach((li, n) => li.classList.toggle("activa", n === i));
  modelo.children.forEach((m, n) => {
    m.material.emissive.set(n === i ? 0x4a3118 : 0x000000);
    m.children[0].material.color.set(n === i ? 0xe8a864 : 0xf5e6d3);
  });

  const editor = $("editor");
  const estabaOculto = editor.hidden;
  editor.hidden = false;
  editor.classList.remove("hidden");
  $("selectedPieceName").textContent = `#${i + 1} · ${p.nombre}`;

  if (estabaOculto) {
    springAnimate(editor, { opacity: [0, 1], y: [10, 0], scale: [0.97, 1] }, { stiffness: 380, damping: 25 });
  }

  document.querySelectorAll("#editor input").forEach((c) => {
    if (c.dataset.k === "color") {
      c.value = p.color;
    } else {
      c.value = Math.round(p[c.dataset.k][c.dataset.i] * 10) / 10;
    }
  });
}

function modificar(cambio) {
  historial.push(actual);
  const copia = structuredClone(actual);
  cambio(copia);
  pintar(copia, false, false);
}

document.querySelectorAll("#editor input").forEach((c) => {
  c.onchange = () => {
    if (elegida < 0) return;
    const i = elegida;
    const k = c.dataset.k;
    modificar((d) => {
      if (k === "color") {
        d.piezas[i].color = c.value;
      } else {
        const val = +c.value || 0;
        d.piezas[i][k][c.dataset.i] = k === "medidas" ? Math.max(0.5, val) : val;
      }
    });
    elegir(i);
  };
});

document.querySelectorAll("#colorSwatches .swatch").forEach((btn) => {
  btn.onclick = () => {
    if (elegida < 0) return;
    const i = elegida;
    const color = btn.dataset.color;
    modificar((d) => {
      d.piezas[i].color = color;
    });
    elegir(i);
  };
});

$("quitar").onclick = () => {
  if (!actual || actual.piezas.length <= 1 || elegida < 0) {
    notificar("El diseño debe conservar al menos 1 pieza");
    return;
  }
  const idx = elegida;
  elegida = -1;
  modificar((d) => d.piezas.splice(idx, 1));
  notificar("Pieza eliminada");
};

// --- SELECCIÓN DIRECTA CON RAYCASTER EN EL 3D ---
const raycaster = new THREE.Raycaster();
const puntero = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

dibujo.domElement.addEventListener("pointerdown", (e) => {
  camAnimando = false;
  downPos = { x: e.clientX, y: e.clientY };
});

dibujo.domElement.addEventListener("pointerup", (e) => {
  const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  if (dist > 5 || !modelo.children.length) return;

  puntero.x = (e.clientX / innerWidth) * 2 - 1;
  puntero.y = -(e.clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(puntero, camara);

  const impactos = raycaster.intersectObjects(modelo.children, false);
  if (impactos.length > 0) {
    const idx = modelo.children.indexOf(impactos[0].object);
    if (idx !== -1) elegir(idx);
  }
});

// --- GUARDADOS Y EXPORTACIÓN STL ---
async function api(ruta, cuerpo) {
  const r = await fetch("/api/taller" + ruta, {
    method: cuerpo ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Revan": "1" },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error("Error " + r.status);
  return r;
}

async function cargarLista() {
  try {
    const nombres = await (await api("/guardados")).json();
    $("guardados").length = 1;
    nombres.forEach((n) => $("guardados").add(new Option(n, n)));
  } catch {
    // Silencioso si aún no hay guardados
  }
}

$("guardar").onclick = async () => {
  if (!actual) return;
  const { nombre } = await (await api("/guardados", actual)).json();
  $("titulo").textContent = nombre;
  notificar(`Guardado como "${nombre}"`);
  cargarLista();
};

$("guardados").onchange = async (e) => {
  if (!e.target.value) return;
  const diseno = await (await api("/guardados/" + encodeURIComponent(e.target.value))).json();
  historial.push(actual);
  elegida = -1;
  pintar(diseno, true, true);
  notificar(`Cargado: ${diseno.nombre}`);
  e.target.value = "";
};

$("stl").onclick = async () => {
  if (!actual) return;
  const enlace = document.createElement("a");
  enlace.href = URL.createObjectURL(await (await api("/stl", actual)).blob());
  enlace.download = actual.nombre + ".stl";
  enlace.click();
  URL.revokeObjectURL(enlace.href);
  notificar(`Exportado: ${actual.nombre}.stl`);
};

// --- CONTROLES Y ATAJOS ---
$("crear").onclick = forjar;
$("orden").onkeydown = (e) => {
  if (e.key === "Enter") forjar();
};

$("despiece").onclick = () => {
  meta = meta ? 0 : 1;
  $("despiece").classList.toggle("active", Boolean(meta));
};

$("deshacer").onclick = () => {
  if (!historial.length) return;
  elegida = -1;
  pintar(historial.pop(), false, false);
  notificar("Cambio deshecho");
};

$("nuevo").onclick = () => {
  if (actual) historial.push(actual);
  meta = 0;
  $("despiece").classList.remove("active");
  pintar(null);
};

document.querySelectorAll(".cam-btn[data-cam]").forEach((btn) => {
  btn.onclick = () => {
    if (!actual) {
      centroModelo.set(0, 20, 0);
      tamModelo = 140;
    }
    enfocarVista(btn.dataset.cam);
  };
});

$("btnAutoOrbit").onclick = () => {
  orbita.autoRotate = !orbita.autoRotate;
  orbita.autoRotateSpeed = 1.6;
  $("btnAutoOrbit").classList.toggle("active", orbita.autoRotate);
};

document.querySelectorAll(".quick-chip").forEach((chip) => {
  chip.onclick = () => {
    $("orden").value = chip.dataset.orden;
    forjar();
  };
});

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && document.activeElement !== $("orden")) {
    e.preventDefault();
    $("deshacer").click();
  }
});

addEventListener("resize", () => {
  camara.aspect = innerWidth / innerHeight;
  camara.updateProjectionMatrix();
  dibujo.setSize(innerWidth, innerHeight);
});

// --- BUCLE DE RENDERIZADO ---
const reloj = new THREE.Clock();

(function animar() {
  requestAnimationFrame(animar);
  const dt = Math.min(reloj.getDelta(), 0.05);

  separado += (meta - separado) * 0.09;
  modelo.children.forEach((m) => {
    m.position.copy(m.userData.base).multiplyScalar(1 + separado * 0.85);

    if (m.userData.spawnProgress < 1) {
      if (m.userData.spawnDelay > 0) {
        m.userData.spawnDelay -= dt;
      } else {
        m.userData.spawnProgress = Math.min(1, m.userData.spawnProgress + dt * 2.6);
        const t = m.userData.spawnProgress;
        const overshoot = 1 + Math.sin(t * Math.PI) * 0.1 * (1 - t);
        const s = Math.max(0.01, (1 - Math.pow(1 - t, 3)) * overshoot);
        m.scale.setScalar(s);
      }
    }
  });

  if (scanProgreso < 1) {
    scanProgreso = Math.min(1, scanProgreso + dt * 1.15);
    planoEscaneo.position.set(centroModelo.x, scanProgreso * scanAlturaMax, centroModelo.z);
    planoEscaneo.material.opacity = Math.sin(scanProgreso * Math.PI) * 0.65;
  } else {
    planoEscaneo.material.opacity = 0;
  }

  if (luzForja.intensity > 0.01 && !$("crear").disabled) {
    luzForja.intensity *= 0.94;
  }

  if (camAnimando) {
    camara.position.lerp(camTargetPos, 0.08);
    orbita.target.lerp(camTargetLook, 0.08);
    if (camara.position.distanceTo(camTargetPos) < 0.6) {
      camAnimando = false;
    }
  }

  orbita.update();
  dibujo.render(escena, camara);
})();

iniciarMotionHUD();
cargarLista();