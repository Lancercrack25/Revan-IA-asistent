// Carga de Framer Motion JS (motion@12) con respaldo nativo WAAPI para modo offline
let motionLib = null;
try {
    motionLib = await import("https://cdn.jsdelivr.net/npm/motion@12/+esm");
} catch {
    motionLib = null;
}

const REDUCE_MOTION =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function springAnimate(target, keyframes, options = {}) {
    if (!target || REDUCE_MOTION) return;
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

    // Respaldo nativo Web Animations API (sin dependencias externas)
    elements.forEach((el, idx) => {
        const delayMs = ((options.delay || 0) + (options.stagger || 0) * idx) * 1000;
        const kf = {};
        const transforms = [];

        for (const [prop, val] of Object.entries(keyframes)) {
            if (prop === "x" || prop === "y" || prop === "scale") continue;
            kf[prop] = Array.isArray(val) ? val : [val];
        }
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
            fill: "both",
        });
    });
}

const $ = (id) => document.getElementById(id);

const state = {
    agentes: [],
    seleccionados: new Set(["coder", "creative", "inspector", "security"]),
    ultimoVeredicto: "",
    ultimoTema: "",
    hablanteActual: null,
    turnosRecibidosWS: 0,
    enSesion: false,
    ws: null,
    reconnectDelay: 1000,
};

// --- 1. CATÁLOGO Y RENDERIZADO DEL ESCENARIO ---
async function cargarAgentes() {
    try {
        const res = await fetch("/api/sala/agentes", {
            headers: { "X-Revan": "1" },
        });
        const data = await res.json();
        state.agentes = data.agentes || [];
        renderizarEscenario();
    } catch (err) {
        console.error("[Sala Agentes]: Error cargando roster:", err);
    }
}

function renderizarEscenario() {
    const ring = $("ring-agents");
    const loft = $("slot-security");
    const toggles = $("roster-toggles");

    const fragRing = document.createDocumentFragment();
    const fragToggles = document.createDocumentFragment();
    loft.innerHTML = "";

    const enMesa = state.agentes.filter((a) => a.zona !== "aislado");
    const total = enMesa.length;

    // Distribución radial matemática sin solapamientos (-90° = arriba en el centro)
    enMesa.forEach((ag, idx) => {
        const angulo = -Math.PI / 2 + (idx * 2 * Math.PI) / Math.max(total, 1);
        const rx = 38; // % radio horizontal en arena
        const ry = 37; // % radio vertical en arena
        const left = 50 + rx * Math.cos(angulo);
        const top = 50 + ry * Math.sin(angulo);

        const nodo = crearNodoAgente(ag);
        nodo.style.left = `${left.toFixed(1)}%`;
        nodo.style.top = `${top.toFixed(1)}%`;
        fragRing.appendChild(nodo);
    });

    ring.innerHTML = "";
    ring.appendChild(fragRing);

    const aislado = state.agentes.find((a) => a.zona === "aislado");
    if (aislado) {
        loft.appendChild(crearNodoAgente(aislado));
    }

    state.agentes
        .filter((a) => a.id !== "revan")
        .forEach((ag) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "roster-pill" + (state.seleccionados.has(ag.id) ? " active" : "");
            btn.style.setProperty("--ag-color", ag.color);
            btn.textContent = ag.nombre;
            btn.onclick = () => {
                if (state.enSesion) return;
                if (state.seleccionados.has(ag.id)) {
                    if (state.seleccionados.size > 2) state.seleccionados.delete(ag.id);
                } else {
                    state.seleccionados.add(ag.id);
                }
                btn.classList.toggle("active", state.seleccionados.has(ag.id));
                springAnimate(btn, { scale: [0.92, 1] }, { stiffness: 450, damping: 22 });
            };
            fragToggles.appendChild(btn);
        });

    toggles.innerHTML = "";
    toggles.appendChild(fragToggles);

    // Entrada escalonada de nodos con Framer Motion
    springAnimate(".agent-node", { opacity: [0, 1], scale: [0.85, 1] }, { stagger: 0.06, delay: 0.12 });
}

