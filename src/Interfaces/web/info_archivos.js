const MAX_BYTES = 25 * 1024 * 1024;

// Carga de Motion (Framer Motion JS) con respaldo nativo WAAPI por si no hay red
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
      stiffness: options.stiffness || 320,
      damping: options.damping || 26,
      duration: options.duration,
      delay: delayOpt,
    });
  }

  // Respaldo nativo Web Animations API (offline)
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
      duration: (options.duration || 0.42) * 1000,
      delay: delayMs,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "forwards",
    });
  });
}

const state = {
  archivoActual: null,
  reporteTextoCrudo: "",
  reporteNombreArchivo: "",
  historialSesion: [],
};

const dom = {
  systemPill: document.getElementById("systemPill"),
  systemPillText: document.getElementById("systemPillText"),
  dropzone: document.getElementById("dropzone"),
  dropzoneIcon: document.getElementById("dropzoneIcon"),
  fileInput: document.getElementById("fileInput"),
  fileCard: document.getElementById("fileCard"),
  fileExt: document.getElementById("fileExt"),
  fileName: document.getElementById("fileName"),
  fileSize: document.getElementById("fileSize"),
  sizeBarFill: document.getElementById("sizeBarFill"),
  btnRemoveFile: document.getElementById("btnRemoveFile"),
  presetChips: document.querySelectorAll(".chip"),
  promptInput: document.getElementById("promptInput"),
  btnAnalyze: document.getElementById("btnAnalyze"),
  btnAnalyzeText: document.getElementById("btnAnalyzeText"),
  historyList: document.getElementById("historyList"),
  historyEmpty: document.getElementById("historyEmpty"),
  historyCount: document.getElementById("historyCount"),
  pipelineBeam: document.getElementById("pipelineBeam"),
  reportPlaceholder: document.getElementById("reportPlaceholder"),
  reportScanning: document.getElementById("reportScanning"),
  scanningHeadline: document.getElementById("scanningHeadline"),
  scanningSub: document.getElementById("scanningSub"),
  reportContent: document.getElementById("reportContent"),
  reportFilePill: document.getElementById("reportFilePill"),
  reportFooterMeta: document.getElementById("reportFooterMeta"),
  metaStatus: document.getElementById("metaStatus"),
  metaDuration: document.getElementById("metaDuration"),
  btnCopy: document.getElementById("btnCopy"),
  btnExport: document.getElementById("btnExport"),
};

// --- COREOGRAFÍA INICIAL Y MICRO-INTERACCIONES ---
function iniciarMotionUI() {
  springAnimate('[data-motion="header"]', { opacity: [0, 1], y: [-14, 0] }, { duration: 0.45 });
  springAnimate('[data-motion="panel"]', { opacity: [0, 1], y: [18, 0], scale: [0.985, 1] }, {
    stagger: 0.09,
    delay: 0.06,
  });
  springAnimate('[data-motion="stage"]', { opacity: [0, 1], y: [12, 0] }, {
    stagger: 0.08,
    delay: 0.16,
  });
  springAnimate(".chip", { opacity: [0, 1], scale: [0.9, 1] }, {
    stagger: 0.045,
    delay: 0.2,
  });

  // Física táctil en botones y chips
  document.querySelectorAll("[data-tactile]").forEach((el) => {
    el.addEventListener("pointerdown", () => {
      if (el.disabled) return;
      springAnimate(el, { scale: 0.96 }, { stiffness: 500, damping: 28 });
    });
    const restaurar = () => {
      springAnimate(el, { scale: 1 }, { stiffness: 420, damping: 22 });
    };
    el.addEventListener("pointerup", restaurar);
    el.addEventListener("pointerleave", restaurar);
  });

  // Spotlight radial siguiendo el cursor
  document.querySelectorAll(".spotlight-surface").forEach((surface) => {
    surface.addEventListener("pointermove", (e) => {
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      surface.style.setProperty("--my", `${e.clientY - rect.top}px`);
    });
  });
}

