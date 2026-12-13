let ws = null;
let reconnectTimer = null;
const BASE_URL = window.location.origin;

const SOUND_PATHS = {
    hover: `${BASE_URL}/src/Sounds/welcome/hovers.mp3`,
    click: `${BASE_URL}/src/Sounds/welcome/clicks.mp3`,
    section: `${BASE_URL}/src/Sounds/welcome/sections.mp3`
};

let userInteracted = false;
const AUDIO_CACHE = {
    hover: new Audio(SOUND_PATHS.hover),
    click: new Audio(SOUND_PATHS.click),
    section: new Audio(SOUND_PATHS.section),
};
Object.values(AUDIO_CACHE).forEach(a => { a.preload = 'auto'; });

function unlockAudioEngine() {
    if (userInteracted) return;
    userInteracted = true;

    const dummy = AUDIO_CACHE.click.cloneNode();
    dummy.volume = 0.01;
    dummy.play().then(() => dummy.pause()).catch(() => {});

    window.removeEventListener('pointerdown', unlockAudioEngine);
    window.removeEventListener('keydown', unlockAudioEngine);
}

window.addEventListener('pointerdown', unlockAudioEngine);
window.addEventListener('keydown', unlockAudioEngine);

// Reproduce audio normal (Hover/Section)
function playDirectSound(type, volume = 0.8) {
    if (!AUDIO_CACHE[type]) return;
    try {
        const snd = AUDIO_CACHE[type].cloneNode();
        snd.volume = volume;
        snd.play().catch(() => {});
    } catch (e) {}
}

// Reproduce Clic de forma garantizada y ejecuta un callback al terminar o iniciar
function playClickAndNavigate(callbackUrl = null) {
    unlockAudioEngine();

    try {
        const clickAudio = AUDIO_CACHE.click.cloneNode();
        clickAudio.volume = 1.1;

        if (callbackUrl) {
            let navigated = false;

            const goToPage = () => {
                if (!navigated) {
                    navigated = true;
                    window.location.href = callbackUrl;
                }
            };

            clickAudio.play().then(() => {
                setTimeout(goToPage, 180);
            }).catch(() => {
                goToPage();
            });

            setTimeout(goToPage, 250);
        } else {
            clickAudio.play().catch(() => {});
        }
    } catch (e) {
        if (callbackUrl) window.location.href = callbackUrl;
    }
}

function playHoverSFX() { playDirectSound('hover', 0.6); }
function playSectionSFX() { playDirectSound('click', 0.8); }

document.addEventListener("DOMContentLoaded", () => {
    initParticles();
    initTilt();
    setupModuleNavigation();
    setupInputEvents();
    conectarWebSocket();
    startMetricsSimulation();
    setupGlobalAudioListeners();
    entradaEscalonada();

    const currentPath = window.location.pathname;
    const isDashboard = currentPath === "/" || currentPath === "/index.html";

    if (!isDashboard) {
        setTimeout(() => {
            playSectionSFX();
        }, 150);
    }
});

let currentHoveredElement = null;
let estadoRevanDash = "";
let colorEstadoDash = "";

function setupGlobalAudioListeners() {
    // 1. HOVER ÚNICO
    document.addEventListener('mouseover', (e) => {
        const target = e.target.closest('button, a, .card, .module-card, .keyword-card, .hud-btn, .btn-back, [onclick]');

        if (target && target !== currentHoveredElement) {
            currentHoveredElement = target;
            playHoverSFX();
        } else if (!target) {
            currentHoveredElement = null;
        }
    });

    document.addEventListener('mouseout', (e) => {
        const target = e.target.closest('button, a, .card, .module-card, .keyword-card, .hud-btn, .btn-back, [onclick]');
        if (target && e.relatedTarget && !target.contains(e.relatedTarget)) {
            currentHoveredElement = null;
        }
    });

    // 2. INTERCEPTOR DE CLICS PARA ELEMENTOS QUE NO REDIRIGEN
    document.addEventListener('pointerdown', (e) => {
        unlockAudioEngine();
        const target = e.target.closest('button, .hud-btn, .btn-back, [onclick]');
        const isLink = e.target.closest('a, .module-card');

        if (target && !isLink) {
            playClickAndNavigate(null);
        }
    }, true);

    // 3. INTERCEPTOR DE ENLACES INTERNOS (respeta target="_blank" como Google Maps)
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (link && link.href && !link.href.startsWith('#') && link.target !== '_blank') {
            e.preventDefault();
            e.stopPropagation();
            playClickAndNavigate(link.href);
        }
    }, true);
}

