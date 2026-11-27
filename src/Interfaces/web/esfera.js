let escena, camara, render, redNeuronal, nodosSinapticos, brilloNucleo;
let ojoIzquierdo, ojoDerecho, nucleoPecho;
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

// Estado de Morphing 3D (Verdadera Forma)
let modoAvatarActivo = false;
let sobrecargaActiva = false;
let progresoExplosion = 0;
let springMorph = { valor: 0, velocidad: 0, objetivo: 0 };

function inicializarEsfera() {
    const contenedor = document.getElementById('canvas-container');
    if (!contenedor) return;

    // 1. Escena y Niebla Deep Space
    escena = new THREE.Scene();
    escena.fog = new THREE.FogExp2(0x04040a, 0.065);

    // 2. Cámara
    camara = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camara.position.z = 7.4;

    // 3. Renderizador WebGL
    render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    render.setSize(window.innerWidth, window.innerHeight);
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    contenedor.appendChild(render.domElement);

    // 4. Geometría de Alta Densidad (Subdivisión 4 = 2,562 vértices para esculpido facial 3D)
    const geometriaEsfera = new THREE.IcosahedronGeometry(2.1, 4);
    const posOriginales = geometriaEsfera.attributes.position.clone();
    const posUltron = calcularGeometriaUltron3D(posOriginales);

    geometriaEsfera.userData = {
        posOriginales: posOriginales,
        posUltron: posUltron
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
        size: 0.055,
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

    // 6. Ópticos (Ojos) y Reactor Central 3D que emergen al transformarse
    crearOpticosYReactor3D();

    // 7. Anillos Giroscópicos de Energía
    crearAnillosOrbitales();

    // 8. Sistema de Partículas para Onda de Choque
    crearSistemaExplosion();

    // 9. Polvo Cósmico Ambiental
    generarPolvoCosmico();

    window.addEventListener('resize', enRedimension, false);
    bucleAnimacion();
    conectarServidorCore();
}

/**
 * Mapea cada vértice de la esfera (x, y, z) hacia una coordenada 3D esculpida
 * que forma un busto mecánico estilo Ultron Prime (cráneo angular, crestas,
 * cuencas oculares hundidas, pómulos afilados, mandíbula articulada, cuello y hombros).
 */
function calcularGeometriaUltron3D(posAttr) {
    const count = posAttr.count;
    const destino = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
        const ox = posAttr.getX(i);
        const oy = posAttr.getY(i);
        const oz = posAttr.getZ(i);

        const r = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1;
        const nx = ox / r; // -1 a 1 (izquierda / derecha)
        const ny = oy / r; // -1 a 1 (abajo / arriba)
        const nz = oz / r; // -1 a 1 (atrás / frente)

        const absX = Math.abs(nx);
        let x = 0, y = 0, z = 0;

        // ZONA 1: CRÁNEO Y ROSTRO (ny > -0.25)
        if (ny > -0.25) {
            const tCabeza = (ny + 0.25) / 1.25; // 0 en barbilla -> 1 en coronilla
            y = -0.35 + tCabeza * 2.55; // de y=-0.35 hasta y=2.20

            // Ancho del cráneo: más estrecho en la barbilla, ancho en pómulos/sienes
            let ancho = 0.62 + Math.sin(tCabeza * Math.PI) * 0.68;
            if (tCabeza < 0.35) {
                // Mandíbula angular afilada hacia el mentón
                ancho *= (0.68 + tCabeza * 0.9);
            }

            // Profundidad (Z): frente saliente y cráneo alargado hacia atrás
            let prof = 0.78 + Math.sin(tCabeza * Math.PI) * 0.62;

            x = nx * ancho;
            z = nz * prof;

            // Crestas laterales estilo Ultron / orejas mecánicas (tCabeza entre 0.45 y 0.85)
            if (absX > 0.75 && tCabeza > 0.42 && tCabeza < 0.85) {
                const factorCresta = Math.sin(((tCabeza - 0.42) / 0.43) * Math.PI);
                x += Math.sign(nx) * 0.32 * factorCresta;
                y += 0.14 * factorCresta;
                z -= 0.12 * factorCresta;
            }

            // Cresta central en la frente/coronilla
            if (absX < 0.18 && tCabeza > 0.62 && nz > 0) {
                z += 0.22 * (1 - absX / 0.18);
                y += 0.12;
            }

            // Esculpido facial frontal (nz > 0.15)
            if (nz > 0.15) {
                // Ceño fruncido agresivo en V sobre los ojos (tCabeza ~ 0.56)
                if (tCabeza > 0.50 && tCabeza < 0.64 && absX > 0.12 && absX < 0.65) {
                    const fCeja = 1 - Math.abs(tCabeza - 0.56) / 0.08;
                    z += 0.24 * fCeja;
                    y -= 0.08 * (1 - absX) * fCeja; // inclinación en V
                }

                // Cuencas oculares hundidas (tCabeza ~ 0.46)
                if (tCabeza > 0.40 && tCabeza < 0.52 && absX > 0.16 && absX < 0.56) {
                    const fOjo = Math.sin(((tCabeza - 0.40) / 0.12) * Math.PI);
                    z -= 0.28 * fOjo;
                }

                // Pómulos afilados (tCabeza ~ 0.34)
                if (tCabeza > 0.26 && tCabeza < 0.42 && absX > 0.35) {
                    z += 0.20;
                    x += Math.sign(nx) * 0.10;
                }

                // Puente nasal robótico central
                if (absX < 0.14 && tCabeza > 0.26 && tCabeza < 0.52) {
                    z += 0.18 * (1 - absX / 0.14);
                }

                // Rejilla bucal / mandíbula inferior (tCabeza < 0.24)
                if (tCabeza < 0.24 && absX < 0.48) {
                    // Hendidura de la boca mecánica
                    if (tCabeza > 0.11 && tCabeza < 0.17) {
                        z -= 0.18;
                    } else {
                        z += 0.14;
                    }
                }
            }
        }
        // ZONA 2: CUELLO HIDRÁULICO (-0.52 < ny <= -0.25)
        else if (ny > -0.52) {
            const tCuello = (ny + 0.52) / 0.27; // 0 base cuello -> 1 bajo barbilla
            y = -0.95 + tCuello * 0.60;
            // Nervaduras verticales del cuello mecánico
            const estrias = 1 + 0.08 * Math.cos(nx * 18);
            x = nx * 0.62 * estrias;
            z = nz * 0.62 * estrias - 0.12;
        }
        // ZONA 3: HOMBROS Y PECHO BLINDADO (ny <= -0.52)
        else {
            const tTorso = (-0.52 - ny) / 0.48; // 0 clavícula -> 1 pecho/hombros
            y = -0.95 - tTorso * 1.15;

            // Expansión ancha hacia los hombros blindados
            const expansionHombros = 0.72 + Math.pow(tTorso, 0.75) * 1.75;
            x = nx * expansionHombros;
            z = nz * (0.68 + tTorso * 0.55);

            // Placas elevadas de hombreras en los extremos
            if (absX > 0.55) {
                y += 0.24 * (absX - 0.55) * (1 - tTorso * 0.5);
                z += 0.12;
            }

            // Coraza pectoral angular en el frente
            if (nz > 0.2 && absX < 0.55) {
                z += 0.25 * Math.sin(tTorso * Math.PI);
            }
        }

        // Cuantización sutil para dar facetas mecánicas afiladas tipo armadura
        destino[i * 3] = x;
        destino[i * 3 + 1] = y;
        destino[i * 3 + 2] = z;
    }

    return destino;
}

