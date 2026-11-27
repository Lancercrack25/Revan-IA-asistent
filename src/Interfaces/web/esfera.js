let escena, camara, render, redNeuronal, nodosSinapticos, brilloNucleo;
let grupoRevan, mandibulaInferior, opticosRevan, nucleoBocaRevan, reactorPecho, anilloHudCabeza;
let piezasEnsamblaje = [];
let materialesReactivos = [];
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

    // Color por vértice: permite que una onda de luz recorra la malla
    geometriaEsfera.setAttribute("color", new THREE.BufferAttribute(
        new Float32Array(geometriaEsfera.attributes.position.count * 3).fill(1), 3));

    const matLineas = new THREE.MeshBasicMaterial({
        color: colorObjetivo,
        vertexColors: true,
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

    // 3. Busto de Revan (cabeza de acero, ojos rojos, cables de nuca, reactor)
    construirBustoRevan();

    // 4. Anillos Giroscópicos & Partículas
    crearAnillosOrbitales();
    crearSistemaExplosion();
    generarPolvoCosmico();
    crearNucleoEpico();
    secuenciaArranque();

    window.addEventListener('resize', enRedimension, false);
    bucleAnimacion();
    conectarServidorCore();
}

function construirBustoRevan() {
    grupoRevan = new THREE.Group();
    grupoRevan.visible = false;
    escena.add(grupoRevan);
    piezasEnsamblaje = [];
    materialesReactivos = [];

    // ---------------------------------------------------------------
    // MATERIALES: acero gris plateado de robot clásico + detalles emisivos
    // ---------------------------------------------------------------
    // Versiones con facetas (placas planas) para el casco y versiones lisas para tubos y anillos
    const matCromo = new THREE.MeshStandardMaterial({
        color: 0x9aa3ae, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.3, flatShading: true, side: THREE.DoubleSide
    });
    const matAcero = new THREE.MeshStandardMaterial({
        color: 0x4b535e, metalness: 0.96, roughness: 0.3, envMapIntensity: 1.25, flatShading: true, side: THREE.DoubleSide
    });
    const matCromoLiso = new THREE.MeshStandardMaterial({
        color: 0x9aa3ae, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.3, side: THREE.DoubleSide
    });
    const matSutura = new THREE.LineBasicMaterial({ color: 0x06080c, transparent: true, opacity: 0.8 });
    const matGunmetal = new THREE.MeshStandardMaterial({
        color: 0x262e3a, metalness: 0.92, roughness: 0.34, envMapIntensity: 1.1, side: THREE.DoubleSide
    });
    const matCable = new THREE.MeshStandardMaterial({
        color: 0x161b24, metalness: 0.7, roughness: 0.45, envMapIntensity: 0.9
    });
    const matBorde = new THREE.LineBasicMaterial({
        color: 0x00f0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending
    });
    const crearEmisivo = (color, opacidad, reactivo) => {
        const m = new THREE.MeshBasicMaterial({
            color, side: THREE.DoubleSide, transparent: true, opacity: opacidad, blending: THREE.AdditiveBlending
        });
        if (reactivo) materialesReactivos.push(m);
        return m;
    };
    // Ojos y boca en rojo ámbar (identidad del robot); el resto del trim sigue el color del estado
    const matOjo = crearEmisivo(0xff1f3a, 1.0, false);
    const matOjoHalo = crearEmisivo(0xff5a1f, 0.26, false);
    const matOjoNucleo = crearEmisivo(0xffffff, 0.95, false);
    const matBoca = crearEmisivo(0xff3b1a, 0.9, false);
    const matBocaBarra = crearEmisivo(0xff3b1a, 0.65, false);
    const matRanura = crearEmisivo(0x00f0ff, 0.5, true);

    // Entorno de estudio oscuro con softboxes: el metal refleja líneas nítidas de luz
    try {
        const entorno = new THREE.Scene();
        entorno.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16),
            new THREE.MeshBasicMaterial({ color: 0x04070d, side: THREE.BackSide })));
        const panel = (color, w, h, x, y, z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
                new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
            m.position.set(x, y, z);
            m.lookAt(0, 0, 0);
            entorno.add(m);
        };
        panel(0xffffff, 6, 4, 6, 8, 8);
        panel(0xffffff, 12, 1.2, 0, 13, 1);
        panel(0x3aa0b8, 2.5, 16, -12, 2, -4);
        panel(0xff5a2a, 2.5, 16, 12, 0, -6);
        panel(0x24405f, 14, 3, 0, -7, 6);
        const pmrem = new THREE.PMREMGenerator(render);
        const mapaEntorno = pmrem.fromScene(entorno, 0.02).texture;
        [matCromo, matAcero, matCromoLiso, matGunmetal, matCable].forEach(m => { m.envMap = mapaEntorno; });
        pmrem.dispose();
    } catch (e) {
        console.warn("Sin mapa de entorno:", e);
    }

    // ---------------------------------------------------------------
    // ILUMINACIÓN
    // ---------------------------------------------------------------
    const luzClave = new THREE.DirectionalLight(0xffffff, 2.2);
    luzClave.position.set(3, 5, 6);
    grupoRevan.add(luzClave);
    const luzCian = new THREE.DirectionalLight(0x00e5ff, 1.3);
    luzCian.position.set(-5, 3, -3);
    grupoRevan.add(luzCian);
    const luzMagenta = new THREE.DirectionalLight(0xff4a2a, 1.7);
    luzMagenta.position.set(5, -1, -3);
    grupoRevan.add(luzMagenta);
    const luzOjos = new THREE.PointLight(0xff3a2a, 2.4, 4.5);   // los ojos tiñen la cara de rojo
    luzOjos.position.set(0, 1.0, 2.0);
    grupoRevan.add(luzOjos);
    const luzPecho = new THREE.PointLight(0x00f0ff, 3.0, 5);
    luzPecho.position.set(0, -1.5, 1.7);
    grupoRevan.add(luzPecho);
    grupoRevan.add(new THREE.AmbientLight(0x1a2a40, 1.2));

    // ---------------------------------------------------------------
    // HELPERS
    // ---------------------------------------------------------------
    const CY = 0.62, RX = 1.10, RY = 1.36, RZ = 1.18, ESC = 1.05;
    // Por debajo del centro la cara se estrecha hasta una barbilla en punta
    const tNeg = y => Math.max(-1, Math.min(0, (y - CY) / (RY * ESC)));
    const zPlaca = (x, y) => {
        const t = tNeg(y);
        const a = x / (RX * ESC * (1 + 0.38 * t)), b = (y - CY) / (RY * ESC);
        const q = 1 - a * a - b * b;
        return q > 0 ? RZ * ESC * (1 + 0.15 * t) * Math.sqrt(q) : 0;
    };
    function afilar(geo, ry) {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const t = Math.max(-1, Math.min(0, p.getY(i) / ry));
            p.setX(i, p.getX(i) * (1 + 0.38 * t));
            p.setZ(i, p.getZ(i) * (1 + 0.15 * t));
        }
        p.needsUpdate = true;
    }

    function crearPieza(geo, material, pos, rot, vuelo, padre, bordes, suturas) {
        const cont = new THREE.Group();
        cont.add(new THREE.Mesh(geo, material));
        if (bordes) cont.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), matBorde));
        if (suturas) cont.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 5), matSutura));
        cont.position.copy(pos);
        cont.rotation.set(rot.x, rot.y, rot.z);
        (padre || grupoRevan).add(cont);
        piezasEnsamblaje.push({
            obj: cont, posFinal: pos.clone(), rotFinal: rot.clone(), offsetVuelo: vuelo.clone()
        });
        return cont;
    }

    function crearDecal(lado, x0, x1, yFn, grosorFn, material, origen, offset) {
        const N = 18, pos = [], idx = [];
        for (let i = 0; i <= N; i++) {
            const t = i / N;
            const x = x0 + (x1 - x0) * t;
            const y = yFn(t);
            const h = grosorFn(t) / 2;
            [y + h, y - h].forEach(yy => {
                const wx = lado * x;
                pos.push(wx - origen.x, yy - origen.y, zPlaca(wx, yy) + (offset || 0.012) - origen.z);
            });
            if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        return new THREE.Mesh(g, material);
    }

    const V0 = new THREE.Vector3(0, 0, 0);

    // ---------------------------------------------------------------
    // 1. CRÁNEO DE ACERO + CRESTA SAGITAL
    // ---------------------------------------------------------------
    const geoCraneo = new THREE.SphereGeometry(1, 16, 11);
    geoCraneo.scale(RX, RY, RZ);
    afilar(geoCraneo, RY);
    crearPieza(geoCraneo, matAcero, new THREE.Vector3(0, CY, 0), new THREE.Euler(0, 0, 0),
        new THREE.Vector3(0, 4.0, -2.5), grupoRevan, false, true);

    // Discos mecánicos en las sienes (sensores)
    [-1, 1].forEach(lado => {
        const geoDisco = new THREE.CylinderGeometry(0.44, 0.44, 0.14, 28);
        geoDisco.rotateZ(Math.PI / 2);
        crearPieza(geoDisco, matCromoLiso, new THREE.Vector3(lado * 1.14, 0.78, -0.05), new THREE.Euler(0, 0, 0),
            new THREE.Vector3(lado * 4.0, 0.5, 0));
        const geoCentro = new THREE.CylinderGeometry(0.21, 0.21, 0.18, 22);
        geoCentro.rotateZ(Math.PI / 2);
        crearPieza(geoCentro, matGunmetal, new THREE.Vector3(lado * 1.20, 0.78, -0.05), new THREE.Euler(0, 0, 0),
            new THREE.Vector3(lado * 4.0, 0.5, 0));
        const geoAnillo = new THREE.TorusGeometry(0.31, 0.026, 10, 44);
        geoAnillo.rotateY(Math.PI / 2);
        const anillo = new THREE.Mesh(geoAnillo, matRanura);
        anillo.position.set(lado * 1.225, 0.78, -0.05);
        grupoRevan.add(anillo);
    });

    // ---------------------------------------------------------------
    // 2. ROSTRO: placa facial, mandíbula articulada, cejas y nariz
    // ---------------------------------------------------------------
    const phiIni = Math.PI / 2 - 0.62, phiLen = 1.24;
    const geoPlaca = new THREE.SphereGeometry(1, 8, 9, phiIni, phiLen, 0.50, 1.55);
    geoPlaca.scale(RX * ESC, RY * ESC, RZ * ESC);
    afilar(geoPlaca, RY * ESC);
    crearPieza(geoPlaca, matCromo, new THREE.Vector3(0, CY, 0), new THREE.Euler(0, 0, 0),
        new THREE.Vector3(0, 1.5, 6.0), grupoRevan, true, true);

    const BISAGRA = new THREE.Vector3(0, 0.02, 0.30);
    mandibulaInferior = new THREE.Group();
    mandibulaInferior.position.copy(BISAGRA);
    grupoRevan.add(mandibulaInferior);
    const geoMandibula = new THREE.SphereGeometry(1, 8, 4, phiIni, phiLen, 2.05, 0.60);
    geoMandibula.scale(RX * ESC, RY * ESC, RZ * ESC);
    afilar(geoMandibula, RY * ESC);
    crearPieza(geoMandibula, matCromo, new THREE.Vector3(0, CY - BISAGRA.y, -BISAGRA.z),
        new THREE.Euler(0, 0, 0), new THREE.Vector3(0, -3.5, 3.0), mandibulaInferior, true, true);

    // Mandíbulas curvas (colmillos mecánicos) a los lados de la boca; se mueven con la mandíbula
    [-1, 1].forEach(lado => {
        const pt = (x, y, dz) => new THREE.Vector3(lado * x, y, zPlaca(x, y) + dz);
        const curvaColmillo = new THREE.CatmullRomCurve3([
            pt(0.54, 0.16, 0.02), pt(0.62, -0.08, 0.10), pt(0.52, -0.38, 0.17), pt(0.30, -0.60, 0.15)
        ]);
        crearPieza(new THREE.TubeGeometry(curvaColmillo, 28, 0.045, 8, false), matCromoLiso,
            new THREE.Vector3(0, -BISAGRA.y, -BISAGRA.z), new THREE.Euler(0, 0, 0),
            new THREE.Vector3(lado * 3.0, -3.0, 2.0), mandibulaInferior);
    });

    // Cejas blindadas en "V": dan la mirada fija y amenazante
    [-1, 1].forEach(lado => {
        crearPieza(new THREE.BoxGeometry(0.68, 0.12, 0.18), matAcero,
            new THREE.Vector3(lado * 0.36, 1.19, zPlaca(0.36, 1.19) + 0.03),
            new THREE.Euler(0, lado * 0.32, lado * 0.42),
            new THREE.Vector3(lado * 3.0, 2.0, 5.0));
    });

    // Nariz mínima y afilada
    const geoNariz = new THREE.CylinderGeometry(0.02, 0.085, 0.62, 4);
    geoNariz.rotateY(Math.PI / 4);
    crearPieza(geoNariz, matGunmetal, new THREE.Vector3(0, 0.56, zPlaca(0, 0.56) + 0.03),
        new THREE.Euler(-0.14, 0, 0), new THREE.Vector3(0, 0, 5.0));

    // ---------------------------------------------------------------
    // 3. OJOS: ranuras rojas estrechas con halo y núcleo blanco
    // ---------------------------------------------------------------
    const ORIGEN_OJOS = new THREE.Vector3(0, 0.98, zPlaca(0, 0.98));
    opticosRevan = new THREE.Group();
    opticosRevan.position.copy(ORIGEN_OJOS);
    grupoRevan.add(opticosRevan);

    [-1, 1].forEach(lado => {
        const yOjo = t => 0.92 + 0.20 * t;
        const gruesoOjo = t => 0.10 - 0.07 * t;
        opticosRevan.add(crearDecal(lado, 0.08, 0.58, yOjo, t => gruesoOjo(t) * 3.4, matOjoHalo, ORIGEN_OJOS, 0.010));
        opticosRevan.add(crearDecal(lado, 0.08, 0.58, yOjo, gruesoOjo, matOjo, ORIGEN_OJOS, 0.016));
        opticosRevan.add(crearDecal(lado, 0.12, 0.48, yOjo, t => gruesoOjo(t) * 0.35, matOjoNucleo, ORIGEN_OJOS, 0.022));
    });

    // Ranuras de ventilación en las mejillas
    [0.34, 0.26, 0.18].forEach((y, i) => {
        [-1, 1].forEach(lado => {
            grupoRevan.add(crearDecal(lado, 0.38, 0.58 - i * 0.03, () => y, () => 0.014, matRanura, V0, 0.012));
        });
    });

    // ---------------------------------------------------------------
    // 4. BOCA: rendija con rejilla de barras verticales (sonrisa fija)
    // ---------------------------------------------------------------
    const ORIGEN_BOCA = new THREE.Vector3(0, 0.07, zPlaca(0, 0.07));
    nucleoBocaRevan = new THREE.Group();
    nucleoBocaRevan.position.copy(ORIGEN_BOCA);
    grupoRevan.add(nucleoBocaRevan);
    [-1, 1].forEach(lado => {
        nucleoBocaRevan.add(crearDecal(lado, 0.0, 0.48, () => 0.07, t => 0.026 * (1 - t * 0.5), matBoca, ORIGEN_BOCA, 0.016));
        for (let k = 0; k < 7; k++) {
            const x = 0.05 + k * 0.065;
            nucleoBocaRevan.add(crearDecal(lado, x, x + 0.012, () => 0.07, () => 0.15, matBocaBarra, ORIGEN_BOCA, 0.014));
        }
    });

    // ---------------------------------------------------------------
    // 5. CABLES DE LA NUCA (marca del diseño): salen del cráneo y caen a los hombros
    // ---------------------------------------------------------------
    [-1, 1].forEach(lado => {
        [0, 1, 2].forEach(k => {
            const dx = k * 0.10, dz = k * 0.07;
            const curva = new THREE.CatmullRomCurve3([
                new THREE.Vector3(lado * (0.50 + dx), 1.0, -1.02 - dz),
                new THREE.Vector3(lado * (0.86 + dx), 0.35, -1.22 - dz),
                new THREE.Vector3(lado * (1.12 + dx), -0.45, -1.05 - dz),
                new THREE.Vector3(lado * (1.30 + dx), -1.20, -0.55 - dz)
            ]);
            crearPieza(new THREE.TubeGeometry(curva, 36, 0.034 + 0.008 * (2 - k), 8, false), matCable,
                new THREE.Vector3(0, 0, 0), new THREE.Euler(0, 0, 0),
                new THREE.Vector3(lado * 3.2, -1.5, -3.0));
        });
    });

    // ---------------------------------------------------------------
    // 6. CUELLO, COLLAR, HOMBROS Y CORAZA PECTORAL
    // ---------------------------------------------------------------
    for (let k = 0; k < 5; k++) {
        const r = 0.40 + k * 0.035;
        crearPieza(new THREE.CylinderGeometry(r, r + 0.02, 0.14, 24), k % 2 ? matCromoLiso : matGunmetal,
            new THREE.Vector3(0, -0.46 - k * 0.17, -0.05), new THREE.Euler(0.05, 0, 0),
            new THREE.Vector3(0, -3.0 - k * 0.2, 0));
    }
    [-1, 1].forEach(lado => {
        crearPieza(new THREE.CylinderGeometry(0.06, 0.08, 0.86, 12), matCromoLiso,
            new THREE.Vector3(lado * 0.46, -0.80, 0.22), new THREE.Euler(0.15, 0, lado * -0.16),
            new THREE.Vector3(lado * 3.0, -3.0, 1.0));
    });
    const geoCollar = new THREE.TorusGeometry(0.80, 0.09, 14, 40);
    geoCollar.rotateX(Math.PI / 2);
    crearPieza(geoCollar, matCromoLiso, new THREE.Vector3(0, -1.25, -0.02), new THREE.Euler(0, 0, 0),
        new THREE.Vector3(0, -3.5, 0));

    const geoPecho = new THREE.CylinderGeometry(0.95, 1.45, 1.2, 40);
    geoPecho.scale(1, 1, 0.7);
    crearPieza(geoPecho, matGunmetal, new THREE.Vector3(0, -1.75, -0.05), new THREE.Euler(0, 0, 0),
        new THREE.Vector3(0, -4.5, 2.0));

    [-1, 1].forEach(lado => {
        const geoHombro = new THREE.SphereGeometry(0.80, 10, 8);
        geoHombro.scale(1.0, 0.82, 0.95);
        crearPieza(geoHombro, matCromo, new THREE.Vector3(lado * 1.62, -1.42, -0.05),
            new THREE.Euler(0, 0, lado * -0.35), new THREE.Vector3(lado * 5.0, -3.2, -1.0), grupoRevan, false, true);

        // Cables gruesos que unen el collar con el hombro
        [0, 1].forEach(k => {
            const curva = new THREE.CatmullRomCurve3([
                new THREE.Vector3(lado * 0.40, -1.30 - k * 0.12, 0.66 - k * 0.05),
                new THREE.Vector3(lado * 0.80, -1.42 - k * 0.12, 0.50 - k * 0.05),
                new THREE.Vector3(lado * 1.25, -1.35 - k * 0.12, 0.28 - k * 0.05),
                new THREE.Vector3(lado * 1.62, -1.10 - k * 0.12, 0.05)
            ]);
            crearPieza(new THREE.TubeGeometry(curva, 30, 0.055, 8, false), matCable,
                new THREE.Vector3(0, 0, 0), new THREE.Euler(0, 0, 0), new THREE.Vector3(lado * 3.0, -3.0, 2.0));
        });
    });

    // Reactor (children[0] y [1] giran en el bucle)
    reactorPecho = new THREE.Group();
    reactorPecho.position.set(0, -1.60, 0.86);
    reactorPecho.rotation.x = -0.12;
    grupoRevan.add(reactorPecho);
    reactorPecho.add(new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 6), crearEmisivo(0x00f0ff, 0.9, true)));
    reactorPecho.add(new THREE.Mesh(new THREE.RingGeometry(0.10, 0.19, 6), crearEmisivo(0x00f0ff, 0.8, true)));
    reactorPecho.add(new THREE.Mesh(new THREE.CircleGeometry(0.08, 16),
        new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending })));
    const carcasa = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.47, 6), matCromoLiso);
    carcasa.position.z = -0.01;
    reactorPecho.add(carcasa);

    // Halo orbital alrededor de la cabeza
    anilloHudCabeza = new THREE.Mesh(
        new THREE.RingGeometry(1.72, 1.76, 64),
        new THREE.MeshBasicMaterial({
            color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending
        })
    );
    anilloHudCabeza.position.set(0, 0.65, 0);
    anilloHudCabeza.rotation.set(Math.PI / 2.3, 0.15, 0);
    grupoRevan.add(anilloHudCabeza);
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

