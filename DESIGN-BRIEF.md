# DESIGN BRIEF — LUMEN HARBOR (best-pinball-game-20261208-1600)

Bounty resmi make.fun, $179.25 total (rank 1 $36.13, rank 2 $20.48, rank 3 $14.34).
Fee $1.00 (batas maksimal, submit diizinkan). Buka 8 Des 23:00 WIB, tutup 11 Des 23:00 WIB.
Blind rounds 4x; cutoff ronde 1 = 9 Des 17:00 WIB — target submit sebelum itu.

## Game: LUMEN HARBOR — pinball neon pelabuhan
Meja pinball 2D canvas murni (tanpa library, tanpa aset luar, tanpa network).
Tema orisinal: mercusuar neon di pelabuhan malam. Semua art digambar kode.

## Meja (logika 860 x 1240)
- Score strip di atas (skor, hi-score, bola, multiplier, banner mode).
- Plunger lane kanan (Space tahan-lepas, skill shot).
- 3 pop bumper, 3 standup target, 3 rollover lane L-U-M di atas,
  2 ramp (kiri/kanan, jalur bezier), 1 saucer HARBOR LOCK tengah,
  2 slingshot, 2 flipper, drain tengah + 2 outlane.
- Fisika sendiri: gravitasi, tabrakan segmen/lingkaran, flipper berputar
  (impuls dari kecepatan sudut), nudge (A/D) + TILT.

## Rules (kedalaman, kriteria juri 2)
- Bumper 100, sling 50, target 250, lane 500, ramp 1000, saucer 2500.
- L-U-M lengkap -> multiplier +1 (maks x5).
- 3 target lengkap -> STORM MODE 20 dtk (skor x2, meja berkedip).
- Ramp menembak huruf H-A-R-B-O-R; lengkap -> MULTIBALL (2 bola ekstra).
- Skill shot: plunger penuh -> 5000, sedang -> 2500.
- Extra ball di 30.000 (sekali). 3 bola per game, bonus tally saat drain.

## Feel (kriteria juri 3)
- Fixed timestep 1/60 + 2 substep; flipper snap 12 ms; bola berat
  (gravitasi 1400 px/s^2, restitusi dinding 0.35).
- Suara WebAudio sintetis (flipper, bumper, target, ramp, drain, multiball),
  musik arpeggio ringan, M mute.

## Tampilan (kriteria juri 4)
- Playfield navy dalam, lampu neon cyan/magenta/oranye, mercusuar + kapal
  siluet di backglass, bola baja dengan highlight, lampu menyala glow.
- Screenshots: ?shot=start|play|end&seed=N, deterministik (2x byte-identik).

## Struktur (kriteria juri 5)
- Satu file satu tugas: config, random, audio, geometry, physics, rules,
  render, input, shots, main. Nama file/fungsi sesuai tugasnya.
- main.ts (root) menyalin game/ + screenshots/ ke /output dan menulis
  dossier.json via vendor/makefun-game.ts (salinan kit, sha identik).
- Test: tests/logic.mjs (Node, fisika + rules) dan tests/browser.mjs
  (headless Chromium via CDP: mainkan game, cek 0 error, render 3 shot).

## Benchmark
- Cervus: TIDAK ADA repo pinball (cek halaman repo 8 Des 23:30 WIB, 30 repo
  terbaru; terakhir golden-boot-cup-9x2m = soccer, 6 Des).
- Patokan internal: soccer (26 pass/0 fail/3 skip), point-and-click (26 pass),
  racing (26 pass) — pola yang sama: canvas 2D, art kode, shot deterministik.
- Blind: tidak ada leaderboard live; target = meja lengkap + rules dalam +
  feel + screenshot yang membaca jelas di contact sheet juri.

## Status
- [x] Kit diunduh (level 166), RULES dibaca, requirements dibaca.
- [x] Cek Cervus: tidak ada.
- [x] Game ditulis + logic test lolos (42/42).
- [x] Browser test + 3 screenshot (32/32, deterministik, JPEG <=256 KiB).
- [x] main.ts 2x byte-identik, dossier 378.428 byte < 1,5 MiB.
- [x] Kit check worktree: 4 pass / 1 fail (transcripts_present — belum ada bundle) / 16 skip / 5 at submission.
- [x] Bundle --dry-run: 2 sesi ditemukan (parent 13 turns + builder 72 turns/285 baris).
- [ ] Repo publik via browser default + commit + push (parent).
- [ ] Bundle fresh + usage rows + kit check --transcripts (parent).
- [ ] Fee $1 bayar + submit sebelum cutoff ronde 1: 9 Des 17:00 WIB (parent).
