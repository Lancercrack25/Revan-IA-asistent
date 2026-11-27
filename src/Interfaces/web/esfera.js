let escena, camara, render, redNeuronal, nodosSinapticos, brilloNucleo;
let grupoUltron, mandibulaInferior, opticosUltron, nucleoBocaUltron, reactorPecho, anilloHudCabeza;
let piezasEnsamblaje = [];
let anillosOrbitales = [];
let particulasExplosion, velocidadesExplosion;

let estadoActual = "ESPERA";
let colorObjetivo = new THREE.Color("#0077ff");
let velocidadGiro = 0.005;
let deltaTiempo = 0;
let amplitudOnda = 0.03;

// Control Táctil / Mano
let manoActiva = false;
let rotXObjetivo = 0;
let rotYObjetivo = 0;
let escalaObjetivo = 1.0;
let ultimaManipulacionTs = 0;
const TIMEOUT_MANO_MS = 500;
const SUAVIZADO_MANO = 0.15;

// Estado de Transformación Cinemática
let modoAvatarActivo = false;
let sobrecargaActiva = false;
let progresoExplosion = 0;
let springTransform = { valor: 0, velocidad: 0, objetivo: 0 };

function inicializarEsfera() {
    const contenedor = document.getElementById('canvas-container');
    if (!contenedor) return;

    escena = new THREE.Scene();
    escena.fog = new THREE.FogExp2(0x03050a, 0.048);

    camara = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
    camara.position.set(0, 0.1, 8.2);

    render = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    render.setSize(window.innerWidth, window.innerHeight);
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    render.toneMapping = THREE.ACESFilmicToneMapping;
    render.toneMappingExposure = 1.25;
    contenedor.appendChild(render.domElement);

    // 1. Esfera Neuronal Base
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
        size: 0.07,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending
    });
    nodosSinapticos = new THREE.Points(geometriaEsfera, matPuntos);
    escena.add(nodosSinapticos);

    // 2. Núcleo Interno
    const geoBrillo = new THREE.SphereGeometry(0.82, 24, 24);
    const matBrillo = new THREE.MeshBasicMaterial({
        color: colorObjetivo,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending
    });
    brilloNucleo = new THREE.Mesh(geoBrillo, matBrillo);
    escena.add(brilloNucleo);

    // 3. Busto Mecánico de Nivel Cinemático (Ultron Prime + Torso + Reactor)
    construirBustoUltronAAA();

    // 4. Anillos Giroscópicos & Partículas
    crearAnillosOrbitales();
    crearSistemaExplosion();
    generarPolvoCosmico();

    window.addEventListener('resize', enRedimension, false);
    bucleAnimacion();
    conectarServidorCore();
}