function crearOpticosYReactor3D() {
    // Geometría afilada en forma de prisma/rombo para los ojos estilo Ultron
    const geoOjo = new THREE.OctahedronGeometry(0.16, 0);
    geoOjo.scale(1.65, 0.45, 0.6);

    const matOjo = new THREE.MeshBasicMaterial({
        color: 0xff1e56,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
    });

    ojoIzquierdo = new THREE.Mesh(geoOjo, matOjo);
    ojoIzquierdo.position.set(-0.36, 0.84, 0.96);
    ojoIzquierdo.rotation.set(0.1, -0.25, -0.24); // Inclinación agresiva hacia el centro
    redNeuronal.add(ojoIzquierdo);

    ojoDerecho = new THREE.Mesh(geoOjo, matOjo.clone());
    ojoDerecho.position.set(0.36, 0.84, 0.96);
    ojoDerecho.rotation.set(0.1, 0.25, 0.24);
    redNeuronal.add(ojoDerecho);

    // Reactor de energía en el centro del pecho
    const geoReactor = new THREE.RingGeometry(0.12, 0.26, 6);
    const matReactor = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
    });
    nucleoPecho = new THREE.Mesh(geoReactor, matReactor);
    nucleoPecho.position.set(0, -1.42, 1.18);
    redNeuronal.add(nucleoPecho);
}

