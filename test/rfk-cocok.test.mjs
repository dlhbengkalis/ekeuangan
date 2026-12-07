// Uji RFKCORE.cocokBku: node test/rfk-cocok.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const RC = createRequire(import.meta.url)('../web/rfk-core.js');
const master = { items: [
  { lv: 'S', key: 'S1', nama: 'Sub A' },
  { lv: 'R', key: 'A', sub: 'S1', nama: 'ATK', pagu: 1000, vol: 10 },
  { lv: 'R', key: 'B', sub: 'S1', nama: 'Makan', pagu: 1000, vol: 10 },
] };
const base = { master, bkuBulan: [10, 11], real: [], bkuTak: [] };
// cocok: nilai RFK = BKU di bulan 10 dan 11
let r = { ...base, realManual: [['A', 10, 1, 100], ['B', 11, 2, 50]], bkuAmt: [['A', 10, 100], ['B', 11, 50]],
  real: [['A', 10, 1, 100], ['B', 11, 2, 50]] };
let c = RC.cocokBku(r);
assert.equal(c.ada, true); assert.equal(c.upto, 11); assert.equal(c.cocok, true); assert.equal(c.rinci.length, 0);
assert.deepEqual(c.tanpaBku, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
// belum cocok: selisih 25 di bulan 11 pada rekening B, dan belanja BKU tak terpetakan 40
r = { ...r, bkuAmt: [['A', 10, 100], ['B', 11, 25]], bkuTak: [[11, 40]] };
c = RC.cocokBku(r);
assert.equal(c.cocok, false);
assert.equal(c.bulan[1].selisih, 50 - (25 + 40));
assert.equal(c.rinci.length, 1); assert.equal(c.rinci[0].key, 'B'); assert.equal(c.rinci[0].selisih, 25);
assert.equal(c.tak, 40);
// fisik: keuangan ada tetapi fisik 0
r = { ...base, realManual: [['A', 10, 0, 100]], bkuAmt: [['A', 10, 100]], real: [['A', 10, 0, 100]] };
c = RC.cocokBku(r); assert.equal(c.fisik.keuanganTanpaFisik, 1);
// tanpa BKU
assert.equal(RC.cocokBku({ master, realManual: [], bkuAmt: [], bkuBulan: [] }).ada, false);
console.log('rfk-cocok: semua cek lulus');