function construirBustoUltronAAA() {
    grupoUltron = new THREE.Group();
    grupoUltron.visible = false;
    escena.add(grupoUltron);
    piezasEnsamblaje = [];

    // Materiales PBR de Titanio Oscuro + Filos de Circuito Neón
    const matTitanioOscuro = new THREE.MeshStandardMaterial({
        color: 0x141c26,
        metalness: 0.94,
        roughness: 0.20,
        side: THREE.DoubleSide
    });

    const matTitanioPlata = new THREE.MeshStandardMaterial({
        color: 0x2c3b4e,
        metalness: 0.96,
        roughness: 0.15,
        side: THREE.DoubleSide
    });

    const matFilosCian = new THREE.LineBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending
    });

    const matPlasmaRojo = new THREE.MeshBasicMaterial({
        color: 0xff1744,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending
    });

    const matPlasmaCian = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending
    });

    // Iluminación Cinematográfica de 3 Puntos
    const keyLight = new THREE.DirectionalLight(0xeefaff, 3.2);
    keyLight.position.set(3, 5, 6);
    grupoUltron.add(keyLight);

    const rimLightCian = new THREE.DirectionalLight(0x00e5ff, 2.8);
    rimLightCian.position.set(-5, 3, -3);
    grupoUltron.add(rimLightCian);

    const rimLightCarmesi = new THREE.DirectionalLight(0xff0055, 2.2);
    rimLightCarmesi.position.set(5, -2, -2);
    grupoUltron.add(rimLightCarmesi);

    const luzInternaBoca = new THREE.PointLight(0xff1744, 3.0, 4.5);
    luzInternaBoca.position.set(0, 0.25, 1.5);
    grupoUltron.add(luzInternaBoca);

    const luzInternaPecho = new THREE.PointLight(0x00f0ff, 3.5, 5.5);
    luzInternaPecho.position.set(0, -1.65, 1.5);
    grupoUltron.add(luzInternaPecho);

    const ambient = new THREE.AmbientLight(0x182638, 1.8);
    grupoUltron.add(ambient);

    /**
     * Crea una pieza blindada con biselado metálico y líneas de circuito limpias (sin triángulos feos)
     * y registra su vector de vuelo para la animación de ensamblaje.
     */
    function crearPlacaArmadura(geo, material, posFinal, rotFinal, offsetVuelo, padre = grupoUltron) {
        geo.computeVertexNormals();
        const contenedor = new THREE.Group();
        const mallaSolida = new THREE.Mesh(geo, material);

        // EdgesGeometry a 28 grados: dibuja ÚNICAMENTE los bordes estructurales afilados
        const edgesGeo = new THREE.EdgesGeometry(geo, 28);
        const lineasBorde = new THREE.LineSegments(edgesGeo, matFilosCian);

        contenedor.add(mallaSolida);
        contenedor.add(lineasBorde);

        contenedor.position.copy(posFinal);
        contenedor.rotation.set(rotFinal.x, rotFinal.y, rotFinal.z);
        padre.add(contenedor);

        piezasEnsamblaje.push({
            obj: contenedor,
            posFinal: posFinal.clone(),
            rotFinal: rotFinal.clone(),
            offsetVuelo: offsetVuelo.clone()
        });
        return contenedor;
    }

    // =========================================================================
    // 1. CRÁNEO BLINDADO (Domo + Placas Laterales + Cresta Doble)
    // =========================================================================
    const geoDomo = new THREE.SphereGeometry(1.18, 40, 32, 0, Math.PI * 2, 0, Math.PI * 0.58);
    geoDomo.scale(0.92, 1.15, 1.12);
    crearPlacaArmadura(
        geoDomo,
        matTitanioOscuro,
        new THREE.Vector3(0, 0.72, -0.08),
        new THREE.Euler(0.08, 0, 0),
        new THREE.Vector3(0, 3.8, -2.5)
    );

    // Cresta central doble de titanio pulido
    const shapeCresta = new THREE.Shape();
    shapeCresta.moveTo(-0.85, 0);
    shapeCresta.quadraticCurveTo(0, 0.34, 0.92, 0.05);
    shapeCresta.lineTo(0.85, -0.12);
    shapeCresta.quadraticCurveTo(0, 0.14, -0.82, -0.12);
    shapeCresta.closePath();

    const geoCresta = new THREE.ExtrudeGeometry(shapeCresta, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2
    });
    geoCresta.center();
    crearPlacaArmadura(
        geoCresta,
        matTitanioPlata,
        new THREE.Vector3(0, 1.72, -0.06),
        new THREE.Euler(0.12, Math.PI / 2, 0),
        new THREE.Vector3(0, 4.5, 0)
    );

    // =========================================================================
    // 2. VISERA FRONTAL Y CEÑO SUPER-AGRESIVO EN "V"
    // =========================================================================
    [-1, 1].forEach(lado => {
        const shapeFrente = new THREE.Shape();
        shapeFrente.moveTo(0, -0.12);
        shapeFrente.lineTo(lado * 0.88, 0.24);
        shapeFrente.lineTo(lado * 0.76, 0.78);
        shapeFrente.lineTo(0, 0.62);
        shapeFrente.closePath();

        const geoFrente = new THREE.ExtrudeGeometry(shapeFrente, {
            depth: 0.22,
            bevelEnabled: true,
            bevelThickness: 0.04,
            bevelSize: 0.04,
            bevelSegments: 2
        });

        crearPlacaArmadura(
            geoFrente,
            matTitanioPlata,
            new THREE.Vector3(lado * 0.02, 0.76, 0.98),
            new THREE.Euler(-0.14, lado * 0.34, 0),
            new THREE.Vector3(lado * 3.2, 2.2, 3.5)
        );
    });

    // =========================================================================
    // 3. ANTENAS / ALETAS CURVAS ICÓNICAS DE ULTRON EN LAS SIENES
    // =========================================================================
    [-1, 1].forEach(lado => {
        const shapeAleta = new THREE.Shape();
        shapeAleta.moveTo(0, -0.32);
        shapeAleta.quadraticCurveTo(0.32, -0.05, 0.38, 0.68);
        shapeAleta.quadraticCurveTo(0.24, 1.12, -0.06, 1.32);
        shapeAleta.quadraticCurveTo(0.08, 0.52, -0.08, -0.22);
        shapeAleta.closePath();

        const geoAleta = new THREE.ExtrudeGeometry(shapeAleta, {
            depth: 0.11,
            bevelEnabled: true,
            bevelThickness: 0.025,
            bevelSize: 0.025,
            bevelSegments: 3
        });

        crearPlacaArmadura(
            geoAleta,
            matTitanioPlata,
            new THREE.Vector3(lado * 1.16, 0.68, -0.02),
            new THREE.Euler(-0.16, lado * (Math.PI / 2 - 0.22), lado * -0.12),
            new THREE.Vector3(lado * 4.8, 1.4, -1.0)
        );

        // Turbina/Núcleo luminoso en la articulación de cada sien
        const geoTurbina = new THREE.RingGeometry(0.11, 0.21, 24);
        const turbina = new THREE.Mesh(geoTurbina, matPlasmaCian);
        turbina.position.set(lado * 1.24, 0.58, 0.08);
        turbina.rotation.y = lado * (Math.PI / 2 - 0.18);
        grupoUltron.add(turbina);
    });

    // =========================================================================
    // 4. ÓPTICOS TRIANGULARES RASGADOS + HALO DE ENERGÍA
    // =========================================================================
    opticosUltron = new THREE.Group();
    grupoUltron.add(opticosUltron);

    [-1, 1].forEach(lado => {
        const shapeOjo = new THREE.Shape();
        shapeOjo.moveTo(0.02, -0.05);
        shapeOjo.quadraticCurveTo(lado * 0.26, -0.01, lado * 0.58, 0.19);
        shapeOjo.quadraticCurveTo(lado * 0.36, -0.02, lado * 0.06, -0.12);
        shapeOjo.closePath();

        const geoOjo = new THREE.ShapeGeometry(shapeOjo);
        const ojo = new THREE.Mesh(geoOjo, matPlasmaRojo);
        ojo.position.set(lado * 0.09, 0.62, 1.22);
        ojo.rotation.set(0.05, lado * 0.36, 0);
        opticosUltron.add(ojo);

        // Pupila blanca incandescente en el centro del ojo
        const ojoNucleo = new THREE.Mesh(geoOjo, new THREE.MeshBasicMaterial({
            color: 0xffffff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending
        }));
        ojoNucleo.scale.set(0.55, 0.45, 1);
        ojoNucleo.position.set(lado * 0.16, 0.62, 1.23);
        ojoNucleo.rotation.set(0.05, lado * 0.36, 0);
        opticosUltron.add(ojoNucleo);
    });

    // =========================================================================
    // 5. PÓMULOS ANGULARES BLINDADOS Y TABIQUE NASAL
    // =========================================================================
    const geoTabique = new THREE.ConeGeometry(0.18, 0.68, 4);
    geoTabique.rotateY(Math.PI / 4);
    crearPlacaArmadura(
        geoTabique,
        matTitanioPlata,
        new THREE.Vector3(0, 0.44, 1.18),
        new THREE.Euler(-0.22, 0, 0),
        new THREE.Vector3(0, 0, 4.2)
    );

    [-1, 1].forEach(lado => {
        const shapePomulo = new THREE.Shape();
        shapePomulo.moveTo(0, 0.15);
        shapePomulo.lineTo(lado * 0.78, 0.34);
        shapePomulo.lineTo(lado * 0.66, -0.26);
        shapePomulo.lineTo(lado * 0.14, -0.22);
        shapePomulo.closePath();

        const geoPomulo = new THREE.ExtrudeGeometry(shapePomulo, {
            depth: 0.24,
            bevelEnabled: true,
            bevelThickness: 0.04,
            bevelSize: 0.04,
            bevelSegments: 2
        });

        crearPlacaArmadura(
            geoPomulo,
            matTitanioOscuro,
            new THREE.Vector3(lado * 0.14, 0.32, 0.94),
            new THREE.Euler(0.08, lado * 0.46, lado * -0.08),
            new THREE.Vector3(lado * 3.8, -0.5, 3.2)
        );
    });

    // =========================================================================
    // 6. REJILLA BUCAL LUMINOSA + MANDÍBULA HIDRÁULICA ARTICULADA
    // =========================================================================
    nucleoBocaUltron = new THREE.Group();
    nucleoBocaUltron.position.set(0, 0.02, 1.05);
    grupoUltron.add(nucleoBocaUltron);

    const shapeBoca = new THREE.Shape();
    shapeBoca.moveTo(-0.46, -0.14);
    shapeBoca.quadraticCurveTo(0, 0.10, 0.46, -0.14);
    shapeBoca.quadraticCurveTo(0, -0.06, -0.46, -0.14);

    const luzBoca = new THREE.Mesh(new THREE.ShapeGeometry(shapeBoca), matPlasmaRojo);
    nucleoBocaUltron.add(luzBoca);

    for (let b = -3; b <= 3; b++) {
        const geoDiente = new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8);
        const diente = new THREE.Mesh(geoDiente, matTitanioPlata);
        diente.position.set(b * 0.11, -0.04 - Math.abs(b) * 0.014, 0.03);
        nucleoBocaUltron.add(diente);
    }

    mandibulaInferior = new THREE.Group();
    mandibulaInferior.position.set(0, -0.12, 0.15);
    grupoUltron.add(mandibulaInferior);

    const shapeMenton = new THREE.Shape();
    shapeMenton.moveTo(-0.44, 0.06);
    shapeMenton.lineTo(0.44, 0.06);
    shapeMenton.lineTo(0.24, -0.36);
    shapeMenton.lineTo(-0.24, -0.36);
    shapeMenton.closePath();

    const geoMenton = new THREE.ExtrudeGeometry(shapeMenton, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2
    });
    geoMenton.center();
    crearPlacaArmadura(
        geoMenton,
        matTitanioPlata,
        new THREE.Vector3(0, -0.16, 0.86),
        new THREE.Euler(-0.18, 0, 0),
        new THREE.Vector3(0, -3.5, 3.2),
        mandibulaInferior
    );

    // =========================================================================
    // 7. CUELLO CON PISTONES HIDRÁULICOS Y CORAZA PECTORAL CON REACTOR
    // =========================================================================
    // Columna central del cuello
    const geoCuello = new THREE.CylinderGeometry(0.44, 0.58, 0.92, 16);
    crearPlacaArmadura(
        geoCuello,
        matTitanioOscuro,
        new THREE.Vector3(0, -0.82, -0.08),
        new THREE.Euler(0.06, 0, 0),
        new THREE.Vector3(0, -2.5, -2.5)
    );

    // Pistones laterales del cuello
    [-1, 1].forEach(lado => {
        const geoPiston = new THREE.CylinderGeometry(0.07, 0.09, 0.88, 12);
        crearPlacaArmadura(
            geoPiston,
            matTitanioPlata,
            new THREE.Vector3(lado * 0.42, -0.82, 0.16),
            new THREE.Euler(0.15, 0, lado * -0.18),
            new THREE.Vector3(lado * 2.5, -2.5, 1.5)
        );
    });

    // Coraza pectoral blindada
    const shapePecho = new THREE.Shape();
    shapePecho.moveTo(-1.55, 0.25);
    shapePecho.lineTo(-0.65, 0.45);
    shapePecho.lineTo(0.65, 0.45);
    shapePecho.lineTo(1.55, 0.25);
    shapePecho.lineTo(1.15, -0.85);
    shapePecho.lineTo(0, -1.05);
    shapePecho.lineTo(-1.15, -0.85);
    shapePecho.closePath();

    const geoPecho = new THREE.ExtrudeGeometry(shapePecho, {
        depth: 0.45,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 2
    });
    geoPecho.center();
    crearPlacaArmadura(
        geoPecho,
        matTitanioOscuro,
        new THREE.Vector3(0, -1.68, 0.12),
        new THREE.Euler(-0.16, 0, 0),
        new THREE.Vector3(0, -4.5, 2.0)
    );

    // Hombreras blindadas angulares
    [-1, 1].forEach(lado => {
        const geoHombrera = new THREE.CylinderGeometry(0.45, 0.68, 0.95, 6);
        crearPlacaArmadura(
            geoHombrera,
            matTitanioPlata,
            new THREE.Vector3(lado * 1.62, -1.42, -0.05),
            new THREE.Euler(0.1, 0, lado * -0.58),
            new THREE.Vector3(lado * 5.0, -3.2, -1.0)
        );
    });

    // Reactor Central de Plasma en el Pecho
    reactorPecho = new THREE.Group();
    reactorPecho.position.set(0, -1.64, 0.46);
    reactorPecho.rotation.x = -0.16;
    grupoUltron.add(reactorPecho);

    const anilloExt = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 6), matPlasmaCian);
    const anilloInt = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.19, 6), matPlasmaRojo);
    const centroReactor = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), new THREE.MeshBasicMaterial({
        color: 0xffffff,
        blending: THREE.AdditiveBlending
    }));
    reactorPecho.add(anilloExt);
    reactorPecho.add(anilloInt);
    reactorPecho.add(centroReactor);

    // Halo HUD orbital inclinándose alrededor de la cabeza
    anilloHudCabeza = new THREE.Mesh(
        new THREE.RingGeometry(1.72, 1.76, 64),
        new THREE.MeshBasicMaterial({
            color: 0x00f0ff,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending
        })
    );
    anilloHudCabeza.position.set(0, 0.65, 0);
    anilloHudCabeza.rotation.set(Math.PI / 2.3, 0.15, 0);
    grupoUltron.add(anilloHudCabeza);
}