function initParticles() {
    if (typeof particlesJS !== "undefined" && document.getElementById("particles-js")) {
        particlesJS("particles-js", {
            particles: {
                number: { value: 50, density: { enable: true, value_area: 900 } },
                color: { value: "#00f0ff" },
                shape: { type: "circle" },
                opacity: { value: 0.2, random: true },
                size: { value: 2, random: true },
                line_linked: {
                    enable: true,
                    distance: 130,
                    color: "#00f0ff",
                    opacity: 0.12,
                    width: 1
                },
                move: {
                    enable: true,
                    speed: 1,
                    direction: "none",
                    random: true,
                    out_mode: "out"
                }
            },
            interactivity: {
                detect_on: "canvas",
                events: {
                    onhover: { enable: true, mode: "grab" },
                    onclick: { enable: true, mode: "push" }
                }
            },
            retina_detect: true
        });
    }
}

function initTilt() {
    if (typeof VanillaTilt !== "undefined") {
        VanillaTilt.init(document.querySelectorAll("[data-tilt]"), {
            max: 6,
            speed: 300,
            glare: true,
            "max-glare": 0.15,
            scale: 1.01
        });
    }
}

// CAMBIO DE VISTAS EN SPA (Vista Táctica, Esfera 3D, World Explorer)
function switchView(vista) {
    playSectionSFX();

    const panels = document.querySelectorAll('.view-panel');
    panels.forEach(p => p.classList.remove('active'));

    const buttons = document.querySelectorAll('.hud-switcher .nav-btn');
    buttons.forEach(b => b.classList.remove('active'));

    const targetPanel = document.getElementById(`view-${vista}`);
    const targetBtn = document.getElementById(`btn-${vista}`);

    if (targetPanel) targetPanel.classList.add('active');
    if (targetBtn) targetBtn.classList.add('active');

    if (vista === "esfera") {
        const iframe = document.getElementById("iframe-esfera");
        if (iframe && !iframe.getAttribute("src")) {
            iframe.src = "/esfera";
        }
    } else if (vista === "world") {
        // Recalcula dimensiones del canvas WebGL del globo al hacerse visible
        setTimeout(() => {
            window.dispatchEvent(new Event("resize"));
        }, 60);

        const M = window.Motion;
        const topbar = document.querySelector(".we-topbar");
        if (M && topbar && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
            M.animate(topbar, { opacity: [0, 1], y: [-12, 0] }, { duration: 0.4, ease: [0.22, 1, 0.36, 1] });
        }
    }
}

function setupModuleNavigation() {
    const rutasModulos = {
        'btn-camera': '/modulos/camera',
        'btn-phone': '/modulos/phone',
        'btn-network': '/modulos/network',
        'btn-mails': '/modulos/mails',
        'btn-database': '/modulos/databases',
        'btn-sounds': '/modulos/sounds',
        'btn-training': '/modulos/training',
        'btn-automation': '/modulos/automation',
        'btn-security': '/modulos/security',
        'btn-social': '/modulos/social',
        'btn-inspector': '/modulos/inspector',
        'btn-electronics': '/modulos/electronics',
        'btn-taller': '/modulos/taller',
        'btn-archivos': '/modulos/archivos',
        'btn-sala': '/modulos/sala'
    };

    Object.entries(rutasModulos).forEach(([id, url]) => {
        const card = document.getElementById(id);
        if (card) {
            card.addEventListener("click", (e) => {
                e.preventDefault();
                e.stopPropagation();
                addLog(`Accediendo al módulo: ${id.replace('btn-', '').toUpperCase()}...`, "system");
                playClickAndNavigate(url);
            });
        }
    });

    const agentCoder = document.getElementById('agent-coder');
    if (agentCoder) {
        agentCoder.addEventListener("click", (e) => {
            e.preventDefault();
            addLog("Estableciendo interfaz con CODER AGENT...", "system");
            playClickAndNavigate('/coder_interface.html');
        });
    }

    const agentCreative = document.getElementById('agent-creative');
    if (agentCreative) {
        agentCreative.addEventListener("click", (e) => {
            e.preventDefault();
            addLog("Estableciendo interfaz con CREATIVE AGENT...", "system");
            playClickAndNavigate('/creative_interface.html');
        });
    }
}

