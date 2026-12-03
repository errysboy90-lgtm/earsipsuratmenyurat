/**
 * struk-engine.js — Mesin Template Direktif Cetak 58mm / 80mm (gas-struk-resi-printer)
 * Mendukung [C],[L],[R],[B],[2],[H],[LR],[BOX],[QR],[BAR],[LOGO],[-],[=],[FEED],[CUT],
 * perulangan {{#ITEM}}...{{/ITEM}}, kondisional {{?KUNCI}}...{{/KUNCI}}, serta modifier |rp,|tgl,|terbilang.
 */
(function (global) {
  'use strict';

  const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  function terbilangDasar(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    const angka = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
    if (n < 12) return angka[n];
    if (n < 20) return terbilangDasar(n - 10) + ' belas';
    if (n < 100) return terbilangDasar(Math.floor(n / 10)) + ' puluh ' + terbilangDasar(n % 10);
    if (n < 200) return 'seratus ' + terbilangDasar(n - 100);
    if (n < 1000) return terbilangDasar(Math.floor(n / 100)) + ' ratus ' + terbilangDasar(n % 100);
    if (n < 2000) return 'seribu ' + terbilangDasar(n - 1000);
    if (n < 1000000) return terbilangDasar(Math.floor(n / 1000)) + ' ribu ' + terbilangDasar(n % 1000);
    if (n < 1000000000) return terbilangDasar(Math.floor(n / 1000000)) + ' juta ' + terbilangDasar(n % 1000000);
    return String(n);
  }

  function applyFilter(val, mod) {
    if (!mod) return val;
    if (mod === 'rp') return 'Rp ' + Number(val || 0).toLocaleString('id-ID');
    if (mod === 'angka') return Number(val || 0).toLocaleString('id-ID');
    if (mod === 'kapital') return String(val || '').toUpperCase();
    if (mod === 'kecil') return String(val || '').toLowerCase();
    if (mod === 'tgl') {
      const d = new Date(val);
      if (isNaN(d.getTime())) return String(val || '');
      return d.getDate() + ' ' + BULAN_ID[d.getMonth()] + ' ' + d.getFullYear();
    }
    if (mod.indexOf('terbilang') === 0) {
      const t = terbilangDasar(val).replace(/\s+/g, ' ').trim();
      return mod === 'terbilang:rupiah' ? (t ? t + ' rupiah' : 'nol rupiah') : t;
    }
    if (mod === 'kosong0' && Number(val || 0) === 0) return '';
    return val;
  }

  function interpolate(tpl, data) {
    let out = String(tpl || '');
    // Blok perulangan {{#ITEM}}...{{/ITEM}}
    out = out.replace(/\{\{#([A-Z0-9_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (_, key, inner) {
      const arr = Array.isArray(data[key]) ? data[key] : [];
      return arr.map(function (item) {
        return interpolate(inner, Object.assign({}, data, item));
      }).join('\n');
    });
    // Blok kondisional {{?KUNCI}}...{{/KUNCI}}
    out = out.replace(/\{\{\?([A-Z0-9_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (_, key, inner) {
      return data[key] ? interpolate(inner, data) : '';
    });
    // Variabel & modifier berantai
    out = out.replace(/\{\{([^}]+)\}\}/g, function (_, expr) {
      const parts = expr.split('|').map(function (s) { return s.trim(); });
      let val = data[parts[0]];
      if (val === undefined || val === null) val = '';
      for (let i = 1; i < parts.length; i++) val = applyFilter(val, parts[i]);
      return String(val);
    });
    return out;
  }

  function parse(templateText, data, cols) {
    cols = cols || 32;
    const expanded = interpolate(templateText, data || {});
    const lines = expanded.split(/\r?\n/);
    const ops = [];

    lines.forEach(function (raw) {
      const line = raw.trim();
      if (!line || line.indexOf('//') === 0) return;
      if (line === '[-]') { ops.push({ type: 'RULE', char: '-', cols: cols }); return; }
      if (line === '[=]') { ops.push({ type: 'RULE', char: '=', cols: cols }); return; }
      if (line === '[FEED]') { ops.push({ type: 'FEED' }); return; }
      if (line === '[CUT]') { ops.push({ type: 'CUT' }); return; }
      if (line === '[LOGO]') { ops.push({ type: 'LOGO', url: (data && data.LOGO_URL) || '' }); return; }

      let align = 'L', bold = false, scale = 1, box = false;
      let body = line;

      while (/^\[(C|L|R|B|2|H|BOX|LR|QR|BAR)\]/i.test(body)) {
        const tag = body.match(/^\[(C|L|R|B|2|H|BOX|LR|QR|BAR)\]/i)[1].toUpperCase();
        body = body.slice(tag.length + 2);
        if (tag === 'C' || tag === 'L' || tag === 'R') align = tag;
        else if (tag === 'B') bold = true;
        else if (tag === '2') scale = 2;
        else if (tag === 'H') scale = 1.5;
        else if (tag === 'BOX') box = true;
        else if (tag === 'QR') {
          ops.push({ type: 'QR', align: align, value: body.trim() || (data && data.URL_VERIFIKASI) || '' });
          return;
        } else if (tag === 'BAR') {
          ops.push({ type: 'BAR', align: align, value: body.trim() });
          return;
        } else if (tag === 'LR') {
          const lr = body.split('||');
          ops.push({ type: 'LR', left: (lr[0] || '').trim(), right: (lr[1] || '').trim(), bold: bold, cols: cols });
          return;
        }
      }
      ops.push({ type: 'TEXT', align: align, bold: bold, scale: scale, box: box, text: body, cols: cols });
    });

    return ops;
  }

  function renderHtml(ops, lebarMm) {
    const cls = lebarMm === 80 ? 'thermal-80' : 'thermal-58';
    const htmlRows = ops.map(function (op, idx) {
      if (op.type === 'RULE') return '<div class="st-rule">' + op.char.repeat(op.cols) + '</div>';
      if (op.type === 'FEED') return '<div style="height:12px;"></div>';
      if (op.type === 'CUT') return '<div class="st-cut">✂ ───────────────</div>';
      if (op.type === 'LOGO' && op.url) return '<div style="text-align:center;"><img src="' + op.url + '" alt="Logo" style="max-height:40px;"></div>';
      if (op.type === 'QR') return '<div style="text-align:center;margin:6px 0;"><canvas class="st-qr-canvas" data-qr="' + escapeAttr(op.value) + '" width="120" height="120"></canvas></div>';
      if (op.type === 'BAR') return '<div style="text-align:center;font-family:monospace;border:1px solid #000;padding:3px;margin:4px 0;font-size:11px;">[BARCODE: ' + escapeHtml(op.value) + ']</div>';
      if (op.type === 'LR') {
        return '<div style="display:flex;justify-content:space-between;gap:8px;' + (op.bold ? 'font-weight:700;' : '') + '"><span>' + escapeHtml(op.left) + '</span><span>' + escapeHtml(op.right) + '</span></div>';
      }
      const alignCss = op.align === 'C' ? 'center' : (op.align === 'R' ? 'right' : 'left');
      const boxCss = op.box ? 'background:#000;color:#fff;padding:2px 6px;display:inline-block;' : '';
      const scaleCss = op.scale >= 2 ? 'font-size:15px;' : (op.scale > 1 ? 'font-size:13px;' : '');
      return '<div style="text-align:' + alignCss + ';' + (op.bold ? 'font-weight:700;' : '') + scaleCss + '"><span style="' + boxCss + '">' + escapeHtml(op.text) + '</span></div>';
    }).join('');
    return '<div class="' + cls + '" style="background:#fff;color:#000;padding:10px;border-radius:8px;font-family:monospace;font-size:11.5px;line-height:1.4;">' + htmlRows + '</div>';
  }

  function renderPlainText(ops) {
    return ops.map(function (op) {
      if (op.type === 'RULE') return op.char.repeat(op.cols);
      if (op.type === 'FEED') return '';
      if (op.type === 'LR') return op.left + ' : ' + op.right;
      if (op.type === 'TEXT') return op.text;
      if (op.type === 'QR') return '[QR] ' + op.value;
      return '';
    }).filter(Boolean).join('\n');
  }

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escapeAttr(s) { return escapeHtml(s).replace(/"/g, '&quot;'); }

  global.StrukEngine = { parse: parse, renderHtml: renderHtml, renderPlainText: renderPlainText, terbilangDasar: terbilangDasar };
})(window);
