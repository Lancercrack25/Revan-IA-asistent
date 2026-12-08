(function () {
    let globeInstance = null;
    const marcadores = [];
    const arcos = [];
    const ORIGEN_BASE = { lat: 20.6597, lng: -103.3496 }; // Guadalajara, MX

    function prefersReducedMotion() {
        return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
        const R = 6371;
        const dLat = ((lat2 - lat1) * Math.PI) / 180;
        const dLon = ((lon2 - lon1) * Math.PI) / 180;
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((lat1 * Math.PI) / 180) *
                Math.cos((lat2 * Math.PI) / 180) *
                Math.sin(dLon / 2) *
                Math.sin(dLon / 2);
        return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    }

    function ajustarTamanoGlobo() {
        const contenedor = document.getElementById("we-globe-canvas");
        if (!globeInstance || !contenedor) return;
        const w = contenedor.clientWidth;
        const h = contenedor.clientHeight;
        if (w > 0 && h > 0) {
            globeInstance.width(w);
            globeInstance.height(h);
        }
    }

    function actualizarTelemetria(lat, lng, estado = "ÓRBITA ACTIVA") {
        const telLat = document.getElementById("we-tel-lat");
        const telLng = document.getElementById("we-tel-lng");
        const telDist = document.getElementById("we-tel-dist");
        const telStatus = document.getElementById("we-tel-status");

        if (telLat) telLat.textContent = `${Number(lat).toFixed(4)}°`;
        if (telLng) telLng.textContent = `${Number(lng).toFixed(4)}°`;
        if (telDist) {
            const km = calcularDistanciaKm(ORIGEN_BASE.lat, ORIGEN_BASE.lng, lat, lng);
            telDist.textContent = `${km.toLocaleString("es-MX")} KM`;
        }
        if (telStatus) telStatus.textContent = estado;
    }

    function animarLockOnHUD() {
        const M = window.Motion;
        const reticle = document.getElementById("we-lock-reticle");
        if (!M || !reticle || prefersReducedMotion()) return;

        M.animate(
            reticle,
            {
                opacity: [0, 1, 0.9, 0],
                scale: [1.75, 0.92, 1.05, 0.8],
                rotate: [0, 135],
            },
            { duration: 1.15, ease: [0.22, 1, 0.36, 1] }
        );
    }

    function animarTarjetaSpring(abrir = true) {
        const M = window.Motion;
        const card = document.getElementById("we-preview-card");
        if (!card) return;

        if (!M || prefersReducedMotion()) {
            card.style.opacity = abrir ? "1" : "0";
            card.style.transform = abrir ? "translateY(0) scale(1)" : "translateY(24px) scale(0.96)";
            card.classList.toggle("visible", abrir);
            return;
        }

        if (abrir) {
            card.classList.add("visible");
            M.animate(
                card,
                {
                    opacity: [0, 1],
                    y: [34, 0],
                    scale: [0.91, 1],
                },
                {
                    easing: M.spring({ stiffness: 270, damping: 22, mass: 0.9 }),
                }
            );

            // Entrada escalonada de los textos y botones internos de la tarjeta
            const hijos = card.querySelectorAll(".we-card-title, .we-card-country, .we-card-desc, .we-card-actions");
            if (hijos.length) {
                M.animate(
                    hijos,
                    { opacity: [0, 1], x: [-10, 0] },
                    { duration: 0.38, delay: M.stagger(0.055, { start: 0.12 }), ease: [0.22, 1, 0.36, 1] }
                );
            }
        } else {
            M.animate(
                card,
                { opacity: [1, 0], y: [0, 22], scale: [1, 0.94] },
                { duration: 0.25, ease: "easeIn" }
            ).finished.then(() => {
                card.classList.remove("visible");
            });
        }
    }

    function inicializarGlobo() {
        const contenedor = document.getElementById("we-globe-canvas");
        if (!contenedor || typeof Globe === "undefined") return;

        globeInstance = Globe()(contenedor)
            .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg")
            .bumpImageUrl("https://unpkg.com/three-globe/example/img/earth-topology.png")
            .backgroundImageUrl("https://unpkg.com/three-globe/example/img/night-sky.png")
            .atmosphereColor("#00d4ff")
            .atmosphereAltitude(0.24)
            .pointsData(marcadores)
            .pointLat("lat")
            .pointLng("lng")
            .pointColor(() => "#00f0ff")
            .pointAltitude(0.07)
            .pointRadius(0.6)
            .ringsData(marcadores)
            .ringLat("lat")
            .ringLng("lng")
            .ringColor(() => (t) => `rgba(0, 240, 255, ${1 - t})`)
            .ringMaxRadius(6)
            .ringPropagationSpeed(2.6)
            .ringRepeatPeriod(850)
            .arcsData(arcos)
            .arcStartLat("startLat")
            .arcStartLng("startLng")
            .arcEndLat("endLat")
            .arcEndLng("endLng")
            .arcColor(() => ["#0077ff", "#00f0ff", "#ff0055"])
            .arcDashLength(0.45)
            .arcDashGap(0.2)
            .arcDashAnimateTime(1700)
            .onPointClick((punto) => {
                if (punto && punto.payload) {
                    mostrarTarjetaDestino(punto.payload);
                }
            });

        globeInstance.controls().autoRotate = true;
        globeInstance.controls().autoRotateSpeed = 0.55;
        globeInstance.pointOfView({ lat: 22.0, lng: -45.0, altitude: 2.2 }, 1000);

        window.addEventListener("resize", ajustarTamanoGlobo);
        if (typeof ResizeObserver !== "undefined") {
            new ResizeObserver(() => ajustarTamanoGlobo()).observe(contenedor);
        }
        setTimeout(ajustarTamanoGlobo, 250);
    }

    function mostrarTarjetaDestino(destino) {
        const imgEl = document.getElementById("we-card-img");
        const coordsEl = document.getElementById("we-card-coords");
        const titleEl = document.getElementById("we-card-title");
        const countryEl = document.getElementById("we-card-country");
        const descEl = document.getElementById("we-card-desc");
        const mapsBtn = document.getElementById("we-btn-maps");
        const streetBtn = document.getElementById("we-btn-street");

        if (imgEl) {
            imgEl.src = destino.imagen_url || "https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg";
        }
        if (coordsEl) {
            coordsEl.textContent = `${Number(destino.lat).toFixed(4)}°, ${Number(destino.lng).toFixed(4)}°`;
        }
        if (titleEl) titleEl.textContent = destino.lugar || "Destino";
        if (countryEl) countryEl.textContent = destino.pais || "Coordenadas Globales";
        if (descEl) descEl.textContent = destino.motivo || destino.resumen || "";
        if (mapsBtn) mapsBtn.href = destino.google_maps_url || "#";
        if (streetBtn) streetBtn.href = destino.street_view_url || destino.google_maps_url || "#";

        animarTarjetaSpring(true);
    }

    window.proyectarDestinoEnGlobo = function (rawPayload) {
        const destino = rawPayload && rawPayload.destino ? rawPayload.destino : rawPayload;
        if (!destino || typeof destino.lat !== "number") return;

        setTimeout(() => {
            ajustarTamanoGlobo();
            animarLockOnHUD();
            actualizarTelemetria(destino.lat, destino.lng, `OBJETIVO FIJADO: ${(destino.lugar || "").toUpperCase()}`);

            marcadores.length = 0;
            marcadores.push({
                lat: destino.lat,
                lng: destino.lng,
                payload: destino,
            });

            arcos.length = 0;
            arcos.push({
                startLat: ORIGEN_BASE.lat,
                startLng: ORIGEN_BASE.lng,
                endLat: destino.lat,
                endLng: destino.lng,
            });

            if (globeInstance) {
                globeInstance.controls().autoRotate = false;
                globeInstance.pointsData([...marcadores]);
                globeInstance.ringsData([...marcadores]);
                globeInstance.arcsData([...arcos]);
                globeInstance.pointOfView(
                    { lat: destino.lat, lng: destino.lng, altitude: 1.32 },
                    1800
                );
            }

            mostrarTarjetaDestino(destino);
        }, 120);
    };

    async function buscarLugarDirecto(lugar) {
        const btn = document.getElementById("we-search-btn");
        const input = document.getElementById("we-search-input");
        if (!lugar || !lugar.trim()) return;

        if (input) input.value = lugar.trim();
        if (btn) btn.textContent = "TRIANGULANDO...";
        try {
            const resp = await fetch("/api/world-explorer/buscar", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ lugar: lugar.trim() }),
            });
            const data = await resp.json();
            if (data.ok && data.payload) {
                window.proyectarDestinoEnGlobo(data.payload);
            }
        } catch (err) {
            console.error("[WorldExplorer] Error buscando lugar:", err);
        } finally {
            if (btn) btn.textContent = "EXPLORAR";
        }
    }

    function animarPaginaModuloWorld() {
        const M = window.Motion;
        if (!M || prefersReducedMotion()) return;

        const hero = document.querySelector(".iw-hero");
        if (hero) {
            M.animate(
                hero,
                { opacity: [0, 1], y: [20, 0], filter: ["blur(8px)", "blur(0px)"] },
                { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
            );
        }

        const sweep = document.querySelector(".iw-radar-sweep");
        if (sweep) {
            M.animate(sweep, { rotate: [0, 360] }, { duration: 3.4, repeat: Infinity, ease: "linear" });
        }

        const ring = document.querySelector(".iw-radar-ring");
        if (ring) {
            M.animate(
                ring,
                { scale: [0.92, 1.08, 0.92], opacity: [0.45, 0.95, 0.45] },
                { duration: 2.6, repeat: Infinity, ease: "easeInOut" }
            );
        }

        const cards = document.querySelectorAll(".iw-grid .module-card");
        if (cards.length) {
            M.animate(
                cards,
                { opacity: [0, 1], y: [24, 0], scale: [0.96, 1] },
                { duration: 0.5, delay: M.stagger(0.08, { start: 0.15 }), ease: [0.22, 1, 0.36, 1] }
            );
        }

        const chips = document.querySelectorAll(".iw-cmd-chip");
        if (chips.length) {
            M.animate(
                chips,
                { opacity: [0, 1], x: [-12, 0] },
                { duration: 0.4, delay: M.stagger(0.06, { start: 0.3 }), ease: [0.22, 1, 0.36, 1] }
            );
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        inicializarGlobo();
        animarPaginaModuloWorld();

        // Si se abre el dashboard con /?vista=world, activar automáticamente el globo
        const params = new URLSearchParams(window.location.search);
        if (params.get("vista") === "world" && typeof window.switchView === "function") {
            setTimeout(() => window.switchView("world"), 180);
        }

        const btnBuscar = document.getElementById("we-search-btn");
        const inputBuscar = document.getElementById("we-search-input");
        const btnCerrar = document.getElementById("we-card-close");

        if (btnBuscar) {
            btnBuscar.addEventListener("click", () => {
                if (inputBuscar) buscarLugarDirecto(inputBuscar.value);
            });
        }
        if (inputBuscar) {
            inputBuscar.addEventListener("keydown", (e) => {
                if (e.key === "Enter") buscarLugarDirecto(inputBuscar.value);
            });
        }
        if (btnCerrar) {
            btnCerrar.addEventListener("click", () => {
                animarTarjetaSpring(false);
                if (globeInstance) globeInstance.controls().autoRotate = true;
                actualizarTelemetria(ORIGEN_BASE.lat, ORIGEN_BASE.lng, "ÓRBITA LIBRE");
            });
        }

        // Píldoras de destinos rápidos
        document.querySelectorAll(".we-pill").forEach((pill) => {
            pill.addEventListener("click", () => {
                const destino = pill.getAttribute("data-lugar") || pill.textContent;
                buscarLugarDirecto(destino);
            });
        });

        // Chips de comandos en /modulos/world (copian al portapapeles con feedback visual)
        document.querySelectorAll(".iw-cmd-chip").forEach((chip) => {
            chip.addEventListener("click", () => {
                const texto = chip.getAttribute("data-cmd") || chip.textContent;
                if (navigator.clipboard) navigator.clipboard.writeText(texto).catch(() => {});
                const original = chip.innerHTML;
                chip.innerHTML = `<i class="fa-solid fa-check"></i> COPIADO: ${texto}`;
                setTimeout(() => {
                    chip.innerHTML = original;
                }, 1600);
            });
        });
    });
})();