function activarVerdaderaFormaLegacy() {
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

        grupoRevan.visible = true;
        springTransform.objetivo = 1.0;
        springTransform.velocidad = 0.085;

        colorObjetivo.set("#00e5ff");
        velocidadGiro = 0.002;
        amplitudOnda = 0.02;
    }, 600);
}

function ocultarVerdaderaFormaLegacy() {
    modoAvatarActivo = false;
    sobrecargaActiva = false;
    springTransform.objetivo = 0.0;
    springTransform.velocidad = -0.075;
    colorObjetivo.set("#0077ff");
    velocidadGiro = 0.005;
    amplitudOnda = 0.03;
}

// =====================================================================
//  SECUENCIA CINEMÁTICA "VERDADERA FORMA" — motor Motion (Framer Motion)
//  Carga -> Detonación -> Ensamblaje por piezas -> Ojos -> Título
// =====================================================================
const M = window.Motion || null;
const REDUCIR_MOVIMIENTO = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Valores que Motion anima y el bucle de Three.js lee en cada frame
const fx = { carga: 0, sacudida: 0, camZ: 8.2, fov: 42, ojos: 1, boca: 1, springExterno: false, intro: 0, golpe: 1 };
let animsFx = [];
let timersFx = [];

function detenerSecuencia() {
    animsFx.forEach(a => { try { a.stop(); } catch (e) {} });
    timersFx.forEach(clearTimeout);
    animsFx = [];
    timersFx = [];
}