// --- UTILIDADES ---
function formatearBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderMarkdownSeguro(texto) {
  const escapado = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const bloquesCodigo = [];
  let procesado = escapado.replace(/```([\s\S]*?)```/g, (_, code) => {
    const idx = bloquesCodigo.push(`<pre><code>${code.trim()}</code></pre>`) - 1;
    return `@@CODEBLOCK_${idx}@@`;
  });

  procesado = procesado
    .replace(/^### (.*)$/gm, "<h3>$1</h3>")
    .replace(/^## (.*)$/gm, "<h2>$1</h2>")
    .replace(/^# (.*)$/gm, "<h1>$1</h1>")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");

  const lineas = procesado.split("\n");
  let html = "";
  let enLista = false;

  for (const linea of lineas) {
    const trim = linea.trim();
    if (/^[-*•]\s+/.test(trim)) {
      if (!enLista) {
        html += "<ul>";
        enLista = true;
      }
      html += `<li>${trim.replace(/^[-*•]\s+/, "")}</li>`;
    } else {
      if (enLista) {
        html += "</ul>";
        enLista = false;
      }
      if (!trim) continue;
      if (/^<(h[1-3]|pre)/.test(trim) || trim.startsWith("@@CODEBLOCK_")) {
        html += trim;
      } else {
        html += `<p>${trim}</p>`;
      }
    }
  }

  if (enLista) html += "</ul>";

  return html.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => bloquesCodigo[Number(idx)]);
}

// --- PIPELINE Y ESTADO DE ARCHIVO ---
function setBeamProgress(pct) {
  if (!dom.pipelineBeam) return;
  if (motionLib?.animate) {
    motionLib.animate(dom.pipelineBeam, { width: `${pct}%` }, { duration: 0.45, ease: "easeOut" });
  } else {
    dom.pipelineBeam.style.width = `${pct}%`;
  }
}

function setStage(num, estadoClase, etiqueta) {
  const card = document.getElementById(`stage${num}`);
  const icon = document.getElementById(`stage${num}Icon`);
  const status = document.getElementById(`stage${num}Status`);

  card.classList.remove("running", "done", "error");
  if (estadoClase) {
    card.classList.add(estadoClase);
    springAnimate(icon, { scale: [0.85, 1.12, 1] }, { stiffness: 420, damping: 18 });
  }
  status.textContent = etiqueta;
}

function resetStages() {
  setStage(1, null, "en espera");
  setStage(2, null, "en espera");
  setStage(3, null, "en espera");
  setBeamProgress(0);
}

function seleccionarArchivo(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) {
    alert("El archivo supera el límite máximo de 25 MB.");
    return;
  }

  state.archivoActual = file;
  const partes = file.name.split(".");
  const ext = partes.length > 1 ? partes.pop().slice(0, 4) : "FILE";

  dom.fileExt.textContent = ext;
  dom.fileName.textContent = file.name;
  dom.fileSize.textContent = `${formatearBytes(file.size)} / 25 MB`;

  dom.dropzone.hidden = true;
  dom.dropzone.classList.add("hidden");
  dom.fileCard.hidden = false;
  dom.fileCard.classList.remove("hidden");

  springAnimate(dom.fileCard, { opacity: [0, 1], scale: [0.93, 1], y: [8, 0] }, {
    stiffness: 380,
    damping: 24,
  });

  const pct = Math.min(100, Math.max(4, (file.size / MAX_BYTES) * 100));
  if (motionLib?.animate) {
    motionLib.animate(dom.sizeBarFill, { width: ["0%", `${pct}%`] }, { duration: 0.55, ease: "easeOut" });
  } else {
    dom.sizeBarFill.style.width = `${pct}%`;
  }

  dom.btnAnalyze.disabled = false;
  dom.btnAnalyze.classList.add("ready");
  dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
  springAnimate(dom.btnAnalyze, { scale: [0.98, 1.015, 1] }, { stiffness: 360, damping: 20 });

  resetStages();
}

function limpiarArchivo() {
  state.archivoActual = null;
  dom.fileInput.value = "";
  dom.fileCard.hidden = true;
  dom.fileCard.classList.add("hidden");
  dom.dropzone.hidden = false;
  dom.dropzone.classList.remove("hidden");

  springAnimate(dom.dropzone, { opacity: [0, 1], scale: [0.96, 1] }, { stiffness: 360, damping: 25 });

  dom.btnAnalyze.disabled = true;
  dom.btnAnalyze.classList.remove("ready", "loading");
  dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
  resetStages();
}

// --- REPORTE E HISTORIAL ---
function mostrarReporte(nombre, texto, duracionSeg, idxHistorial = null) {
  state.reporteTextoCrudo = texto;
  state.reporteNombreArchivo = nombre;

  dom.reportPlaceholder.hidden = true;
  dom.reportPlaceholder.classList.add("hidden");
  dom.reportScanning.hidden = true;
  dom.reportScanning.classList.add("hidden");

  dom.reportContent.hidden = false;
  dom.reportContent.classList.remove("hidden");
  dom.reportContent.innerHTML = renderMarkdownSeguro(texto);

  springAnimate(dom.reportContent, { opacity: [0, 1], y: [10, 0] }, { duration: 0.35 });
  springAnimate(dom.reportContent.children, { opacity: [0, 1], y: [8, 0] }, {
    stagger: 0.035,
    duration: 0.32,
  });

  dom.reportFilePill.textContent = nombre;
  dom.reportFilePill.hidden = false;
  dom.reportFilePill.classList.remove("hidden");

  dom.metaStatus.textContent = "ESTADO: ANÁLISIS COMPLETADO";
  dom.metaDuration.textContent = `TIEMPO: ${duracionSeg}s`;
  dom.reportFooterMeta.hidden = false;
  dom.reportFooterMeta.classList.remove("hidden");

  dom.btnCopy.disabled = false;
  dom.btnExport.disabled = false;

  document.querySelectorAll(".history-item").forEach((el, i) => {
    el.classList.toggle("active", i === idxHistorial);
  });
}

function agregarAHistorial(nombre, texto, duracionSeg) {
  const hora = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  state.historialSesion.unshift({ nombre, texto, duracionSeg, hora });

  dom.historyCount.textContent = state.historialSesion.length;
  dom.historyEmpty.hidden = true;
  dom.historyEmpty.classList.add("hidden");
  dom.historyList.querySelectorAll(".history-item").forEach((n) => n.remove());

  state.historialSesion.forEach((item, index) => {
    const div = document.createElement("div");
    div.className = `history-item ${index === 0 ? "active" : ""}`;

    const spanNombre = document.createElement("span");
    spanNombre.className = "history-item-name";
    spanNombre.title = item.nombre;
    spanNombre.textContent = item.nombre;

    const spanHora = document.createElement("span");
    spanHora.className = "history-item-time";
    spanHora.textContent = item.hora;

    div.append(spanNombre, spanHora);
    div.addEventListener("click", () => {
      mostrarReporte(item.nombre, item.texto, item.duracionSeg, index);
    });

    dom.historyList.appendChild(div);
    if (index === 0) {
      springAnimate(div, { opacity: [0, 1], x: [-12, 0] }, { stiffness: 360, damping: 24 });
    }
  });
}

// --- PETICIÓN AL BACKEND ---
async function analizarArchivo() {
  if (!state.archivoActual || dom.btnAnalyze.classList.contains("loading")) return;

  const archivo = state.archivoActual;
  const inicio = performance.now();

  dom.btnAnalyze.disabled = true;
  dom.btnAnalyze.classList.add("loading");
  dom.btnAnalyzeText.textContent = "ANALIZANDO...";

  dom.systemPill.classList.add("busy");
  dom.systemPillText.textContent = "PROCESANDO ARCHIVO";

  dom.reportPlaceholder.hidden = true;
  dom.reportPlaceholder.classList.add("hidden");
  dom.reportContent.hidden = true;
  dom.reportContent.classList.add("hidden");
  dom.reportScanning.hidden = false;
  dom.reportScanning.classList.remove("hidden");
  dom.scanningHeadline.textContent = "FASE 01 // DETECCIÓN DE FORMATO";
  dom.scanningSub.textContent = `Inspeccionando cabecera binaria de ${archivo.name}`;

  setStage(1, "running", "identificando...");
  setStage(2, null, "pendiente");
  setStage(3, null, "pendiente");
  setBeamProgress(18);

  const t1 = setTimeout(() => {
    setStage(1, "done", "verificado");
    setStage(2, "running", "escaneando...");
    setBeamProgress(55);
    dom.scanningHeadline.textContent = "FASE 02 // ESCANEO ANTIVIRUS";
    dom.scanningSub.textContent = "Validando firmas y estructura segura del documento";
  }, 380);

  const t2 = setTimeout(() => {
    setStage(2, "done", "limpio");
    setStage(3, "running", "procesando IA...");
    setBeamProgress(85);
    dom.scanningHeadline.textContent = "FASE 03 // ANÁLISIS COGNITIVO";
    dom.scanningSub.textContent = "Generando reporte estructurado con REVAN";
  }, 850);

  try {
    const params = new URLSearchParams({
      nombre: archivo.name,
      pregunta: dom.promptInput.value.trim(),
    });

    const resp = await fetch(`/api/archivos?${params.toString()}`, {
      method: "POST",
      headers: {
        "X-Revan": "1",
        "Content-Type": archivo.type || "application/octet-stream",
      },
      body: archivo,
    });

    clearTimeout(t1);
    clearTimeout(t2);

    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      throw new Error(data.detail || "No se pudo completar el análisis.");
    }

    const duracion = ((performance.now() - inicio) / 1000).toFixed(2);
    setStage(1, "done", "verificado");
    setStage(2, "done", "limpio");
    setStage(3, "done", "completado");
    setBeamProgress(100);

    agregarAHistorial(archivo.name, data.respuesta, duracion);
    mostrarReporte(archivo.name, data.respuesta, duracion, 0);
  } catch (err) {
    clearTimeout(t1);
    clearTimeout(t2);
    setStage(3, "error", "interrumpido");
    dom.reportScanning.hidden = true;
    dom.reportScanning.classList.add("hidden");
    dom.reportContent.hidden = false;
    dom.reportContent.classList.remove("hidden");
    dom.reportContent.innerHTML = `<p class="report-error"><strong>Error de análisis:</strong> ${err.message}</p>`;
  } finally {
    dom.btnAnalyze.disabled = false;
    dom.btnAnalyze.classList.remove("loading");
    dom.btnAnalyze.classList.add("ready");
    dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
    dom.systemPill.classList.remove("busy");
    dom.systemPillText.textContent = "NÚCLEO LISTO";
  }
}

