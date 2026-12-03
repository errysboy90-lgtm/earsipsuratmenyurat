/**
 * struk-ui.js — Dialog Pratinjau Thermal (58/80mm), Editor Template Owner,
 * & Cetakan Resmi A4/A5 (Lembar Disposisi A5, Ekspedisi A4, Sampul Map A4, Label Lokasi).
 */
(function (global) {
  'use strict';

  function pratinjau(opts) {
    opts = opts || {};
    const templates = global.StrukPrinter.getTemplates();
    const tpl = templates.find(function (t) { return t.kode === opts.kode; }) || templates[0];
    if (!tpl) {
      global.AppUI.toast('Template cetak belum dimuat.', 'warn');
      return;
    }
    const pref = global.StrukPrinter.getPref();
    let lebar = Number(opts.lebar || tpl.lebar || pref.lebar || 58);

    function buildHtml() {
      const cols = lebar === 80 ? 48 : 32;
      const ops = global.StrukEngine.parse(tpl.isi, opts.data || {}, cols);
      return { ops: ops, html: global.StrukEngine.renderHtml(ops, lebar) };
    }

    const initial = buildHtml();
    global.AppUI.openModal({
      title: 'Pratinjau Cetak — ' + tpl.nama,
      wide: true,
      html: `
        <div style="display:grid;grid-template-columns:1fr 260px;gap:18px;">
          <div style="display:flex;flex-direction:column;align-items:center;background:rgba(5,11,31,0.7);padding:16px;border-radius:14px;border:1px solid var(--border);overflow:auto;" id="st-preview-wrap">
            ${initial.html}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <label class="field-label">Lebar Kertas</label>
            <select id="st-lebar" class="input">
              <option value="58" ${lebar === 58 ? 'selected' : ''}>58 mm (32 kolom)</option>
              <option value="80" ${lebar === 80 ? 'selected' : ''}>80 mm (48 kolom)</option>
            </select>
            <button type="button" class="btn btn-primary" id="st-btn-browser">🖨 Cetak / Simpan PDF</button>
            <button type="button" class="btn btn-secondary" id="st-btn-bt">📶 Cetak Web Bluetooth</button>
            <button type="button" class="btn btn-secondary" id="st-btn-rawbt">📱 Cetak RawBT (Android)</button>
            <button type="button" class="btn btn-ghost" id="st-btn-wa">💬 Salin Teks WhatsApp</button>
          </div>
        </div>
      `,
      onMount: function (box) {
        const wrap = box.querySelector('#st-preview-wrap');
        global.StrukPrinter.hydratePrintQr(wrap);
        let current = initial;

        box.querySelector('#st-lebar').addEventListener('change', function (e) {
          lebar = Number(e.target.value);
          current = buildHtml();
          wrap.innerHTML = current.html;
          global.StrukPrinter.hydratePrintQr(wrap);
        });
        box.querySelector('#st-btn-browser').addEventListener('click', function () {
          global.StrukPrinter.printBrowserDialog(current.html);
        });
        box.querySelector('#st-btn-bt').addEventListener('click', async function () {
          try {
            await global.StrukPrinter.printWebBluetooth(current.ops, pref.autoCut);
            global.AppUI.toast('Berhasil dikirim ke printer Bluetooth!', 'ok');
          } catch (err) {
            global.AppUI.toast(err.message + ' — beralih ke dialog cetak.', 'warn');
            global.StrukPrinter.printBrowserDialog(current.html);
          }
        });
        box.querySelector('#st-btn-rawbt').addEventListener('click', function () {
          global.StrukPrinter.printRawBT(current.ops);
        });
        box.querySelector('#st-btn-wa').addEventListener('click', async function () {
          await navigator.clipboard.writeText(global.StrukEngine.renderPlainText(current.ops));
          global.AppUI.toast('Teks struk/resi disalin ke papan klip.', 'ok');
        });
      }
    });
  }

  // Cetakan Resmi A4/A5 (Lembar Disposisi A5, Lembar Ekspedisi A4, Sampul Map A4)
  function printOfficialHtml(title, bodyHtml, settings) {
    const company = (settings && settings.COMPANY_NAME) || 'Perusahaan Pengadaan';
    const addr = (settings && settings.COMPANY_ADDRESS) || '';
    const html = `
      <div style="padding:18px;font-family:Arial,sans-serif;color:#000;">
        <div class="print-kop">
          <div style="font-size:16px;font-weight:700;">${escapeHtml(company)}</div>
          <div style="font-size:11px;">${escapeHtml(addr)}</div>
          <div style="font-size:14px;font-weight:700;margin-top:8px;">${escapeHtml(title)}</div>
        </div>
        ${bodyHtml}
      </div>
    `;
    global.StrukPrinter.printBrowserDialog(html);
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  global.StrukUI = { pratinjau: pratinjau, printOfficialHtml: printOfficialHtml };
})(window);