function crearAnillosOrbitales() {
    const configs = [
        { radio: 2.75, tubo: 0.011, rotX: Math.PI / 3, rotY: 0.2, vel: 0.012, opacidad: 0.32 },
        { radio: 3.15, tubo: 0.008, rotX: -Math.PI / 4, rotY: -0.4, vel: -0.009, opacidad: 0.20 },
        { radio: 3.55, tubo: 0.006, rotX: Math.PI / 2.2, rotY: 0.6, vel: 0.006, opacidad: 0.14 }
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
    const cantidad = 950;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cantidad * 3);
    velocidadesExplosion = new Float32Array(cantidad * 3);

    for (let i = 0; i < cantidad; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos((Math.random() * 2) - 1);
        const r = 1.6 + Math.random() * 0.4;

        const vx = Math.sin(phi) * Math.cos(theta);
        const vy = Math.sin(phi) * Math.sin(theta);
        const vz = Math.cos(phi);

        pos[i * 3] = vx * r;
        pos[i * 3 + 1] = vy * r;
        pos[i * 3 + 2] = vz * r;

        const fuerza = 0.04 + Math.random() * 0.15;
        velocidadesExplosion[i * 3] = vx * fuerza;
        velocidadesExplosion[i * 3 + 1] = vy * fuerza;
        velocidadesExplosion[i * 3 + 2] = vz * fuerza;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData = { posInicial: pos.slice() };

    const mat = new THREE.PointsMaterial({
        color: 0xff1e56,
        size: 0.065,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
    });

    particulasExplosion = new THREE.Points(geo, mat);
    escena.add(particulasExplosion);
}

function activarVerdaderaForma() {
    // 1. Sobrecarga de energía en la esfera antes del reensamblaje 3D
    sobrecargaActiva = true;
    colorObjetivo.set("#ff0055");
    velocidadGiro = 0.16;
    amplitudOnda = 0.42;

    setTimeout(() => {
        sobrecargaActiva = false;
        modoAvatarActivo = true;
        progresoExplosion = 0.01;
        particulasExplosion.material.opacity = 1.0;

        const posAttr = particulasExplosion.geometry.attributes.position;
        posAttr.array.set(particulasExplosion.geometry.userData.posInicial);
        posAttr.needsUpdate = true;

        // Disparar el resorte de morphing 3D (de 0 = esfera a 1 = busto Ultron)
        springMorph.objetivo = 1.0;
        springMorph.velocidad = 0.09;

        colorObjetivo.set("#00e5ff");
        velocidadGiro = 0.002;
        amplitudOnda = 0.012;
    }, 600);
}

function ocultarVerdaderaForma() {
    modoAvatarActivo = false;
    sobrecargaActiva = false;
    springMorph.objetivo = 0.0;
    springMorph.velocidad = -0.07;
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
                activarVerdaderaForma();
                return;
            }

            if (comando.tipo === "ocultar_forma") {
                ocultarVerdaderaForma();
                return;
            }

            estadoActual = comando.estado || "ESPERA";
            if (sobrecargaActiva) return;

            if (estadoActual === "ESCUCHANDO") {
                colorObjetivo.set(comando.color || "#00ffcc");
                velocidadGiro = modoAvatarActivo ? 0.002 : 0.015;
                amplitudOnda = modoAvatarActivo ? 0.02 : 0.15;
            } else if (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO") {
                colorObjetivo.set(comando.color || "#ffaa00");
                velocidadGiro = modoAvatarActivo ? 0.004 : 0.06;
                amplitudOnda = modoAvatarActivo ? 0.025 : 0.05;
            } else if (estadoActual === "HABLANDO") {
                colorObjetivo.set(comando.color || "#ff0055");
                velocidadGiro = modoAvatarActivo ? 0.001 : 0.008;
                amplitudOnda = modoAvatarActivo ? 0.06 : 0.35;
            } else {
                colorObjetivo.set(comando.color || (modoAvatarActivo ? "#00e5ff" : "#0077ff"));
                velocidadGiro = modoAvatarActivo ? 0.002 : 0.004;
                amplitudOnda = modoAvatarActivo ? 0.012 : 0.03;
            }

            if (hudTexto) {
                const sufijo = modoAvatarActivo ? " [FORMA REAL 3D]" : "";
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

function actualizarSpringMorph() {
    const stiffness = 0.095;
    const damping = 0.72;
    const fuerza = (springMorph.objetivo - springMorph.valor) * stiffness;
    springMorph.velocidad = (springMorph.velocidad + fuerza) * damping;
    springMorph.valor += springMorph.velocidad;
    return Math.max(0, Math.min(1.15, springMorph.valor));
}

function bucleAnimacion() {
    requestAnimationFrame(bucleAnimacion);
    deltaTiempo += (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO" || sobrecargaActiva) ? 0.25 : 0.05;

    const m = actualizarSpringMorph(); // 0 = Esfera pura, 1 = Busto Ultron 3D

    // Colores dinámicos
    redNeuronal.material.color.lerp(colorObjetivo, 0.08);
    nodosSinapticos.material.color.lerp(colorObjetivo, 0.08);
    brilloNucleo.material.color.lerp(colorObjetivo, 0.08);

    // Visibilidad de ópticos y reactor según el progreso del morphing
    const opacidadOpticos = Math.max(0, (m - 0.35) / 0.65);
    const pulsoHabla = (estadoActual === "HABLANDO") ? (0.85 + Math.sin(deltaTiempo * 4.5) * 0.35) : 1.0;

    if (ojoIzquierdo && ojoDerecho) {
        ojoIzquierdo.material.opacity = opacidadOpticos * 0.95;
        ojoDerecho.material.opacity = opacidadOpticos * 0.95;
        const colorOjo = (estadoActual === "HABLANDO" || modoAvatarActivo) ? 0xff1e56 : 0x00f0ff;
        ojoIzquierdo.material.color.setHex(colorOjo);
        ojoDerecho.material.color.setHex(colorOjo);
        ojoIzquierdo.scale.set(1.65 * pulsoHabla, 0.45 * pulsoHabla, 0.6);
        ojoDerecho.scale.set(1.65 * pulsoHabla, 0.45 * pulsoHabla, 0.6);
    }

    if (nucleoPecho) {
        nucleoPecho.material.opacity = opacidadOpticos * 0.85;
        nucleoPecho.rotation.z += 0.03;
        nucleoPecho.scale.set(pulsoHabla, pulsoHabla, 1);
    }

    // Anillos orbitales
    anillosOrbitales.forEach((anillo, idx) => {
        anillo.material.color.lerp(colorObjetivo, 0.08);
        const mult = sobrecargaActiva ? 6.5 : 1.0;
        anillo.rotation.z += anillo.userData.velBase * mult;
        anillo.rotation.x += Math.sin(deltaTiempo * 0.3 + idx) * 0.002;
        const escalaAnillo = 1.0 + m * 0.35 - (sobrecargaActiva ? 0.22 : 0);
        anillo.scale.lerp(new THREE.Vector3(escalaAnillo, escalaAnillo, escalaAnillo), 0.08);
    });

    // Partículas de explosión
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

    // Control por mano vs Rotación automática inteligente
    if (manoActiva && (Date.now() - ultimaManipulacionTs > TIMEOUT_MANO_MS)) {
        manoActiva = false;
    }

    if (manoActiva) {
        redNeuronal.rotation.x += (rotXObjetivo - redNeuronal.rotation.x) * SUAVIZADO_MANO;
        redNeuronal.rotation.y += (rotYObjetivo - redNeuronal.rotation.y) * SUAVIZADO_MANO;
        const escalaActual = redNeuronal.scale.x;
        const nuevaEscala = escalaActual + (escalaObjetivo - escalaActual) * SUAVIZADO_MANO;
        redNeuronal.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
        nodosSinapticos.scale.set(nuevaEscala, nuevaEscala, nuevaEscala);
    } else if (modoAvatarActivo) {
        // En modo Ultron: mira hacia el frente con un paneo táctico suave para lucir el relieve 3D
        const paneoY = Math.sin(deltaTiempo * 0.25) * 0.28;
        const inclinacionX = Math.sin(deltaTiempo * 0.18) * 0.05;
        redNeuronal.rotation.y += (paneoY - redNeuronal.rotation.y) * 0.06;
        redNeuronal.rotation.x += (inclinacionX - redNeuronal.rotation.x) * 0.06;
    } else {
        redNeuronal.rotation.y += velocidadGiro;
        redNeuronal.rotation.x += velocidadGiro * 0.3;
    }

    nodosSinapticos.rotation.y = redNeuronal.rotation.y;
    nodosSinapticos.rotation.x = redNeuronal.rotation.x;

    // MORPHING 3D DE VÉRTICES (Esfera <-> Busto Ultron + Modulación de Voz en la Mandíbula)
    const posAttr = redNeuronal.geometry.attributes.position;
    const posOrig = redNeuronal.geometry.userData.posOriginales;
    const posUltron = redNeuronal.geometry.userData.posUltron;
    const aperturaMandibula = (modoAvatarActivo && estadoActual === "HABLANDO")
        ? Math.abs(Math.sin(deltaTiempo * 4.5)) * 0.16
        : 0;

    for (let i = 0; i < posAttr.count; i++) {
        const ox = posOrig.getX(i);
        const oy = posOrig.getY(i);
        const oz = posOrig.getZ(i);

        let ux = posUltron[i * 3];
        let uy = posUltron[i * 3 + 1];
        let uz = posUltron[i * 3 + 2];

        // Animar la mandíbula inferior del busto 3D cuando REVAN habla
        if (aperturaMandibula > 0 && uy > -0.38 && uy < 0.08 && uz > 0.2) {
            uy -= aperturaMandibula;
            uz -= aperturaMandibula * 0.3;
        }

        // Interpolación suave entre esfera y escultura 3D
        let bx = ox + (ux - ox) * m;
        let by = oy + (uy - oy) * m;
        let bz = oz + (uz - oz) * m;

        // Onda sináptica
        const factorOnda = Math.sin(bx * 1.5 + deltaTiempo) * Math.cos(by * 1.5 + deltaTiempo) * Math.sin(bz * 1.0 + deltaTiempo);
        const desplazamiento = 1.0 + factorOnda * amplitudOnda;

        posAttr.setXYZ(i, bx * desplazamiento, by * desplazamiento, bz * desplazamiento);
    }
    posAttr.needsUpdate = true;

    // Núcleo interno se integra dentro del pecho/cabeza al transformarse
    const escalaBrillo = (1.0 - m * 0.45) + Math.sin(deltaTiempo * 2) * 0.08;
    brilloNucleo.scale.set(escalaBrillo, escalaBrillo, escalaBrillo);
    brilloNucleo.position.y = m * 0.45;

    render.render(escena, camara);
}

function enRedimension() {
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    render.setSize(window.innerWidth, window.innerHeight);
}

window.onload = inicializarEsfera;