(() => {
  "use strict";

  const MAX_BYTES = 25 * 1024 * 1024;

  const state = {
    archivoActual: null,
    reporteTextoCrudo: "",
    reporteNombreArchivo: "",
    historialSesion: [],
  };

  const dom = {
    dropzone: document.getElementById("dropzone"),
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
    reportPlaceholder: document.getElementById("reportPlaceholder"),
    reportContent: document.getElementById("reportContent"),
    reportFilePill: document.getElementById("reportFilePill"),
    reportFooterMeta: document.getElementById("reportFooterMeta"),
    metaStatus: document.getElementById("metaStatus"),
    metaDuration: document.getElementById("metaDuration"),
    btnCopy: document.getElementById("btnCopy"),
    btnExport: document.getElementById("btnExport"),
  };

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

  function setStage(num, estadoClase, etiqueta) {
    const card = document.getElementById(`stage${num}`);
    const status = document.getElementById(`stage${num}Status`);
    card.classList.remove("running", "done", "error");
    if (estadoClase) card.classList.add(estadoClase);
    status.textContent = etiqueta;
  }

  function resetStages() {
    setStage(1, null, "en espera");
    setStage(2, null, "en espera");
    setStage(3, null, "en espera");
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

    const pct = Math.min(100, Math.max(4, (file.size / MAX_BYTES) * 100));
    dom.sizeBarFill.style.width = `${pct}%`;

    dom.dropzone.hidden = true;
    dom.dropzone.classList.add("hidden");
    dom.fileCard.hidden = false;
    dom.fileCard.classList.remove("hidden");

    dom.btnAnalyze.disabled = false;
    dom.btnAnalyze.classList.add("ready");
    dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
    resetStages();
  }

  function limpiarArchivo() {
    state.archivoActual = null;
    dom.fileInput.value = "";
    dom.fileCard.hidden = true;
    dom.fileCard.classList.add("hidden");
    dom.dropzone.hidden = false;
    dom.dropzone.classList.remove("hidden");

    dom.btnAnalyze.disabled = true;
    dom.btnAnalyze.classList.remove("ready", "loading");
    dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
    resetStages();
  }

  function mostrarReporte(nombre, texto, duracionSeg, idxHistorial = null) {
    state.reporteTextoCrudo = texto;
    state.reporteNombreArchivo = nombre;

    dom.reportPlaceholder.hidden = true;
    dom.reportPlaceholder.classList.add("hidden");
    dom.reportContent.hidden = false;
    dom.reportContent.classList.remove("hidden");
    dom.reportContent.innerHTML = renderMarkdownSeguro(texto);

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
    });
  }

  async function analizarArchivo() {
    if (!state.archivoActual || dom.btnAnalyze.classList.contains("loading")) return;

    const archivo = state.archivoActual;
    const inicio = performance.now();

    dom.btnAnalyze.disabled = true;
    dom.btnAnalyze.classList.add("loading");
    dom.btnAnalyzeText.textContent = "ANALIZANDO...";

    setStage(1, "running", "identificando...");
    setStage(2, null, "pendiente");
    setStage(3, null, "pendiente");

    const t1 = setTimeout(() => {
      setStage(1, "done", "verificado");
      setStage(2, "running", "escaneando...");
    }, 350);

    const t2 = setTimeout(() => {
      setStage(2, "done", "limpio");
      setStage(3, "running", "procesando IA...");
    }, 800);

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

      agregarAHistorial(archivo.name, data.respuesta, duracion);
      mostrarReporte(archivo.name, data.respuesta, duracion, 0);
    } catch (err) {
      clearTimeout(t1);
      clearTimeout(t2);
      setStage(3, "error", "interrumpido");
      dom.reportPlaceholder.hidden = true;
      dom.reportPlaceholder.classList.add("hidden");
      dom.reportContent.hidden = false;
      dom.reportContent.classList.remove("hidden");
      dom.reportContent.innerHTML = `<p class="report-error"><strong>Error de análisis:</strong> ${err.message}</p>`;
    } finally {
      dom.btnAnalyze.disabled = false;
      dom.btnAnalyze.classList.remove("loading");
      dom.btnAnalyze.classList.add("ready");
      dom.btnAnalyzeText.textContent = "REVISAR Y ANALIZAR";
    }
  }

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
        dom.dropzone.classList.add("dragover");
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      dom.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dom.dropzone.classList.remove("dragover");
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

  inicializarEventos();
})();