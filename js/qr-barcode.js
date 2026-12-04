/**
 * qr-barcode.js — BRC-01 (Salin Nomor, Salin Barcode PNG, Unduh PNG, QR Scanner)
 * serta kompresor gambar <canvas> untuk LMP-01.
 */
(function (global) {
  'use strict';

  function buildVerifyUrl(sk) {
    const base = window.location.origin + window.location.pathname;
    const kode = encodeURIComponent(String((sk && (sk.kode_verifikasi || sk.nomor)) || ''));
    return base + '#verifikasi=' + kode;
  }

  function buildQrPayloadText(sk, settings) {
    const penerbit = (settings && settings.COMPANY_NAME) || 'Perusahaan Pengadaan';
    const sertakanPerihal = !settings || String(settings.BARCODE_SERTAKAN_PERIHAL || 'TRUE').toUpperCase() === 'TRUE';
    const isRahasia = String(sk.sifat || '').toUpperCase() === 'RAHASIA';

    const lines = [
      buildVerifyUrl(sk),
      'Nomor: ' + String(sk.nomor || '').trim(),
      'Tanggal: ' + String(sk.tanggal || '').slice(0, 10),
      'Penerbit: ' + String(penerbit).slice(0, 50)
    ];

    if (sertakanPerihal && !isRahasia && sk.perihal && sk.perihal !== '••••••') {
      lines.push('Perihal: ' + String(sk.perihal).slice(0, 70));
    }
    return lines.join('\n');
  }

  function renderBarcodeCanvas(canvas, sk, settings) {
    if (!canvas) return '';
    const text = buildQrPayloadText(sk, settings);
    if (!global.QRCodeLocal || typeof global.QRCodeLocal.drawToCanvas !== 'function') {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = 400;
        canvas.height = 120;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#B91C1C';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('QRCodeLocal belum termuat', 200, 64);
      }
      return text;
    }
    global.QRCodeLocal.drawToCanvas(canvas, text, 400, sk.nomor);
    return text;
  }

  async function copyNomor(nomor) {
    await navigator.clipboard.writeText(String(nomor || ''));
  }

  async function copyBarcodePng(canvas) {
    const blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
    if (global.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    }
    downloadBarcodePng(canvas, 'barcode-surat.png');
    return false;
  }

  function downloadBarcodePng(canvas, filename) {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename || 'barcode-surat.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function extractNomorFromQrText(rawText) {
    const s = String(rawText || '').trim();
    const mNomor = s.match(/Nomor:\s*(.+)/i);
    if (mNomor) return mNomor[1].trim();

    const mHash = s.match(/#(?:verifikasi|kwitansi)=([^\s]+)/i);
    if (mHash) return decodeURIComponent(mHash[1]).trim();

    return s.split(/\r?\n/)[0].trim();
  }

  function compressImageIfNeeded(file) {
    return new Promise(function (resolve, reject) {
      const mime = file.type;
      if (mime === 'application/pdf') {
        if (file.size > 5 * 1024 * 1024) return reject(new Error('File PDF melebihi batas 5 MB.'));
        const r = new FileReader();
        r.onload = function () {
          resolve({ nama_file: file.name, mime_type: 'application/pdf', base64: String(r.result).split(',')[1] });
        };
        r.onerror = function () { reject(new Error('Gagal membaca file PDF.')); };
        r.readAsDataURL(file);
        return;
      }

      if (['image/jpeg', 'image/jpg', 'image/png'].indexOf(mime) === -1) {
        return reject(new Error('Format tidak didukung. Gunakan JPG, PNG, atau PDF.'));
      }

      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        const maxDim = 1600;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const outMime = mime === 'image/png' && file.size <= 1500000 ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outMime, 0.82);
        const base64 = dataUrl.split(',')[1];
        if (Math.ceil(base64.length * 0.75) > 5 * 1024 * 1024) {
          return reject(new Error('Ukuran gambar masih di atas 5 MB setelah kompresi.'));
        }
        resolve({ nama_file: file.name, mime_type: outMime, base64: base64 });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal memuat gambar.'));
      };
      img.src = url;
    });
  }

  global.QrBarcode = {
    buildQrPayloadText: buildQrPayloadText,
    renderBarcodeCanvas: renderBarcodeCanvas,
    copyNomor: copyNomor,
    copyBarcodePng: copyBarcodePng,
    downloadBarcodePng: downloadBarcodePng,
    extractNomorFromQrText: extractNomorFromQrText,
    compressImageIfNeeded: compressImageIfNeeded
  };
})(window);