// Anima un número de `desde` a `hasta` y lo entrega por callback
function animar(desde, hasta, opts, alCambiar) {
    const a = M.animate(desde, hasta, { ...opts, onUpdate: alCambiar });
    animsFx.push(a);
    return a;
}

function despues(ms, fn) { timersFx.push(setTimeout(fn, ms)); }

// Parpadeo de ignición: titila y se estabiliza en 1
const igniciones = p => (p < 0.65 ? ((Math.floor(p * 22) % 2) ? 0.9 : 0.04) : 1);
const salidaSuave = [0.22, 1, 0.36, 1];

function capaFx(id) { return document.getElementById(id); }

function animarDom(el, keyframes, opts) {
    if (!el) return;
    animsFx.push(M.animate(el, keyframes, opts));
}

function mostrarTitulo(texto, subtitulo, color) {
    const cont = capaFx("fx-title");
    if (!cont) return;
    cont.style.setProperty("--fx-color", color);
    cont.innerHTML = "";

    const linea = document.createElement("div");
    linea.className = "fx-title-main";
    const letras = [...texto].map(ch => {
        const s = document.createElement("span");
        s.textContent = ch === " " ? "\u00A0" : ch;
        linea.appendChild(s);
        return s;
    });
    const sub = document.createElement("div");
    sub.className = "fx-title-sub";
    sub.textContent = subtitulo;
    cont.append(linea, sub);
    cont.style.opacity = "1";

    animarDom(letras, { opacity: [0, 1], y: [24, 0], filter: ["blur(10px)", "blur(0px)"] },
        { duration: 0.55, delay: M.stagger(0.045), ease: salidaSuave });
    animarDom(sub, { opacity: [0, 0.85], letterSpacing: ["0.9em", "0.32em"] },
        { duration: 1.1, delay: 0.5, ease: salidaSuave });
    animarDom(cont, { opacity: [1, 0] }, { duration: 0.9, delay: 3.6, ease: "easeIn" });
}