function crearAnillosOrbitales() {
    const configs = [
        { radio: 2.95, tubo: 0.011, rotX: Math.PI / 3, rotY: 0.2, vel: 0.012, opacidad: 0.32 },
        { radio: 3.35, tubo: 0.008, rotX: -Math.PI / 4, rotY: -0.4, vel: -0.009, opacidad: 0.20 },
        { radio: 3.75, tubo: 0.006, rotX: Math.PI / 2.2, rotY: 0.6, vel: 0.006, opacidad: 0.14 }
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
    const cantidad = 1100;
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

        const fuerza = 0.04 + Math.random() * 0.16;
        velocidadesExplosion[i * 3] = vx * fuerza;
        velocidadesExplosion[i * 3 + 1] = vy * fuerza;
        velocidadesExplosion[i * 3 + 2] = vz * fuerza;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.userData = { posInicial: pos.slice() };

    const mat = new THREE.PointsMaterial({
        color: 0xff1744,
        size: 0.065,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
    });

    particulasExplosion = new THREE.Points(geo, mat);
    escena.add(particulasExplosion);
}

function activarVerdaderaForma() {
    sobrecargaActiva = true;
    colorObjetivo.set("#ff0055");
    velocidadGiro = 0.18;
    amplitudOnda = 0.45;

    setTimeout(() => {
        sobrecargaActiva = false;
        modoAvatarActivo = true;
        progresoExplosion = 0.01;
        particulasExplosion.material.opacity = 1.0;

        const posAttr = particulasExplosion.geometry.attributes.position;
        posAttr.array.set(particulasExplosion.geometry.userData.posInicial);
        posAttr.needsUpdate = true;

        grupoUltron.visible = true;
        springTransform.objetivo = 1.0;
        springTransform.velocidad = 0.085;

        colorObjetivo.set("#00e5ff");
        velocidadGiro = 0.002;
        amplitudOnda = 0.02;
    }, 600);
}

function ocultarVerdaderaForma() {
    modoAvatarActivo = false;
    sobrecargaActiva = false;
    springTransform.objetivo = 0.0;
    springTransform.velocidad = -0.075;
    colorObjetivo.set("#0077ff");
    velocidadGiro = 0.005;
    amplitudOnda = 0.03;
}

function generarPolvoCosmico() {
    const geoFondo = new THREE.BufferGeometry();
    const cantidad = 300;
    const posiciones = new Float32Array(cantidad * 3);

    for (let i = 0; i < cantidad * 3; i += 3) {
        posiciones[i] = (Math.random() - 0.5) * 20;
        posiciones[i + 1] = (Math.random() - 0.5) * 20;
        posiciones[i + 2] = (Math.random() - 0.5) * 20;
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
                amplitudOnda = 0.15;
            } else if (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO") {
                colorObjetivo.set(comando.color || "#ffaa00");
                velocidadGiro = modoAvatarActivo ? 0.004 : 0.06;
                amplitudOnda = 0.05;
            } else if (estadoActual === "HABLANDO") {
                colorObjetivo.set(comando.color || "#ff0055");
                velocidadGiro = modoAvatarActivo ? 0.001 : 0.008;
                amplitudOnda = 0.35;
            } else {
                colorObjetivo.set(comando.color || (modoAvatarActivo ? "#00e5ff" : "#0077ff"));
                velocidadGiro = modoAvatarActivo ? 0.002 : 0.004;
                amplitudOnda = 0.03;
            }

            if (hudTexto) {
                const sufijo = modoAvatarActivo ? " [ULTRON PRIME // TRUE FORM]" : "";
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

function actualizarSpringTransform() {
    const stiffness = 0.09;
    const damping = 0.74;
    const fuerza = (springTransform.objetivo - springTransform.valor) * stiffness;
    springTransform.velocidad = (springTransform.velocidad + fuerza) * damping;
    springTransform.valor += springTransform.velocidad;
    return Math.max(0, Math.min(1.08, springTransform.valor));
}

function bucleAnimacion() {
    requestAnimationFrame(bucleAnimacion);
    deltaTiempo += (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO" || sobrecargaActiva) ? 0.25 : 0.05;

    const t = actualizarSpringTransform(); // 0 = Esfera, 1 = Busto Ultron Ensamblado
    const invT = Math.max(0, 1 - t);

    // 1. Transición de la esfera al núcleo interno
    const escalaEsfera = Math.max(0.001, 1.0 - t * 0.999);
    redNeuronal.visible = t < 0.98;
    nodosSinapticos.visible = t < 0.98;
    brilloNucleo.visible = t < 0.85;

    redNeuronal.material.color.lerp(colorObjetivo, 0.08);
    nodosSinapticos.material.color.lerp(colorObjetivo, 0.08);
    brilloNucleo.material.color.lerp(colorObjetivo, 0.08);

    // 2. Ensamblaje Cinemático Pieza por Pieza del Busto Ultron
    if (grupoUltron) {
        if (t <= 0.005 && springTransform.objetivo === 0) {
            grupoUltron.visible = false;
        } else {
            grupoUltron.visible = true;
            const s = Math.max(0.001, Math.min(1.0, t * 1.15));
            grupoUltron.scale.set(s, s, s);
            grupoUltron.position.y = 0.22 * t;

            // Cada placa de titanio vuela y encaja en su posición exacta
            piezasEnsamblaje.forEach(p => {
                p.obj.position.lerpVectors(p.posFinal, p.posFinal.clone().add(p.offsetVuelo), invT);
                p.obj.rotation.x = p.rotFinal.x + invT * 0.8;
                p.obj.rotation.y = p.rotFinal.y + invT * 1.1;
            });
        }

        const hablando = (modoAvatarActivo && estadoActual === "HABLANDO");
        const ondaVoz = Math.abs(Math.sin(deltaTiempo * 5.2));

        // Mandíbula hidráulica articulada
        if (mandibulaInferior) {
            const rotMandibula = hablando ? ondaVoz * 0.28 : 0.015;
            mandibulaInferior.rotation.x += (rotMandibula - mandibulaInferior.rotation.x) * 0.35;
        }

        // Brillo bucal reactivo a la voz
        if (nucleoBocaUltron) {
            const pulsoBoca = hablando ? (0.85 + ondaVoz * 0.55) : 0.65;
            nucleoBocaUltron.scale.set(1, pulsoBoca, 1);
        }

        // Ópticos palpitan con energía cuando habla o piensa
        if (opticosUltron) {
            const pulsoOjo = hablando ? (1.0 + ondaVoz * 0.18) : 1.0;
            opticosUltron.scale.set(pulsoOjo, pulsoOjo, 1);
        }

        // Reactor pectoral giratorio
        if (reactorPecho) {
            reactorPecho.children[0].rotation.z += 0.025;
            reactorPecho.children[1].rotation.z -= 0.04;
            const pulsoReactor = hablando ? (1.0 + ondaVoz * 0.25) : (0.95 + Math.sin(deltaTiempo * 1.5) * 0.06);
            reactorPecho.scale.set(pulsoReactor, pulsoReactor, 1);
        }

        // Halo HUD orbital sobre la cabeza
        if (anilloHudCabeza) {
            anilloHudCabeza.rotation.z += 0.015;
        }
    }

    // 3. Anillos Orbitales Externos
    anillosOrbitales.forEach((anillo, idx) => {
        anillo.material.color.lerp(colorObjetivo, 0.08);
        const mult = sobrecargaActiva ? 6.5 : 1.0;
        anillo.rotation.z += anillo.userData.velBase * mult;
        anillo.rotation.x += Math.sin(deltaTiempo * 0.3 + idx) * 0.002;
        const escalaAnillo = 1.0 + t * 0.38 - (sobrecargaActiva ? 0.22 : 0);
        anillo.scale.lerp(new THREE.Vector3(escalaAnillo, escalaAnillo, escalaAnillo), 0.08);
    });

    // 4. Partículas de explosión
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

    // 5. Control por mano vs Paneo táctico 3D
    if (manoActiva && (Date.now() - ultimaManipulacionTs > TIMEOUT_MANO_MS)) {
        manoActiva = false;
    }

    if (manoActiva) {
        redNeuronal.rotation.x += (rotXObjetivo - redNeuronal.rotation.x) * SUAVIZADO_MANO;
        redNeuronal.rotation.y += (rotYObjetivo - redNeuronal.rotation.y) * SUAVIZADO_MANO;
        if (grupoUltron.visible) {
            grupoUltron.rotation.x = redNeuronal.rotation.x;
            grupoUltron.rotation.y = redNeuronal.rotation.y;
        }
    } else if (modoAvatarActivo && grupoUltron) {
        const paneoY = Math.sin(deltaTiempo * 0.22) * 0.36;
        const inclinacionX = Math.sin(deltaTiempo * 0.15) * 0.06;
        grupoUltron.rotation.y += (paneoY - grupoUltron.rotation.y) * 0.06;
        grupoUltron.rotation.x += (inclinacionX - grupoUltron.rotation.x) * 0.06;
    } else {
        redNeuronal.rotation.y += velocidadGiro;
        redNeuronal.rotation.x += velocidadGiro * 0.3;
    }

    nodosSinapticos.rotation.y = redNeuronal.rotation.y;
    nodosSinapticos.rotation.x = redNeuronal.rotation.x;
    redNeuronal.scale.set(escalaEsfera, escalaEsfera, escalaEsfera);
    nodosSinapticos.scale.set(escalaEsfera, escalaEsfera, escalaEsfera);

    // Onda sináptica de la esfera
    const posAttr = redNeuronal.geometry.attributes.position;
    const posOrig = redNeuronal.geometry.userData.posOriginales;
    for (let i = 0; i < posAttr.count; i++) {
        const x = posOrig.getX(i);
        const y = posOrig.getY(i);
        const z = posOrig.getZ(i);
        const factorOnda = Math.sin(x * 1.5 + deltaTiempo) * Math.cos(y * 1.5 + deltaTiempo) * Math.sin(z * 1.0 + deltaTiempo);
        const desplazamiento = 1.0 + factorOnda * amplitudOnda;
        posAttr.setXYZ(i, x * desplazamiento, y * desplazamiento, z * desplazamiento);
    }
    posAttr.needsUpdate = true;

    const escalaBrillo = escalaEsfera * (1.0 + Math.sin(deltaTiempo * 2) * 0.1);
    brilloNucleo.scale.set(escalaBrillo, escalaBrillo, escalaBrillo);

    render.render(escena, camara);
}

function enRedimension() {
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    render.setSize(window.innerWidth, window.innerHeight);
}

window.onload = inicializarEsfera;