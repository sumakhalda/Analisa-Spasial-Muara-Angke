# Nature Amid Concrete — Site Note: Muara Angke

One-page storytelling WebGIS: kawasan konservasi mangrove yang terjepit
pembangunan urban Jakarta, dibaca lewat data lokasi + estimasi karbon.

## Menjalankan langsung (tanpa Node)

Situs ini murni HTML/CSS/JS dan memuat MapLibre GL JS via CDN — tidak
butuh build step untuk dicoba. Karena `fetch()` dipakai untuk membaca
`data/boundary.geojson`, buka lewat local server, bukan `file://`:

```bash
cd mangrove-story
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

(VS Code "Live Server" extension juga bisa.)

## ⚠️ Yang WAJIB diganti sebelum ini jadi deliverable final

1. **`data/boundary.geojson`** — koordinat di dalamnya adalah **perkiraan
   kasar**, bukan hasil digitasi resmi. Ganti dengan:
   - trace manual di [geojson.io](https://geojson.io) dari citra satelit, atau
   - ekspor boundary resmi dari OpenStreetMap (tag `boundary=protected_area`), atau
   - unduh dari project GEOMAPID Anda kalau sudah didigitasi di sana.

2. **Basemap** — saat ini pakai style demo publik MapLibire
   (`https://demotiles.maplibre.org/style.json`) sebagai placeholder.
   Ganti `style:` di `main.js` dengan URL style/tile GEOMAPID Anda begitu
   project di-publish di sana.

3. **Kartu statistik di section "Apa Kata Data"** — angkanya masih
   kosong (`—`). Isi manual di `index.html` setelah Anda menjalankan:
   - **Radius/Buffer** di GEOMAPID untuk cincin 500 m / 1 km / 2 km
     (buffer di web ini digambar ulang secara matematis di `main.js`
     hanya untuk visualisasi awal — angka analitiknya tetap harus dari GEOMAPID)
   - **SINI** untuk komposisi POI di tiap cincin
   - **Heatmap / Grid Count Point** untuk kepadatan bangunan

4. **Angka karbon** (`≈ 800–1.200 tCO₂e/ha`) — ini rentang indikatif dari
   literatur umum, **cek ulang ke sumber primer** (mis. Murdiyarso dkk.,
   2015, atau data BRGM/KLHK untuk lokasi spesifik) sebelum dipublikasikan
   sebagai bagian dari portofolio.

## Upgrade ke workflow NodeJS + Vite + MapLibre (sesuai materi bootcamp)

Struktur saat ini sengaja CDN-based supaya bisa langsung dicoba tanpa
`npm install` (lingkungan saya tidak bisa akses internet untuk instalasi
paket). Untuk pindah ke workflow penuh dari MAPID Academy:

```bash
npm create vite@latest mangrove-story-vite -- --template vanilla
cd mangrove-story-vite
npm install maplibre-gl
```

Lalu:
- Pindahkan isi `main.js` ke `src/main.js`, ganti baris `import maplibregl from "maplibre-gl";`
  di paling atas, dan hapus tag `<script src="https://unpkg.com/...">` dari `index.html`
  (Vite akan bundle-kan otomatis).
- Pindahkan `data/boundary.geojson` ke folder `public/data/` supaya tetap
  bisa di-`fetch()` di runtime.
- `npm run dev` untuk preview, `npm run build` untuk output produksi.

## Struktur file

```
mangrove-story/
├── index.html        # struktur & narasi 4 section
├── style.css          # token desain (palet mangrove/estuari) + tide-gauge
├── main.js             # peta MapLibre, buffer ring generator, scroll indicator
├── data/
│   └── boundary.geojson   # PLACEHOLDER — ganti sebelum publish
└── README.md
```