function crearNodoAgente(ag) {
    const div = document.createElement("div");
    div.className = "agent-node";
    div.id = `node-${ag.id}`;
    div.style.setProperty("--ag-color", ag.color);
    div.innerHTML = `
        <div class="agent-avatar"><i class="fa-solid ${ag.icono}"></i></div>
        <div class="agent-meta">
            <strong>${ag.nombre}</strong>
            <span>${ag.titulo}</span>
        </div>
        <div class="agent-card-popup">
            <strong style="color:${ag.color}">${ag.nombre}</strong><br>
            <span>${ag.especialidad}</span>
        </div>
    `;
    return div;
}

// --- 2. RAYOS NEURONALES SVG Y ANIMACIÓN DE HABLANTE ---
function dibujarRayoNeural(agenteId, color) {
    const svg = $("neural-beams");
    const arena = $("council-arena");
    const table = $("holo-table");
    const nodo = $(`node-${agenteId}`);
    if (!svg || !arena || !table || !nodo) return;

    const rArena = arena.getBoundingClientRect();
    const rTable = table.getBoundingClientRect();
    const rNodo = nodo.getBoundingClientRect();

    const x1 = rNodo.left + rNodo.width / 2 - rArena.left;
    const y1 = rNodo.top + rNodo.height / 2 - rArena.top;
    const x2 = rTable.left + rTable.width / 2 - rArena.left;
    const y2 = rTable.top + rTable.height / 2 - rArena.top;

    svg.setAttribute("viewBox", `0 0 ${rArena.width} ${rArena.height}`);
    svg.innerHTML = `
        <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="beam-line" style="color:${color}; stroke:${color};" />
        <circle cx="${x1}" cy="${y1}" r="5" fill="${color}" />
        <circle cx="${x2}" cy="${y2}" r="6" fill="${color}" opacity="0.85" />
    `;
}

function activarHablante(agenteId, color, nombre) {
    state.hablanteActual = { agenteId, color };
    document.querySelectorAll(".agent-node").forEach((n) => n.classList.remove("speaking"));

    const nodo = $(`node-${agenteId}`);
    if (nodo) {
        nodo.classList.add("speaking");
        const avatar = nodo.querySelector(".agent-avatar");
        springAnimate(avatar, { scale: [1, 1.22, 1] }, { stiffness: 380, damping: 18 });
    }

    // Pulso en el núcleo de la mesa con el color del agente activo
    const pulse = $("table-pulse");
    const table = $("holo-table");
    const speakerTag = $("core-speaker-tag");
    if (pulse && color) {
        pulse.style.borderColor = color;
        springAnimate(pulse, { scale: [0.85, 1.25], opacity: [0.85, 0] }, { duration: 0.75 });
    }
    if (table && color) {
        table.style.boxShadow = `0 0 42px ${color}44, inset 0 0 26px ${color}33`;
    }
    if (speakerTag && nombre) {
        speakerTag.textContent = `EN TURNO // ${nombre}`;
        speakerTag.style.color = color;
    }

    dibujarRayoNeural(agenteId, color);
}

// --- 3. RENDER DE MENSAJES EN EL FEED ---
function agregarMensajeSala(turno) {
    const feed = $("feed-messages");
    const vacio = $("empty-feed");
    if (vacio) vacio.remove();

    activarHablante(turno.agente_id, turno.color, turno.nombre);

    const card = document.createElement("div");
    card.className = "msg-bubble" + (turno.es_veredicto ? " veredicto" : "");
    card.style.setProperty("--ag-color", turno.color);

    const etiquetaRonda = turno.es_veredicto
        ? "RESOLUCIÓN DEL CONSEJO"
        : turno.ronda === 0
          ? "APERTURA"
          : `RONDA ${turno.ronda}`;

    card.innerHTML = `
        <div class="msg-head">
            <strong>${turno.nombre}</strong>
            <span>${etiquetaRonda}</span>
        </div>
        <div class="msg-body"></div>
    `;
    card.querySelector(".msg-body").textContent = turno.texto;
    feed.appendChild(card);

    springAnimate(
        card,
        { opacity: [0, 1], y: [16, 0], scale: [0.97, 1] },
        { stiffness: 340, damping: 26 }
    );

    feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });

    if (turno.es_veredicto) {
        state.ultimoVeredicto = turno.texto;
        const actions = $("verdict-actions");
        const copyBtn = $("btn-copiar-veredicto");
        actions.hidden = false;
        if (copyBtn) copyBtn.hidden = false;
        springAnimate(actions, { opacity: [0, 1], y: [10, 0] }, { stiffness: 320, damping: 24 });
    }
}