function animarTarjetaWorldExplorer() {
    const M = window.Motion;
    const card = document.getElementById("we-preview-card");
    if (!M || !card || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    M.animate(
        card,
        { opacity: [0, 1], y: [22, 0], scale: [0.96, 1] },
        { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
    );
}

function conectarWebSocket() {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        addLog("Enlace neural establecido con la red.", "system");
        updateLiveBeacon(true);
        if (reconnectTimer) clearInterval(reconnectTimer);
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.tipo === "chat" || data.tipo === "log") {
                const tag = data.rol ? data.rol.toUpperCase() : "SYS";
                addLog(`[${tag}]: ${data.texto}`, data.rol || "system");
            } else if (data.tipo === "estado") {
                estadoRevanDash = data.estado || "";
                colorEstadoDash = data.color || "";
                updateLiveBeacon(true);
            } else if (data.tipo === "rendimiento_update" && data.datos) {
                window.dispatchEvent(new CustomEvent("revan:rendimiento", { detail: data.datos }));
            } else if (data.tipo === "world_explorer_preview") {
                const destino = data.destino || data;
                addLog(`[WORLD EXPLORER]: Destino fijado -> ${destino.lugar || "Coordenadas"}`, "system");

                const panelWorld = document.getElementById("view-world");
                if (panelWorld && !panelWorld.classList.contains("active")) {
                    switchView("world");
                }

                if (typeof window.proyectarDestinoEnGlobo === "function") {
                    window.proyectarDestinoEnGlobo(destino);
                    setTimeout(animarTarjetaWorldExplorer, 140);
                }
            }
        } catch (e) {
            addLog(`> RAW: ${event.data}`, "system");
        }
    };

    ws.onclose = () => {
        addLog("Conexión interrumpida. Reintentando...", "system");
        updateLiveBeacon(false);
        reconnectTimer = setTimeout(conectarWebSocket, 4000);
    };

    ws.onerror = (err) => {
        console.error("WebSocket Error:", err);
        ws.close();
    };
}

let historialCmd = [];
let posHistorial = 0;

function setupInputEvents() {
    const input = document.getElementById("cmd-input");
    const btn = document.getElementById("btn-send");

    if (input) {
        input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") enviarComando();
            else if (e.key === "ArrowUp" && historialCmd.length) {
                e.preventDefault();
                posHistorial = Math.max(0, posHistorial - 1);
                input.value = historialCmd[posHistorial] || "";
            } else if (e.key === "ArrowDown" && historialCmd.length) {
                e.preventDefault();
                posHistorial = Math.min(historialCmd.length, posHistorial + 1);
                input.value = historialCmd[posHistorial] || "";
            }
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "/" && document.activeElement !== input && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
                e.preventDefault();
                input.focus();
            }
        });
    }

    if (btn) {
        btn.addEventListener("click", enviarComando);
    }
}

function enviarComando() {
    const input = document.getElementById("cmd-input");
    if (!input) return;

    const texto = input.value.trim();

    if (texto) {
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
                type: "text_command",
                content: texto
            }));
            addLog(`ORDEN: ${texto}`, "user");
            historialCmd.push(texto);
            if (historialCmd.length > 50) historialCmd.shift();
            posHistorial = historialCmd.length;
        } else {
            addLog(`[OFFLINE]: No se pudo transmitir "${texto}"`, "system");
        }
        input.value = "";
    }
}

function addLog(msg, type = "system") {
    const logBox = document.getElementById("telemetry-log");
    if (!logBox) return;

    const div = document.createElement("div");
    div.className = `log-entry ${type}`;

    const timestamp = new Date().toLocaleTimeString('es-ES', { hour12: false });
    div.textContent = `[${timestamp}] ${msg}`;

    logBox.appendChild(div);
    logBox.scrollTop = logBox.scrollHeight;
}

function startMetricsSimulation() {
    const cpuFill = document.querySelector(".cpu-fill");

    window.addEventListener("revan:rendimiento", (evento) => {
        const hardware = evento.detail && evento.detail.hardware;
        if (!hardware || !cpuFill) return;
        if (typeof hardware.cpu_percent === "number") {
            cpuFill.style.width = `${hardware.cpu_percent}%`;
        }
    });
}

function updateLiveBeacon(online) {
    const beacon = document.querySelector(".beacon");
    const statusText = document.querySelector(".live-status .status-txt");

    if (beacon && statusText) {
        if (online) {
            beacon.style.background = "var(--green)";
            beacon.style.boxShadow = "0 0 10px var(--green)";
            statusText.textContent = estadoRevanDash ? `ONLINE · ${estadoRevanDash}` : "ONLINE";
            statusText.style.color = colorEstadoDash || "var(--green)";
        } else {
            beacon.style.background = "var(--red)";
            beacon.style.boxShadow = "0 0 10px var(--red)";
            statusText.textContent = "OFFLINE";
            statusText.style.color = "var(--red)";
        }
        const sync = document.querySelector(".sync-fill");
        if (sync) sync.style.width = online ? "100%" : "0%";
    }
}

// Entrada escalonada de paneles y tarjetas
function entradaEscalonada() {
    const M = window.Motion;
    if (!M || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    const mover = (selector, retraso) => {
        const els = document.querySelectorAll(selector);
        if (els.length) {
            M.animate(
                els,
                { opacity: [0, 1], filter: ["blur(8px)", "blur(0px)"] },
                { duration: 0.55, delay: M.stagger(retraso), ease: [0.22, 1, 0.36, 1] }
            );
        }
    };
    mover(".agent-item", 0.07);
    mover(".module-card", 0.045);
}
