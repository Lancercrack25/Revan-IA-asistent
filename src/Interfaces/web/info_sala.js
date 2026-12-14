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

    const $ = (id) => document.getElementById(id);

    function extraerTextoTurno(turno) {
        if (!turno || typeof turno !== "object") return "(Sin respuesta del modelo)";
        const raw =
            turno.texto ??
            turno.mensaje ??
            turno.contenido ??
            turno.respuesta ??
            turno.content ??
            turno.text ??
            "";
        const limpio = String(raw).trim();
        return limpio || "(El modelo no devolvió texto para este turno)";
    }

    // --- 1. AUDIO PROCEDURAL SCI-FI + VOCES POR AGENTE ---
    const audioSystem = {
        ctx: null,
        sfxEnabled: true,
        vozEnabled: false,
        playTone(freq, duration = 0.15, type = "sine", vol = 0.055, slideTo = null) {
            if (!this.sfxEnabled) return;
            try {
                if (!this.ctx) {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (AudioCtx) this.ctx = new AudioCtx();
                }
                if (!this.ctx) return;
                if (this.ctx.state === "suspended") this.ctx.resume();

                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
                if (slideTo) {
                    osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
                }
                gain.gain.setValueAtTime(vol, this.ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start();
                osc.stop(this.ctx.currentTime + duration);
            } catch {
                // Silencia bloqueo inicial de autoplay
            }
        },
        playConvocar() {
            this.playTone(150, 0.42, "sawtooth", 0.05, 560);
            setTimeout(() => this.playTone(390, 0.44, "sine", 0.075, 960), 110);
        },
        playPulso() {
            this.playTone(120, 0.5, "sine", 0.085, 55);
            this.playTone(640, 0.28, "triangle", 0.045, 1020);
        },
        playTurno(pitchBase = 360) {
            this.playTone(pitchBase, 0.16, "sine", 0.055, pitchBase * 1.42);
        },
        hablar(agenteId, texto) {
            if (!this.vozEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
            try {
                window.speechSynthesis.cancel();
                const utter = new SpeechSynthesisUtterance(texto.slice(0, 280));
                utter.lang = "es-MX";
                const perfiles = {
                    revan: { pitch: 0.94, rate: 1.04 },
                    coder: { pitch: 1.08, rate: 1.12 },
                    creative: { pitch: 1.24, rate: 1.08 },
                    action: { pitch: 0.86, rate: 1.06 },
                    inspector: { pitch: 1.02, rate: 1.02 },
                    security: { pitch: 0.7, rate: 0.95 },
                };
                const p = perfiles[agenteId] || { pitch: 1.0, rate: 1.05 };
                utter.pitch = p.pitch;
                utter.rate = p.rate;
                window.speechSynthesis.speak(utter);
            } catch {
                // Ignora bloqueo de TTS
            }
        },
    };

    // --- 2. SHADERS GLSL FRESNEL & TEXTURAS PROCEDURALES ---
    const fresnelMaterials = [];

    function crearMaterialFresnel(THREE, colorHex, options = {}) {
        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uColor: { value: new THREE.Color(colorHex) },
                uBaseColor: { value: new THREE.Color(options.baseColor || 0x050e22) },
                uTime: { value: 0 },
                uRimPower: { value: options.rimPower || 2.1 },
                uIntensity: { value: options.intensity || 1.25 },
            },
            vertexShader: `
                varying vec3 vNormalView;
                varying vec3 vViewDir;
                varying vec3 vWorldPos;
                void main() {
                    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                    vWorldPos = worldPosition.xyz;
                    vec4 mvPosition = viewMatrix * worldPosition;
                    vNormalView = normalize(normalMatrix * normal);
                    vViewDir = normalize(-mvPosition.xyz);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform vec3 uColor;
                uniform vec3 uBaseColor;
                uniform float uTime;
                uniform float uRimPower;
                uniform float uIntensity;
                varying vec3 vNormalView;
                varying vec3 vViewDir;
                varying vec3 vWorldPos;
                void main() {
                    float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
                    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), uRimPower);
                    float scanline = 0.86 + 0.14 * sin(vWorldPos.y * 46.0 - uTime * 5.5);
                    vec3 col = mix(uBaseColor, uColor, fresnel * 0.88) * scanline * uIntensity;
                    col += uColor * fresnel * 1.1;
                    gl_FragColor = vec4(col, 1.0);
                }
            `,
        });
        fresnelMaterials.push(mat);
        return mat;
    }

    function crearTexturaGlow(THREE) {
        const size = 128;
        const cv = document.createElement("canvas");
        cv.width = size;
        cv.height = size;
        const ctx = cv.getContext("2d");
        const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
        grad.addColorStop(0, "rgba(255, 255, 255, 1)");
        grad.addColorStop(0.25, "rgba(255, 255, 255, 0.75)");
        grad.addColorStop(0.6, "rgba(255, 255, 255, 0.18)");
        grad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
        return new THREE.CanvasTexture(cv);
    }

    function crearTexturaPisoCristal(THREE) {
        const size = 1024;
        const cv = document.createElement("canvas");
        cv.width = size;
        cv.height = size;
        const ctx = cv.getContext("2d");
        const cx = size / 2;
        const cy = size / 2;

        const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.48);
        bg.addColorStop(0, "rgba(8, 34, 72, 0.72)");
        bg.addColorStop(0.55, "rgba(4, 16, 38, 0.84)");
        bg.addColorStop(1, "rgba(2, 6, 16, 0.96)");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, size, size);

        const r = 26;
        const dx = r * 1.5;
        const dy = r * Math.sqrt(3);
        ctx.strokeStyle = "rgba(0, 240, 255, 0.22)";
        ctx.lineWidth = 1.3;

        for (let col = -2; col < size / dx + 2; col++) {
            for (let row = -2; row < size / dy + 2; row++) {
                const hx = col * dx;
                const hy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
                const dist = Math.hypot(hx - cx, hy - cy);
                if (dist > size * 0.46) continue;

                ctx.beginPath();
                for (let s = 0; s < 6; s++) {
                    const a = (Math.PI / 3) * s;
                    const vx = hx + r * Math.cos(a);
                    const vy = hy + r * Math.sin(a);
                    if (s === 0) ctx.moveTo(vx, vy);
                    else ctx.lineTo(vx, vy);
                }
                ctx.closePath();
                ctx.stroke();
            }
        }

        [115, 225, 345, 468].forEach((rad, idx) => {
            ctx.save();
            ctx.strokeStyle = idx % 2 === 0 ? "rgba(0, 240, 255, 0.65)" : "rgba(56, 189, 248, 0.35)";
            ctx.lineWidth = idx === 3 ? 4 : 2;
            if (idx === 1) ctx.setLineDash([18, 12]);
            ctx.beginPath();
            ctx.arc(cx, cy, rad, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        });

        ctx.strokeStyle = "rgba(0, 240, 255, 0.36)";
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * 105, cy + Math.sin(a) * 105);
            ctx.lineTo(cx + Math.cos(a) * 468, cy + Math.sin(a) * 468);
            ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(cv);
        tex.anisotropy = 4;
        return tex;
    }

    function crearTexturaPantalla(THREE, tipo, colorHex) {
        const cv = document.createElement("canvas");
        cv.width = 512;
        cv.height = 280;
        const ctx = cv.getContext("2d");

        ctx.fillStyle = "rgba(3, 12, 28, 0.92)";
        ctx.fillRect(0, 0, 512, 280);

        ctx.strokeStyle = colorHex;
        ctx.lineWidth = 5;
        ctx.strokeRect(6, 6, 500, 268);

        ctx.fillStyle = colorHex;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(6, 6, 500, 34);
        ctx.globalAlpha = 1;

        ctx.font = "bold 18px monospace";
        ctx.fillStyle = "#ffffff";
        ctx.fillText(`NEURAL TERMINAL // ${tipo.toUpperCase()}`, 18, 29);

        if (tipo === "coder") {
            ctx.font = "16px monospace";
            const lineas = [
                "async def deliberar_consejo(tema):",
                "  roster = seleccionar_nodos(tema)",
                "  await ws.broadcast({'estado': 'SYNC'})",
                "  for turno in ejecutar_rondas(roster):",
                "    yield sintetizar_veredicto(turno)",
                "  return {'status': 200, 'ok': True}",
            ];
            lineas.forEach((l, i) => {
                ctx.fillStyle = i % 2 === 0 ? colorHex : "#e0f2fe";
                ctx.fillText(l, 22, 70 + i * 31);
            });
        } else if (tipo === "creative") {
            ctx.strokeStyle = colorHex;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(155, 155, 72, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeRect(105, 105, 100, 100);
            ctx.beginPath();
            ctx.moveTo(155, 72);
            ctx.lineTo(235, 155);
            ctx.lineTo(155, 238);
            ctx.lineTo(75, 155);
            ctx.closePath();
            ctx.stroke();

            for (let b = 0; b < 5; b++) {
                ctx.fillStyle = b % 2 === 0 ? "#ff00aa" : "#00f0ff";
                ctx.fillRect(275, 72 + b * 36, 195 - b * 24, 18);
            }
        } else if (tipo === "inspector") {
            ctx.strokeStyle = colorHex;
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let x = 20; x < 490; x += 8) {
                const y = 115 + Math.sin(x * 0.05) * 28 + Math.cos(x * 0.13) * 14;
                if (x === 20) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();

            ctx.fillStyle = "#fef08a";
            ctx.font = "16px monospace";
            ctx.fillText("CPU THREADS: OPTIMAL  |  LATENCY: 12ms", 24, 195);
            ctx.fillStyle = colorHex;
            ctx.fillRect(24, 215, 380, 16);
        } else {
            ctx.font = "16px monospace";
            ctx.fillStyle = colorHex;
            ctx.fillText("> ADB BRIDGE: CONNECTED", 24, 78);
            ctx.fillText("> SERIAL COM3: 115200 BAUD", 24, 114);
            ctx.fillText("> AUTOMATION DAEMON: ARMED", 24, 150);
            ctx.strokeStyle = colorHex;
            ctx.strokeRect(24, 180, 460, 62);
            ctx.fillStyle = "#ffffff";
            ctx.fillText("EXECUTION PIPELINE READY", 122, 217);
        }

        const tex = new THREE.CanvasTexture(cv);
        tex.anisotropy = 4;
        return tex;
    }

    // --- 3. CATÁLOGO DE AGENTES EN COORDENADAS 3D ---
    const DEFAULT_AGENTES = [
        {
            id: "revan",
            nombre: "REVAN",
            titulo: "Núcleo Síntesis & Estrategia",
            color: "#00f0ff",
            zona: "centro",
            especialidad: "Orquestación central, equilibrio entre velocidad y precisión, síntesis ejecutiva.",
            estacion: { x: 0, z: -2.25, label: "NÚCLEO CENTRAL" },
            reunion: { x: 0, z: -2.4 },
            banter: ["Sincronizando matriz sináptica...", "Todos los nodos en línea.", "Supervisando arquitectura."],
        },
        {
            id: "coder",
            nombre: "CODER",
            titulo: "Arquitecto de Sistemas",
            color: "#0088ff",
            zona: "mesa",
            especialidad: "Python, FastAPI, WebSockets, sandbox y arquitectura limpia.",
            estacion: { x: -5.4, z: -2.4, label: "TERMINAL CÓDIGO" },
            reunion: { x: -2.35, z: -1.1 },
            banter: ["Compilando módulos...", "Revisando árbol AST...", "Optimizando latencia."],
        },
        {
            id: "creative",
            nombre: "CREATIVE",
            titulo: "Diseño & Pensamiento Lateral",
            color: "#ff00aa",
            zona: "mesa",
            especialidad: "UX holográfica, visualización 3D, renders y narrativa.",
            estacion: { x: 5.4, z: -2.4, label: "ESTUDIO HOLOGRÁFICO" },
            reunion: { x: 2.35, z: -1.1 },
            banter: ["Renderizando geometrías...", "Calibrando shaders...", "Probando iluminación."],
        },
        {
            id: "action",
            nombre: "ACTION",
            titulo: "Ejecución & Campo (OS/ADB)",
            color: "#00ff88",
            zona: "mesa",
            especialidad: "Automatización Windows, puente Android ADB y puerto serial.",
            estacion: { x: -4.8, z: 3.5, label: "CONSOLA CAMPO / ADB" },
            reunion: { x: -1.9, z: 1.75 },
            banter: ["Puertos COM verificados.", "Puente ADB en línea.", "Listo para ejecutar."],
        },
        {
            id: "inspector",
            nombre: "INSPECTOR",
            titulo: "Auditoría & Diagnóstico",
            color: "#ffaa00",
            zona: "mesa",
            especialidad: "Detección de cuellos de botella, consumo CPU/RAM y estabilidad.",
            estacion: { x: 4.8, z: 3.5, label: "ESCÁNER DIAGNÓSTICO" },
            reunion: { x: 1.9, z: 1.75 },
            banter: ["Escaneando hilos...", "Memoria en rango óptimo.", "Sin anomalías críticas."],
        },
        {
            id: "security",
            nombre: "FIREWALL",
            titulo: "Subrutina Aislada de Contención",
            color: "#ff0055",
            zona: "aislado",
            especialidad: "Sandboxing, validación de entrada, superficie de ataque y cuarentena.",
            estacion: { x: 0, z: -6.3, label: "CELDA DE CONTENCIÓN" },
            reunion: { x: 0, z: -4.65 },
            banter: ["Este cortafuegos no durará...", "Vigilando paquetes entrantes.", "Demasiados puertos abiertos."],
        },
    ];

    const CAM_PRESETS = {
        panoramica: { pos: [0, 4.9, 10.8], target: [0, 1.35, -0.8] },
        mesa: { pos: [0, 3.3, 4.9], target: [0, 1.35, 0] },
        firewall: { pos: [0, 4.8, -1.2], target: [0, 3.6, -6.3] },
    };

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
        reconnectDelay: 1000,
        autoCam: true,
        cineTour: false,
        camObjetivoPos: null,
        camObjetivoTarget: null,
    };

    let scene, camera, renderer, composer, controls, clock;
    let glowTexture;
    let mesaAnilloExt, mesaAnilloInt, nucleoMesaMesh, nucleoMesaExterior, nucleoMesaLuz;
    let eqBarrasMesa = [];
    let astrolabioExt, astrolabioInt;
    let turbinasReactor = [];
    let celdaFirewallGroup, laserBarsGroup, arcosFirewallGroup, rayosFirewall = [];
    let arcoConexionMesh, arcoConexionMat;
    let shockwaveMesh, shockwaveMat, shockwaveVida = 0;
    let destinoMarkerGroup;
    let polvoPuntos;
    const paquetes3D = [];
    const pulsosHaz3D = [];

    // --- TEMA: suave (por defecto) o neón original ---
    let bloomPassRef = null;
    let temaSuave = true;
    try { temaSuave = localStorage.getItem("sala_tema") !== "neon"; } catch { /* sin almacenamiento */ }
    document.body.classList.toggle("tema-suave", temaSuave);

    function aplicarTema(suave) {
        document.body.classList.toggle("tema-suave", suave);
        if (bloomPassRef) {
            bloomPassRef.strength = suave ? 0.2 : 0.82;
            bloomPassRef.threshold = suave ? 0.6 : 0.24;
        }
        if (renderer) renderer.toneMappingExposure = suave ? 0.92 : 1.45;
        if (scene && scene.fog) scene.fog.color.set(suave ? 0x0e1a2b : 0x020510);
        if (nucleoMesaLuz) nucleoMesaLuz.intensity = suave ? 1.3 : 3.0;
    }

    // --- 4. CONSTRUCCIÓN DE LA CIUDADELA 3D ---
    function initThreeScene() {
        const canvas = $("mindscape-3d-canvas");
        const wrapper = $("canvas-wrapper");
        if (!canvas || !wrapper || typeof window.THREE === "undefined") {
            console.error("[Mindscape 3D]: Three.js no disponible.");
            return false;
        }

        const THREE = window.THREE;
        clock = new THREE.Clock();
        glowTexture = crearTexturaGlow(THREE);

        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x020510, 0.018);

        const rect = wrapper.getBoundingClientRect();
        camera = new THREE.PerspectiveCamera(46, Math.max(rect.width, 1) / Math.max(rect.height, 1), 0.1, 180);
        camera.position.set(...CAM_PRESETS.panoramica.pos);

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(rect.width, rect.height, false);
        renderer.toneMapping = THREE.ReinhardToneMapping;
        renderer.toneMappingExposure = 1.45;

        if (
            typeof THREE.EffectComposer === "function" &&
            typeof THREE.RenderPass === "function" &&
            typeof THREE.UnrealBloomPass === "function"
        ) {
            try {
                const renderPass = new THREE.RenderPass(scene, camera);
                bloomPassRef = new THREE.UnrealBloomPass(
                    new THREE.Vector2(Math.max(rect.width, 1), Math.max(rect.height, 1)),
                    0.82,
                    0.48,
                    0.24
                );
                composer = new THREE.EffectComposer(renderer);
                composer.addPass(renderPass);
                composer.addPass(bloomPassRef);
            } catch {
                composer = null;
            }
        }

        if (THREE.OrbitControls) {
            controls = new THREE.OrbitControls(camera, renderer.domElement);
            controls.enableDamping = true;
            controls.dampingFactor = 0.06;
            controls.maxPolarAngle = Math.PI * 0.485;
            controls.minDistance = 2.8;
            controls.maxDistance = 24;
            controls.target.set(...CAM_PRESETS.panoramica.target);
            controls.update();

            controls.addEventListener("start", () => {
                state.camObjetivoPos = null;
                state.camObjetivoTarget = null;
                if (state.cineTour) {
                    state.cineTour = false;
                    const btnTour = $("btn-cine-tour");
                    if (btnTour) btnTour.classList.remove("active");
                }
            });
        }

        scene.add(new THREE.HemisphereLight(0x38bdf8, 0x050c1d, 1.3));

        const dirLight = new THREE.DirectionalLight(0xe0f2fe, 1.25);
        dirLight.position.set(10, 20, 12);
        scene.add(dirLight);

        nucleoMesaLuz = new THREE.PointLight(0x00f0ff, 3.0, 20);
        nucleoMesaLuz.position.set(0, 2.2, 0);
        scene.add(nucleoMesaLuz);

        construirArquitecturaCiudadela(THREE);
        construirMesaCentral3D(THREE);
        construirCeldaFirewall3D(THREE);
        construirEstaciones3D(THREE);
        construirAvatares3D(THREE);
        construirParticulasEspacio(THREE);

        const swGeo = new THREE.RingGeometry(0.4, 0.78, 64).rotateX(-Math.PI / 2);
        shockwaveMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0,
        });
        shockwaveMesh = new THREE.Mesh(swGeo, shockwaveMat);
        shockwaveMesh.position.y = 0.04;
        scene.add(shockwaveMesh);

        destinoMarkerGroup = new THREE.Group();
        const ringGeo = new THREE.RingGeometry(0.28, 0.42, 32).rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0 });
        destinoMarkerGroup.add(new THREE.Mesh(ringGeo, ringMat));
        destinoMarkerGroup.position.y = 0.04;
        destinoMarkerGroup.userData = { mat: ringMat, vida: 0 };
        scene.add(destinoMarkerGroup);

        arcoConexionMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.92 });
        arcoConexionMesh = new THREE.Mesh(new THREE.BufferGeometry(), arcoConexionMat);
        arcoConexionMesh.visible = false;
        scene.add(arcoConexionMesh);

        const onResize = () => {
            const r = wrapper.getBoundingClientRect();
            if (!r.width || !r.height) return;
            camera.aspect = r.width / r.height;
            camera.updateProjectionMatrix();
            renderer.setSize(r.width, r.height, false);
            if (composer) composer.setSize(r.width, r.height);
        };
        if (typeof ResizeObserver !== "undefined") {
            new ResizeObserver(onResize).observe(wrapper);
        } else {
            window.addEventListener("resize", onResize);
        }

        configurarInteraccion3D(THREE, canvas);
        aplicarTema(temaSuave);
        return true;
    }

    function crearSpriteGlow(THREE, colorHex, escala = 1.4) {
        const mat = new THREE.SpriteMaterial({
            map: glowTexture,
            color: colorHex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.85,
        });
        const sp = new THREE.Sprite(mat);
        sp.scale.set(escala, escala, 1);
        return sp;
    }

    function construirArquitecturaCiudadela(THREE) {
        const texPiso = crearTexturaPisoCristal(THREE);

        const platGeo = new THREE.CylinderGeometry(8.9, 9.2, 0.16, 64);
        const platMat = new THREE.MeshStandardMaterial({
            map: texPiso,
            emissive: 0x07264d,
            emissiveMap: texPiso,
            emissiveIntensity: 1.05,
            transparent: true,
            opacity: 0.92,
            metalness: 0.6,
            roughness: 0.25,
        });
        const plataforma = new THREE.Mesh(platGeo, platMat);
        plataforma.position.y = -0.08;
        scene.add(plataforma);

        const borde1 = new THREE.Mesh(
            new THREE.TorusGeometry(8.92, 0.06, 12, 96).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff })
        );
        borde1.position.y = 0.02;
        scene.add(borde1);

        const borde2 = new THREE.Mesh(
            new THREE.TorusGeometry(9.35, 0.03, 10, 96).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0x0088ff, transparent: true, opacity: 0.5 })
        );
        borde2.position.y = -0.15;
        scene.add(borde2);

        turbinasReactor = [];
        [
            { r: 6.2, y: -1.4, color: 0x0088ff, speed: 0.35 },
            { r: 4.3, y: -2.8, color: 0x00f0ff, speed: -0.55 },
            { r: 2.5, y: -4.2, color: 0x38bdf8, speed: 0.85 },
        ].forEach((t) => {
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(t.r, 0.05, 8, 48).rotateX(Math.PI / 2),
                new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.45 })
            );
            ring.position.y = t.y;
            ring.userData.speed = t.speed;
            scene.add(ring);
            turbinasReactor.push(ring);
        });

        const pilarGeo = new THREE.CylinderGeometry(0.045, 0.085, 5.8, 8);
        const pilarMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.25 });
        const capGeo = new THREE.OctahedronGeometry(0.2, 0);
        const capMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

        for (let i = 0; i < 10; i++) {
            const ang = (i * Math.PI * 2) / 10 + Math.PI / 10;
            const px = Math.cos(ang) * 8.7;
            const pz = Math.sin(ang) * 8.7;

            const pilar = new THREE.Mesh(pilarGeo, pilarMat);
            pilar.position.set(px, 2.9, pz);
            scene.add(pilar);

            const cap = new THREE.Mesh(capGeo, capMat);
            cap.position.set(px, 5.9, pz);
            scene.add(cap);

            const glow = crearSpriteGlow(THREE, 0x00f0ff, 1.35);
            glow.position.set(px, 5.9, pz);
            scene.add(glow);
        }

        astrolabioExt = new THREE.Mesh(
            new THREE.TorusGeometry(11.8, 0.035, 8, 96),
            new THREE.MeshBasicMaterial({ color: 0x0088ff, transparent: true, opacity: 0.28 })
        );
        astrolabioExt.position.set(0, 3.6, 0);
        astrolabioExt.rotation.x = Math.PI * 0.42;
        scene.add(astrolabioExt);

        astrolabioInt = new THREE.Mesh(
            new THREE.TorusGeometry(10.4, 0.025, 8, 96),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.34 })
        );
        astrolabioInt.position.set(0, 4.2, 0);
        astrolabioInt.rotation.set(Math.PI * 0.56, 0.2, 0);
        scene.add(astrolabioInt);

        const godRay = new THREE.Mesh(
            new THREE.CylinderGeometry(0.9, 2.3, 8.5, 32, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0x00f0ff,
                transparent: true,
                opacity: 0.055,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            })
        );
        godRay.position.set(0, 4.6, 0);
        scene.add(godRay);
    }

    function construirMesaCentral3D(THREE) {
        const grupoMesa = new THREE.Group();

        const pedMat = crearMaterialFresnel(THREE, 0x00f0ff, { baseColor: 0x040d20, rimPower: 2.2, intensity: 1.1 });
        const base1 = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.25, 36), pedMat);
        base1.position.y = 0.125;
        grupoMesa.add(base1);

        const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.4, 0.46, 36), pedMat);
        base2.position.y = 0.45;
        grupoMesa.add(base2);

        const disco = new THREE.Mesh(
            new THREE.CylinderGeometry(1.72, 1.72, 0.04, 48),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.2 })
        );
        disco.position.y = 0.7;
        grupoMesa.add(disco);

        mesaAnilloExt = new THREE.Mesh(
            new THREE.TorusGeometry(1.75, 0.032, 10, 64).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff })
        );
        mesaAnilloExt.position.y = 0.74;
        grupoMesa.add(mesaAnilloExt);

        mesaAnilloInt = new THREE.Mesh(
            new THREE.TorusGeometry(1.18, 0.022, 8, 48).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
        );
        mesaAnilloInt.position.y = 0.86;
        grupoMesa.add(mesaAnilloInt);

        eqBarrasMesa = [];
        const barGeo = new THREE.BoxGeometry(0.055, 0.22, 0.055);
        for (let i = 0; i < 24; i++) {
            const ang = (i * Math.PI * 2) / 24;
            const bMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85 });
            const bar = new THREE.Mesh(barGeo, bMat);
            bar.position.set(Math.cos(ang) * 1.42, 0.88, Math.sin(ang) * 1.42);
            bar.rotation.y = -ang;
            grupoMesa.add(bar);
            eqBarrasMesa.push(bar);
        }

        nucleoMesaMesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.28, 1),
            new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        nucleoMesaMesh.position.y = 1.56;
        grupoMesa.add(nucleoMesaMesh);

        const coreGlow = crearSpriteGlow(THREE, 0x00f0ff, 2.2);
        nucleoMesaMesh.add(coreGlow);

        nucleoMesaExterior = new THREE.Mesh(
            new THREE.TorusKnotGeometry(0.42, 0.022, 64, 8, 2, 3),
            new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.82 })
        );
        nucleoMesaExterior.position.y = 1.56;
        grupoMesa.add(nucleoMesaExterior);

        scene.add(grupoMesa);
    }

    function construirCeldaFirewall3D(THREE) {
        celdaFirewallGroup = new THREE.Group();
        celdaFirewallGroup.position.set(0, 3.45, -6.3);

        const cellMat = crearMaterialFresnel(THREE, 0xff0055, { baseColor: 0x18030b, rimPower: 2.0, intensity: 1.25 });

        const pisoCelda = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.2, 0.2, 24), cellMat);
        celdaFirewallGroup.add(pisoCelda);

        const techoCelda = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.45, 0.18, 24), cellMat);
        techoCelda.position.y = 2.28;
        celdaFirewallGroup.add(techoCelda);

        const aroInf = new THREE.Mesh(
            new THREE.TorusGeometry(1.42, 0.034, 8, 36).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xff0055 })
        );
        aroInf.position.y = 0.1;
        celdaFirewallGroup.add(aroInf);

        const aroSup = aroInf.clone();
        aroSup.position.y = 2.18;
        celdaFirewallGroup.add(aroSup);

        laserBarsGroup = new THREE.Group();
        const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 2.08, 6);
        const numBars = 18;
        for (let i = 0; i < numBars; i++) {
            const ang = (i * Math.PI * 2) / numBars;
            const barMat = new THREE.MeshBasicMaterial({
                color: 0xff0055,
                transparent: true,
                opacity: 0.55,
            });
            const bar = new THREE.Mesh(barGeo, barMat);
            bar.position.set(Math.cos(ang) * 1.35, 1.14, Math.sin(ang) * 1.35);
            laserBarsGroup.add(bar);
        }
        celdaFirewallGroup.add(laserBarsGroup);

        rayosFirewall = [];
        for (let r = 0; r < 3; r++) {
            const pts = Array.from({ length: 7 }, (_, k) => new THREE.Vector3(0, 0.15 + k * 0.33, 0));
            const geo = new THREE.BufferGeometry().setFromPoints(pts);
            const mat = new THREE.LineBasicMaterial({ color: 0xff3377, transparent: true, opacity: 0.85 });
            const line = new THREE.Line(geo, mat);
            celdaFirewallGroup.add(line);
            rayosFirewall.push(line);
        }

        arcosFirewallGroup = new THREE.Group();
        arcosFirewallGroup.position.y = 1.15;
        const arc1 = new THREE.Mesh(
            new THREE.TorusGeometry(1.56, 0.018, 6, 48).rotateX(Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.55 })
        );
        arcosFirewallGroup.add(arc1);
        celdaFirewallGroup.add(arcosFirewallGroup);

        const rielGeo = new THREE.CylinderGeometry(0.025, 0.025, 6.2, 8);
        const rielMat = new THREE.MeshBasicMaterial({ color: 0xff0055, transparent: true, opacity: 0.35 });
        [-1.5, 1.5].forEach((rx) => {
            const riel = new THREE.Mesh(rielGeo, rielMat);
            riel.position.set(rx, 3.1, -6.3);
            scene.add(riel);
        });

        const cellBeam = new THREE.Mesh(
            new THREE.CylinderGeometry(1.3, 1.5, 6.5, 24, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xff0055,
                transparent: true,
                opacity: 0.06,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending,
            })
        );
        cellBeam.position.set(0, 3.25, -6.3);
        scene.add(cellBeam);

        scene.add(celdaFirewallGroup);
    }

    function construirEstaciones3D(THREE) {
        DEFAULT_AGENTES.forEach((ag) => {
            if (ag.zona === "aislado" || ag.id === "revan") return;
            const stGroup = new THREE.Group();
            stGroup.position.set(ag.estacion.x, 0, ag.estacion.z);

            const pad = new THREE.Mesh(
                new THREE.RingGeometry(0.74, 0.94, 36).rotateX(-Math.PI / 2),
                new THREE.MeshBasicMaterial({ color: ag.color, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
            );
            pad.position.y = 0.035;
            stGroup.add(pad);

            const pedMat = crearMaterialFresnel(THREE, ag.color, { baseColor: 0x050e20, rimPower: 2.2, intensity: 1.1 });
            const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 0.35), pedMat);
            pedestal.position.set(0, 0.36, -0.82);
            stGroup.add(pedestal);

            const texPantalla = crearTexturaPantalla(THREE, ag.id, ag.color);
            const pantalla = new THREE.Mesh(
                new THREE.PlaneGeometry(1.52, 0.84),
                new THREE.MeshBasicMaterial({
                    map: texPantalla,
                    transparent: true,
                    opacity: 0.94,
                    side: THREE.DoubleSide,
                })
            );
            pantalla.position.set(0, 1.28, -0.82);
            stGroup.add(pantalla);

            stGroup.lookAt(0, 0, 0);
            scene.add(stGroup);
        });
    }

    function crearModeloAvatar3D(THREE, ag) {
        const root = new THREE.Group();
        const colorHex = new THREE.Color(ag.color);

        const armorMat = crearMaterialFresnel(THREE, ag.color, {
            baseColor: 0x061229,
            rimPower: 1.85,
            intensity: 1.35,
        });
        const neonMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const whiteCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

        const anilloBase = new THREE.Mesh(
            new THREE.RingGeometry(0.38, 0.49, 32).rotateX(-Math.PI / 2),
            new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        anilloBase.position.y = 0.04;
        root.add(anilloBase);

        const rig = new THREE.Group();
        root.add(rig);

        const legGeo = new THREE.CylinderGeometry(0.072, 0.052, 0.56, 10);
        const legL = new THREE.Mesh(legGeo, armorMat);
        legL.position.set(-0.13, 0.3, 0);
        const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.22), neonMat);
        bootL.position.set(0, -0.26, 0.03);
        legL.add(bootL);
        rig.add(legL);

        const legR = new THREE.Mesh(legGeo, armorMat);
        legR.position.set(0.13, 0.3, 0);
        legR.add(bootL.clone());
        rig.add(legR);

        const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.15, 8), armorMat);
        pelvis.position.y = 0.6;
        rig.add(pelvis);

        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.16, 0.58, 8), armorMat);
        torso.position.y = 0.95;
        rig.add(torso);

        const reactorRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 24), neonMat);
        reactorRing.position.set(0, 0.99, 0.22);
        rig.add(reactorRing);

        const reactorCore = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), whiteCoreMat);
        reactorCore.position.set(0, 0.99, 0.22);
        reactorCore.add(crearSpriteGlow(THREE, ag.color, 0.85));
        rig.add(reactorCore);

        const pauldronGeo = new THREE.ConeGeometry(0.13, 0.24, 5);
        const pL = new THREE.Mesh(pauldronGeo, armorMat);
        pL.position.set(-0.32, 1.19, 0);
        pL.rotation.z = 0.45;
        const pR = new THREE.Mesh(pauldronGeo, armorMat);
        pR.position.set(0.32, 1.19, 0);
        pR.rotation.z = -0.45;
        rig.add(pL, pR);

        const armGeo = new THREE.CylinderGeometry(0.054, 0.042, 0.52, 8);
        armGeo.translate(0, -0.22, 0);
        const armL = new THREE.Mesh(armGeo, armorMat);
        armL.position.set(-0.3, 1.15, 0);
        rig.add(armL);

        const armR = new THREE.Mesh(armGeo, armorMat);
        armR.position.set(0.3, 1.15, 0);
        rig.add(armR);

        const headGroup = new THREE.Group();
        headGroup.position.y = 1.46;
        const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.185, 1), armorMat);
        headGroup.add(head);

        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.09), whiteCoreMat);
        visor.position.set(0, 0.01, 0.145);
        headGroup.add(visor);
        rig.add(headGroup);

        let extraOrbit = null;
        let handProp = null;

        if (ag.id === "revan") {
            extraOrbit = new THREE.Group();
            extraOrbit.position.y = 0.29;
            const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.018, 8, 32).rotateX(Math.PI / 2), neonMat);
            const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 8, 32).rotateX(Math.PI / 2.3), neonMat);
            extraOrbit.add(halo1, halo2);
            headGroup.add(extraOrbit);

            const wingGeo = new THREE.PlaneGeometry(0.22, 0.78);
            const wingMat = new THREE.MeshBasicMaterial({
                color: colorHex,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.42,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const wL = new THREE.Mesh(wingGeo, wingMat);
            wL.position.set(-0.28, 1.04, -0.2);
            wL.rotation.set(0.22, -0.45, 0.28);
            const wR = new THREE.Mesh(wingGeo, wingMat);
            wR.position.set(0.28, 1.04, -0.2);
            wR.rotation.set(0.22, 0.45, -0.28);
            rig.add(wL, wR);
        } else if (ag.id === "coder") {
            extraOrbit = new THREE.Group();
            extraOrbit.position.y = 1.12;
            for (let i = 0; i < 4; i++) {
                const cubo = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), neonMat);
                const a = (i * Math.PI * 2) / 4;
                cubo.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
                extraOrbit.add(cubo);
            }
            rig.add(extraOrbit);

            handProp = new THREE.Mesh(
                new THREE.PlaneGeometry(0.66, 0.26),
                new THREE.MeshBasicMaterial({ color: 0x0088ff, side: THREE.DoubleSide, transparent: true, opacity: 0.48 })
            );
            handProp.position.set(0, 0.9, 0.48);
            handProp.rotation.x = -0.85;
            rig.add(handProp);
        } else if (ag.id === "creative") {
            extraOrbit = new THREE.Group();
            extraOrbit.position.y = 1.18;
            for (let i = 0; i < 3; i++) {
                const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), neonMat);
                const a = (i * Math.PI * 2) / 3;
                oct.position.set(Math.cos(a) * 0.5, 0.08 * i, Math.sin(a) * 0.5);
                extraOrbit.add(oct);
            }
            rig.add(extraOrbit);

            handProp = new THREE.Mesh(
                new THREE.TorusKnotGeometry(0.15, 0.025, 48, 6),
                new THREE.MeshBasicMaterial({ color: 0xff00aa, wireframe: true })
            );
            handProp.position.set(0, 1.02, 0.5);
            rig.add(handProp);
        } else if (ag.id === "action") {
            const emGeo = new THREE.BoxGeometry(0.095, 0.095, 0.26);
            const emL = new THREE.Mesh(emGeo, neonMat);
            emL.position.set(0, -0.34, 0.06);
            armL.add(emL);
            armR.add(emL.clone());
        } else if (ag.id === "inspector") {
            extraOrbit = new THREE.Group();
            extraOrbit.position.y = 1.68;
            const dron = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), neonMat);
            dron.position.set(0.56, 0.08, 0);
            dron.add(crearSpriteGlow(THREE, 0xffaa00, 0.75));

            const scanCone = new THREE.Mesh(
                new THREE.ConeGeometry(0.35, 1.6, 16, 1, true),
                new THREE.MeshBasicMaterial({
                    color: 0xffaa00,
                    transparent: true,
                    opacity: 0.16,
                    side: THREE.DoubleSide,
                    depthWrite: false,
                    blending: THREE.AdditiveBlending,
                })
            );
            scanCone.position.set(0.56, -0.74, 0);
            extraOrbit.add(dron, scanCone);
            rig.add(extraOrbit);
        } else if (ag.id === "security") {
            const hornGeo = new THREE.ConeGeometry(0.048, 0.28, 4);
            const hL = new THREE.Mesh(hornGeo, neonMat);
            hL.position.set(-0.14, 0.21, 0);
            hL.rotation.z = 0.35;
            const hR = new THREE.Mesh(hornGeo, neonMat);
            hR.position.set(0.14, 0.21, 0);
            hR.rotation.z = -0.35;
            const hC = new THREE.Mesh(hornGeo, neonMat);
            hC.position.set(0, 0.25, 0.04);
            headGroup.add(hL, hR, hC);
        }

        const hitBox = new THREE.Mesh(
            new THREE.CylinderGeometry(0.46, 0.46, 2.0, 8),
            new THREE.MeshBasicMaterial({ visible: false })
        );
        hitBox.position.y = 0.96;
        hitBox.userData.agenteId = ag.id;
        root.add(hitBox);

        return { root, rig, legL, legR, armL, armR, headGroup, anilloBase, extraOrbit, handProp, hitBox };
    }

    function construirAvatares3D(THREE) {
        const hudLayer = $("projected-hud-layer");
        hudLayer.innerHTML = "";

        state.entidades = DEFAULT_AGENTES.map((base) => {
            const parts = crearModeloAvatar3D(THREE, base);
            const isFirewall = base.zona === "aislado";

            if (isFirewall) {
                parts.root.position.set(0, 0.1, 0);
                parts.root.scale.setScalar(1.1);
                celdaFirewallGroup.add(parts.root);
            } else {
                parts.root.position.set(base.estacion.x, 0, base.estacion.z);
                scene.add(parts.root);
            }

            const tagEl = document.createElement("div");
            tagEl.className = "hud-agent-tag";
            tagEl.style.setProperty("--ag-color", base.color);
            tagEl.innerHTML = `
                <div class="hud-speech-bubble" hidden></div>
                <span class="hud-name-pill">${base.nombre}</span>
            `;
            hudLayer.appendChild(tagEl);

            return {
                ...base,
                x: base.estacion.x,
                z: base.estacion.z,
                tx: base.estacion.x,
                tz: base.estacion.z,
                rotY: 0,
                walkPhase: Math.random() * Math.PI * 2,
                actionPhase: Math.random() * Math.PI * 2,
                estadoAnim: "WORKING",
                actividadTexto: `Operando en ${base.estacion.label.toLowerCase()}`,
                burbuja: null,
                timerDecision: 1.5 + Math.random() * 2.5,
                mesh: parts,
                hudEl: tagEl,
                bubbleEl: tagEl.querySelector(".hud-speech-bubble"),
                pillEl: tagEl.querySelector(".hud-name-pill"),
            };
        });

        renderizarTogglesRoster();
    }

    function construirParticulasEspacio(THREE) {
        const count = 420;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 30;
            positions[i * 3 + 1] = Math.random() * 13 - 3.5;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0x00f0ff,
            size: 0.14,
            map: glowTexture,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.72,
        });
        polvoPuntos = new THREE.Points(geo, mat);
        scene.add(polvoPuntos);
    }

    // --- 5. RAYCASTING E INTERACCIÓN 3D ---
    function configurarInteraccion3D(THREE, canvas) {
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();
        const planoPiso = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        function getNDC(e) {
            const rect = canvas.getBoundingClientRect();
            mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        }

        canvas.addEventListener("click", (e) => {
            getNDC(e);
            raycaster.setFromCamera(mouse, camera);
            const hitBoxes = state.entidades.map((ent) => ent.mesh.hitBox);
            const hits = raycaster.intersectObjects(hitBoxes, false);
            if (hits.length > 0) {
                const agId = hits[0].object.userData.agenteId;
                const ent = state.entidades.find((a) => a.id === agId);
                if (ent) mostrarInspectorAgente(ent);
            }
        });

        canvas.addEventListener("dblclick", (e) => {
            if (state.enDeliberacion) return;
            getNDC(e);
            raycaster.setFromCamera(mouse, camera);
            const punto = new THREE.Vector3();
            if (raycaster.ray.intersectPlane(planoPiso, punto)) {
                const distCentro = Math.hypot(punto.x, punto.z);
                if (distCentro > 2.1 && distCentro < 8.0) {
                    const revan = state.entidades.find((a) => a.id === "revan");
                    if (revan) {
                        revan.tx = punto.x;
                        revan.tz = punto.z;
                        revan.actividadTexto = `Desplazándose a (${punto.x.toFixed(1)}, ${punto.z.toFixed(1)})`;
                        destinoMarkerGroup.position.set(punto.x, 0.04, punto.z);
                        destinoMarkerGroup.userData.vida = 1.0;
                        audioSystem.playTone(540, 0.14, "sine", 0.045, 820);
                    }
                }
            }
        });
    }

    // --- 6. SIMULACIÓN CON EVASIÓN DE COLISIONES Y ANIMACIONES ---
    function dispararOndaChoque(color = 0x00f0ff) {
        if (!shockwaveMesh || !shockwaveMat) return;
        shockwaveMat.color.set(color);
        shockwaveVida = 1.0;
        audioSystem.playPulso();
    }

    function aplicarModoReunion(activar) {
        state.modoReunion = activar;
        const btnReu = $("btn-modo-reunion");
        const btnLib = $("btn-modo-libre");
        if (btnReu) btnReu.classList.toggle("active", activar);
        if (btnLib) btnLib.classList.toggle("active", !activar);

        if (activar) dispararOndaChoque(0x00f0ff);

        state.entidades.forEach((ent) => {
            const invitado = ent.id === "revan" || state.seleccionados.has(ent.id);
            if (activar && invitado) {
                ent.tx = ent.reunion.x;
                ent.tz = ent.reunion.z;
                ent.actividadTexto =
                    ent.zona === "aislado"
                        ? "Descendiendo cápsula de contención"
                        : "Acudiendo a la mesa central";
            } else {
                ent.tx = ent.estacion.x;
                ent.tz = ent.estacion.z;
                ent.actividadTexto = "Regresando a estación";
            }
        });
    }

    function interpolarCamara(presetKey) {
        const p = CAM_PRESETS[presetKey];
        if (!p || !window.THREE) return;
        state.cineTour = false;
        const btnTour = $("btn-cine-tour");
        if (btnTour) btnTour.classList.remove("active");
        state.camObjetivoPos = new window.THREE.Vector3(...p.pos);
        state.camObjetivoTarget = new window.THREE.Vector3(...p.target);
    }

    function enfocarCamaraEnAgente(ent) {
        if (!ent || !window.THREE) return;
        const posMundo = new window.THREE.Vector3();
        ent.mesh.root.getWorldPosition(posMundo);

        const dir = posMundo.clone().setY(0);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
        dir.normalize();

        state.camObjetivoTarget = posMundo.clone().add(new window.THREE.Vector3(0, 1.15, 0));
        state.camObjetivoPos = posMundo
            .clone()
            .add(dir.multiplyScalar(3.3))
            .add(new window.THREE.Vector3(0, 2.05, 0));
    }

    function lanzarPaqueteDatos3D(origenEnt, destinoEnt) {
        if (!window.THREE) return;
        const THREE = window.THREE;
        const p1 = new THREE.Vector3();
        const p2 = new THREE.Vector3();
        origenEnt.mesh.root.getWorldPosition(p1);
        destinoEnt.mesh.root.getWorldPosition(p2);
        p1.y += 1.05;
        p2.y += 1.05;

        const esfera = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.09, 0),
            new THREE.MeshBasicMaterial({ color: origenEnt.color })
        );
        esfera.add(crearSpriteGlow(THREE, origenEnt.color, 0.75));
        scene.add(esfera);
        paquetes3D.push({ mesh: esfera, p1, p2, t: 0 });
    }

    function actualizarArcoPlasma(THREE, origen, destino, colorHex, elapsed) {
        if (!arcoConexionMesh || !arcoConexionMat) return;
        const medio = origen.clone().lerp(destino, 0.5);
        medio.y += 1.15 + Math.sin(elapsed * 7) * 0.12;
        const curva = new THREE.QuadraticBezierCurve3(origen, medio, destino);
        if (arcoConexionMesh.geometry) arcoConexionMesh.geometry.dispose();
        arcoConexionMesh.geometry = new THREE.TubeGeometry(curva, 24, 0.024, 8, false);
        arcoConexionMat.color.set(colorHex);
        arcoConexionMesh.visible = true;
    }

    function actualizarSimulacion3D(dt, elapsed) {
        const THREE = window.THREE;

        for (const mat of fresnelMaterials) {
            mat.uniforms.uTime.value = elapsed;
        }

        for (const turb of turbinasReactor) {
            turb.rotation.z += dt * turb.userData.speed;
        }
        if (astrolabioExt) astrolabioExt.rotation.z = elapsed * 0.12;
        if (astrolabioInt) astrolabioInt.rotation.z = -elapsed * 0.18;

        if (shockwaveVida > 0 && shockwaveMesh && shockwaveMat) {
            shockwaveVida = Math.max(0, shockwaveVida - dt * 0.85);
            const escala = 1 + (1 - shockwaveVida) * 14.5;
            shockwaveMesh.scale.set(escala, escala, 1);
            shockwaveMat.opacity = shockwaveVida * 0.7;
        }

        if (mesaAnilloExt) mesaAnilloExt.rotation.z = elapsed * 0.7;
        if (mesaAnilloInt) mesaAnilloInt.rotation.z = -elapsed * 1.2;

        const hablandoActivo = Boolean(state.hablanteId);
        eqBarrasMesa.forEach((bar, i) => {
            const amp = hablandoActivo
                ? 0.6 + Math.abs(Math.sin(elapsed * 11 + i * 0.65)) * 2.2
                : 0.4 + Math.abs(Math.sin(elapsed * 3 + i * 0.4)) * 0.65;
            bar.scale.y = amp;
            bar.position.y = 0.76 + (0.22 * amp) / 2;
        });

        if (nucleoMesaMesh) {
            nucleoMesaMesh.rotation.y = elapsed * 1.7;
            nucleoMesaMesh.position.y = 1.56 + Math.sin(elapsed * 2.6) * 0.06;
        }
        if (nucleoMesaExterior) {
            nucleoMesaExterior.rotation.y = -elapsed * 1.0;
            nucleoMesaExterior.rotation.z = elapsed * 0.6;
            nucleoMesaExterior.position.y = 1.56 + Math.sin(elapsed * 2.6) * 0.06;
            const escalaNuc = state.modoReunion ? 1.28 : 0.94;
            nucleoMesaExterior.scale.lerp(new THREE.Vector3(escalaNuc, escalaNuc, escalaNuc), Math.min(1, dt * 4));
        }
        if (polvoPuntos) {
            polvoPuntos.rotation.y = elapsed * 0.03;
        }

        if (destinoMarkerGroup && destinoMarkerGroup.userData.vida > 0) {
            destinoMarkerGroup.userData.vida = Math.max(0, destinoMarkerGroup.userData.vida - dt * 0.7);
            destinoMarkerGroup.userData.mat.opacity = destinoMarkerGroup.userData.vida;
            const s = 1 + (1 - destinoMarkerGroup.userData.vida) * 0.65;
            destinoMarkerGroup.scale.set(s, 1, s);
        }

        if (celdaFirewallGroup) {
            const firewallConvocado = state.modoReunion && state.seleccionados.has("security");
            const targetY = firewallConvocado ? 1.1 : 3.45;
            const targetZ = firewallConvocado ? -4.6 : -6.3;
            celdaFirewallGroup.position.y += (targetY - celdaFirewallGroup.position.y) * Math.min(1, dt * 3.2);
            celdaFirewallGroup.position.z += (targetZ - celdaFirewallGroup.position.z) * Math.min(1, dt * 3.2);

            if (laserBarsGroup) {
                laserBarsGroup.children.forEach((bar, idx) => {
                    bar.material.opacity = 0.38 + 0.25 * Math.sin(elapsed * 8 + idx);
                });
            }
            if (arcosFirewallGroup) {
                arcosFirewallGroup.rotation.y = elapsed * 1.5;
            }
            rayosFirewall.forEach((line, idx) => {
                const posAttr = line.geometry.attributes.position;
                const angBase = (idx * Math.PI * 2) / 3 + elapsed * 1.8;
                const rad = 1.12;
                for (let k = 0; k < posAttr.count; k++) {
                    const t = k / (posAttr.count - 1);
                    const jitterX = (Math.random() - 0.5) * 0.22;
                    const jitterZ = (Math.random() - 0.5) * 0.22;
                    posAttr.setXYZ(
                        k,
                        Math.cos(angBase + t * 0.5) * rad + jitterX,
                        0.15 + t * 1.98,
                        Math.sin(angBase + t * 0.5) * rad + jitterZ
                    );
                }
                posAttr.needsUpdate = true;
            });
        }

        const terrestres = state.entidades.filter((e) => e.zona !== "aislado");
        for (let i = 0; i < terrestres.length; i++) {
            for (let j = i + 1; j < terrestres.length; j++) {
                const a = terrestres[i];
                const b = terrestres[j];
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const dist = Math.hypot(dx, dz);
                const minSep = 1.18;
                if (dist > 0.001 && dist < minSep) {
                    const push = ((minSep - dist) / minSep) * dt * 2.5;
                    const nx = dx / dist;
                    const nz = dz / dist;
                    a.x -= nx * push;
                    a.z -= nz * push;
                    b.x += nx * push;
                    b.z += nz * push;
                }
            }
        }

        for (const ent of state.entidades) {
            const m = ent.mesh;
            const hablando = state.hablanteId === ent.id;

            if (ent.zona === "aislado") {
                const patrolX = state.modoReunion ? 0 : Math.sin(elapsed * 0.85) * 0.55;
                m.root.position.x += (patrolX - m.root.position.x) * Math.min(1, dt * 3);
                m.rig.position.y = Math.sin(elapsed * 3) * 0.035;
                m.headGroup.lookAt(0, 1.35, 0);
                m.armL.rotation.x = Math.sin(elapsed * 2.5) * 0.22;
                m.armR.rotation.x = hablando ? -0.95 + Math.sin(elapsed * 9) * 0.28 : -Math.sin(elapsed * 2.5) * 0.22;
            } else {
                const dx = ent.tx - ent.x;
                const dz = ent.tz - ent.z;
                const dist = Math.hypot(dx, dz);

                if (dist > 0.06) {
                    const vel = state.modoReunion ? 3.25 : 1.75;
                    const paso = Math.min(dist, vel * dt);
                    ent.x += (dx / dist) * paso;
                    ent.z += (dz / dist) * paso;
                    ent.walkPhase += dt * 12;
                    ent.estadoAnim = "WALKING";

                    const angObj = Math.atan2(dx, dz);
                    let diff = angObj - ent.rotY;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    ent.rotY += diff * Math.min(1, dt * 10);

                    const stride = Math.sin(ent.walkPhase) * 0.58;
                    m.legL.rotation.x = stride;
                    m.legR.rotation.x = -stride;
                    m.armL.rotation.x = -stride * 0.75;
                    m.armR.rotation.x = stride * 0.75;
                    m.rig.position.y = Math.abs(Math.sin(ent.walkPhase)) * 0.065;
                    m.rig.rotation.x = 0.08;
                    if (m.handProp) m.handProp.visible = false;
                } else {
                    ent.x = ent.tx;
                    ent.z = ent.tz;
                    ent.actionPhase += dt * 4;
                    m.legL.rotation.x *= 0.82;
                    m.legR.rotation.x *= 0.82;
                    m.rig.rotation.x *= 0.82;
                    m.rig.position.y = Math.sin(elapsed * 2.8 + ent.actionPhase) * 0.025;

                    if (state.modoReunion && (ent.id === "revan" || state.seleccionados.has(ent.id))) {
                        ent.estadoAnim = hablando ? "SPEAKING" : "MEETING";
                        if (m.handProp) m.handProp.visible = false;

                        const angMesa = Math.atan2(-ent.x, -ent.z);
                        let diff = angMesa - ent.rotY;
                        while (diff > Math.PI) diff -= Math.PI * 2;
                        while (diff < -Math.PI) diff += Math.PI * 2;
                        ent.rotY += diff * Math.min(1, dt * 8);

                        if (hablando) {
                            m.armR.rotation.x = -0.98 + Math.sin(elapsed * 10) * 0.28;
                            m.armL.rotation.x = -0.38 + Math.cos(elapsed * 7) * 0.2;
                        } else {
                            m.armL.rotation.x *= 0.85;
                            m.armR.rotation.x *= 0.85;
                        }
                    } else {
                        ent.estadoAnim = "WORKING";
                        if (m.handProp) {
                            m.handProp.visible = true;
                            m.handProp.rotation.y = elapsed * 1.8;
                        }
                        m.armL.rotation.x = -0.62 + Math.sin(elapsed * 8 + ent.actionPhase) * 0.16;
                        m.armR.rotation.x = -0.62 + Math.cos(elapsed * 9 + ent.actionPhase) * 0.16;
                    }
                }

                m.root.position.set(ent.x, 0, ent.z);
                m.root.rotation.y = ent.rotY;
            }

            if (m.extraOrbit) {
                m.extraOrbit.rotation.y = elapsed * 2.2;
            }

            const escalaAnillo = hablando ? 1.38 + Math.sin(elapsed * 9) * 0.14 : 1.0;
            m.anilloBase.scale.set(escalaAnillo, escalaAnillo, 1);

            if (ent.burbuja && !ent.burbuja.esDiscurso && elapsed > ent.burbuja.expira) {
                ent.burbuja = null;
            }

            if (!state.modoReunion && !state.enDeliberacion) {
                ent.timerDecision -= dt;
                if (ent.timerDecision <= 0) {
                    ent.timerDecision = 3.0 + Math.random() * 4.2;
                    const r = Math.random();

                    if (ent.zona === "aislado") {
                        const frase = ent.banter[Math.floor(Math.random() * ent.banter.length)];
                        ent.burbuja = { texto: frase, expira: elapsed + 3.4, esDiscurso: false };
                        ent.actividadTexto = frase;
                    } else if (r < 0.45) {
                        ent.tx = ent.estacion.x;
                        ent.tz = ent.estacion.z;
                        ent.actividadTexto = `Operando en ${ent.estacion.label.toLowerCase()}`;
                    } else if (r < 0.76) {
                        const otros = state.entidades.filter((o) => o.id !== ent.id && o.zona !== "aislado");
                        if (Math.random() < 0.45 && otros.length) {
                            const compa = otros[Math.floor(Math.random() * otros.length)];
                            ent.tx = Math.max(-6.4, Math.min(6.4, compa.estacion.x + (ent.x < compa.x ? -1.4 : 1.4)));
                            ent.tz = Math.max(-5.5, Math.min(5.5, compa.estacion.z + (Math.random() - 0.5) * 0.9));
                            ent.actividadTexto = `Sincronizando datos con ${compa.nombre}`;
                            lanzarPaqueteDatos3D(ent, compa);
                        } else {
                            ent.tx = Math.max(-6.4, Math.min(6.4, ent.estacion.x + (Math.random() - 0.5) * 1.8));
                            ent.tz = Math.max(-5.5, Math.min(5.5, ent.estacion.z + (Math.random() - 0.5) * 1.8));
                            ent.actividadTexto = "Patrullando perímetro";
                        }
                    } else {
                        const frase = ent.banter[Math.floor(Math.random() * ent.banter.length)];
                        ent.burbuja = { texto: frase, expira: elapsed + 3.4, esDiscurso: false };
                        ent.actividadTexto = frase;
                    }
                }
            }
        }

        for (let i = paquetes3D.length - 1; i >= 0; i--) {
            const pkt = paquetes3D[i];
            pkt.t += dt * 1.35;
            if (pkt.t >= 1) {
                scene.remove(pkt.mesh);
                paquetes3D.splice(i, 1);
            } else {
                pkt.mesh.position.lerpVectors(pkt.p1, pkt.p2, pkt.t);
                pkt.mesh.position.y += Math.sin(pkt.t * Math.PI) * 1.35;
                pkt.mesh.rotation.y = elapsed * 5;
            }
        }

        const hablante = state.entidades.find((e) => e.id === state.hablanteId);
        if (hablante) {
            const origen = new THREE.Vector3();
            hablante.mesh.root.getWorldPosition(origen);
            origen.y += 1.05;
            const destino = new THREE.Vector3(0, 1.56, 0);

            actualizarArcoPlasma(THREE, origen, destino, hablante.color, elapsed);

            if (nucleoMesaMesh) nucleoMesaMesh.material.color.set(hablante.color);
            if (nucleoMesaExterior) nucleoMesaExterior.material.color.set(hablante.color);
            if (nucleoMesaLuz) nucleoMesaLuz.color.set(hablante.color);
            eqBarrasMesa.forEach((b) => b.material.color.set(hablante.color));

            if (Math.random() < dt * 6) {
                const pMesh = new THREE.Mesh(
                    new THREE.SphereGeometry(0.065, 8, 8),
                    new THREE.MeshBasicMaterial({ color: 0xffffff })
                );
                pMesh.add(crearSpriteGlow(THREE, hablante.color, 0.7));
                scene.add(pMesh);
                pulsosHaz3D.push({ mesh: pMesh, p1: origen.clone(), p2: destino.clone(), t: 0 });
            }
        } else {
            if (arcoConexionMesh) arcoConexionMesh.visible = false;
            if (nucleoMesaMesh) nucleoMesaMesh.material.color.set(0xffffff);
            if (nucleoMesaExterior) nucleoMesaExterior.material.color.set(0x00f0ff);
            if (nucleoMesaLuz) nucleoMesaLuz.color.set(0x00f0ff);
            eqBarrasMesa.forEach((b) => b.material.color.set(0x00f0ff));
        }

        for (let i = pulsosHaz3D.length - 1; i >= 0; i--) {
            const ph = pulsosHaz3D[i];
            ph.t += dt * 2.2;
            if (ph.t >= 1) {
                scene.remove(ph.mesh);
                pulsosHaz3D.splice(i, 1);
            } else {
                ph.mesh.position.lerpVectors(ph.p1, ph.p2, ph.t);
                ph.mesh.position.y += Math.sin(ph.t * Math.PI) * 1.15;
            }
        }

        if (state.cineTour && !state.enDeliberacion && controls) {
            const ang = elapsed * 0.22;
            camera.position.x = Math.sin(ang) * 10.6;
            camera.position.z = Math.cos(ang) * 10.6;
            camera.position.y = 4.6 + Math.sin(elapsed * 0.4) * 0.6;
            controls.target.set(0, 1.35, -0.6);
        } else if (state.camObjetivoPos && state.camObjetivoTarget && controls) {
            camera.position.lerp(state.camObjetivoPos, Math.min(1, dt * 3.2));
            controls.target.lerp(state.camObjetivoTarget, Math.min(1, dt * 3.8));
            if (
                camera.position.distanceTo(state.camObjetivoPos) < 0.05 &&
                controls.target.distanceTo(state.camObjetivoTarget) < 0.05
            ) {
                state.camObjetivoPos = null;
                state.camObjetivoTarget = null;
            }
        }
        if (controls) controls.update();

        if (state.seleccionadoInspector) {
            const sel = state.entidades.find((e) => e.id === state.seleccionadoInspector);
            if (sel) $("insp-activity").textContent = sel.actividadTexto;
        }
    }

    // --- 7. PROYECCIÓN DE ETIQUETAS Y BURBUJAS 3D -> 2D ---
    function actualizarHUDProyectado() {
        const canvas = $("mindscape-3d-canvas");
        if (!canvas || !camera || !window.THREE) return;
        const rect = canvas.getBoundingClientRect();
        const pos = new window.THREE.Vector3();

        for (const ent of state.entidades) {
            ent.mesh.root.getWorldPosition(pos);
            pos.y += 1.98;
            pos.project(camera);

            if (pos.z > 1) {
                ent.hudEl.style.display = "none";
                continue;
            }

            const sx = (pos.x * 0.5 + 0.5) * rect.width;
            const sy = (-pos.y * 0.5 + 0.5) * rect.height;

            ent.hudEl.style.display = "flex";
            ent.hudEl.style.left = `${sx.toFixed(1)}px`;
            ent.hudEl.style.top = `${sy.toFixed(1)}px`;

            const hablando = state.hablanteId === ent.id;
            ent.pillEl.classList.toggle("speaking", hablando);

            if (ent.burbuja && ent.burbuja.texto && ent.burbuja.texto.trim()) {
                const maxC = ent.burbuja.esDiscurso ? 120 : 48;
                const clean = ent.burbuja.texto.replace(/\s+/g, " ").trim();
                ent.bubbleEl.textContent = clean.length > maxC ? clean.slice(0, maxC - 1) + "…" : clean;
                ent.bubbleEl.classList.toggle("ambient", !ent.burbuja.esDiscurso);
                ent.bubbleEl.hidden = false;
            } else {
                ent.bubbleEl.hidden = true;
            }
        }
    }

    function loop3D() {
        requestAnimationFrame(loop3D);
        if (!renderer || !scene || !camera) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;

        actualizarSimulacion3D(dt, elapsed);
        if (composer) {
            composer.render();
        } else {
            renderer.render(scene, camera);
        }
        actualizarHUDProyectado();
    }

    // --- 8. ROSTER, INSPECTOR Y COLA DE TURNOS ---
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
                        ent.pillEl.textContent = ent.nombre;
                    }
                });
                renderizarTogglesRoster();
            }
        } catch {
            // Mantiene el roster local
        }
    }

    function mostrarInspectorAgente(ent) {
        state.seleccionadoInspector = ent.id;
        const card = $("agent-inspector-card");
        card.style.setProperty("--insp-color", ent.color);
        $("insp-badge").textContent = ent.zona === "aislado" ? "CELDA AISLADA" : "CONSTRUCTO 3D";
        $("insp-name").textContent = ent.nombre;
        $("insp-role").textContent = ent.titulo;
        $("insp-activity").textContent = ent.actividadTexto;
        $("insp-spec").textContent = ent.especialidad;
        card.hidden = false;
        audioSystem.playTone(480, 0.1, "sine", 0.04, 680);
        springAnimate(card, { opacity: [0, 1], y: [12, 0], scale: [0.95, 1] }, { stiffness: 360, damping: 24 });
    }

    function cerrarInspectorAgente() {
        state.seleccionadoInspector = null;
        $("agent-inspector-card").hidden = true;
    }

    // --- POSTURAS: cada agente vota y la mesa muestra hacia dónde se inclina ---
    const POSTURAS = {
        a_favor: { color: "#00ff88", texto: "A FAVOR", valor: 1 },
        reservas: { color: "#ffaa00", texto: "CON RESERVAS", valor: 0 },
        en_contra: { color: "#ff0055", texto: "EN CONTRA", valor: -1 },
    };
    const posturasActuales = new Map();

    function actualizarMedidorConsenso() {
        const medidor = $("consenso-medidor");
        if (!medidor) return;
        const votos = [...posturasActuales.values()];
        medidor.hidden = votos.length === 0;
        if (!votos.length) return;
        const total = votos.reduce((s, v) => s + v.confianza, 0) || 1;
        const peso = votos.reduce((s, v) => s + POSTURAS[v.postura].valor * v.confianza, 0) / total;
        const pct = Math.round(((peso + 1) / 2) * 100);
        $("consenso-pct").textContent = pct + "%";
        $("consenso-aguja").style.left = pct + "%";
    }

    function aplicarPostura(turno, ent) {
        const p = POSTURAS[turno.postura];
        if (!p || turno.es_veredicto) return;
        posturasActuales.set(turno.agente_id, { postura: turno.postura, confianza: Number(turno.confianza) || 50 });
        if (ent) ent.mesh.anilloBase.material.color.set(p.color);
        dispararOndaChoque(parseInt(p.color.slice(1), 16));
        actualizarMedidorConsenso();
    }

    function reiniciarPosturas() {
        ocultarResolucion();
        posturasActuales.clear();
        state.entidades.forEach((e) => e.mesh.anilloBase.material.color.set(e.color));
        actualizarMedidorConsenso();
    }

    // --- MODO CINE: subtítulos tipo película y revelación de la resolución ---
    let timerSubtitulo = null;

    function mostrarSubtitulo(turno, texto, ent) {
        if (turno.es_veredicto) return;
        const caja = $("subtitulo");
        clearInterval(timerSubtitulo);
        caja.style.setProperty("--sub-color", turno.color || (ent && ent.color) || "#00f0ff");
        $("sub-nombre").textContent = `${turno.nombre || (ent && ent.nombre) || ""} · ${turno.titulo || ""}`;
        const destino = $("sub-texto");
        caja.hidden = false;
        if (REDUCE_MOTION) { destino.textContent = texto; return; }
        destino.textContent = "";
        const paso = Math.max(1, Math.ceil(texto.length / 110));
        let i = 0;
        timerSubtitulo = setInterval(() => {
            i = Math.min(texto.length, i + paso);
            destino.textContent = texto.slice(0, i);
            if (i >= texto.length) clearInterval(timerSubtitulo);
        }, 20);
    }

    function ocultarResolucion() {
        $("resolucion").hidden = true;
    }

    function mostrarResolucion() {
        if (!state.ultimoVeredicto) return;
        $("subtitulo").hidden = true;
        $("res-texto").textContent = state.ultimoVeredicto;
        $("resolucion").hidden = false;
        springAnimate(".resolucion-caja", { opacity: [0, 1], y: [24, 0], scale: [0.96, 1] }, { stiffness: 260, damping: 24 });
    }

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
            const contenidoTurno = extraerTextoTurno(turno);
            const nombreMostrar = turno.nombre || (ent ? ent.nombre : turno.agente_id || "AGENTE");

            if (ent) {
                ent.tx = ent.reunion.x;
                ent.tz = ent.reunion.z;
                state.hablanteId = ent.id;
                ent.burbuja = { texto: contenidoTurno, expira: Infinity, esDiscurso: true };
                ent.actividadTexto = "Interviniendo en el Consejo";

                const reactorEl = $("hud-reactor-state");
                if (reactorEl) reactorEl.innerHTML = `<i class="fa-solid fa-bolt"></i> CANAL: ${ent.nombre}`;

                audioSystem.playTurno(ent.id === "security" ? 210 : 380);
                audioSystem.hablar(ent.id, contenidoTurno);

                if (state.autoCam) {
                    enfocarCamaraEnAgente(ent);
                }
            }

            pintarTarjetaFeed(turno, contenidoTurno, ent);
            aplicarPostura(turno, ent);
            mostrarSubtitulo(turno, contenidoTurno, ent);
            $("thinking-text").textContent = `${nombreMostrar} está exponiendo su postura...`;

            const pausaLecturaMs = Math.min(3600, Math.max(1750, contenidoTurno.length * 24));
            await new Promise((r) => setTimeout(r, pausaLecturaMs));
        }

        state.procesandoCola = false;
        if (!state.enDeliberacion) {
            finalizarVisualmenteDebate();
        }
    }

    function finalizarVisualmenteDebate() {
        state.hablanteId = null;
        $("canvas-wrapper").classList.remove("cine");
        $("subtitulo").hidden = true;
        clearInterval(timerSubtitulo);
        setTimeout(mostrarResolucion, 700);
        state.entidades.forEach((e) => {
            if (e.burbuja && e.burbuja.esDiscurso) e.burbuja = null;
        });
        $("sala-status-text").textContent = "CONSENSO ALCANZADO";
        $("sala-status-pill").classList.remove("live");
        $("thinking-banner").hidden = true;
        const reactorEl = $("hud-reactor-state");
        if (reactorEl) reactorEl.innerHTML = `<i class="fa-solid fa-bolt"></i> REACTOR: NOMINAL`;
        dispararOndaChoque(0x00ff88);
        if (state.autoCam) interpolarCamara("panoramica");
    }

    function pintarTarjetaFeed(turno, contenidoPrecalculado = null, entRef = null) {
        const feed = $("feed-messages");
        const vacio = $("empty-feed");
        if (vacio) vacio.remove();

        const ent = entRef || state.entidades.find((e) => e.id === turno.agente_id);
        const contenidoTurno = contenidoPrecalculado || extraerTextoTurno(turno);
        const nombreMostrar = turno.nombre || (ent ? ent.nombre : turno.agente_id || "AGENTE");
        const colorMostrar = turno.color || (ent ? ent.color : "#00f0ff");

        const card = document.createElement("div");
        card.className = "msg-bubble" + (turno.es_veredicto ? " veredicto" : "");
        card.style.setProperty("--ag-color", colorMostrar);

        const etiquetaRonda = turno.es_veredicto
            ? "RESOLUCIÓN DEL CONSEJO"
            : turno.ronda === 0
              ? "APERTURA"
              : `RONDA ${turno.ronda ?? 1}`;

        card.innerHTML = `
            <div class="msg-head">
                <strong>${nombreMostrar}</strong>
                <span>${etiquetaRonda}</span>
            </div>
            <div class="msg-body"></div>
        `;
        card.querySelector(".msg-body").textContent = contenidoTurno;
        const postura = POSTURAS[turno.postura];
        if (postura) {
            const badge = document.createElement("span");
            badge.className = "msg-postura";
            badge.style.setProperty("--p-color", postura.color);
            badge.textContent = `${postura.texto} · ${turno.confianza ?? "?"}%`;
            card.querySelector(".msg-head").appendChild(badge);
            if (turno.postura === "en_contra") card.classList.add("disidente");
        }
        feed.appendChild(card);

        springAnimate(card, { opacity: [0, 1], y: [14, 0] }, { stiffness: 340, damping: 26 });
        feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });

        if (turno.es_veredicto) {
            state.ultimoVeredicto = contenidoTurno;
            $("verdict-actions").hidden = false;
            $("btn-copiar-veredicto").hidden = false;
            springAnimate("#verdict-actions", { opacity: [0, 1], y: [8, 0] }, { stiffness: 320, damping: 24 });
        }
    }

    function pintarAvisoErrorFeed(mensaje) {
        const feed = $("feed-messages");
        const vacio = $("empty-feed");
        if (vacio) vacio.remove();

        const card = document.createElement("div");
        card.className = "msg-bubble alerta";
        card.style.setProperty("--ag-color", "#ff0055");
        card.innerHTML = `
            <div class="msg-head">
                <strong>SISTEMA // DIAGNÓSTICO</strong>
                <span>AVISO</span>
            </div>
            <div class="msg-body"></div>
        `;
        card.querySelector(".msg-body").textContent = mensaje;
        feed.appendChild(card);
        feed.scrollTo({ top: feed.scrollHeight, behavior: "smooth" });
    }

    // --- 9. CONVOCATORIA AL CONSEJO ---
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
        state.cineTour = false;
        ocultarResolucion();
        $("canvas-wrapper").classList.add("cine");
        const btnTour = $("btn-cine-tour");
        if (btnTour) btnTour.classList.remove("active");
        state.temaActivo = tema;
        state.ultimoVeredicto = "";
        state.turnosRecibidosWS = 0;

        $("btn-convocar").disabled = true;
        $("verdict-actions").hidden = true;
        $("btn-copiar-veredicto").hidden = true;
        $("thinking-banner").hidden = false;
        $("thinking-text").textContent = "Convocando subrutinas a la mesa central...";
        $("sala-status-text").textContent = "DELIBERANDO EN 3D...";
        $("sala-status-pill").classList.add("live");

        audioSystem.playConvocar();
        aplicarModoReunion(true);
        if (state.autoCam) interpolarCamara("mesa");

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

            if (state.turnosRecibidosWS === 0) {
                if (Array.isArray(data.mensajes) && data.mensajes.length > 0) {
                    $("feed-messages").innerHTML = "";
                    data.mensajes.forEach(encolarTurno);
                } else {
                    pintarAvisoErrorFeed(
                        "El servidor respondió sin turnos de debate. Verifica que el modelo LLM esté activo o prueba con otra consulta."
                    );
                }
            }
        } catch (err) {
            pintarAvisoErrorFeed(`Error en la deliberación: ${err.message}`);
        } finally {
            state.enDeliberacion = false;
            $("btn-convocar").disabled = false;
            if (!state.procesandoCola) {
                finalizarVisualmenteDebate();
            }
        }
    }

    // --- 10. WEBSOCKET UNIFICADO ---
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
                    reiniciarPosturas();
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
                    if (coder) coder.burbuja = { texto: "Código compilado con éxito.", expira: clock.elapsedTime + 4, esDiscurso: false };
                } else if (msg.tipo === "creative_response") {
                    const creative = state.entidades.find((e) => e.id === "creative");
                    if (creative) creative.burbuja = { texto: "Render visual finalizado.", expira: clock.elapsedTime + 4, esDiscurso: false };
                }
            } catch {
                // Ignora mensajes ajenos
            }
        };

        ws.onclose = () => {
            setTimeout(conectarWS, state.reconnectDelay);
            state.reconnectDelay = Math.min(state.reconnectDelay * 1.8, 10000);
        };
    }

    // --- 11. ARRANQUE ---
    function iniciarSala3D() {
        springAnimate('[data-motion="header"]', { opacity: [0, 1], y: [-12, 0] }, { duration: 0.45 });
        springAnimate('[data-motion="panel"]', { opacity: [0, 1], y: [14, 0] }, { stagger: 0.08, delay: 0.08 });
        springAnimate('[data-motion="footer"]', { opacity: [0, 1], y: [12, 0] }, { delay: 0.16 });

        document.addEventListener("pointerdown", (e) => {
            const btn = e.target.closest("[data-tactile]");
            if (btn) springAnimate(btn, { scale: [0.95, 1] }, { stiffness: 450, damping: 24 });
        });

        if (initThreeScene()) {
            loop3D();
        }
        sincronizarRosterBackend();
        conectarWS();

        $("btn-tema").classList.toggle("active", temaSuave);
        $("btn-tema").onclick = () => {
            temaSuave = !temaSuave;
            try { localStorage.setItem("sala_tema", temaSuave ? "suave" : "neon"); } catch { /* sin almacenamiento */ }
            $("btn-tema").classList.toggle("active", temaSuave);
            aplicarTema(temaSuave);
        };

        $("btn-toggle-sfx").onclick = () => {
            audioSystem.sfxEnabled = !audioSystem.sfxEnabled;
            $("btn-toggle-sfx").classList.toggle("active", audioSystem.sfxEnabled);
            if (audioSystem.sfxEnabled) audioSystem.playTone(580, 0.1, "sine", 0.05);
        };

        $("btn-toggle-voz").onclick = () => {
            audioSystem.vozEnabled = !audioSystem.vozEnabled;
            $("btn-toggle-voz").classList.toggle("active", audioSystem.vozEnabled);
            if (!audioSystem.vozEnabled && "speechSynthesis" in window) {
                window.speechSynthesis.cancel();
            }
        };

        $("btn-modo-libre").onclick = () => {
            if (state.enDeliberacion) return;
            state.hablanteId = null;
            aplicarModoReunion(false);
        };

        $("btn-modo-reunion").onclick = () => {
            aplicarModoReunion(true);
            interpolarCamara("mesa");
        };

        $("btn-pulso-onda").onclick = () => {
            dispararOndaChoque(0x00f0ff);
        };

        $("btn-cine-tour").onclick = () => {
            state.cineTour = !state.cineTour;
            $("btn-cine-tour").classList.toggle("active", state.cineTour);
            if (state.cineTour) {
                state.camObjetivoPos = null;
                state.camObjetivoTarget = null;
            }
        };

        $("btn-toggle-feed").onclick = () => {
            const layout = $("sala-layout");
            const wide = layout.classList.toggle("widescreen");
            const icon = $("btn-toggle-feed").querySelector("i");
            if (icon) icon.className = wide ? "fa-solid fa-compress" : "fa-solid fa-expand";
        };

        document.querySelectorAll(".cam-btn[data-cam]").forEach((btn) => {
            btn.onclick = () => {
                document.querySelectorAll(".cam-btn[data-cam]").forEach((b) => b.classList.remove("active"));
                btn.classList.add("active");
                interpolarCamara(btn.dataset.cam);
            };
        });

        $("btn-auto-cam").onclick = () => {
            state.autoCam = !state.autoCam;
            $("btn-auto-cam").classList.toggle("active", state.autoCam);
        };

        $("insp-close").onclick = cerrarInspectorAgente;
        $("res-cerrar").onclick = ocultarResolucion;
        $("btn-enfocar-agente").onclick = () => {
            const ent = state.entidades.find((e) => e.id === state.seleccionadoInspector);
            if (ent) enfocarCamaraEnAgente(ent);
        };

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
            reiniciarPosturas();
            state.hablanteId = null;
            aplicarModoReunion(false);
            interpolarCamara("panoramica");
            $("feed-messages").innerHTML = `
                <div class="empty-feed" id="empty-feed">
                    <i class="fa-solid fa-atom empty-icon"></i>
                    <p>Mesa despejada. Los agentes regresaron a sus estaciones en la ciudadela 3D.</p>
                </div>`;
            $("verdict-actions").hidden = true;
            $("btn-copiar-veredicto").hidden = true;
            $("sala-status-text").textContent = "NÚCLEO 3D SINCRONIZADO";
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
            setTimeout(convocarConsejo, 550);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", iniciarSala3D);
    } else {
        iniciarSala3D();
    }
})();