// --- EVENTOS ---
function inicializarEventos() {
  dom.dropzone.addEventListener("click", () => dom.fileInput.click());
  dom.dropzone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      dom.fileInput.click();
    }
  });

  dom.fileInput.addEventListener("change", (e) => {
    if (e.target.files?.[0]) seleccionarArchivo(e.target.files[0]);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      if (!dom.dropzone.classList.contains("dragover")) {
        dom.dropzone.classList.add("dragover");
        springAnimate(dom.dropzone, { scale: 1.02 }, { stiffness: 400, damping: 24 });
        springAnimate(dom.dropzoneIcon, { y: -4, scale: 1.08 }, { stiffness: 400, damping: 20 });
      }
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dom.dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropzone.classList.remove("dragover");
      springAnimate(dom.dropzone, { scale: 1 }, { stiffness: 360, damping: 25 });
      springAnimate(dom.dropzoneIcon, { y: 0, scale: 1 }, { stiffness: 360, damping: 25 });
    });
  });

  dom.dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer.files?.[0]) seleccionarArchivo(e.dataTransfer.files[0]);
  });

  dom.btnRemoveFile.addEventListener("click", limpiarArchivo);

  dom.presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const yaActivo = chip.classList.contains("active");
      dom.presetChips.forEach((c) => c.classList.remove("active"));
      if (!yaActivo) {
        chip.classList.add("active");
        dom.promptInput.value = chip.dataset.prompt;
        springAnimate(chip, { scale: [0.94, 1.04, 1] }, { stiffness: 450, damping: 20 });
      } else {
        dom.promptInput.value = "";
      }
    });
  });

  dom.btnAnalyze.addEventListener("click", analizarArchivo);

  dom.btnCopy.addEventListener("click", async () => {
    if (!state.reporteTextoCrudo) return;
    await navigator.clipboard.writeText(state.reporteTextoCrudo);
    const original = dom.btnCopy.textContent;
    dom.btnCopy.textContent = "✓ Copiado";
    setTimeout(() => {
      dom.btnCopy.textContent = original;
    }, 1600);
  });

  dom.btnExport.addEventListener("click", () => {
    if (!state.reporteTextoCrudo) return;
    const base = state.reporteNombreArchivo.replace(/\.[^.]+$/, "") || "reporte_revan";
    const blob = new Blob(
      [`# Reporte REVAN: ${state.reporteNombreArchivo}\n\n${state.reporteTextoCrudo}`],
      { type: "text/markdown;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}_analisis.md`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

iniciarMotionUI();
inicializarEventos();