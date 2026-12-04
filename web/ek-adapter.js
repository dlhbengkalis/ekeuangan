/* e-finance DLH Bengkalis — adaptor API untuk hosting statis.
 * Mengalihkan panggilan fetch('/api/...') dari bundle aplikasi ke Supabase Edge Function
 * (window.EKEUANGAN_API_BASE) dan mengirim token sesi lewat header X-Ekeuangan-Session.
 * Tanpa sesi yang sah, /api/app hanya menerima kerangka kosong (tanpa data anggaran);
 * setelah login halaman dimuat ulang sehingga data diambil dengan token. */
(function () {
  var BASE = String(window.EKEUANGAN_API_BASE || '').replace(/\/+$/, '');
  if (!BASE) return;
  var KEY = 'efinance.auth.session';
  var EMPTY = '{"meta":{"kabupaten":"Kabupaten Bengkalis","opd":"Dinas Lingkungan Hidup","tahun":2026,"bulan":"","periode":"","tanggalLaporan":"","pa":{"nama":"","nip":"","jabatan":""},"bp":{"nama":"","nip":"","jabatan":""},"pptkCount":0,"sumber":"","jenisDokumen":""},"ringkasan":{"pagu":0,"realLalu":0,"realIni":0,"realSd":0,"panjarGu":0,"panjarTu":0,"totalRealisasi":0,"sisa":0,"jumlahSub":0,"jumlahRekening":0,"jumlahPptk":0,"jumlahBidang":0,"jumlahSp2d":0,"nilaiSp2d":0,"jumlahBku":0,"persen":0,"persenTotal":0},"programs":[],"bidang":[],"pptk":[],"subkegiatan":[],"jenisBelanja":[],"bku":[],"bkuSaldoAwal":0,"spm":[],"resume":{},"panjar":{},"lra":[],"referensi":[],"rekening":[],"pajak":[],"bkuNextNo":0,"dpaManual":{"subkegiatan":[],"rekening":[]}}';
  var nativeFetch = window.fetch.bind(window);

  function token() {
    try { var s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return (s && s.token) || ''; }
    catch (e) { return ''; }
  }
  function emptyDoc() {
    return Promise.resolve(new Response(EMPTY, { status: 200, headers: { 'Content-Type': 'application/json' } }));
  }
  function send(url, init, t) {
    var h = new Headers(init.headers || {});
    h.delete('Authorization');
    if (t) h.set('X-Ekeuangan-Session', t);
    return nativeFetch(BASE + url, Object.assign({}, init, { headers: h, credentials: 'omit' }));
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf('/api/') !== 0) return nativeFetch(input, init);
    init = Object.assign({}, init || {});

    if (url === '/api/app') {
      var t0 = token();
      if (!t0) return emptyDoc();
      return send(url, init, t0).then(function (res) {
        if (res.status !== 401) return res;
        try { sessionStorage.removeItem(KEY); } catch (e) { /* abaikan */ }
        return emptyDoc();
      });
    }

    var auth = new Headers(init.headers || {}).get('Authorization') || '';
    var p = send(url, init, auth.replace(/^Bearer\s+/i, '') || token());

    if (url === '/api/auth/login') {
      p.then(function (res) {
        if (!res.ok) return;
        var tries = 0;
        var iv = setInterval(function () {
          if (token() || ++tries > 40) { clearInterval(iv); setTimeout(function () { location.reload(); }, 150); }
        }, 100);
      }).catch(function () { /* abaikan */ });
    }
    if (url === '/api/auth/logout') {
      // muat ulang halaman agar data anggaran di memori ikut terhapus
      p.finally(function () { setTimeout(function () { location.replace('/login'); }, 80); });
    }
    return p;
  };
})();
