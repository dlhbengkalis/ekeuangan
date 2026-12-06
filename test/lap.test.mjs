import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('supabase/functions/ekeuangan-api/index.ts','utf8');
const a = src.indexOf('// ===== ibku-core'), b = src.indexOf('// ===== akhir ibku-core =====');
writeFileSync('/tmp/ibku-core-test.ts','type Any = any;\n'+src.slice(a,b));
const core = await import('/tmp/ibku-core-test.ts?'+Date.now());
const L = JSON.parse(readFileSync('/tmp/ibku-okt.json','utf8')).map(l=>({...l,pencatat:l.pencatat.replace(/B[45]$/,'B3')}));
const X = JSON.parse(readFileSync('/tmp/rekap_okt.json','utf8'));
const books={}; for(const [n,v] of Object.entries(X)) books[n]={kas:v.kas[0],bank:v.bank[0],pgu:v.pgu[0],ptu:v.ptu[0]};
const base={bkuSaldoAwal:1238438215,resume:{Penerimaan:{lalu:28790194122.432434},Pengeluaran:{lalu:27551755907.432434}},panjar:{},openingBooks:{asOf:'2026-10',books}};
const doc={subkegiatan:[],meta:{}};
core.applyIbku(doc,base,L,{buku:'BP',bulan:'2026-10'});
const lp=doc.lap; const e=(n,g,w)=>console.log(Math.round(g)===Math.round(w)?'OK  ':'GAGAL',n,Math.round(g),'(Excel',w+')');
e('kas BP',lp.sisa.kasBp,4141868);e('kas BPP',lp.sisa.kasBpp,0);e('bank BP',lp.sisa.bankBp,412622);e('bank BPP',lp.sisa.bankBpp,4844000);
e('panjar BP',lp.sisa.panjarBp,2195136);e('panjar BPP',lp.sisa.panjarBpp,377714);
e('BKU BP ini M',lp.bku.iniBpM,1063548838+84423);e('BKU BP ini K',lp.bku.iniBpK,1063574758+84423);
e('BKU BPP ini M (+589918 koreksi B3)',lp.bku.iniBppM,3595441506+589918);e('BKU BPP ini K',lp.bku.iniBppK,4821882461+589918);
e('saldo akhir BKU BP',doc.bku.at(-1).saldo,1238438215-25920);
console.log('kl contoh',doc.bku[0].kl, doc.bku[1].kl);

// --- buku pembantu (02–05)
base.openingBp={kas:[555582194,551440326],bank:[6881117179,6880678637],panjar:[200599574,202794710],pajak:[676789319.43,676789319.43]};
const doc2={subkegiatan:[],meta:{}};
core.applyIbku(doc2,base,L,{buku:'BP',bulan:'2026-10'});
const led=doc2.lap.led;
for(const k of ['kas','bank','panjar','pajak']){const x=led[k];console.log(k,'rows',x.rows.length,'ini',x.ini,'lalu',x.laluIn,x.laluOut,'bpp',x.bpp);}

// --- SPJ administratif (08)
base.admLalu=JSON.parse(readFileSync('/tmp/admLalu.json','utf8'));
const doc3={subkegiatan:[],meta:{}};
core.applyIbku(doc3,base,L,{buku:'BP',bulan:'2026-10'});
const A=doc3.lap.adm;
e('ADM SPD ini BJ',A.m.spd.ini[1],3743880397);e('ADM SPJ ini TU',A.k.spj.ini[3],1677598996);e('ADM PPN TU ini',A.k.ppn.ini[3],11879135);e('ADM SPD lalu TU',A.m.spd.lalu[3],5630941076);

// --- DTH / RTH (18–19)
{
  const R = doc3.lap.rth;
  const bp = R['Bendahara Pengeluaran'];
  e('RTH BP berkas', bp.spmN, 4); e('RTH BP nilai', bp.spmV, 797454072); e('RTH BP pajak', bp.pajak, 35158354);
  e('RTH Pengendalian pajak', R['Bidang Pengendalian Pencemaran Dan Kerusakan Lingkungan'].pajak, 1468649);
  e('RTH Tata pajak', R['Bidang Tata Lingkungan'].pajak, 1890000);
  e('RTH Sampah pajak', R['Bidang Pengelolaan Sampah dan Limbah B3'].pajak, 15945181);
  e('RTH total pajak', Object.values(R).reduce((s, r) => s + r.pajak, 0), 54462184);
  e('DTH jumlah', doc3.lap.dth.reduce((s, r) => s + r.jumlah, 0), 54462184);
}

// --- register panjar per rekening (21–22)
{
  const P = doc3.lap.pjr;
  const sum = (t, b) => Object.values(P).reduce((s, r) => s + r[t][b].reduce((a, c) => a + c, 0), 0);
  console.log('pjr keys', Object.keys(P).length, 'gu ini', JSON.stringify(Object.values(P).reduce((a, r) => a.map((x, i) => x + r.gu.ini[i]), [0,0,0,0])), 'tu ini', JSON.stringify(Object.values(P).reduce((a, r) => a.map((x, i) => x + r.tu.ini[i]), [0,0,0,0])));
}
