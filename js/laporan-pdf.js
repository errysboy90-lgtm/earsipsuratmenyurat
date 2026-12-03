/**
 * laporan-pdf.js — Generator Laporan Rekap PDF & Kwitansi PDF Client-Side
 * Menggunakan jsPDF + QR Code HMAC (0 kuota Drive, gas-tagihan-pembayaran).
 */
(function (global) {
  'use strict';

  function buildQrDataUrl(text) {
    const cv = document.createElement('canvas');
    global.QRCodeLocal.drawToCanvas(cv, text, 160, '');
    return cv.toDataURL('image/png');
  }

  function generateReportPdf(meta, rows, judul) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      // Fallback ke dialog cetak browser bila jsPDF belum termuat
      const trs = rows.slice(0, 60).map(function (r) {
        return '<tr><td>' + esc(r.kategori) + '</td><td>' + esc(r.nomor) + '</td><td>' + esc(r.tanggal) + '</td><td>' + esc(r.judul) + '</td><td>' + esc(r.status) + '</td></tr>';
      }).join('');
      global.StrukUI.printOfficialHtml(judul + ' (' + meta.noLaporan + ')', '<table class="print-table"><thead><tr><th>Kategori</th><th>Nomor</th><th>Tanggal</th><th>Perihal</th><th>Status</th></tr></thead><tbody>' + trs + '</tbody></table>', { COMPANY_NAME: meta.institusi });
      return;
    }

    const doc = new global.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(14);
    doc.text(String(meta.institusi || 'e-Arsip'), 14, 16);
    doc.setFontSize(11);
    doc.text(String(judul || 'Laporan Rekap Arsip & Persuratan'), 14, 23);
    doc.setFontSize(9);
    doc.text('No. Laporan: ' + meta.noLaporan + '  |  Dicetak oleh: ' + meta.dicetakOleh + ' (' + meta.waktuCetak + ')', 14, 29);
    doc.line(14, 32, 196, 32);

    // QR Verifikasi HMAC di pojok kanan atas
    const qrDataUrl = buildQrDataUrl(window.location.origin + '/#verifikasi=' + meta.kodeVerifikasi);
    doc.addImage(qrDataUrl, 'PNG', 170, 10, 22, 22);

    let y = 39;
    doc.setFontSize(8.5);
    doc.text('Kategori', 14, y);
    doc.text('Nomor', 38, y);
    doc.text('Tanggal', 82, y);
    doc.text('Perihal / Judul', 105, y);
    doc.text('Status', 172, y);
    y += 2;
    doc.line(14, y, 196, y);
    y += 5;

    rows.slice(0, 120).forEach(function (r) {
      if (y > 276) { doc.addPage(); y = 18; }
      doc.text(String(r.kategori || '').slice(0, 14), 14, y);
      doc.text(String(r.nomor || '').slice(0, 24), 38, y);
      doc.text(String(r.tanggal || '').slice(0, 10), 82, y);
      doc.text(String(r.judul || '').slice(0, 38), 105, y);
      doc.text(String(r.status || '').slice(0, 14), 172, y);
      y += 6;
    });

    doc.save(meta.noLaporan + '.pdf');
  }

  function generateKwitansiPdf(rcpt) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      global.AppUI.toast('Memakai dialog cetak karena jsPDF offline.', 'info');
      global.StrukUI.printOfficialHtml('KWITANSI ' + rcpt.noKwitansi, '<p>Verifikator: ' + esc(rcpt.verifikator) + '</p>', { COMPANY_NAME: rcpt.institusi });
      return;
    }
    const doc = new global.jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    doc.setFontSize(13);
    doc.text(String(rcpt.institusi), 12, 16);
    doc.setFontSize(11);
    doc.text('KWITANSI PEMBAYARAN: ' + rcpt.noKwitansi, 12, 24);
    doc.setFontSize(9);
    doc.text('Tanggal: ' + rcpt.tanggal + '  |  Metode: ' + rcpt.metode, 12, 30);
    doc.line(12, 33, 136, 33);

    let y = 40, total = 0;
    (rcpt.items || []).forEach(function (it) {
      total += Number(it.jumlah || 0);
      doc.text(String(it.kode) + ' - ' + String(it.nama).slice(0, 34), 12, y);
      doc.text('Rp ' + Number(it.jumlah || 0).toLocaleString('id-ID'), 104, y);
      y += 6;
    });
    doc.line(12, y, 136, y);
    y += 7;
    doc.setFontSize(11);
    doc.text('TOTAL LUNAS: Rp ' + total.toLocaleString('id-ID'), 12, y);

    const qrUrl = buildQrDataUrl(window.location.origin + '/#kwitansi=' + rcpt.kodeVerifikasi);
    doc.addImage(qrUrl, 'PNG', 110, 12, 24, 24);
    doc.setFontSize(8);
    doc.text('Terverifikasi oleh: ' + rcpt.verifikator + ' (' + rcpt.kodeVerifikasi + ')', 12, y + 10);
    doc.save(rcpt.noKwitansi + '.pdf');
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  global.LaporanPdf = { generateReportPdf: generateReportPdf, generateKwitansiPdf: generateKwitansiPdf };
})(window);