function destelloPantalla(opacidad, duracion) {
    const el = capaFx("fx-flash");
    if (el && M) M.animate(el, { opacity: [opacidad, 0] }, { duration: duracion, ease: "easeOut" });
}

function ondaExpansiva(color, intensidad, escalaFinal) {
    const el = capaFx("fx-shockwave");
    if (!el || !M) return;
    el.style.borderColor = color;
    el.style.color = color;
    const alfa = 0.95 * (intensidad == null ? 1 : intensidad);
    M.animate(el, { scale: [0.05, escalaFinal || 5], opacity: [alfa, 0] }, { duration: 1.25, ease: salidaSuave });
}

function viñeta(color, hasta, duracion) {
    const el = capaFx("fx-vignette");
    if (!el) return;
    el.style.setProperty("--fx-color", color);
    animarDom(el, { opacity: [parseFloat(el.style.opacity || 0), hasta] }, { duration: duracion, ease: "easeInOut" });
}

function detonarVerdaderaForma() {
    sobrecargaActiva = false;
    modoAvatarActivo = true;

    // Partículas de explosión
    progresoExplosion = 0.01;
    particulasExplosion.material.opacity = 1.0;
    const posAttr = particulasExplosion.geometry.attributes.position;
    posAttr.array.set(particulasExplosion.geometry.userData.posInicial);
    posAttr.needsUpdate = true;

    grupoRevan.visible = true;
    springTransform.objetivo = 1.0;
    colorObjetivo.set("#00e5ff");
    velocidadGiro = 0.002;
    amplitudOnda = 0.02;

    // Flash + onda expansiva + sacudida + golpe de cámara
    destelloPantalla(1, 1.0);
    ondaExpansiva("#00e5ff");
    viñeta("#00e5ff", 0.35, 1.4);
    animar(0.34, 0, { duration: 1.4, ease: "easeOut" }, v => { fx.sacudida = v; });
    animar(fx.carga, 0, { duration: 0.25, ease: "easeOut" }, v => { fx.carga = v; });

    // La cámara se lanza hacia atrás y vuelve empujando lento (dolly-in)
    animar(fx.camZ, 9.4, { duration: 0.14, ease: "easeOut" }, v => { fx.camZ = v; });
    animar(9.4, 7.7, { duration: 3.6, delay: 0.14, ease: salidaSuave }, v => { fx.camZ = v; });
    animar(42, 80, { duration: 0.12, ease: "easeOut" }, v => { fx.fov = v; });
    animar(80, 42, { type: "spring", stiffness: 70, damping: 9, delay: 0.12 }, v => { fx.fov = v; });

    // Ensamblaje con rebote elástico (cada pieza entra escalonada en el bucle)
    animar(springTransform.valor, 1, { type: "spring", stiffness: 34, damping: 8.5, mass: 1.25, delay: 0.1 },
        v => { springTransform.valor = v; });

    // Ignición de ojos y boca
    fx.ojos = 0;
    fx.boca = 0;
    animar(0, 1, { duration: 1.0, delay: 1.25, ease: igniciones }, v => { fx.ojos = v; });
    animar(0, 1, { duration: 0.7, delay: 2.0, ease: "easeOut" }, v => { fx.boca = v; });

    mostrarTitulo("REVAN", "TRUE FORM  //  NEURAL CORE", "#00e5ff");
}

