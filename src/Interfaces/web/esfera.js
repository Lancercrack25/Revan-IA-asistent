let escena, camara, render, redNeuronal, nodosSinapticos, brilloNucleo;
let anillosOrbitales = [];
let particulasExplosion, velocidadesExplosion;
let estadoActual = "ESPERA";
let colorObjetivo = new THREE.Color("#0077ff");
let velocidadGiro = 0.005;
let deltaTiempo = 0;
let amplitudOnda = 0.03;

// Control Táctil / Mano (Tracking)
let manoActiva = false;
let rotXObjetivo = 0;
let rotYObjetivo = 0;
let escalaObjetivo = 1.0;
let ultimaManipulacionTs = 0;
const TIMEOUT_MANO_MS = 500;
const SUAVIZADO_MANO = 0.15;

// Estado de Verdadera Forma (Holograma estilo Ultron + Spring Physics)
let modoAvatarActivo = false;
let sobrecargaActiva = false;
let progresoExplosion = 0;
let springAvatar = { valor: 0, velocidad: 0, objetivo: 0 };

function inicializarEsfera() {
    const contenedor = document.getElementById('canvas-container');
    if (!contenedor) return;

    // 1. Escena y Niebla Deep Space
    escena = new THREE.Scene();
    escena.fog = new THREE.FogExp2(0x04040a, 0.075);

    // 2. Cámara
    camara = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camara.position.z = 7.0;

    // 3. Renderizador WebGL
    render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    render.setSize(window.innerWidth, window.innerHeight);
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    contenedor.appendChild(render.domElement);

    // 4. Geometría Compartida (Red Neuronal + Nodos)
    const geometriaEsfera = new THREE.IcosahedronGeometry(2.1, 3);
    geometriaEsfera.userData = {
        posOriginales: geometriaEsfera.attributes.position.clone()
    };

    const matLineas = new THREE.MeshBasicMaterial({
        color: colorObjetivo,
        wireframe: true,
        transparent: true,
        opacity: 0.42
    });
    redNeuronal = new THREE.Mesh(geometriaEsfera, matLineas);
    escena.add(redNeuronal);

    const matPuntos = new THREE.PointsMaterial({
        color: colorObjetivo,
        size: 0.075,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending
    });
    nodosSinapticos = new THREE.Points(geometriaEsfera, matPuntos);
    escena.add(nodosSinapticos);

    // 5. Núcleo Interno Sólido
    const geoBrillo = new THREE.SphereGeometry(0.82, 24, 24);
    const matBrillo = new THREE.MeshBasicMaterial({
        color: colorObjetivo,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending
    });
    brilloNucleo = new THREE.Mesh(geoBrillo, matBrillo);
    escena.add(brilloNucleo);

    // 6. Anillos Giroscópicos de Energía
    crearAnillosOrbitales();

    // 7. Sistema de Partículas para Onda de Choque
    crearSistemaExplosion();

    // 8. Inyectar Capa Holográfica en el DOM
    inyectarCapaHolograma(contenedor);

    // Ambientación
    generarPolvoCosmico();

    window.addEventListener('resize', enRedimension, false);
    bucleAnimacion();
    conectarServidorCore();
}

function crearAnillosOrbitales() {
    const configs = [
        { radio: 2.65, tubo: 0.012, rotX: Math.PI / 3, rotY: 0.2, vel: 0.012, opacidad: 0.35 },
        { radio: 3.05, tubo: 0.008, rotX: -Math.PI / 4, rotY: -0.4, vel: -0.009, opacidad: 0.22 },
        { radio: 3.45, tubo: 0.006, rotX: Math.PI / 2.2, rotY: 0.6, vel: 0.006, opacidad: 0.15 }
    ];

    configs.forEach(cfg => {
        const geo = new THREE.TorusGeometry(cfg.radio, cfg.tubo, 16, 120);
        const mat = new THREE.MeshBasicMaterial({
            color: colorObjetivo,
            transparent: true,
            opacity: cfg.opacidad,
            blending: THREE.AdditiveBlending
        });
        const anillo = new THREE.Mesh(geo, mat);
        anillo.rotation.set(cfg.rotX, cfg.rotY, 0);
        anillo.userData = { velBase: cfg.vel, opacidadBase: cfg.opacidad };
        escena.add(anillo);
        anillosOrbitales.push(anillo);
    });
}

