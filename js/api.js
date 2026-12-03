/**
 * api.js — Klien REST API GAS Anti-CORS + SWR Cache + Deduplikasi + Batcher + IndexedDB Offline
 * Mengikuti gas-pro-api & gas-scale-turbo agar perpindahan antar menu dan data terasa instan (0 ms).
 */
(function (global) {
  'use strict';

  const SESSION_KEY = 'earsip_session_v1';
  const CACHE_PREFIX = 'earsip_swr_v1_';
  const IDB_NAME = 'earsip_offline_db';
  const IDB_STORE = 'catat_cepat_queue';

  const _inflight = {};
  const _memCache = {};
  let _writeEpoch = 0;
  let _batchQueue = [];
  let _batchTimer = null;
  let _pollTimer = null;

  function getGasUrl() {
    return (global.EARSIP_CONFIG && global.EARSIP_CONFIG.GAS_URL) || '';
  }

  function isConfigured() {
    const u = getGasUrl();
    return Boolean(u) && u.indexOf('GANTI_DENGAN_ID') === -1 && u.indexOf('script.google.com') !== -1;
  }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }

  function setSession(sessionObj) {
    if (!sessionObj) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
  }

  function clearAllCache() {
    Object.keys(_memCache).forEach(function (k) { delete _memCache[k]; });
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf(CACHE_PREFIX) === 0) localStorage.removeItem(k);
      });
    } catch (e) {}
  }

  function cacheGet(key, ttlMs) {
    const m = _memCache[key];
    if (m && (Date.now() - m.ts) < (ttlMs || 180000)) return m.val;
    try {
      const raw = localStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      _memCache[key] = parsed;
      return parsed.val;
    } catch (e) { return null; }
  }

  function cacheSet(key, val) {
    const entry = { ts: Date.now(), val: val };
    _memCache[key] = entry;
    try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry)); } catch (e) {}
  }

  async function rawPost(action, payload, reqId) {
    if (!isConfigured()) {
      throw new Error('GAS_URL di js/config.js belum diisi dengan URL Web App Google Apps Script Anda.');
    }
    const sess = getSession();
    const res = await fetch(getGasUrl(), {
      method: 'POST',
      // WAJIB text/plain agar browser tidak mengirim preflight OPTIONS yang ditolak GAS
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: action,
        token: sess ? sess.token : '',
        reqId: reqId || '',
        payload: payload || {}
      })
    });
    const json = await res.json();
    if (!json.ok && !json.success) {
      const code = (json.error && json.error.code) || '';
      const msg = (json.error && json.error.message) || json.message || 'Gagal memproses permintaan.';
      if (code === 'UNAUTHORIZED' && action.indexOf('auth.login') !== 0) {
        setSession(null);
        global.dispatchEvent(new CustomEvent('earsip:unauthorized', { detail: { message: msg } }));
      }
      const err = new Error(msg);
      err.code = code;
      throw err;
    }
    if (json.nq > 0) {
      setTimeout(function () { rawPost('notif.drain', {}).catch(function () {}); }, 350);
    }
    return json.data;
  }

  function isReadAction(action) {
    return /\.(list|init|boot|get|detail|data|kilat|riwayat|templates|pejabatList|semua)$/i.test(action);
  }

  // Deduplikasi in-flight + invalidasi epoch pada aksi tulis (gas-scale-turbo)
  async function call(action, payload, opts) {
    opts = opts || {};
    if (!isReadAction(action)) {
      _writeEpoch++;
      return rawPost(action, payload, opts.reqId || cryptoRandomUuid());
    }
    const key = _writeEpoch + '|' + action + '|' + JSON.stringify(payload || {});
    if (_inflight[key]) return _inflight[key];

    const p = rawPost(action, payload, '');
    _inflight[key] = p;
    p.then(
      function (data) {
        delete _inflight[key];
        cacheSet(action + '|' + JSON.stringify(payload || {}), data);
      },
      function () { delete _inflight[key]; }
    );
    return p;
  }

  // Stale-While-Revalidate: tampilkan data cache dalam 0ms sambil segarkan di latar
  async function swr(action, payload, onFresh) {
    const ck = action + '|' + JSON.stringify(payload || {});
    const cached = cacheGet(ck, 180000);
    if (cached && typeof onFresh === 'function') {
      call(action, payload).then(function (fresh) { onFresh(fresh); }).catch(function () {});
      return { data: cached, fromCache: true };
    }
    const fresh = await call(action, payload);
    return { data: fresh, fromCache: false };
  }

  // Batcher otomatis untuk beberapa read pada tick event loop yang sama
  function batchRead(action, payload) {
    return new Promise(function (resolve, reject) {
      _batchQueue.push({ action: action, payload: payload || {}, resolve: resolve, reject: reject });
      if (_batchTimer) return;
      _batchTimer = setTimeout(async function () {
        const chunk = _batchQueue.splice(0, 10);
        _batchTimer = null;
        if (!chunk.length) return;
        if (chunk.length === 1) {
          call(chunk[0].action, chunk[0].payload).then(chunk[0].resolve, chunk[0].reject);
          return;
        }
        try {
          const resp = await rawPost('batch', {
            calls: chunk.map(function (c) { return { action: c.action, payload: c.payload }; })
          });
          (resp.results || []).forEach(function (r, idx) {
            if (r && (r.ok || r.success)) {
              cacheSet(chunk[idx].action + '|' + JSON.stringify(chunk[idx].payload), r.data);
              chunk[idx].resolve(r.data);
            } else {
              chunk[idx].reject(new Error((r && r.error && r.error.message) || 'Batch gagal'));
            }
          });
        } catch (e) {
          chunk.forEach(function (c) { c.reject(e); });
        }
      }, 0);
    });
  }

  function cryptoRandomUuid() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return 'req-' + Date.now() + '-' + Math.random().toString(16).slice(2, 10);
  }

  // ========================================================================
  // INDEXEDDB OFFLINE QUEUE UNTUK CATAT CEPAT (SMK-01)
  // ========================================================================
  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) return reject(new Error('IndexedDB tidak tersedia'));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'reqId' });
        }
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function (e) { reject(e.target.error); };
    });
  }

  async function saveOfflineDraft(draftObj) {
    const db = await openIdb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(draftObj);
      tx.oncomplete = function () { resolve(draftObj); };
      tx.onerror = function (e) { reject(e.target.error); };
    });
  }

  async function listOfflineDrafts() {
    try {
      const db = await openIdb();
      return await new Promise(function (resolve, reject) {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function (e) { reject(e.target.error); };
      });
    } catch (e) { return []; }
  }

  async function removeOfflineDraft(reqId) {
    const db = await openIdb();
    return new Promise(function (resolve, reject) {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(reqId);
      tx.oncomplete = resolve;
      tx.onerror = function (e) { reject(e.target.error); };
    });
  }

  async function syncOfflineDrafts(onItemSynced) {
    if (!navigator.onLine || !getSession()) return 0;
    const drafts = await listOfflineDrafts();
    let synced = 0;
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      try {
        const res = await rawPost('suratMasuk.catat', d.payload, d.reqId);
        const suratId = res && res.item && res.item.id;
        if (suratId && Array.isArray(d.files)) {
          for (let f = 0; f < d.files.length; f++) {
            const fileObj = d.files[f];
            await rawPost('lampiran.upload', {
              sumber_tipe: 'SURAT_MASUK',
              sumber_id: suratId,
              nama_file: fileObj.nama_file,
              mime_type: fileObj.mime_type,
              base64: fileObj.base64
            }, d.reqId + '_f' + f);
          }
        }
        await removeOfflineDraft(d.reqId);
        synced++;
        if (typeof onItemSynced === 'function') onItemSynced(d, res);
      } catch (e) {
        // Hentikan sementara bila jaringan putus lagi
        if (!navigator.onLine) break;
      }
    }
    return synced;
  }

  // Adaptive background polling (jeda saat tab tersembunyi)
  function startAdaptivePolling(cb) {
    stopAdaptivePolling();
    let interval = 180000; // 3 menit sesuai PRD
    function tick() {
      if (document.visibilityState === 'visible' && getSession() && navigator.onLine) {
        cb();
      }
      _pollTimer = setTimeout(tick, interval);
    }
    _pollTimer = setTimeout(tick, interval);
  }

  function stopAdaptivePolling() {
    if (_pollTimer) { clearTimeout(_pollTimer); _pollTimer = null; }
  }

  global.Api = {
    isConfigured: isConfigured,
    getSession: getSession,
    setSession: setSession,
    clearAllCache: clearAllCache,
    call: call,
    swr: swr,
    batchRead: batchRead,
    uuid: cryptoRandomUuid,
    saveOfflineDraft: saveOfflineDraft,
    listOfflineDrafts: listOfflineDrafts,
    removeOfflineDraft: removeOfflineDraft,
    syncOfflineDrafts: syncOfflineDrafts,
    startAdaptivePolling: startAdaptivePolling,
    stopAdaptivePolling: stopAdaptivePolling
  };
})(window);
