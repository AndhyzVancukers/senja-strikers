# Senja Strikers

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/AndhyzVancukers/senja-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/AndhyzVancukers/senja-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sepak bola 5 lawan 5 top-down di stadion senja: Senja (oranye) melawan Bayu
(toska) dalam pertandingan 3 menit — atau sampai satu tim mencetak 3 gol.
Dibangun untuk bounty make.fun "Make the best soccer game" — lihat halaman
bounty: https://make.fun/bounty/best-soccer-game-20261207-1600.

## Cara main

Buka `game/index.html` di browser desktop (atau sajikan folder `game/` dengan
server statis apa pun). Klik atau tekan Enter untuk kick-off.

- **WASD / panah** — gerak
- **Spasi** — tembak ke gawang (bola naik; arahkan dengan mouse)
- **X** — operan ke rekan setim
- **Klik mouse** — operan terarah ke titik klik
- **Shift** — sprint (menguras stamina; pemain lelah tidak bisa sprint)
- **R** — mulai ulang pertandingan · **P** — jeda · **M** — suara mati/hidup

Operan yang baik butuh penerima yang berlari menyongsong bola; bek lawan
menekan pembawa bola dan bisa merebutnya dengan tekel. Kiper menjaga garis
gawang dan menerjang tembakan dekat. Semua suara (tendangan, peluit, sorakan
penonton) disintesis dengan WebAudio — tanpa file audio.

## Struktur kode

Sumber game dipecah per tugas, satu file satu pekerjaan:

- `game/pitch.js` — stadion senja, tribun, penonton, dan lapangan bergaris
- `game/ball.js` — fisika bola: menggelinding, memantul, tembakan yang naik
- `game/players.js` — pemain, kit, gerak, dan stamina
- `game/ai.js` — pressing, operan, lari mendukung, dan kiper
- `game/audio.js` — semua suara, disintesis dengan WebAudio
- `game/ui.js` — scoreboard, jam, layar judul, banner gol, dan full-time
- `game/main.js` — loop pertandingan, input, penguasaan bola, dan gol

## Screenshot

`screenshots/` berisi 4 render asli dari kode game: pertandingan berjalan,
layar judul, perayaan gol, dan layar full-time.

## Hand-in

`main.ts` (Node 22) menyalin `game/` dan `screenshots/` ke `/output` dan
menulis `/output/dossier.json` dengan `vendor/makefun-game.ts` yang tidak
diubah:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Lisensi

MIT — lihat `LICENSE`.

Dibangun untuk [make.fun](https://make.fun/).