// --- 4. CONVOCATORIA AL CONSEJO ---
function setEstadoUI(activo, textoEstado) {
    state.enSesion = activo;
    $("btn-convocar").disabled = activo;
    $("thinking-banner").hidden = !activo;
    $("sala-status-text").textContent = textoEstado;
    $("sala-status-pill").classList.toggle("live", activo);
}

async function convocarConsejo() {
    if (state.enSesion) return;
    const input = $("sala-tema-input");
    const tema = input.value.trim();
    if (!tema) {
        springAnimate(".prompt-bar", { x: [-6, 6, -4, 4, 0] }, { duration: 0.35 });
        input.focus();
        return;
    }

    state.ultimoTema = tema;
    state.ultimoVeredicto = "";
    state.turnosRecibidosWS = 0;

    $("verdict-actions").hidden = true;
    $("btn-copiar-veredicto").hidden = true;
    $("active-topic-display").textContent = tema;
    $("thinking-text").textContent = "Convocando subrutinas a la mesa...";
    setEstadoUI(true, "DELIBERANDO...");

    try {
        const res = await fetch("/api/sala/deliberar", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Revan": "1",
            },
            body: JSON.stringify({
                tema,
                participantes: Array.from(state.seleccionados),
                rondas: Number($("select-rondas").value || 2),
            }),
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || "No se pudo completar la deliberación.");
        }

        // Respaldo: si el WebSocket no entregó los turnos en vivo, los pintamos aquí
        if (state.turnosRecibidosWS === 0 && Array.isArray(data.mensajes)) {
            $("feed-messages").innerHTML = "";
            data.mensajes.forEach(agregarMensajeSala);
        }

        setEstadoUI(false, "CONSENSO ALCANZADO");
    } catch (err) {
        setEstadoUI(false, "ERROR DE ENLACE");
        alert(err.message);
    } finally {
        setTimeout(() => {
            document.querySelectorAll(".agent-node").forEach((n) => n.classList.remove("speaking"));
            $("neural-beams").innerHTML = "";
            state.hablanteActual = null;
        }, 2800);
    }
}

// --- 5. WEBSOCKET CON RECONEXIÓN AUTOMÁTICA ---
function conectarWS() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    state.ws = ws;

    ws.onopen = () => {
        state.reconnectDelay = 1000;
    };

    ws.onmessage = (ev) => {
        try {
            const msg = JSON.parse(ev.data);
            if (msg.tipo === "sala_inicio") {
                state.turnosRecibidosWS = 0;
                $("feed-messages").innerHTML = "";
                $("active-topic-display").textContent = msg.tema || "";
                $("thinking-text").textContent = "REVAN abriendo la sesión del Consejo...";
                setEstadoUI(true, "DELIBERANDO...");
            } else if (msg.tipo === "sala_turno") {
                state.turnosRecibidosWS += 1;
                $("thinking-text").textContent = `${msg.nombre} intervino · Analizando siguiente réplica...`;
                agregarMensajeSala(msg);
            } else if (msg.tipo === "sala_fin") {
                setEstadoUI(false, "CONSENSO ALCANZADO");
            }
        } catch {
            // Ignora mensajes de otros módulos en el canal /ws unificado
        }
    };

    ws.onclose = () => {
        setTimeout(conectarWS, state.reconnectDelay);
        state.reconnectDelay = Math.min(state.reconnectDelay * 1.8, 10000);
    };
}