function activarVerdaderaForma() {
    if (!M || REDUCIR_MOVIMIENTO) return activarVerdaderaFormaLegacy();
    if (modoAvatarActivo || sobrecargaActiva) return;

    detenerSecuencia();
    fx.springExterno = true;
    sobrecargaActiva = true;
    colorObjetivo.set("#ff0055");
    velocidadGiro = 0.18;
    amplitudOnda = 0.45;

    // FASE 1 — Carga: la esfera se contrae, vibra y la cámara se acerca temblando
    viñeta("#ff0055", 0.55, 1.2);
    animar(0, 1, { duration: 1.3, ease: "easeIn" }, v => {
        fx.carga = v;
        fx.sacudida = v * v * 0.07;
        fx.camZ = 8.2 - v * 0.9;
    });
    animar(42, 36, { duration: 1.3, ease: "easeIn" }, v => { fx.fov = v; });
    mostrarTitulo("SOBRECARGA", "LIBERANDO LIMITADORES DE NÚCLEO", "#ff0055");

    // FASE 2 — Detonación
    despues(1300, detonarVerdaderaForma);
}

function ocultarVerdaderaForma() {
    if (!M || REDUCIR_MOVIMIENTO) return ocultarVerdaderaFormaLegacy();

    detenerSecuencia();
    fx.springExterno = true;
    modoAvatarActivo = false;
    sobrecargaActiva = false;
    springTransform.objetivo = 0.0;
    colorObjetivo.set("#0077ff");
    velocidadGiro = 0.005;
    amplitudOnda = 0.03;

    destelloPantalla(0.55, 0.7);
    ondaExpansiva("#0077ff");
    viñeta("#0077ff", 0, 1.2);
    animar(fx.ojos, 0, { duration: 0.35, ease: "easeIn" }, v => { fx.ojos = v; });
    animar(fx.boca, 0, { duration: 0.25, ease: "easeIn" }, v => { fx.boca = v; });
    animar(springTransform.valor, 0, { type: "spring", stiffness: 60, damping: 15, delay: 0.1 },
        v => { springTransform.valor = v; });
    animar(fx.camZ, 8.2, { duration: 1.6, ease: "easeInOut" }, v => { fx.camZ = v; });
    animar(fx.fov, 42, { duration: 1.2, ease: "easeInOut" }, v => { fx.fov = v; });
    animar(fx.sacudida, 0, { duration: 0.6 }, v => { fx.sacudida = v; });
    animar(fx.carga, 0, { duration: 0.6 }, v => { fx.carga = v; });
    // Al terminar, restablece ojos y boca para el próximo despliegue
    despues(1800, () => { fx.ojos = 1; fx.boca = 1; });

    mostrarTitulo("NÚCLEO ESTÁNDAR", "PROYECCIÓN REPLEGADA", "#0077ff");
}