function crearSistemaExplosion() {
    const cantidad = 900;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cantidad * 3);
    velocidadesExplosion = new Float32Array(cantidad * 3);

    for (let i = 0; i < cantidad; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos((Math.random() * 2) - 1);
        const r = 1.8 + Math.random() * 0.4;

        const vx = Math.sin(phi) * Math.cos(theta);
        const vy = Math.sin(phi) * Math.sin(theta);
        const vz = Math.cos(phi);

        pos[i * 3] = vx * r;
        pos[i * 3 + 1] = vy * r;
        pos[i * 3 + 2] = vz * r;

        const fuerza = 0.04 + Math.random() * 0.14;
        velocidadesExplosion[i * 3] = vx * fuerza;
        velocidadesExplosion[i * 3 + 1] = vy * fuerza;
        velocidadesExplosion[i * 3 + 2] = vz * fuerza;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData = { posInicial: pos.slice() };

    const mat = new THREE.PointsMaterial({
        color: 0x00f0ff,
        size: 0.065,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
    });

    particulasExplosion = new THREE.Points(geo, mat);
    escena.add(particulasExplosion);
}

function inyectarCapaHolograma(contenedor) {
    if (document.getElementById('revan-avatar-stage')) return;

    const estilo = document.createElement('style');
    estilo.textContent = `
        #revan-avatar-stage {
            position: fixed;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            pointer-events: none;
            z-index: 4;
            opacity: 0;
            transform: scale(0.75) translateY(30px);
            filter: blur(14px) brightness(1.4);
            will-change: transform, opacity, filter;
        }
        #revan-avatar-wrapper {
            position: relative;
            height: 82vh;
            max-height: 780px;
            aspect-ratio: 1 / 1;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: revanFloat 5s ease-in-out infinite;
        }
        #revan-avatar-img {
            width: 100%;
            height: 100%;
            object-fit: contain;
            mix-blend-mode: screen;
            mask-image: radial-gradient(circle at 50% 45%, black 52%, transparent 82%);
            -webkit-mask-image: radial-gradient(circle at 50% 45%, black 52%, transparent 82%);
            filter: drop-shadow(0 0 28px rgba(0, 210, 255, 0.65)) contrast(1.15);
            transition: filter 0.35s ease;
        }
        #revan-avatar-stage.hablando #revan-avatar-img {
            filter: drop-shadow(0 0 42px rgba(255, 30, 86, 0.85)) contrast(1.25) brightness(1.12);
        }
        #revan-arc-reactor {
            position: absolute;
            top: 47%;
            left: 50%;
            width: 72px;
            height: 72px;
            transform: translate(-50%, -50%);
            border-radius: 50%;
            background: radial-gradient(circle, #ffffff 0%, #00e5ff 35%, rgba(0, 119, 255, 0) 72%);
            mix-blend-mode: screen;
            pointer-events: none;
            animation: reactorPulse 2.4s ease-in-out infinite;
        }
        #revan-avatar-stage.hablando #revan-arc-reactor {
            background: radial-gradient(circle, #ffffff 0%, #ff2a6d 40%, rgba(255, 0, 85, 0) 75%);
            animation: reactorSpeak 0.28s ease-in-out infinite alternate;
        }
        #revan-scanline {
            position: absolute;
            inset: 10% 18%;
            background: linear-gradient(to bottom, transparent 0%, rgba(0, 240, 255, 0.16) 50%, transparent 100%);
            height: 14%;
            pointer-events: none;
            mix-blend-mode: screen;
            animation: scanMove 3.6s linear infinite;
        }
        #revan-shockwave-ring {
            position: fixed;
            top: 50%;
            left: 50%;
            width: 120px;
            height: 120px;
            transform: translate(-50%, -50%) scale(0);
            border-radius: 50%;
            border: 3px solid rgba(0, 240, 255, 0.9);
            box-shadow: 0 0 60px rgba(0, 240, 255, 0.8), inset 0 0 40px rgba(255, 0, 85, 0.6);
            pointer-events: none;
            z-index: 5;
            opacity: 0;
        }
        #revan-shockwave-ring.activar {
            animation: shockwaveBurst 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes revanFloat {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-12px); }
        }
        @keyframes reactorPulse {
            0%, 100% { transform: translate(-50%, -50%) scale(0.95); opacity: 0.75; }
            50% { transform: translate(-50%, -50%) scale(1.18); opacity: 1; }
        }
        @keyframes reactorSpeak {
            0% { transform: translate(-50%, -50%) scale(1.05); opacity: 0.85; }
            100% { transform: translate(-50%, -50%) scale(1.48); opacity: 1; }
        }
        @keyframes scanMove {
            0% { top: 12%; opacity: 0; }
            15% { opacity: 0.9; }
            85% { opacity: 0.9; }
            100% { top: 78%; opacity: 0; }
        }
        @keyframes shockwaveBurst {
            0% { transform: translate(-50%, -50%) scale(0.2); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(14); opacity: 0; }
        }
    `;
    document.head.appendChild(estilo);

    const stage = document.createElement('div');
    stage.id = 'revan-avatar-stage';
    stage.innerHTML = `
        <div id="revan-avatar-wrapper">
            <img id="revan-avatar-img" src="" alt="REVAN True Form" />
            <div id="revan-arc-reactor"></div>
            <div id="revan-scanline"></div>
        </div>
    `;
    contenedor.parentElement.appendChild(stage);

    const shock = document.createElement('div');
    shock.id = 'revan-shockwave-ring';
    contenedor.parentElement.appendChild(shock);
}

