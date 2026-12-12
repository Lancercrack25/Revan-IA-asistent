(function () {
    "use strict";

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

        const M = window.Motion;
        if (M && typeof M.animate === "function") {
            const delayOpt =
                typeof options.stagger === "number" && typeof M.stagger === "function"
                    ? M.stagger(options.stagger, { startDelay: options.delay || 0 })
                    : options.delay || 0;

            return M.animate(elements, keyframes, {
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
                duration: (options.duration || 0.4) * 1000,
                delay: delayMs,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "both",
            });
        });
    }

    // Helper compatible con cualquier navegador para rectángulos redondeados
    function roundRectPath(ctx, x, y, w, h, r) {
        const rad = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rad, y);
        ctx.lineTo(x + w - rad, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
        ctx.lineTo(x + w, y + h - rad);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ctx.lineTo(x + rad, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
        ctx.lineTo(x, y + rad);
        ctx.quadraticCurveTo(x, y, x + rad, y);
        ctx.closePath();
    }

    const $ = (id) => document.getElementById(id);

    const DEFAULT_AGENTES = [
        {
            id: "revan",
            nombre: "REVAN",
            titulo: "Núcleo Síntesis & Estrategia",
            color: "#00f0ff",
            zona: "centro",
            especialidad: "Orquestación central, equilibrio entre velocidad y precisión, síntesis ejecutiva.",
            estacion: { x: 0.5, y: 0.41, label: "PROYECTOR CENTRAL", tipo: "core" },
            reunion: { x: 0.5, y: 0.42 },
            banter: ["Sincronizando matriz...", "Todos los nodos activos.", "Supervisando telemetría."],
        },
        {
            id: "coder",
            nombre: "CODER",
            titulo: "Arquitecto de Sistemas",
            color: "#0088ff",
            zona: "mesa",
            especialidad: "Python, FastAPI, WebSockets, sandbox y arquitectura limpia.",
            estacion: { x: 0.15, y: 0.38, label: "TERMINAL CÓDIGO", tipo: "terminal" },
            reunion: { x: 0.34, y: 0.52 },
            banter: ["Compilando módulos...", "Revisando AST...", "Optimizando latencia."],
        },
        {
            id: "creative",
            nombre: "CREATIVE",
            titulo: "Diseño & Pensamiento Lateral",
            color: "#ff00aa",
            zona: "mesa",
            especialidad: "UX holográfica, visualización 3D, renders y narrativa.",
            estacion: { x: 0.85, y: 0.38, label: "ESTUDIO HOLOGRÁFICO", tipo: "easel" },
            reunion: { x: 0.66, y: 0.52 },
            banter: ["Renderizando mallas...", "Calibrando shaders...", "Probando composición."],
        },
        {
            id: "action",
            nombre: "ACTION",
            titulo: "Ejecución & Campo (OS/ADB)",
            color: "#00ff88",
            zona: "mesa",
            especialidad: "Automatización Windows, puente Android ADB y puerto serial.",
            estacion: { x: 0.17, y: 0.79, label: "CONSOLA CAMPO / ADB", tipo: "rack" },
            reunion: { x: 0.37, y: 0.7 },
            banter: ["Puertos COM listos.", "Puente ADB en línea.", "Esperando directiva."],
        },
        {
            id: "inspector",
            nombre: "INSPECTOR",
            titulo: "Auditoría & Diagnóstico",
            color: "#ffaa00",
            zona: "mesa",
            especialidad: "Detección de cuellos de botella, consumo CPU/RAM y estabilidad.",
            estacion: { x: 0.83, y: 0.79, label: "ESCÁNER DIAGNÓSTICO", tipo: "radar" },
            reunion: { x: 0.63, y: 0.7 },
            banter: ["Analizando hilos...", "Memoria en rango óptimo.", "Escaneo sin fallos."],
        },
        {
            id: "security",
            nombre: "FIREWALL",
            titulo: "Subrutina Aislada de Contención",
            color: "#ff0055",
            zona: "aislado",
            especialidad: "Sandboxing, validación de entrada, superficie de ataque y cuarentena.",
            estacion: { x: 0.5, y: 0.13, label: "CELDA DE CONTENCIÓN", tipo: "cell" },
            reunion: { x: 0.5, y: 0.16 },
            banter: ["Este cortafuegos es temporal...", "Analizando paquetes...", "Demasiados puertos abiertos."],
        },
    ];

    const state = {
        entidades: [],
        seleccionados: new Set(["coder", "creative", "inspector", "security"]),
        modoReunion: false,
        enDeliberacion: false,
        hablanteId: null,
        temaActivo: "",
        ultimoVeredicto: "",
        seleccionadoInspector: null,
        colaTurnos: [],
        procesandoCola: false,
        turnosRecibidosWS: 0,
        particulas: [],
        paquetesDatos: [], // Paquetes luminosos que viajan entre agentes
        tiempo: 0,
        reconnectDelay: 1000,
    };

    // --- 1. INICIALIZACIÓN DE ENTIDADES ---
    function inicializarEntidades() {
        state.entidades = DEFAULT_AGENTES.map((base) => ({
            ...base,
            x: base.estacion.x,
            y: base.estacion.y,
            tx: base.estacion.x,
            ty: base.estacion.y,
            facing: 1,
            walkPhase: Math.random() * Math.PI * 2,
            actionPhase: Math.random() * Math.PI * 2,
            estadoAnim: "WORKING",
            actividadTexto: `Operando en ${base.estacion.label.toLowerCase()}`,
            burbuja: null,
            timerDecision: 1.2 + Math.random() * 2.5,
        }));

        renderizarTogglesRoster();
    }

    async function sincronizarRosterBackend() {
        try {
            const res = await fetch("/api/sala/agentes", { headers: { "X-Revan": "1" } });
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.agentes) && data.agentes.length) {
                const porId = new Map(data.agentes.map((a) => [a.id, a]));
                state.entidades.forEach((ent) => {
                    const srv = porId.get(ent.id);
                    if (srv) {
                        ent.nombre = srv.nombre || ent.nombre;
                        ent.titulo = srv.titulo || ent.titulo;
                        ent.especialidad = srv.especialidad || ent.especialidad;
                    }
                });
                renderizarTogglesRoster();
            }
        } catch {
            // Opera sin problemas con el roster local
        }
    }

    function renderizarTogglesRoster() {
        const cont = $("roster-toggles");
        if (!cont) return;
        const frag = document.createDocumentFragment();

        state.entidades
            .filter((e) => e.id !== "revan")
            .forEach((ag) => {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "roster-pill" + (state.seleccionados.has(ag.id) ? " active" : "");
                btn.style.setProperty("--ag-color", ag.color);
                btn.textContent = ag.nombre;
                btn.onclick = () => {
                    if (state.enDeliberacion) return;
                    if (state.seleccionados.has(ag.id)) {
                        if (state.seleccionados.size > 2) state.seleccionados.delete(ag.id);
                    } else {
                        state.seleccionados.add(ag.id);
                    }
                    btn.classList.toggle("active", state.seleccionados.has(ag.id));
                    springAnimate(btn, { scale: [0.92, 1] }, { stiffness: 450, damping: 22 });
                    if (state.modoReunion) aplicarModoReunion(true);
                };
                frag.appendChild(btn);
            });

        cont.innerHTML = "";
        cont.appendChild(frag);
    }

    // --- 2. SIMULACIÓN DE MOVIMIENTO E INTERACCIÓN EN TIEMPO REAL ---
    function aplicarModoReunion(activar) {
        state.modoReunion = activar;
        const btnReu = $("btn-modo-reunion");
        const btnLib = $("btn-modo-libre");
        if (btnReu) btnReu.classList.toggle("active", activar);
        if (btnLib) btnLib.classList.toggle("active", !activar);

        state.entidades.forEach((ent) => {
            const invitado = ent.id === "revan" || state.seleccionados.has(ent.id);
            if (activar && invitado) {
                ent.tx = ent.reunion.x;
                ent.ty = ent.reunion.y;
                ent.actividadTexto = "Caminando hacia la mesa central";
            } else {
                ent.tx = ent.estacion.x;
                ent.ty = ent.estacion.y;
                ent.actividadTexto = "Regresando a estación";
            }
        });
    }

    function actualizarSimulacion(dt) {
        state.tiempo += dt;

        for (const ent of state.entidades) {
            const dx = ent.tx - ent.x;
            const dy = ent.ty - ent.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 0.004) {
                const velocidad = state.modoReunion ? 0.24 : 0.14;
                const paso = Math.min(dist, velocidad * dt);
                ent.x += (dx / dist) * paso;
                ent.y += (dy / dist) * paso;
                if (Math.abs(dx) > 0.001) ent.facing = dx >= 0 ? 1 : -1;
                ent.walkPhase += dt * 12;
                ent.estadoAnim = "WALKING";
            } else {
                ent.x = ent.tx;
                ent.y = ent.ty;
                ent.actionPhase += dt * 4.5;

                if (state.modoReunion && (ent.id === "revan" || state.seleccionados.has(ent.id))) {
                    ent.facing = ent.x <= 0.5 ? 1 : -1;
                    ent.estadoAnim = state.hablanteId === ent.id ? "SPEAKING" : "MEETING";
                    ent.actividadTexto =
                        state.hablanteId === ent.id
                            ? "Exponiendo argumento en el Consejo"
                            : "Escuchando en la mesa";
                } else {
                    ent.estadoAnim = "WORKING";
                }
            }

            if (ent.burbuja && !ent.burbuja.esDiscurso && state.tiempo > ent.burbuja.expira) {
                ent.burbuja = null;
            }

            // Rutina autónoma en modo libre (caminar, trabajar, enviar datos a compañeros)
            if (!state.modoReunion && !state.enDeliberacion) {
                ent.timerDecision -= dt;
                if (ent.timerDecision <= 0) {
                    ent.timerDecision = 2.4 + Math.random() * 3.8;
                    const r = Math.random();

                    if (ent.zona === "aislado") {
                        ent.tx = 0.33 + Math.random() * 0.34;
                        ent.ty = 0.13 + (Math.random() - 0.5) * 0.025;
                        ent.actividadTexto = "Patrullando barrera láser";
                        if (r < 0.45) {
                            const frase = ent.banter[Math.floor(Math.random() * ent.banter.length)];
                            ent.burbuja = { texto: frase, expira: state.tiempo + 3.2, esDiscurso: false };
                        }
                    } else if (r < 0.38) {
                        // Trabajar directamente frente a su consola
                        ent.tx = ent.estacion.x;
                        ent.ty = ent.estacion.y;
                        ent.actividadTexto = `Trabajando en ${ent.estacion.label.toLowerCase()}`;
                    } else if (r < 0.72) {
                        // Caminar a otro punto de la sala o acercarse a un compañero
                        const otros = state.entidades.filter((o) => o.id !== ent.id && o.zona !== "aislado");
                        if (Math.random() < 0.45 && otros.length) {
                            const compa = otros[Math.floor(Math.random() * otros.length)];
                            ent.tx = Math.max(0.12, Math.min(0.88, compa.x + (ent.x < compa.x ? -0.08 : 0.08)));
                            ent.ty = Math.max(0.28, Math.min(0.85, compa.y + (Math.random() - 0.5) * 0.05));
                            ent.actividadTexto = `Consultando con ${compa.nombre}`;
                            state.paquetesDatos.push({
                                x1: ent.x,
                                y1: ent.y - 0.03,
                                x2: compa.x,
                                y2: compa.y - 0.03,
                                color: ent.color,
                                progreso: 0,
                            });
                        } else {
                            ent.tx = Math.max(0.1, Math.min(0.9, ent.estacion.x + (Math.random() - 0.5) * 0.18));
                            ent.ty = Math.max(0.28, Math.min(0.86, ent.estacion.y + (Math.random() - 0.5) * 0.12));
                            ent.actividadTexto = "Patrullando perímetro de estación";
                        }
                    } else {
                        const frase = ent.banter[Math.floor(Math.random() * ent.banter.length)];
                        ent.burbuja = { texto: frase, expira: state.tiempo + 3.2, esDiscurso: false };
                        ent.actividadTexto = frase;
                    }

                    // Partículas holográficas en su consola
                    state.particulas.push({
                        x: ent.estacion.x + (Math.random() - 0.5) * 0.03,
                        y: ent.estacion.y - 0.04,
                        vy: -0.04 - Math.random() * 0.03,
                        color: ent.color,
                        vida: 1,
                    });
                }
            }
        }

        // Actualizar partículas flotantes
        for (let i = state.particulas.length - 1; i >= 0; i--) {
            const p = state.particulas[i];
            p.y += p.vy * dt;
            p.vida -= dt * 0.85;
            if (p.vida <= 0) state.particulas.splice(i, 1);
        }

        // Actualizar paquetes de datos entre agentes
        for (let i = state.paquetesDatos.length - 1; i >= 0; i--) {
            const pkt = state.paquetesDatos[i];
            pkt.progreso += dt * 1.4;
            if (pkt.progreso >= 1) state.paquetesDatos.splice(i, 1);
        }

        if (state.seleccionadoInspector) {
            const sel = state.entidades.find((e) => e.id === state.seleccionadoInspector);
            if (sel) $("insp-activity").textContent = sel.actividadTexto;
        }
    }

    // --- 3. RENDERIZADO 2.5D EN CANVAS ---
    function renderizarEscena(ctx, w, h) {
        if (!w || !h) return;
        ctx.clearRect(0, 0, w, h);

        dibujarPisoTactico(ctx, w, h);
        dibujarCeldaFirewall(ctx, w, h);

        for (const ent of state.entidades) {
            if (ent.zona !== "aislado" && ent.id !== "revan") {
                dibujarEstacion(ctx, ent, w, h);
            }
        }

        dibujarMesaCentral(ctx, w, h);

        // Paquetes de datos viajando entre agentes
        for (const pkt of state.paquetesDatos) {
            const px = (pkt.x1 + (pkt.x2 - pkt.x1) * pkt.progreso) * w;
            const py = (pkt.y1 + (pkt.y2 - pkt.y1) * pkt.progreso) * h - Math.sin(pkt.progreso * Math.PI) * 26;
            ctx.save();
            ctx.fillStyle = pkt.color;
            ctx.shadowColor = pkt.color;
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.arc(px, py, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        const hablante = state.entidades.find((e) => e.id === state.hablanteId);
        if (hablante) {
            dibujarRayoHabla(ctx, hablante, w, h);
        }

        for (const p of state.particulas) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.vida * 0.85);
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.fillRect(p.x * w - 2, p.y * h - 2, 4, 4);
            ctx.restore();
        }

        const ordenados = [...state.entidades].sort((a, b) => a.y - b.y);
        for (const ent of ordenados) {
            dibujarPersonaje(ctx, ent, w, h);
        }

        for (const ent of ordenados) {
            if (ent.burbuja) {
                dibujarBurbuja(ctx, ent, w, h);
            }
        }
    }

    function dibujarPisoTactico(ctx, w, h) {
        ctx.save();
        ctx.strokeStyle = "rgba(0, 240, 255, 0.065)";
        ctx.lineWidth = 1;
        const cols = 14;
        const rows = 9;
        for (let i = 1; i < cols; i++) {
            const x = (w / cols) * i;
            ctx.beginPath();
            ctx.moveTo(x, h * 0.22);
            ctx.lineTo(x, h);
            ctx.stroke();
        }
        for (let j = 2; j < rows; j++) {
            const y = (h / rows) * j;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
        }

        // Rutas tácticas hacia la mesa central
        ctx.strokeStyle = "rgba(0, 240, 255, 0.12)";
        ctx.setLineDash([5, 6]);
        for (const ent of state.entidades) {
            if (ent.zona === "aislado" || ent.id === "revan") continue;
            ctx.beginPath();
            ctx.moveTo(ent.estacion.x * w, ent.estacion.y * h);
            ctx.lineTo(w * 0.5, h * 0.57);
            ctx.stroke();
        }
        ctx.restore();
    }

    function dibujarCeldaFirewall(ctx, w, h) {
        const x = w * 0.25;
        const y = h * 0.035;
        const cw = w * 0.5;
        const ch = h * 0.165;

        ctx.save();
        const grad = ctx.createLinearGradient(x, y, x, y + ch);
        grad.addColorStop(0, "rgba(255, 0, 85, 0.16)");
        grad.addColorStop(1, "rgba(255, 0, 85, 0.03)");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(255, 0, 85, 0.6)";
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, x, y, cw, ch, 8);
        ctx.fill();
        ctx.stroke();

        const numBars = 17;
        for (let i = 1; i < numBars; i++) {
            const bx = x + (cw / numBars) * i;
            const flicker = 0.2 + 0.14 * Math.sin(state.tiempo * 6 + i);
            ctx.strokeStyle = `rgba(255, 0, 85, ${flicker.toFixed(2)})`;
            ctx.beginPath();
            ctx.moveTo(bx, y + 18);
            ctx.lineTo(bx, y + ch - 4);
            ctx.stroke();
        }

        ctx.fillStyle = "#ff4d88";
        ctx.font = "600 10px 'Share Tech Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText("NIVEL AISLADO // CONTENCIÓN FIREWALL", x + 10, y + 13);
        ctx.restore();
    }

    function dibujarEstacion(ctx, ent, w, h) {
        const sx = ent.estacion.x * w;
        const sy = ent.estacion.y * h;

        ctx.save();
        ctx.strokeStyle = `${ent.color}55`;
        ctx.fillStyle = `${ent.color}14`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(sx, sy + 16, 38, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const bob = Math.sin(state.tiempo * 2.5 + ent.actionPhase) * 2;
        ctx.strokeStyle = `${ent.color}99`;
        ctx.fillStyle = "rgba(5, 12, 26, 0.88)";
        roundRectPath(ctx, sx - 22, sy - 26 + bob, 44, 24, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ent.color;
        for (let k = 0; k < 3; k++) {
            const barW = 12 + (Math.sin(state.tiempo * 5 + k * 2) + 1) * 10;
            ctx.fillRect(sx - 16, sy - 20 + bob + k * 5, barW, 2);
        }

        ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
        ctx.font = "10px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(ent.estacion.label, sx, sy + 42);
        ctx.restore();
    }

    function dibujarMesaCentral(ctx, w, h) {
        const cx = w * 0.5;
        const cy = h * 0.57;
        const rx = Math.min(w * 0.16, 124);
        const ry = rx * 0.46;

        ctx.save();
        const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, rx * 1.4);
        glow.addColorStop(0, "rgba(0, 240, 255, 0.24)");
        glow.addColorStop(1, "rgba(0, 240, 255, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 1.4, ry * 1.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(6, 16, 34, 0.92)";
        ctx.strokeStyle = state.modoReunion ? "#00f0ff" : "rgba(0, 240, 255, 0.5)";
        ctx.lineWidth = state.modoReunion ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "rgba(0, 240, 255, 0.4)";
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -state.tiempo * 24;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 4, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const pulso = 6 + Math.sin(state.tiempo * 4) * 2;
        ctx.fillStyle = "#00f0ff";
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(cx, cy - 12, pulso, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = "#94a3b8";
        ctx.font = "600 10px 'Share Tech Mono', monospace";
        ctx.textAlign = "center";
        const tituloMesa = state.temaActivo
            ? state.temaActivo.slice(0, 36) + (state.temaActivo.length > 36 ? "..." : "")
            : "MESA TÁCTICA CENTRAL";
        ctx.fillText(tituloMesa.toUpperCase(), cx, cy + ry + 18);
        ctx.restore();
    }

    function dibujarRayoHabla(ctx, hablante, w, h) {
        const x1 = hablante.x * w;
        const y1 = hablante.y * h - 22;
        const x2 = w * 0.5;
        const y2 = h * 0.57 - 12;

        ctx.save();
        ctx.strokeStyle = hablante.color;
        ctx.shadowColor = hablante.color;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -state.tiempo * 45;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
    }

    function dibujarPersonaje(ctx, ent, w, h) {
        const px = ent.x * w;
        const py = ent.y * h;
        const hablando = state.hablanteId === ent.id;
        const seleccionado = state.seleccionadoInspector === ent.id;
        const caminando = ent.estadoAnim === "WALKING";

        const bounce = caminando
            ? Math.abs(Math.sin(ent.walkPhase)) * 4
            : Math.sin(state.tiempo * 3 + ent.actionPhase) * 1.5;

        ctx.save();
        ctx.translate(px, py);

        // Anillo holográfico bajo los pies
        ctx.strokeStyle = hablando || seleccionado ? ent.color : `${ent.color}77`;
        ctx.fillStyle = hablando ? `${ent.color}33` : `${ent.color}16`;
        ctx.lineWidth = hablando ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 15, hablando ? 22 : 16, hablando ? 9 : 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Radar giratorio de Inspector
        if (ent.id === "inspector" && !caminando) {
            const ang = state.tiempo * 2.5;
            ctx.fillStyle = "rgba(255, 170, 0, 0.16)";
            ctx.beginPath();
            ctx.moveTo(0, 13);
            ctx.arc(0, 13, 44, ang, ang + 0.7);
            ctx.closePath();
            ctx.fill();
        }

        // Piernas articuladas
        const stride = caminando ? Math.sin(ent.walkPhase) * 6 : 0;
        ctx.strokeStyle = ent.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";

        ctx.beginPath();
        ctx.moveTo(-4, 2 - bounce);
        ctx.lineTo(-5 - stride, 14);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(4, 2 - bounce);
        ctx.lineTo(5 + stride, 14);
        ctx.stroke();

        // Torso
        ctx.fillStyle = "rgba(6, 13, 28, 0.96)";
        ctx.strokeStyle = ent.color;
        ctx.lineWidth = hablando ? 2.4 : 1.8;
        if (hablando) {
            ctx.shadowColor = ent.color;
            ctx.shadowBlur = 16;
        }
        roundRectPath(ctx, -10, -20 - bounce, 20, 23, 5);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Reactor pectoral
        ctx.fillStyle = ent.color;
        ctx.beginPath();
        ctx.arc(0, -10 - bounce, 3, 0, Math.PI * 2);
        ctx.fill();

        // Brazos articulados
        const armWave = caminando
            ? -stride * 0.9
            : hablando
              ? Math.sin(state.tiempo * 11) * 6 - 7
              : Math.sin(ent.actionPhase * 2.4) * 3;

        ctx.strokeStyle = ent.color;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(-10, -16 - bounce);
        ctx.lineTo(-16, -4 - bounce + armWave * 0.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(10, -16 - bounce);
        ctx.lineTo(16, -4 - bounce - armWave);
        ctx.stroke();

        // Cabeza + visor
        ctx.fillStyle = "rgba(6, 13, 28, 0.98)";
        ctx.strokeStyle = ent.color;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(0, -30 - bounce, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ent.facing > 0 ? 0 : -6.5, -32 - bounce, 6.5, 2.8);

        if (ent.id === "revan") {
            ctx.strokeStyle = "rgba(0, 240, 255, 0.75)";
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.ellipse(0, -42 - bounce, 9, 2.8, 0, 0, Math.PI * 2);
            ctx.stroke();
        } else if (ent.id === "security") {
            ctx.strokeStyle = "#ff0055";
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.moveTo(-6, -36 - bounce);
            ctx.lineTo(-10, -44 - bounce);
            ctx.moveTo(6, -36 - bounce);
            ctx.lineTo(10, -44 - bounce);
            ctx.stroke();
        }

        // Nombre
        ctx.font = "700 10px 'Orbitron', sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = ent.color;
        ctx.fillText(ent.nombre, 0, 29);

        ctx.restore();
    }

    function dibujarBurbuja(ctx, ent, w, h) {
        const px = ent.x * w;
        const py = ent.y * h - 52;
        const maxChars = ent.burbuja.esDiscurso ? 92 : 44;
        const raw = ent.burbuja.texto.replace(/\s+/g, " ").trim();
        const texto = raw.length > maxChars ? raw.slice(0, maxChars - 1) + "…" : raw;

        ctx.save();
        ctx.font = ent.burbuja.esDiscurso
            ? "600 12px 'Rajdhani', sans-serif"
            : "11px 'Share Tech Mono', monospace";

        const palabras = texto.split(" ");
        const lineas = [];
        let actual = "";
        for (const pal of palabras) {
            const prueba = actual ? `${actual} ${pal}` : pal;
            if (ctx.measureText(prueba).width > 215 && actual) {
                lineas.push(actual);
                actual = pal;
                if (lineas.length === 2) break;
            } else {
                actual = prueba;
            }
        }
        if (actual && lineas.length < 2) lineas.push(actual);

        const anchoTexto = Math.max(...lineas.map((l) => ctx.measureText(l).width), 64);
        const bw = anchoTexto + 20;
        const bh = lineas.length * 16 + 12;
        const bx = Math.max(8, Math.min(w - bw - 8, px - bw / 2));
        const by = Math.max(8, py - bh);

        ctx.fillStyle = "rgba(4, 10, 22, 0.95)";
        ctx.strokeStyle = ent.color;
        ctx.lineWidth = ent.burbuja.esDiscurso ? 1.8 : 1.1;
        roundRectPath(ctx, bx, by, bw, bh, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ent.color;
        ctx.beginPath();
        ctx.moveTo(px - 4, by + bh);
        ctx.lineTo(px + 4, by + bh);
        ctx.lineTo(px, by + bh + 5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "left";
        lineas.forEach((linea, idx) => {
            ctx.fillText(linea, bx + 10, by + 16 + idx * 16);
        });

        ctx.restore();
    }

    // --- 4. MOTOR VISUAL 60 FPS ---
    function iniciarMotorVisual() {
        const canvas = $("mindscape-canvas");
        const wrapper = $("canvas-wrapper");
        if (!canvas || !wrapper) return;
        const ctx = canvas.getContext("2d");

        function redimensionar() {
            const rect = wrapper.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.max(1, Math.floor(rect.width * dpr));
            canvas.height = Math.max(1, Math.floor(rect.height * dpr));
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderizarEscena(ctx, rect.width, rect.height);
        }

        if (typeof ResizeObserver !== "undefined") {
            const ro = new ResizeObserver(redimensionar);
            ro.observe(wrapper);
        } else {
            window.addEventListener("resize", redimensionar);
        }
        redimensionar();

        // Clic para inspeccionar personaje
        canvas.addEventListener("click", (e) => {
            const rect = canvas.getBoundingClientRect();
            const cx = e.clientX - rect.left;
            const cy = e.clientY - rect.top;

            let tocado = null;
            for (const ent of state.entidades) {
                const ex = ent.x * rect.width;
                const ey = ent.y * rect.height - 10;
                if (Math.hypot(cx - ex, cy - ey) < 30) {
                    tocado = ent;
                    break;
                }
            }

            if (tocado) {
                mostrarInspectorAgente(tocado);
            } else {
                cerrarInspectorAgente();
            }
        });

        // Doble clic en la sala para dirigir a REVAN hacia ese punto
        canvas.addEventListener("dblclick", (e) => {
            if (state.enDeliberacion) return;
            const rect = canvas.getBoundingClientRect();
            const nx = Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width));
            const ny = Math.max(0.26, Math.min(0.88, (e.clientY - rect.top) / rect.height));
            const revan = state.entidades.find((a) => a.id === "revan");
            if (revan) {
                revan.tx = nx;
                revan.ty = ny;
                revan.actividadTexto = "Desplazándose a coordenadas marcadas";
            }
        });

        let ultimoTs = performance.now();
        function frame(ahora) {
            const dt = Math.min((ahora - ultimoTs) / 1000, 0.05);
            ultimoTs = ahora;

            const rect = wrapper.getBoundingClientRect();
            actualizarSimulacion(dt);
            renderizarEscena(ctx, rect.width, rect.height);

            requestAnimationFrame(frame);
        }

        requestAnimationFrame(frame);
    }

    function mostrarInspectorAgente(ent) {
        state.seleccionadoInspector = ent.id;
        const card = $("agent-inspector-card");
        card.style.setProperty("--insp-color", ent.color);
        $("insp-badge").textContent = ent.zona === "aislado" ? "NODO AISLADO" : "SUBRUTINA ACTIVA";
        $("insp-name").textContent = ent.nombre;
        $("insp-role").textContent = ent.titulo;
        $("insp-activity").textContent = ent.actividadTexto;
        $("insp-spec").textContent = ent.especialidad;
        card.hidden = false;
        springAnimate(card, { opacity: [0, 1], y: [12, 0], scale: [0.95, 1] }, { stiffness: 360, damping: 24 });
    }

    function cerrarInspectorAgente() {
        state.seleccionadoInspector = null;
        $("agent-inspector-card").hidden = true;
    }

    // --- 5. COLA DE TURNOS DEL CONSEJO ---
    function encolarTurno(turno) {
        state.colaTurnos.push(turno);
        if (!state.procesandoCola) {
            procesarColaTurnos();
        }
    }

    async function procesarColaTurnos() {
        if (state.procesandoCola) return;
        state.procesandoCola = true;

        while (state.colaTurnos.length > 0) {
            const turno = state.colaTurnos.shift();
            const ent = state.entidades.find((e) => e.id === turno.agente_id);

            if (ent) {
                ent.tx = ent.reunion.x;
                ent.ty = ent.reunion.y;
                state.hablanteId = ent.id;
                ent.burbuja = { texto: turno.texto, expira: Infinity, esDiscurso: true };
                ent.actividadTexto = "Hablando en el Consejo";
            }

            pintarTarjetaFeed(turno);
            $("thinking-text").textContent = `${turno.nombre} está exponiendo su postura...`;

            await new Promise((r) => setTimeout(r, 1500));
        }

        state.procesandoCola = false;
        if (!state.enDeliberacion) {
            finalizarVisualmenteDebate();
        }
    }

    function finalizarVisualmenteDebate() {
        state.hablanteId = null;
        state.entidades.forEach((e) => {
            if (e.burbuja && e.burbuja.esDiscurso) e.burbuja = null;
        });
        $("sala-status-text").textContent = "CONSENSO ALCANZADO";
        $("sala-status-pill").classList.remove("live");
        $("thinking-banner").hidden = true;
    }

    function pintarTarjetaFeed(turno) {
        const feed = $("feed-messages");
        const vacio = $("empty-feed");
        if (vacio) vacio.remove();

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

        springAnimate(card, { opacity: [0, 1], y: [14, 0] }, { stiffness: 340, damping: 26 });
        feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });

        if (turno.es_veredicto) {
            state.ultimoVeredicto = turno.texto;
            $("verdict-actions").hidden = false;
            $("btn-copiar-veredicto").hidden = false;
            springAnimate("#verdict-actions", { opacity: [0, 1], y: [8, 0] }, { stiffness: 320, damping: 24 });
        }
    }

    // --- 6. CONVOCATORIA AL BACKEND ---
    async function convocarConsejo() {
        if (state.enDeliberacion) return;
        const input = $("sala-tema-input");
        const tema = input.value.trim();
        if (!tema) {
            springAnimate(".prompt-bar", { x: [-6, 6, -4, 4, 0] }, { duration: 0.35 });
            input.focus();
            return;
        }

        state.enDeliberacion = true;
        state.temaActivo = tema;
        state.ultimoVeredicto = "";
        state.turnosRecibidosWS = 0;

        $("btn-convocar").disabled = true;
        $("verdict-actions").hidden = true;
        $("btn-copiar-veredicto").hidden = true;
        $("thinking-banner").hidden = false;
        $("thinking-text").textContent = "Convocando subrutinas a la mesa central...";
        $("sala-status-text").textContent = "DELIBERANDO...";
        $("sala-status-pill").classList.add("live");

        aplicarModoReunion(true);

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

            if (state.turnosRecibidosWS === 0 && Array.isArray(data.mensajes)) {
                $("feed-messages").innerHTML = "";
                data.mensajes.forEach(encolarTurno);
            }
        } catch (err) {
            alert(err.message);
        } finally {
            state.enDeliberacion = false;
            $("btn-convocar").disabled = false;
            if (!state.procesandoCola) {
                finalizarVisualmenteDebate();
            }
        }
    }

    // --- 7. WEBSOCKET UNIFICADO ---
    function conectarWS() {
        const proto = location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(`${proto}//${location.host}/ws`);

        ws.onopen = () => {
            state.reconnectDelay = 1000;
        };

        ws.onmessage = (ev) => {
            try {
                const msg = JSON.parse(ev.data);
                if (msg.tipo === "sala_inicio") {
                    state.turnosRecibidosWS = 0;
                    state.temaActivo = msg.tema || state.temaActivo;
                    $("feed-messages").innerHTML = "";
                    aplicarModoReunion(true);
                } else if (msg.tipo === "sala_turno") {
                    state.turnosRecibidosWS += 1;
                    encolarTurno(msg);
                } else if (msg.tipo === "sala_fin") {
                    state.enDeliberacion = false;
                    if (!state.procesandoCola) finalizarVisualmenteDebate();
                } else if (msg.tipo === "coder_response") {
                    const coder = state.entidades.find((e) => e.id === "coder");
                    if (coder) coder.burbuja = { texto: "Código compilado con éxito.", expira: state.tiempo + 4, esDiscurso: false };
                } else if (msg.tipo === "creative_response") {
                    const creative = state.entidades.find((e) => e.id === "creative");
                    if (creative) creative.burbuja = { texto: "Render visual finalizado.", expira: state.tiempo + 4, esDiscurso: false };
                }
            } catch {
                // Ignora paquetes de otros módulos
            }
        };

        ws.onclose = () => {
            setTimeout(conectarWS, state.reconnectDelay);
            state.reconnectDelay = Math.min(state.reconnectDelay * 1.8, 10000);
        };
    }

    // --- 8. ARRANQUE GARANTIZADO ---
    function iniciarSala() {
        springAnimate('[data-motion="header"]', { opacity: [0, 1], y: [-12, 0] }, { duration: 0.45 });
        springAnimate('[data-motion="panel"]', { opacity: [0, 1], y: [14, 0] }, { stagger: 0.08, delay: 0.08 });
        springAnimate('[data-motion="footer"]', { opacity: [0, 1], y: [12, 0] }, { delay: 0.16 });

        document.addEventListener("pointerdown", (e) => {
            const btn = e.target.closest("[data-tactile]");
            if (btn) springAnimate(btn, { scale: [0.95, 1] }, { stiffness: 450, damping: 24 });
        });

        inicializarEntidades();
        iniciarMotorVisual();
        sincronizarRosterBackend();
        conectarWS();

        $("btn-modo-libre").onclick = () => {
            if (state.enDeliberacion) return;
            state.hablanteId = null;
            aplicarModoReunion(false);
        };

        $("btn-modo-reunion").onclick = () => {
            aplicarModoReunion(true);
        };

        $("insp-close").onclick = cerrarInspectorAgente;
        $("btn-convocar").onclick = convocarConsejo;
        $("sala-tema-input").addEventListener("keydown", (e) => {
            if (e.key === "Enter") convocarConsejo();
        });

        document.querySelectorAll(".quick-chip").forEach((chip) => {
            chip.onclick = () => {
                $("sala-tema-input").value = chip.dataset.prompt || "";
                convocarConsejo();
            };
        });

        $("btn-limpiar-sala").onclick = () => {
            if (state.enDeliberacion) return;
            state.temaActivo = "";
            state.hablanteId = null;
            aplicarModoReunion(false);
            $("feed-messages").innerHTML = `
                <div class="empty-feed" id="empty-feed">
                    <i class="fa-solid fa-people-arrows empty-icon"></i>
                    <p>Mesa despejada. Los agentes regresaron a sus estaciones.</p>
                </div>`;
            $("verdict-actions").hidden = true;
            $("btn-copiar-veredicto").hidden = true;
            $("sala-status-text").textContent = "SIMULACIÓN ACTIVA";
            $("sala-status-pill").classList.remove("live");
        };

        $("btn-copiar-veredicto").onclick = async () => {
            if (!state.ultimoVeredicto) return;
            await navigator.clipboard.writeText(state.ultimoVeredicto);
            const icon = $("btn-copiar-veredicto").querySelector("i");
            icon.className = "fa-solid fa-check";
            setTimeout(() => {
                icon.className = "fa-regular fa-copy";
            }, 1500);
        };

        $("btn-enviar-coder").onclick = () => {
            sessionStorage.setItem(
                "revan_prefill_coder",
                `Implementa esta resolución del Consejo sobre "${state.temaActivo}":\n${state.ultimoVeredicto}`
            );
            window.location.href = "/coder";
        };

        $("btn-enviar-taller").onclick = () => {
            sessionStorage.setItem(
                "revan_prefill_taller",
                `${state.temaActivo}: ${state.ultimoVeredicto}`
            );
            window.location.href = "/modulos/taller";
        };

        const temaInicial = new URLSearchParams(location.search).get("tema");
        if (temaInicial) {
            $("sala-tema-input").value = temaInicial;
            setTimeout(convocarConsejo, 500);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciarSala);
    } else {
        iniciarSala();
    }
})();