(function () {
    let globeInstance = null;
    const marcadores = [];
    const arcos = [];
    let origenBase = { lat: 0.0, lng: 0.0, listo: false };

    function prefersReducedMotion() {
        return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    }

    function detectarOrigenNavegador() {
        if (!("geolocation" in navigator)) return;
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                origenBase = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    listo: true,
                };
                actualizarTelemetria(origenBase.lat, origenBase.lng, "GPS LOCAL SINCRONIZADO");
            },
            () => {
                // Si se niega permiso en el navegador, usará destino.origen (IP backend)
            },
            { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
        );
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
            if (origenBase.listo) {
                const km = calcularDistanciaKm(origenBase.lat, origenBase.lng, lat, lng);
                telDist.textContent = `${km.toLocaleString("es-MX")} KM`;
            } else {
                telDist.textContent = "-- KM";
            }
        }
        if (telStatus) telStatus.textContent = estado;
    }

    function animarLockOnHUD() {
        const M = window.Motion;
        const reticle = document.getElementById("we-lock-reticle");
        if (!M || !reticle || prefersReducedMotion()) return;

        try {
            M.animate(
                reticle,
                {
                    opacity: [0, 1, 0.9, 0],
                    scale: [1.75, 0.92, 1.05, 0.8],
                    rotate: [0, 135],
                },
                { duration: 1.15, ease: [0.22, 1, 0.36, 1] }
            );
        } catch (_) {}
    }

    function animarTarjetaSpring(abrir = true) {
        const M = window.Motion;
        const card = document.getElementById("we-preview-card");
        if (!card) return;

        if (abrir) {
            card.classList.add("visible");
            card.style.opacity = "1";
            card.style.transform = "translateY(0) scale(1)";

            if (M && !prefersReducedMotion()) {
                try {
                    M.animate(
                        card,
                        { opacity: [0, 1], y: [28, 0], scale: [0.94, 1] },
                        { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                    );
                } catch (_) {}
            }
        } else {
            card.classList.remove("visible");
            card.style.opacity = "0";
        }
    }

    function actualizarPanelClima(clima) {
        const panel = document.getElementById("we-weather-panel");
        if (!panel) return;

        if (!clima || !clima.disponible) {
            panel.classList.remove("visible");
            panel.style.opacity = "0";
            return;
        }

        const setTxt = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };

        setTxt("we-wp-time", `${clima.hora_local} ${clima.zona_horaria}`);
        setTxt("we-wp-temp", `${Math.round(clima.temperatura)}°C`);
        setTxt("we-wp-cond", clima.condicion);
        setTxt("we-wp-feels", `${Math.round(clima.sensacion)}°C`);
        setTxt("we-wp-hum", `${clima.humedad}%`);
        setTxt("we-wp-wind", `${clima.viento_kmh} km/h`);
        setTxt("we-wp-elev", clima.elevacion_m !== null ? `${Math.round(clima.elevacion_m)} m` : "--");
        setTxt("we-wp-aqi", clima.aqi !== null ? `${clima.aqi} (${clima.aqi_estado})` : "N/D");
        setTxt("we-wp-uv", clima.uv_index !== null ? clima.uv_index : "N/D");
        setTxt("we-wp-sunrise", clima.amanecer);
        setTxt("we-wp-sunset", clima.atardecer);

        const iconEl = document.getElementById("we-wp-icon-el");
        if (iconEl) iconEl.className = `fa-solid ${clima.icono || "fa-cloud"}`;

        const forecastBox = document.getElementById("we-wp-forecast");
        if (forecastBox) {
            forecastBox.innerHTML = (clima.pronostico || [])
                .map(
                    (d) => `
                    <div class="we-wp-day">
                        <div>${d.fecha}</div>
                        <i class="fa-solid ${d.icono}"></i>
                        <div><strong>${d.max}°</strong> / ${d.min}°</div>
                        <div>💧 ${d.lluvia_prob}%</div>
                    </div>`
                )
                .join("");
        }

        panel.classList.add("visible");
        panel.style.opacity = "1";
        panel.style.transform = "translateX(0)";

        const M = window.Motion;
        if (M && !prefersReducedMotion()) {
            try {
                M.animate(
                    panel,
                    { opacity: [0, 1], x: [-24, 0] },
                    { duration: 0.45, ease: [0.22, 1, 0.36, 1] }
                );
            } catch (_) {}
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
            })
            .onGlobeClick(({ lat, lng }) => {
                if (typeof lat === "number" && typeof lng === "number") {
                    buscarLugarDirecto(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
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
        const imgWrap = document.querySelector(".we-card-image-wrap");
        const imgEl = document.getElementById("we-card-img");
        const coordsEl = document.getElementById("we-card-coords");
        const titleEl = document.getElementById("we-card-title");
        const countryEl = document.getElementById("we-card-country");
        const descEl = document.getElementById("we-card-desc");
        const mapsBtn = document.getElementById("we-btn-maps");
        const streetBtn = document.getElementById("we-btn-street");

        if (imgEl && imgWrap) {
            if (destino.imagen_url) {
                imgEl.style.display = "block";
                imgEl.src = destino.imagen_url;
                imgWrap.style.background = "#081c30";
            } else {
                imgEl.style.display = "none";
                imgWrap.style.background =
                    "radial-gradient(circle at center, rgba(0,240,255,0.22) 0%, #041324 75%)";
            }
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
        actualizarPanelClima(destino.clima_zona);
    }

    window.proyectarDestinoEnGlobo = function (rawPayload) {
        const destino = rawPayload && rawPayload.destino ? rawPayload.destino : rawPayload;
        if (!destino || typeof destino.lat !== "number") return;

        if (!origenBase.listo && destino.origen && destino.origen.fuente !== "fallback") {
            origenBase = {
                lat: Number(destino.origen.lat),
                lng: Number(destino.origen.lng),
                listo: true,
            };
        }

        setTimeout(() => {
            ajustarTamanoGlobo();
            animarLockOnHUD();
            actualizarTelemetria(
                destino.lat,
                destino.lng,
                `OBJETIVO FIJADO: ${(destino.lugar || "").toUpperCase()}`
            );

            marcadores.length = 0;
            marcadores.push({
                lat: destino.lat,
                lng: destino.lng,
                payload: destino,
            });

            arcos.length = 0;
            if (origenBase.listo) {
                arcos.push({
                    startLat: origenBase.lat,
                    startLng: origenBase.lng,
                    endLat: destino.lat,
                    endLng: destino.lng,
                });
            }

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
            } else {
                const telStatus = document.getElementById("we-tel-status");
                if (telStatus) telStatus.textContent = "SIN COINCIDENCIA EN MAPA";
            }
        } catch (err) {
            console.error("[WorldExplorer] Error buscando lugar:", err);
            const telStatus = document.getElementById("we-tel-status");
            if (telStatus) telStatus.textContent = "ERROR DE ENLACE SATELITAL";
        } finally {
            if (btn) btn.textContent = "EXPLORAR";
        }
    }

    function animarPaginaModuloWorld() {
        const M = window.Motion;
        if (!M || prefersReducedMotion()) return;

        try {
            const hero = document.querySelector(".iw-hero");
            if (hero) {
                M.animate(
                    hero,
                    { opacity: [0, 1], y: [20, 0] },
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
        } catch (_) {}
    }

    document.addEventListener("DOMContentLoaded", () => {
        detectarOrigenNavegador();
        inicializarGlobo();
        animarPaginaModuloWorld();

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
                const weatherPanel = document.getElementById("we-weather-panel");
                if (weatherPanel) {
                    weatherPanel.classList.remove("visible");
                    weatherPanel.style.opacity = "0";
                }
                if (globeInstance) globeInstance.controls().autoRotate = true;
                actualizarTelemetria(origenBase.lat, origenBase.lng, "ÓRBITA LIBRE");
            });
        }

        document.querySelectorAll(".we-pill").forEach((pill) => {
            pill.addEventListener("click", () => {
                const destino = pill.getAttribute("data-lugar") || pill.textContent;
                buscarLugarDirecto(destino);
            });
        });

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