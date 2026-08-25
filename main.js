/* ============================================================
   Nature Amid Concrete — main.js
   Stack: vanilla JS + MapLibre GL JS + (Opsional) Turf.js
   ============================================================ */

/* --- Fungsi Darurat (Jika Turf.js Error/Hilang) --- */
function circlePolygon(center, radiusMeters, steps = 64) {
  const [lng, lat] = center;
  const earthRadius = 6371000;
  const coords = [];
  const latRad = (lat * Math.PI) / 180;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    const dx = radiusMeters * Math.cos(angle);
    const dy = radiusMeters * Math.sin(angle);
    const dLat = dy / earthRadius;
    const dLng = dx / (earthRadius * Math.cos(latRad));
    const pointLat = lat + (dLat * 180) / Math.PI;
    const pointLng = lng + (dLng * 180) / Math.PI;
    coords.push([pointLng, pointLat]);
  }
  return { type: "Feature", properties: { radiusMeters }, geometry: { type: "Polygon", coordinates: [coords] } };
}

function roughCenter(polygonCoords) {
  const pts = polygonCoords[0];
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

function distanceMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]), dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

/* --- Teks Narasi ESG --- */
const ringContent = {
  "ring-500": {
    label: "Radius 0–500 m: Zona Tekanan Ekstrem",
    note: "Ketiadaan zona penyangga alami. Mangrove bergesekan langsung dengan area terbangun padat. Risiko utama: degradasi hidrologi dan akumulasi sampah plastik."
  },
  "ring-1000": {
    label: "Radius 500 m–1 km: Zona Transisi Infrastruktur",
    note: "Menunjukkan intrusi infrastruktur kota masif. Area ini memperlihatkan bagaimana kota 'mengepung' ekosistem."
  },
  "ring-2000": {
    label: "Radius 1–2 km: Zona Perlindungan Aset Ekonomi",
    note: "Keberadaan permukiman dan aset komersial dalam radius ini diuntungkan langsung oleh kehadiran mangrove yang meredam banjir rob."
  }
};

/* --- Inisialisasi Peta --- */
const map = new maplibregl.Map({
  container: "map",
  style: {
    "version": 8,
    "sources": {
      "carto-light": {
        "type": "raster",
        "tiles": ["https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png", "https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png"],
        "tileSize": 256
      }
    },
    "layers": [{ "id": "carto-light-layer", "type": "raster", "source": "carto-light" }]
  },
  center: [106.755, -6.105],
  zoom: 13,
  attributionControl: true
});
map.addControl(new maplibregl.NavigationControl(), "top-right");

let boundaryCenter = null;