// --- 6. MICRO-INTERACCIONES Y EVENTOS UI ---
function initSpotlightYBotones() {
    let rafId = null;
    document.querySelectorAll(".spotlight-surface").forEach((surface) => {
        surface.addEventListener("pointermove", (e) => {
            if (rafId) return;
            rafId = requestAnimationFrame(() => {
                const rect = surface.getBoundingClientRect();
                surface.style.setProperty("--mx", `${e.clientX - rect.left}px`);
                surface.style.setProperty("--my", `${e.clientY - rect.top}px`);
                rafId = null;
            });
        });
    });

    document.addEventListener("pointerdown", (e) => {
        const btn = e.target.closest("[data-tactile]");
        if (btn) springAnimate(btn, { scale: [0.95, 1] }, { stiffness: 450, damping: 24 });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    // Animación inicial de paneles con Framer Motion
    springAnimate('[data-motion="header"]', { opacity: [0, 1], y: [-12, 0] }, { duration: 0.45 });
    springAnimate('[data-motion="panel"]', { opacity: [0, 1], y: [14, 0] }, { stagger: 0.08, delay: 0.08 });
    springAnimate('[data-motion="footer"]', { opacity: [0, 1], y: [12, 0] }, { delay: 0.18 });

    initSpotlightYBotones();
    cargarAgentes();
    conectarWS();

    $("btn-convocar").onclick = convocarConsejo;
    $("sala-tema-input").addEventListener("keydown", (e) => {
        if (e.key === "Enter") convocarConsejo();
    });

    // Chips de sugerencia rápida
    document.querySelectorAll(".quick-chip").forEach((chip) => {
        chip.onclick = () => {
            $("sala-tema-input").value = chip.dataset.prompt || "";
            convocarConsejo();
        };
    });

    // Limpiar mesa
    $("btn-limpiar-sala").onclick = () => {
        if (state.enSesion) return;
        $("feed-messages").innerHTML = `
            <div class="empty-feed" id="empty-feed">
                <i class="fa-solid fa-users-viewfinder empty-icon"></i>
                <p>Mesa despejada. Plantea un nuevo reto para convocar al Consejo.</p>
            </div>`;
        $("verdict-actions").hidden = true;
        $("btn-copiar-veredicto").hidden = true;
        $("neural-beams").innerHTML = "";
        $("core-speaker-tag").textContent = "NÚCLEO DE DELIBERACIÓN";
        $("core-speaker-tag").style.color = "";
        $("active-topic-display").textContent = "Esperando directiva...";
        setEstadoUI(false, "EN ESPERA");
    };

    // Copiar veredicto al portapapeles
    $("btn-copiar-veredicto").onclick = async () => {
        if (!state.ultimoVeredicto) return;
        await navigator.clipboard.writeText(state.ultimoVeredicto);
        const icon = $("btn-copiar-veredicto").querySelector("i");
        icon.className = "fa-solid fa-check";
        setTimeout(() => {
            icon.className = "fa-regular fa-copy";
        }, 1500);
    };

    // Transferir resolución al Coder Agent o al Taller 3D
    $("btn-enviar-coder").onclick = () => {
        sessionStorage.setItem(
            "revan_prefill_coder",
            `Implementa esta resolución del Consejo sobre "${state.ultimoTema}":\n${state.ultimoVeredicto}`
        );
        window.location.href = "/coder";
    };

    $("btn-enviar-taller").onclick = () => {
        sessionStorage.setItem(
            "revan_prefill_taller",
            `${state.ultimoTema}: ${state.ultimoVeredicto}`
        );
        window.location.href = "/modulos/taller";
    };

    // Recalcular rayo SVG si cambia el tamaño de ventana
    window.addEventListener("resize", () => {
        if (state.hablanteActual) {
            dibujarRayoNeural(state.hablanteActual.agenteId, state.hablanteActual.color);
        }
    });

    // Auto-inicio si se abrió desde un comando de voz con ?tema=...
    const temaInicial = new URLSearchParams(location.search).get("tema");
    if (temaInicial) {
        $("sala-tema-input").value = temaInicial;
        setTimeout(convocarConsejo, 450);
    }
});