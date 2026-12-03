/**
 * struk-printer.js — Output Cetak Multi-Metode (Web Bluetooth ESC/POS, RawBT Android, Dialog Print Browser, WA)
 */
(function (global) {
  'use strict';

  const LOCAL_PREF_KEY = 'earsip_printer_pref_v1';
  let _cfg = { templates: [], server: { lebar: 58, rangkap: 1, autoCut: true } };

  function pasang(opts) {
    _cfg = Object.assign({}, _cfg, opts || {});
  }

  function getTemplates() { return _cfg.templates || []; }
  function setTemplates(list) { _cfg.templates = list || []; }

  function getPref() {
    let local = {};
    try { local = JSON.parse(localStorage.getItem(LOCAL_PREF_KEY) || '{}'); } catch (e) {}
    return Object.assign({ lebar: 58, rangkap: 1, autoCut: true }, _cfg.server || {}, local);
  }

  function saveLocalPref(p) {
    localStorage.setItem(LOCAL_PREF_KEY, JSON.stringify(p));
  }

  function buildEscPosBytes(ops, autoCut) {
    const encoder = new TextEncoder();
    const chunks = [new Uint8Array([0x1B, 0x40])]; // ESC @ init

    function pushText(str) {
      chunks.push(encoder.encode(str + '\n'));
    }

    ops.forEach(function (op) {
      if (op.type === 'RULE') { pushText(op.char.repeat(op.cols)); return; }
      if (op.type === 'FEED') { pushText(''); return; }
      if (op.type === 'CUT') {
        if (autoCut) chunks.push(new Uint8Array([0x1D, 0x56, 0x42, 0x00]));
        return;
      }
      if (op.type === 'LR') {
        const space = Math.max(1, op.cols - op.left.length - op.right.length);
        pushText(op.left + ' '.repeat(space) + op.right);
        return;
      }
      if (op.type === 'TEXT') {
        const alignByte = op.align === 'C' ? 1 : (op.align === 'R' ? 2 : 0);
        chunks.push(new Uint8Array([0x1B, 0x61, alignByte]));
        chunks.push(new Uint8Array([0x1B, 0x45, op.bold ? 1 : 0]));
        pushText(op.text);
        chunks.push(new Uint8Array([0x1B, 0x61, 0, 0x1B, 0x45, 0]));
      }
    });

    chunks.push(new Uint8Array([0x0A, 0x0A, 0x0A]));
    const total = chunks.reduce(function (a, c) { return a + c.length; }, 0);
    const merged = new Uint8Array(total);
    let off = 0;
    chunks.forEach(function (c) { merged.set(c, off); off += c.length; });
    return merged;
  }

  async function printWebBluetooth(ops, autoCut) {
    if (!navigator.bluetooth) throw new Error('Browser tidak mendukung Web Bluetooth. Gunakan Chrome/Edge atau cetak dialog.');
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb']
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService('000018f0-0000-1000-8000-00805f9b34fb');
    const chars = await service.getCharacteristics();
    const writable = chars.find(function (c) { return c.properties.write || c.properties.writeWithoutResponse; });
    if (!writable) throw new Error('Karakteristik tulis printer tidak ditemukan.');
    const bytes = buildEscPosBytes(ops, autoCut);
    for (let i = 0; i < bytes.length; i += 100) {
      await writable.writeValue(bytes.slice(i, i + 100));
    }
  }

  function printRawBT(ops) {
    const txt = global.StrukEngine.renderPlainText(ops);
    const url = 'rawbt:base64,' + btoa(unescape(encodeURIComponent(txt + '\n\n\n')));
    window.location.href = url;
  }

  function printBrowserDialog(htmlString) {
    const area = document.getElementById('print-area');
    area.innerHTML = htmlString;
    hydratePrintQr(area);
    window.print();
  }

  function hydratePrintQr(rootEl) {
    if (!global.QRCodeLocal) return;
    rootEl.querySelectorAll('.st-qr-canvas').forEach(function (cv) {
      const val = cv.getAttribute('data-qr') || '';
      if (val) global.QRCodeLocal.drawToCanvas(cv, val, 120, '');
    });
  }

  global.StrukPrinter = {
    pasang: pasang,
    getTemplates: getTemplates,
    setTemplates: setTemplates,
    getPref: getPref,
    saveLocalPref: saveLocalPref,
    printWebBluetooth: printWebBluetooth,
    printRawBT: printRawBT,
    printBrowserDialog: printBrowserDialog,
    hydratePrintQr: hydratePrintQr
  };
})(window);