// =====================================================================
//  NÚCLEO NEURONAL ÉPICO (esfera en reposo)
//  Halo volumétrico, borde fresnel, pulsos de luz por la malla,
//  arcos sinápticos, campos orbitales y reacción a cada estado.
// =====================================================================
let haloNucleo, cascaraFresnel, arcosSinapticos, animGolpe = null;
let campoOrbital = [];
let ultimoRipple = 0;
const NUM_ARCOS = 24;
const SEG_ARCO = 3;
let vidaArcos = new Float32Array(NUM_ARCOS);
let vidaMaxArcos = new Float32Array(NUM_ARCOS);

function crearNucleoEpico() {
    // 1. Halo de luz detrás de todo (textura radial dibujada en un canvas)
    const lienzo = document.createElement("canvas");
    lienzo.width = lienzo.height = 256;
    const ctx = lienzo.getContext("2d");
    const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,255,255,0.9)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.35)");
    grad.addColorStop(0.6, "rgba(255,255,255,0.08)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    haloNucleo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(lienzo), color: colorObjetivo.clone(), transparent: true,
        opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    haloNucleo.scale.set(10.5, 10.5, 1);
    haloNucleo.position.z = -1;
    escena.add(haloNucleo);

    // 2. Cáscara fresnel: el borde de la esfera brilla como una atmósfera
    cascaraFresnel = new THREE.Mesh(
        new THREE.SphereGeometry(2.2, 48, 32),
        new THREE.ShaderMaterial({
            uniforms: { uColor: { value: colorObjetivo.clone() }, uInt: { value: 1.0 } },
            vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
            fragmentShader: "uniform vec3 uColor; uniform float uInt; varying vec3 vN; void main(){ float r = pow(1.0 - abs(dot(normalize(vN), vec3(0.0, 0.0, 1.0))), 2.6); gl_FragColor = vec4(uColor * r * 1.8 * uInt, r * uInt); }",
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        })
    );
    escena.add(cascaraFresnel);

    // 3. Campos orbitales: tres bandas de partículas girando a distinta velocidad
    [
        { n: 500, r0: 2.7, r1: 3.3, tam: 0.040, vel: 0.0022, tilt: 0.35 },
        { n: 420, r0: 3.4, r1: 4.2, tam: 0.032, vel: -0.0014, tilt: -0.5 },
        { n: 300, r0: 4.3, r1: 5.4, tam: 0.026, vel: 0.0009, tilt: 0.9 }
    ].forEach(cfg => {
        const pos = new Float32Array(cfg.n * 3);
        for (let i = 0; i < cfg.n; i++) {
            const r = cfg.r0 + Math.random() * (cfg.r1 - cfg.r0);
            const a = Math.random() * Math.PI * 2;
            pos[i * 3] = Math.cos(a) * r;
            pos[i * 3 + 1] = (Math.random() - 0.5) * 0.7;   // banda delgada
            pos[i * 3 + 2] = Math.sin(a) * r;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({
            color: colorObjetivo.clone(), size: cfg.tam, transparent: true, opacity: 0.7,
            blending: THREE.AdditiveBlending, depthWrite: false
        }));
        pts.rotation.x = cfg.tilt;
        pts.userData = { vel: cfg.vel };
        escena.add(pts);
        campoOrbital.push(pts);
    });

    // 4. Arcos sinápticos: rayos que saltan entre puntos de la malla (hijos de la esfera: giran con ella)
    const nVert = NUM_ARCOS * SEG_ARCO * 2;
    const geoArcos = new THREE.BufferGeometry();
    geoArcos.setAttribute("position", new THREE.BufferAttribute(new Float32Array(nVert * 3), 3));
    geoArcos.setAttribute("color", new THREE.BufferAttribute(new Float32Array(nVert * 3), 3));
    arcosSinapticos = new THREE.LineSegments(geoArcos, new THREE.LineBasicMaterial({
        color: colorObjetivo.clone(), vertexColors: true, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false
    }));
    redNeuronal.add(arcosSinapticos);
}

function lanzarArco(i) {
    const orig = redNeuronal.geometry.userData.posOriginales;
    const n = orig.count;
    const a = Math.floor(Math.random() * n);
    const A = new THREE.Vector3(orig.getX(a), orig.getY(a), orig.getZ(a));
    let B = null;
    for (let intento = 0; intento < 40; intento++) {
        const b = Math.floor(Math.random() * n);
        const cand = new THREE.Vector3(orig.getX(b), orig.getY(b), orig.getZ(b));
        const d = cand.distanceTo(A);
        if (d > 0.9 && d < 2.0) { B = cand; break; }
    }
    if (!B) return;
    const pts = [A];
    for (let k = 1; k < SEG_ARCO; k++) {
        const p = A.clone().lerp(B, k / SEG_ARCO).normalize().multiplyScalar(2.1 * (1.10 + Math.random() * 0.05));
        pts.push(p);
    }
    pts.push(B);
    const pos = arcosSinapticos.geometry.attributes.position;
    for (let s = 0; s < SEG_ARCO; s++) {
        const base = (i * SEG_ARCO + s) * 2;
        pos.setXYZ(base, pts[s].x, pts[s].y, pts[s].z);
        pos.setXYZ(base + 1, pts[s + 1].x, pts[s + 1].y, pts[s + 1].z);
    }
    pos.needsUpdate = true;
    vidaMaxArcos[i] = vidaArcos[i] = 28 + Math.random() * 24;
}