function activarVerdaderaForma(urlImagen) {
    const stage = document.getElementById('revan-avatar-stage');
    const img = document.getElementById('revan-avatar-img');
    const shock = document.getElementById('revan-shockwave-ring');
    if (!stage || !img) return;

    // 1. Fase de sobrecarga del núcleo (0.65s antes de revelar)
    sobrecargaActiva = true;
    colorObjetivo.set("#ff0055");
    velocidadGiro = 0.14;
    amplitudOnda = 0.45;

    setTimeout(() => {
        sobrecargaActiva = false;
        modoAvatarActivo = true;
        progresoExplosion = 0.01;
        particulasExplosion.material.opacity = 1.0;

        const posAttr = particulasExplosion.geometry.attributes.position;
        posAttr.array.set(particulasExplosion.geometry.userData.posInicial);
        posAttr.needsUpdate = true;

        if (shock) {
            shock.classList.remove('activar');
            void shock.offsetWidth;
            shock.classList.add('activar');
        }

        img.src = `${urlImagen}?t=${Date.now()}`;
        springAvatar.objetivo = 1.0;
        springAvatar.velocidad = 0.08;

        colorObjetivo.set("#00d8ff");
        velocidadGiro = 0.003;
        amplitudOnda = 0.04;
    }, 650);
}

function ocultarVerdaderaForma() {
    modoAvatarActivo = false;
    sobrecargaActiva = false;
    springAvatar.objetivo = 0.0;
    springAvatar.velocidad = -0.06;
    colorObjetivo.set("#0077ff");
    velocidadGiro = 0.005;
    amplitudOnda = 0.03;
}

function generarPolvoCosmico() {
    const geoFondo = new THREE.BufferGeometry();
    const cantidad = 280;
    const posiciones = new Float32Array(cantidad * 3);

    for (let i = 0; i < cantidad * 3; i += 3) {
        posiciones[i] = (Math.random() - 0.5) * 18;
        posiciones[i + 1] = (Math.random() - 0.5) * 18;
        posiciones[i + 2] = (Math.random() - 0.5) * 18;
    }

    geoFondo.setAttribute('position', new THREE.BufferAttribute(posiciones, 3));
    const matFondo = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.032,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending
    });
    escena.add(new THREE.Points(geoFondo, matFondo));
}