map.on("load", async () => {
  // 1. TAMPILKAN BATAS MANGROVE DULUAN (Agar anti-hilang)
  const res = await fetch("data/boundary.geojson");
  const boundary = await res.json();
  const boundaryFeature = boundary.features[0];
  const center = roughCenter(boundaryFeature.geometry.coordinates);
  boundaryCenter = center;

  map.addSource("boundary", { type: "geojson", data: boundary });
  map.addLayer({ id: "boundary-fill", type: "fill", source: "boundary", paint: { "fill-color": "#1F6B4E", "fill-opacity": 0.35 } });
  map.addLayer({ id: "boundary-line", type: "line", source: "boundary", paint: { "line-color": "#1F6B4E", "line-width": 2 } });

  // 2. SISTEM TAHAN BANTING: Coba pakai Turf.js. Jika gagal, pakai Lingkaran.
  let useTurf = typeof turf !== "undefined";
  let buffer2000, buffer1000, buffer500;

  if (useTurf) {
    try {
      buffer2000 = turf.buffer(boundaryFeature, 2, { units: 'kilometers' });
      buffer1000 = turf.buffer(boundaryFeature, 1, { units: 'kilometers' });
      buffer500  = turf.buffer(boundaryFeature, 0.5, { units: 'kilometers' });
      if (!buffer2000) throw new Error("Turf gagal");
    } catch (err) {
      console.warn("Turf bermasalah, kembali ke radius lingkaran.", err);
      useTurf = false;
    }
  }

  if (!useTurf) {
    buffer2000 = circlePolygon(center, 2000);
    buffer1000 = circlePolygon(center, 1000);
    buffer500  = circlePolygon(center, 500);
  }

  // 3. TAMPILKAN CINCIN KE PETA
  const rings = [
    { feature: buffer2000, color: "#4C7A73", id: "ring-2000" },
    { feature: buffer1000, color: "#C98A3B", id: "ring-1000" },
    { feature: buffer500,  color: "#C1573B", id: "ring-500" }
  ];
  rings.forEach((ring) => {
    map.addSource(ring.id, { type: "geojson", data: ring.feature });
    map.addLayer({ id: `${ring.id}-fill`, type: "fill", source: ring.id, paint: { "fill-color": ring.color, "fill-opacity": 0.06 } });
    map.addLayer({ id: `${ring.id}-line`, type: "line", source: ring.id, paint: { "line-color": ring.color, "line-width": 1.5, "line-dasharray": [2, 2] } });
  });

  // 4. MESIN ANALISA URBAN
  const urbanStats = { "ring-500": { ha: 0, count: 0 }, "ring-1000": { ha: 0, count: 0 }, "ring-2000": { ha: 0, count: 0 } };

  try {
    const resUrban = await fetch("data/urban.geojson");
    const urbanData = await resUrban.json();

    urbanData.features.forEach(feat => {
      if (feat.geometry.type.includes('Polygon')) {
        let areaHa = 0;
        let ringId = null;

        if (useTurf) {
          areaHa = turf.area(feat) / 10000;
          const centroid = turf.centroid(feat);
          if (turf.booleanPointInPolygon(centroid, buffer500)) ringId = "ring-500";
          else if (turf.booleanPointInPolygon(centroid, buffer1000)) ringId = "ring-1000";
          else if (turf.booleanPointInPolygon(centroid, buffer2000)) ringId = "ring-2000";
        } else {
          // Kalkulasi darurat jika Turf tidak ada
          const rC = roughCenter(feat.geometry.coordinates);
          const d = distanceMeters(boundaryCenter, rC);
          areaHa = 0.5; // Estimasi kasar
          if (d <= 500) ringId = "ring-500";
          else if (d <= 1000) ringId = "ring-1000";
          else if (d <= 2000) ringId = "ring-2000";
        }

        feat.properties.ringId = ringId || "none";
        if (ringId) { urbanStats[ringId].ha += areaHa; urbanStats[ringId].count++; }
      } else {
        feat.properties.ringId = "none";
      }
    });

    map.addSource("urban-area", { type: "geojson", data: urbanData });
    map.addLayer({
      id: "urban-fill", type: "fill", source: "urban-area",
      paint: { "fill-color": "#C1573B", "fill-opacity": 0.15, "fill-outline-color": "#be185d" },
      filter: ["==", ["get", "ringId"], "sembunyi"]
    });
  } catch (e) {
    console.log("File urban.geojson gagal dimuat.");
  }

  // --- INTERAKSI MOUSE & PANEL FIX ---
  const ringIds = ["ring-500", "ring-1000", "ring-2000"];
  const infoPanelEl = document.getElementById("ringInfoPanel");
  const defaultInfoHTML = `<div class="ring-info-panel__placeholder">Arahkan kursor ke area cincin (radius) di peta untuk membaca analisis spasial.</div>`;

  function setRingOpacity(activeId) {
    ringIds.forEach((id) => {
      map.setPaintProperty(`${id}-fill`, "fill-opacity", id === activeId ? 0.22 : 0.04);
      map.setPaintProperty(`${id}-line`, "line-width", id === activeId ? 2.5 : 1);
    });
  }
  function resetRings() {
    ringIds.forEach((id) => {
      map.setPaintProperty(`${id}-fill`, "fill-opacity", 0.06);
      map.setPaintProperty(`${id}-line`, "line-width", 1.5);
    });
    if (infoPanelEl) infoPanelEl.innerHTML = defaultInfoHTML;
  }

  map.on("mousemove", (e) => {
    let activeId = null;

    if (useTurf) {
      const cursorPt = turf.point([e.lngLat.lng, e.lngLat.lat]);
      if (turf.booleanPointInPolygon(cursorPt, buffer500)) activeId = "ring-500";
      else if (turf.booleanPointInPolygon(cursorPt, buffer1000)) activeId = "ring-1000";
      else if (turf.booleanPointInPolygon(cursorPt, buffer2000)) activeId = "ring-2000";
    } else {
      const d = distanceMeters(boundaryCenter, [e.lngLat.lng, e.lngLat.lat]);
      if (d <= 500) activeId = "ring-500";
      else if (d <= 1000) activeId = "ring-1000";
      else if (d <= 2000) activeId = "ring-2000";
    }

    if (!activeId) {
      resetRings();
      if (map.getLayer("urban-fill")) map.setFilter("urban-fill", ["==", ["get", "ringId"], "sembunyi"]);
      return;
    }

    setRingOpacity(activeId);
    const content = ringContent[activeId];
    
    if (map.getLayer("urban-fill")) {
      const stats = urbanStats[activeId];
      map.setFilter("urban-fill", ["==", ["get", "ringId"], activeId]);
      
      const urbanText = `
        <div style="margin-top:12px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.15);">
          <span style="color:#be185d; font-weight:600; font-size:0.7rem; letter-spacing:1px; text-transform:uppercase;">Analisis Spasial Otomatis:</span><br/>
          Terdapat <strong>${stats.count} blok area urban</strong> dengan total luas <strong>${stats.ha.toFixed(2)} Ha</strong> di zona ini.
        </div>`;
      infoPanelEl.innerHTML = `<h4>${content.label}</h4><p>${content.note}</p>${urbanText}`;
    } else {
      infoPanelEl.innerHTML = `<h4>${content.label}</h4><p>${content.note}</p>`;
    }
  });

  map.getContainer().addEventListener("mouseleave", resetRings);
});

/* --- FUNGSI SCROLL & TOGGLE PANEL --- */
const infoToggle = document.getElementById("infoToggle");
const infoPanel = document.getElementById("infoPanel");
const infoOverlay = document.getElementById("infoOverlay");
const infoPanelClose = document.getElementById("infoPanelClose");

function openInfoPanel() {
  infoPanel.classList.add("is-open");
  infoOverlay.classList.add("is-open");
}
function closeInfoPanel() {
  infoPanel.classList.remove("is-open");
  infoOverlay.classList.remove("is-open");
}
infoToggle?.addEventListener("click", openInfoPanel);
infoPanelClose?.addEventListener("click", closeInfoPanel);
infoOverlay?.addEventListener("click", closeInfoPanel);

const tideFill = document.getElementById("tideFill");
window.addEventListener("scroll", () => {
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  if (tideFill) tideFill.style.height = `${docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0}%`;
}, { passive: true });