function actualizarNucleoEpico(t, escala, voz) {
    const pensando = (estadoActual === "PENSANDO" || estadoActual === "PROCESANDO" || sobrecargaActiva);
    const intro = Math.max(0, Math.min(1, fx.intro));

    if (cascaraFresnel) {
        cascaraFresnel.visible = t < 0.9;
        cascaraFresnel.scale.setScalar(escala);
        cascaraFresnel.material.uniforms.uColor.value.lerp(colorObjetivo, 0.08);
        cascaraFresnel.material.uniforms.uInt.value = (0.75 + voz * 0.5 + (pensando ? 0.3 : 0)) * intro;
    }

    if (haloNucleo) {
        haloNucleo.material.color.lerp(colorObjetivo, 0.08);
        haloNucleo.material.opacity = (0.30 + voz * 0.25 + (pensando ? 0.15 : 0) + Math.sin(deltaTiempo * 0.8) * 0.04) * intro * (1 - t * 0.55);
        haloNucleo.scale.setScalar(10.5 * (1 + voz * 0.12 - fx.carga * 0.2));
    }

    const aceleracion = pensando ? 4 : 1;
    campoOrbital.forEach(p => {
        p.rotation.y += p.userData.vel * aceleracion;
        p.material.color.lerp(colorObjetivo, 0.08);
        p.material.opacity = 0.7 * intro;
        p.scale.setScalar(1 + t * 0.22);
    });

    if (arcosSinapticos) {
        arcosSinapticos.material.color.lerp(colorObjetivo, 0.08);
        const tasa = pensando ? 0.25 : (estadoActual === "HABLANDO" ? 0.2 : (estadoActual === "ESCUCHANDO" ? 0.15 : 0.07));
        if (Math.random() < tasa && intro > 0.8) {
            for (let i = 0; i < NUM_ARCOS; i++) { if (vidaArcos[i] <= 0) { lanzarArco(i); break; } }
        }
        const col = arcosSinapticos.geometry.attributes.color;
        for (let i = 0; i < NUM_ARCOS; i++) {
            let b = 0;
            if (vidaArcos[i] > 0) {
                vidaArcos[i] -= 1;
                const f = vidaArcos[i] / vidaMaxArcos[i];
                b = Math.sin(Math.min(1, f) * Math.PI);   // aparece, brilla y se apaga
            }
            for (let v = 0; v < SEG_ARCO * 2; v++) col.setXYZ(i * SEG_ARCO * 2 + v, b, b, b);
        }
        col.needsUpdate = true;
    }

    // Al escuchar, la esfera emite ondas de eco hacia afuera
    const ahora = performance.now();
    if (estadoActual === "ESCUCHANDO" && !sobrecargaActiva && t < 0.5 && ahora - ultimoRipple > 1500) {
        ultimoRipple = ahora;
        ondaExpansiva(colorObjetivo.getStyle(), 0.35, 2.6);
    }
}

// Golpe elástico + onda al cambiar de estado (ESPERA, ESCUCHANDO, PENSANDO, HABLANDO)
function pulsoEstado(estado) {
    if (!M || REDUCIR_MOVIMIENTO) return;
    const fuerte = (estado === "HABLANDO" || estado === "ESCUCHANDO");
    if (animGolpe) { try { animGolpe.stop(); } catch (e) {} }
    animGolpe = M.animate(1.0 + (fuerte ? 0.10 : 0.06), 1.0, {
        type: "spring", stiffness: 170, damping: 9, onUpdate: v => { fx.golpe = v; }
    });
    ondaExpansiva(colorObjetivo.getStyle(), fuerte ? 0.55 : 0.35, 3.0);
}

// Secuencia de arranque: el núcleo se enciende con un resorte elástico
function secuenciaArranque() {
    if (!M || REDUCIR_MOVIMIENTO) { fx.intro = 1; return; }
    fx.intro = 0;
    M.animate(0, 1, { type: "spring", stiffness: 38, damping: 9, mass: 1.1, delay: 0.25, onUpdate: v => { fx.intro = v; } });
    setTimeout(() => ondaExpansiva("#0077ff", 0.8, 3.4), 550);
    setTimeout(() => mostrarTitulo("REVAN", "NÚCLEO NEURONAL EN LÍNEA", "#0077ff"), 900);
}