function conectarServidorCore() {
    const socket = new WebSocket(`ws://${window.location.host}/ws`);
    const hudTexto = document.getElementById("status-text");
    const hudContenedor = document.getElementById("hud-banner");

    socket.onmessage = function(evento) {
        try {
            const comando = JSON.parse(evento.data);

            if (comando.tipo === "manipulacion") {
                rotXObjetivo = comando.rotX;
                rotYObjetivo = comando.rotY;
                escalaObjetivo = comando.escala;
                manoActiva = true;
                ultimaManipulacionTs = Date.now();
                return;
            }

            if (comando.tipo === "revelar_forma") {
                activarVerdaderaForma(comando.imagen_url || "/static/revan_true_form.png");
                return;
            }

            if (comando.tipo === "ocultar_forma") {
                ocultarVerdaderaForma();
                return;
            }

            estadoActual = comando.estado || "ESPERA";
            const stage = document.getElementById('revan-avatar-stage');
            if (stage) {
                stage.classList.toggle('hablando', estadoActual === "HABLANDO");
            }

            if (sobrecargaActiva) return;

            if (estadoActual === "ESCUCHANDO") {
                colorObjetivo.set(comando.color || "#00ffcc");
                velocidadGiro = 0.015;
                amplitudOnda = 0.15;
            } else if (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO") {
                colorObjetivo.set(comando.color || "#ffaa00");
                velocidadGiro = 0.06;
                amplitudOnda = 0.05;
            } else if (estadoActual === "HABLANDO") {
                colorObjetivo.set(comando.color || "#ff0055");
                velocidadGiro = 0.008;
                amplitudOnda = 0.35;
            } else {
                colorObjetivo.set(comando.color || (modoAvatarActivo ? "#00d8ff" : "#0077ff"));
                velocidadGiro = 0.004;
                amplitudOnda = 0.03;
            }

            if (hudTexto) {
                const sufijo = modoAvatarActivo ? " [FORMA REAL]" : "";
                hudTexto.innerText = `REVAN V1.0 | ${estadoActual}${sufijo}`;
                hudTexto.style.color = colorObjetivo.getStyle();
            }
            if (hudContenedor) {
                hudContenedor.style.borderColor = colorObjetivo.getStyle();
                hudContenedor.style.boxShadow = `0 0 30px ${colorObjetivo.getStyle()}44, inset 0 0 15px ${colorObjetivo.getStyle()}11`;
            }
        } catch (e) {
            console.error("Error procesando paquete WebSocket:", e);
        }
    };

    socket.onclose = function() {
        setTimeout(conectarServidorCore, 2000);
    };

    socket.onerror = function() {
        socket.close();
    };
}

function actualizarSpringAvatar() {
    const stiffness = 0.11;
    const damping = 0.74;
    const fuerza = (springAvatar.objetivo - springAvatar.valor) * stiffness;
    springAvatar.velocidad = (springAvatar.velocidad + fuerza) * damping;
    springAvatar.valor += springAvatar.velocidad;

    const stage = document.getElementById('revan-avatar-stage');
    if (!stage) return;

    const v = Math.max(0, Math.min(1.25, springAvatar.valor));
    if (v <= 0.005 && springAvatar.objetivo === 0) {
        stage.style.opacity = '0';
        return;
    }

    const escala = 0.72 + (0.28 * v);
    const translateY = (1 - Math.min(1, v)) * 35;
    const blur = Math.max(0, (1 - Math.min(1, v)) * 16);

    stage.style.opacity = Math.min(1, v).toFixed(3);
    stage.style.transform = `scale(${escala.toFixed(4)}) translateY(${translateY.toFixed(1)}px)`;
    stage.style.filter = `blur(${blur.toFixed(1)}px) brightness(${1 + (1 - Math.min(1, v)) * 0.6})`;
}

