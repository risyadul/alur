# Alur

**Peta proses interaktif: menggambarkan sebuah alur dari awal hingga tujuannya.**

Susun sebuah proses jadi rangkaian **tahap** berurutan, isi tiap tahap dengan **poin isi**,
lalu lihat hasilnya sebagai peta bergaya mindmap/flowchart yang bisa digeser, di-zoom, dan
dibuka-tutup per tahap.

Prinsip pembedanya: **input dan hasil dipisahkan.** Data dimasukkan di tab **Susun**;
hasilnya dilihat sebagai kanvas interaktif di tab **Peta**.

Spesifikasi lengkap ada di [PRD-Alur.md](./PRD-Alur.md).
Desainnya di [Figma](https://www.figma.com/design/9zb17sKU46eFwhE4V4O5GR/Alur).

## Menjalankan

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # build produksi
npx tsc --noEmit # typecheck
npx eslint .     # lint
npm test         # tes planning, persistensi, dan mutation Convex
```

## Stack

| Bagian | Pilihan | Alasan |
|---|---|---|
| Framework | Next.js 16 (App Router) | native di Vercel; `next/font` menyajikan Fraunces & Instrument Sans tanpa layout shift |
| Bahasa | TypeScript | — |
| Styling | Tailwind CSS v4 | konfigurasi CSS-first (`@theme`) menerima token PRD apa adanya |
| Kanvas peta | dibangun sendiri | PRD §14 — pustaka graf generik akan menghapus identitas visualnya |
| Persistensi | Convex + fallback `localStorage` | Convex aktif ketika `NEXT_PUBLIC_CONVEX_URL` terisi; data lokal tetap dapat diimpor |
| Ekspor PNG | `html-to-image` | merender DOM yang sesungguhnya, jadi gambar tidak bisa menyimpang dari layar |

UI aplikasi berjalan di klien; `/` ter-prerender statis. Convex menangani persistensi
dan kolaborasi Standard Flow ketika backend dikonfigurasi.

## Struktur

```
app/          layout (font + metadata), globals.css (token & type ramp), page
components/
  AlurApp     satu-satunya batas "use client"; memegang state view/tab/modal
  peta/       kanvas baca-saja: node, penghubung SVG, kamera
  susun/      editor roadmap vertikal — semua penyuntingan ada di sini
  dashboard/  daftar alur, kartu, empty state
  ui/         primitif: Button, IconButton, Chip, Field, Sheet, ikon
hooks/        use-flows (store), use-camera (pan/zoom), use-reduced-motion
lib/          types, flow-ops (immutable), map-layout (algoritma), storage, flow-store
```

### Dua bagian yang perlu diketahui sebelum menyunting

**`lib/map-layout.ts`** — seluruh geometri peta. Tinggi node tidak ditebak: `PetaCanvas`
mengukur node nyata di DOM (`offsetHeight`, yang mengabaikan transform skala kamera), lalu
`computeMapLayout` menata baris dengan `tinggi baris = max(isi, deskripsi)` dan memusatkan
keduanya pada baseline yang sama — itulah sebabnya garis tautan selalu horizontal dan baris
tidak pernah bertumpuk. Pengukuran diulang setelah `document.fonts.ready` karena tinggi
bergantung pada metrik font.

**`hooks/use-camera.ts`** — pan/zoom via Pointer Events. Tiga hal yang mudah dirusak:
pointer **tidak** ditangkap saat `pointerdown` (menangkapnya mengalihkan `click` ke viewport
dan mematikan ketuk-untuk-melipat); pan/pinch/wheel sengaja tanpa easing, animasi hanya
untuk aksi diskret (tombol zoom & fit) — PRD §7.4; dan **pinch di Safari/iOS memakai
`GestureEvent` native, bukan selisih koordinat pointer dua-jari**. Di WebKit, koordinat
sentuh selama gestur berada di frame yang membuat jalur pointer terbalik arahnya; `GestureEvent.scale`
bertanda benar (>1 = jari merenggang = perbesar). Jangan hapus jalur `GestureEvent` — jalur
pointer dipertahankan hanya untuk Chrome/Android/Firefox yang tak mengekspos `GestureEvent`.

## Catatan implementasi

- **Token.** Warna di `app/globals.css` cocok 1:1 dengan variable di file Figma. Nama CSS
  memakai namespace `--color-*` karena Tailwind v4 mewajibkannya untuk meng-generate utility
  (`bg-paper`, `text-ink`, …); code syntax di Figma sudah disesuaikan.
- **Kamera awal ≠ pas ke layar.** `COLW = 520` (PRD §7.1) membuat alur beberapa tahap jauh
  lebih lebar dari layar ponsel; "pas ke layar" untuk 3 tahap jatuh ke skala ~0,34 dan tak
  ada yang terbaca. Karena itu peta dibuka pada tahap pertama dengan skala terbaca, dan
  tombol ⤢ tetap melakukan fit sebenarnya. Lihat `frameInitial` di `use-camera.ts`.
- **`danger-soft`** ditambahkan ke palet PRD §8 (yang hanya punya `green-soft`/`amber-soft`)
  untuk lencana konfirmasi hapus.
- **Hapus isi** ada di dalam modal "Ubah isi", bukan tombol terpisah per baris.
- **Penanda selesai (`item.done`).** Dicentang di tab Susun; peta bersifat baca-saja
  (§6.4) dan hanya menampilkan. Centang di node peta memakai warna stroke eksplisit —
  sama seperti garis penghubung — agar ikut terbawa ke ekspor PNG. Progres tampil di node
  tahap ("M/N selesai") dan sebagai bilah di kartu dashboard.
- **Ekspor selalu utuh.** PNG digambar dari pohon tersembunyi (`isExporting` di
  `PetaCanvas`), bukan dari kanvas hidup: kanvas hidup punya transform kamera, dan tahap
  yang sedang dilipat akan jadi lubang kosong. Keadaan terlipat & posisi kamera bersifat
  sementara (PRD §9) — yang dibagikan adalah petanya, jadi ekspor selalu skala 1 dengan
  semua tahap terbuka.
- **Garis peta memakai presentation attribute, bukan kelas Tailwind.** html-to-image
  meng-clone subtree SVG apa adanya dan tidak pernah meng-inline computed style anak-anaknya,
  jadi `stroke-green` dkk. akan hilang di gambar hasil ekspor. Warnanya dibaca dari CSS
  variable saat runtime — lihat `lib/map-colors.ts`. **Jangan** ganti kembali ke kelas CSS.

## Planning Flow

Pilih **Buat alur → Planning**. Pilihan awal adalah **Susun sendiri**: isi tanggal
target, lalu tambahkan **milestone** dan **tugas** dengan nama serta jadwal yang
kamu tentukan. **Persiapan pernikahan** tersedia sebagai template opsional dengan
tanggal pernikahan yang dipilih pengguna (27 Maret 2027 dan 22 Mei 2027 tersedia
sebagai pilihan cepat). Rencana berisi dibuka di **Ringkasan**, sedangkan rencana
kosong dibuka di **Susun**. Target dapat diubah melalui tombol target di header;
mengubah target saja tidak otomatis menggeser jadwal tugas. Alur Standard yang sudah
tersimpan tetap memakai Susun dan Peta seperti sebelumnya.

Planning memiliki lima tab permanen di semua ukuran layar: **Ringkasan**, **Susun**,
**Mingguan**, **Timeline** (skala Bulanan dan Mingguan), dan **Peta**. Milestone
boleh berlangsung bersamaan. Tugas disimpan sekali, lalu progres dan semua tampilan
dihitung dari data tersebut. Satu tugas dapat terkait beberapa milestone; progres
keseluruhan menghitungnya sekali. Pemeriksaan **Kriteria selesai** terpisah dari
penyelesaian tugas, hanya dapat ditandai setelah semua tugas milestone selesai dan
minimal satu kriteria tersedia, serta otomatis terbuka kembali dengan penjelasan
bila ada tugas baru, tugas dibuka ulang, atau kriteria berubah. Ketergantungan
melingkar (**Menunggu tugas lain**) dan referensi yang hilang ditolak di editor
maupun backend.

Checklist **Mingguan** mengelompokkan tugas berdasarkan **minggu tenggat**
(Senin–Minggu) yang disusun per bulan, menampilkan minggu kosong sebagai satu baris
tipis, panel **Terlambat** terbuka secara bawaan, tombol **Lompat ke minggu ini**,
dan filter (Milestone, **Penanggung jawab** termasuk “Tanpa penanggung jawab”,
Status, Prioritas) yang selalu tampil sebagai chip aktif. Tugas terlambat tetap
tercatat di minggu asal dan muncul di panel Terlambat. Tanggal disimpan sebagai
`YYYY-MM-DD` agar tidak bergeser zona waktu. **Penanggung jawab** berupa teks bebas.

### Glosarium istilah Planning

- **Milestone**: jalur kerja dengan rentang tanggal yang boleh berjalan bersamaan.
- **Tugas**: pekerjaan di dalam satu atau beberapa milestone.
- **Penanggung jawab**: orang yang bertanggung jawab atas tugas (teks bebas).
- **Prioritas**: **Utama** atau **Normal**.
- **Status tugas**: **Belum dimulai**, **Berjalan**, **Selesai** (filter juga menyediakan **Belum selesai**).
- **Status milestone**: **Belum dimulai**, **Berjalan**, **Menunggu pemeriksaan kriteria**, **Selesai**.
- **Kriteria selesai**: daftar syarat penutupan milestone yang diperiksa terpisah dari centang tugas.
- **Menunggu tugas lain**: ketergantungan tugas pada tugas lain yang belum selesai.

Template pernikahan menyediakan empat milestone dan 31 tugas yang dihitung mundur
dari tanggal pernikahan yang dipilih (atau dipadatkan mulai hari ini bila waktu
tersisa kurang dari 28 minggu; tanggal kurang dari 2 minggu ditolak). Tanggal adalah
usulan, bukan janji temu atau batas administrasi yang sudah diverifikasi. Perubahan
skenario atau tanggal template memerlukan pratinjau penuh dan tombol **Terapkan jadwal**,
mempertahankan ID, status selesai, penanggung jawab, catatan, serta ketergantungan.
Tugas tambahan buatan pengguna mempertahankan tanggalnya.

Planning mengikuti penyimpanan aplikasi yang sudah ada: Convex jika dikonfigurasi,
atau penyimpanan lokal berversi dengan snapshot cadangan dan salinan pemulihan data
rusak (`alurflow:data:backup` / `alurflow:data:recovery`). Ekspor JSON tersedia dari
menu Lainnya di header Planning. Belum ada impor file JSON atau berbagi khusus
Planning.

Jalankan `npm test` untuk tes model jadwal, progres, validasi, kompatibilitas data
lama (`schemaVersion: 1`), pemulihan penyimpanan lokal, dan mutation Convex
menggunakan backend in-memory. Pada mesin tanpa native SWC, jalankan
`npm run dev -- --webpack` dan `npm run build -- --webpack`.