// Subtítulos: lo que dice el usuario y lo que responde Revan, visible en la vista 3D
let timerSubtitulo = null;
let animSubtitulo = null;
function mostrarSubtitulo(rol, texto) {
    const cont = capaFx("fx-caption");
    if (!cont || !texto) return;
    const r = String(rol || "").toLowerCase();
    const esRevan = r.includes("revan");
    const esUsuario = r.includes("usuario") || r.includes("user");
    if (!esRevan && !esUsuario) return;

    let txt = String(texto).replace(/\s+/g, " ").trim();
    if (txt.length > 260) txt = txt.slice(0, 257) + "…";

    cont.className = "fx-layer " + (esRevan ? "fx-cap-revan" : "fx-cap-user");
    cont.innerHTML = "";
    const etiqueta = document.createElement("span");
    etiqueta.className = "fx-cap-tag";
    etiqueta.textContent = esRevan ? "REVAN" : "TÚ";
    const cuerpo = document.createElement("span");
    cuerpo.className = "fx-cap-body";
    cont.append(etiqueta, cuerpo);

    clearTimeout(timerSubtitulo);
    if (animSubtitulo) { try { animSubtitulo.stop(); } catch (e) {} }
    cont.style.opacity = "1";

    if (M && !REDUCIR_MOVIMIENTO && esRevan) {
        // Efecto de escritura para las respuestas de Revan
        animSubtitulo = M.animate(0, txt.length, {
            duration: Math.min(2.6, txt.length * 0.022), ease: "linear",
            onUpdate: v => { cuerpo.textContent = txt.slice(0, Math.floor(v)); }
        });
        M.animate(cont, { opacity: [0, 1], filter: ["blur(6px)", "blur(0px)"] }, { duration: 0.35 });
    } else {
        cuerpo.textContent = txt;
    }

    timerSubtitulo = setTimeout(() => {
        if (M) M.animate(cont, { opacity: [1, 0] }, { duration: 0.6 });
        else cont.style.opacity = "0";
    }, Math.max(4000, txt.length * 70));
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

            if (comando.tipo === "chat") {
                mostrarSubtitulo(comando.rol, comando.texto);
                return;
            }

            // Rendimiento, respuestas de coder/creative, etc. NO son cambios de estado:
            // antes reseteaban la esfera a ESPERA cada 4 s e interrumpían escuchar/pensar/hablar
            if (comando.tipo !== "estado") return;

            const estadoPrevio = estadoActual;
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

            if (estadoActual !== estadoPrevio) pulsoEstado(estadoActual);

            if (hudTexto) {
                const sufijo = modoAvatarActivo ? " [REVAN // TRUE FORM]" : "";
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
    if (fx.springExterno) return Math.max(0, Math.min(1.08, springTransform.valor));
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

    const t = actualizarSpringTransform(); // 0 = Esfera, 1 = Busto Revan Ensamblado

    // Cámara cinemática: dolly, golpe de FOV y sacudida (valores animados por Motion)
    camara.position.z = fx.camZ;
    camara.position.x = (Math.random() - 0.5) * fx.sacudida;
    camara.position.y = 0.1 + (Math.random() - 0.5) * fx.sacudida;
    if (Math.abs(camara.fov - fx.fov) > 0.01) {
        camara.fov = fx.fov;
        camara.updateProjectionMatrix();
    }
    const invT = Math.max(0, 1 - t);

    // 1. Transición de la esfera al núcleo interno
    const vibracionCarga = 1 - fx.carga * 0.22 + Math.sin(deltaTiempo * 35) * 0.025 * fx.carga;
    const ondaVozEsfera = (estadoActual === "HABLANDO") ? Math.abs(Math.sin(deltaTiempo * 5.2)) : 0;
    const respiracion = Math.sin(deltaTiempo * 0.6) * 0.012 + ondaVozEsfera * 0.035;
    const escalaEsfera = Math.max(0.001, (1.0 - t * 0.999) * vibracionCarga * Math.max(0.001, fx.intro) * fx.golpe * (1 + respiracion));
    redNeuronal.visible = t < 0.98;
    nodosSinapticos.visible = t < 0.98;
    brilloNucleo.visible = t < 0.85;

    redNeuronal.material.color.lerp(colorObjetivo, 0.08);
    nodosSinapticos.material.color.lerp(colorObjetivo, 0.08);
    brilloNucleo.material.color.lerp(colorObjetivo, 0.08);

    // 2. Ensamblaje Cinemático Pieza por Pieza del Busto Revan
    if (grupoRevan) {
        if (t <= 0.005 && springTransform.objetivo === 0) {
            grupoRevan.visible = false;
        } else {
            grupoRevan.visible = true;
            const s = Math.max(0.001, Math.min(1.0, t * 1.15));
            grupoRevan.scale.set(s, s, s);
            grupoRevan.position.y = 0.22 * t;

            // Cada placa de titanio vuela y encaja en su posición exacta
            const nPiezas = piezasEnsamblaje.length || 1;
            const solape = 0.55; // cuánto se traslapan las piezas al entrar
            piezasEnsamblaje.forEach((p, i) => {
                let inv = invT;
                if (fx.springExterno) {
                    const ini = (i / nPiezas) * solape;
                    const pr = Math.min(1, Math.max(0, (t - ini) / (1 - solape)));
                    inv = Math.pow(1 - pr, 3); // easeOutCubic invertido
                }
                p.obj.position.lerpVectors(p.posFinal, p.posFinal.clone().add(p.offsetVuelo), inv);
                p.obj.rotation.x = p.rotFinal.x + inv * 0.8;
                p.obj.rotation.y = p.rotFinal.y + inv * 1.1;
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
        if (nucleoBocaRevan) {
            const pulsoBoca = hablando ? (0.85 + ondaVoz * 0.55) : 0.65;
            nucleoBocaRevan.scale.set(1, pulsoBoca * Math.max(0.001, fx.boca), 1);
        }

        // Ópticos palpitan con energía cuando habla o piensa
        if (opticosRevan) {
            const pulsoOjo = hablando ? (1.0 + ondaVoz * 0.18) : 1.0;
            opticosRevan.scale.set(pulsoOjo * Math.max(0.001, fx.ojos), pulsoOjo * Math.max(0.001, fx.ojos), 1);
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

    // Visor, boca y reactor adoptan el color del estado (cian, ámbar, magenta...)
    materialesReactivos.forEach(m => m.color.lerp(colorObjetivo, 0.08));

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
        if (grupoRevan.visible) {
            grupoRevan.rotation.x = redNeuronal.rotation.x;
            grupoRevan.rotation.y = redNeuronal.rotation.y;
        }
    } else if (modoAvatarActivo && grupoRevan) {
        const paneoY = Math.sin(deltaTiempo * 0.22) * 0.36;
        const inclinacionX = Math.sin(deltaTiempo * 0.15) * 0.06;
        grupoRevan.rotation.y += (paneoY - grupoRevan.rotation.y) * 0.06;
        grupoRevan.rotation.x += (inclinacionX - grupoRevan.rotation.x) * 0.06;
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
    const colAttr = redNeuronal.geometry.attributes.color;
    for (let i = 0; i < posAttr.count; i++) {
        const x = posOrig.getX(i);
        const y = posOrig.getY(i);
        const z = posOrig.getZ(i);
        const factorOnda = Math.sin(x * 1.5 + deltaTiempo) * Math.cos(y * 1.5 + deltaTiempo) * Math.sin(z * 1.0 + deltaTiempo);
        const desplazamiento = 1.0 + factorOnda * amplitudOnda;
        posAttr.setXYZ(i, x * desplazamiento, y * desplazamiento, z * desplazamiento);

        // Anillo de luz que recorre la malla de polo a polo (más intenso al hablar)
        const frente = Math.sin((y / 2.1) * 3.2 - deltaTiempo * 0.8);
        const pulso = Math.pow(Math.max(0, frente), 8);
        const brillo = 0.30 + 0.70 * pulso + ondaVozEsfera * 0.35;
        colAttr.setXYZ(i, brillo, brillo, brillo);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;

    const escalaBrillo = escalaEsfera * (1.0 + Math.sin(deltaTiempo * 2) * 0.1);
    brilloNucleo.scale.set(escalaBrillo, escalaBrillo, escalaBrillo);
    actualizarNucleoEpico(t, escalaEsfera, ondaVozEsfera);

    render.render(escena, camara);
}

function enRedimension() {
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    render.setSize(window.innerWidth, window.innerHeight);
}

window.onload = inicializarEsfera;