function bucleAnimacion() {
    requestAnimationFrame(bucleAnimacion);
    deltaTiempo += (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO" || sobrecargaActiva) ? 0.25 : 0.05;

    actualizarSpringAvatar();

    redNeuronal.material.color.lerp(colorObjetivo, 0.08);
    nodosSinapticos.material.color.lerp(colorObjetivo, 0.08);
    brilloNucleo.material.color.lerp(colorObjetivo, 0.08);

    const opacidadMallaObj = modoAvatarActivo ? 0.18 : 0.42;
    const opacidadPuntosObj = modoAvatarActivo ? 0.35 : 0.95;
    redNeuronal.material.opacity += (opacidadMallaObj - redNeuronal.material.opacity) * 0.08;
    nodosSinapticos.material.opacity += (opacidadPuntosObj - nodosSinapticos.material.opacity) * 0.08;

    anillosOrbitales.forEach((anillo, idx) => {
        anillo.material.color.lerp(colorObjetivo, 0.08);
        const mult = sobrecargaActiva ? 6.0 : (modoAvatarActivo ? 1.8 : 1.0);
        anillo.rotation.z += anillo.userData.velBase * mult;
        anillo.rotation.x += Math.sin(deltaTiempo * 0.3 + idx) * 0.002;
        const escalaAnillo = modoAvatarActivo ? 1.38 : (sobrecargaActiva ? 0.78 : 1.0);
        anillo.scale.lerp(new THREE.Vector3(escalaAnillo, escalaAnillo, escalaAnillo), 0.07);
    });

    if (progresoExplosion > 0 && progresoExplosion < 1.0) {
        progresoExplosion += 0.018;
        const posAttr = particulasExplosion.geometry.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
            posAttr.setXYZ(
                i,
                posAttr.getX(i) + velocidadesExplosion[i * 3],
                posAttr.getY(i) + velocidadesExplosion[i * 3 + 1],
                posAttr.getZ(i) + velocidadesExplosion[i * 3 + 2]
            );
        }
        posAttr.needsUpdate = true;
        particulasExplosion.material.opacity = Math.max(0, 1 - progresoExplosion);
    }

    if (manoActiva && (Date.now() - ultimaManipulacionTs > TIMEOUT_MANO_MS)) {
        manoActiva = false;
    }

    const escalaBase = modoAvatarActivo ? 1.35 : (sobrecargaActiva ? 0.72 : 1.0);

    if (manoActiva) {
        redNeuronal.rotation.x += (rotXObjetivo - redNeuronal.rotation.x) * SUAVIZADO_MANO;
        redNeuronal.rotation.y += (rotYObjetivo - redNeuronal.rotation.y) * SUAVIZADO_MANO;
        const escalaActual = redNeuronal.scale.x;
        const nuevaEscala = escalaActual + (escalaObjetivo - escalaActual) * SUAVIZADO_MANO;
        redNeuronal.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
        nodosSinapticos.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
    } else {
        redNeuronal.rotation.y += velocidadGiro;
        redNeuronal.rotation.x += velocidadGiro * 0.3;
        const escalaActual = redNeuronal.scale.x;
        if (Math.abs(escalaActual - escalaBase) > 0.001) {
            const nuevaEscala = escalaActual + (escalaBase - escalaActual) * 0.08;
            redNeuronal.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
            nodosSinapticos.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
        }
    }

    nodosSinapticos.rotation.y = redNeuronal.rotation.y;
    nodosSinapticos.rotation.x = redNeuronal.rotation.x;

    const posAttr = redNeuronal.geometry.attributes.position;
    const posOrig = redNeuronal.geometry.userData.posOriginales;

    for (let i = 0; i < posAttr.count; i++) {
        let x = posOrig.getX(i);
        let y = posOrig.getY(i);
        let z = posOrig.getZ(i);

        let factorOnda = Math.sin(x * 1.5 + deltaTiempo) * Math.cos(y * 1.5 + deltaTiempo) * Math.sin(z * 1.0 + deltaTiempo);
        let desplazamiento = 1.0 + factorOnda * amplitudOnda;

        posAttr.setXYZ(i, x * desplazamiento, y * desplazamiento, z * desplazamiento);
    }
    posAttr.needsUpdate = true;

    let escalaBrillo = (modoAvatarActivo ? 0.4 : 1.0) + Math.sin(deltaTiempo * 2) * 0.1;
    brilloNucleo.scale.set(escalaBrillo, escalaBrillo, escalaBrillo);

    render.render(escena, camara);
}

function enRedimension() {
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    render.setSize(window.innerWidth, window.innerHeight);
}

window.onload = inicializarEsfera;