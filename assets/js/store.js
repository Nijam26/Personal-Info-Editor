/* Personal Info Editor — local persistence.
   IndexedDB when available, localStorage as a fallback, memory as the last resort.
   The app must never lose typed data silently, so every layer reports its state. */
(function () {
  'use strict';
  var PIE = (window.PIE = window.PIE || {});
  var DB_NAME = 'pie-local';
  var DB_VERSION = 1;
  var STORE = 'kv';
  var LS_KEY = 'pie-local:record:v1';

  var db = null;
  var mode = 'memory';
  var lastError = null;

  function openIDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB is not available in this browser'));
        return;
      }
      var request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
      };
      request.onsuccess = function () {
        db = request.result;
        db.onversionchange = function () { try { db.close(); } catch (e) { /* ignore */ } };
        resolve(db);
      };
      request.onerror = function () { reject(request.error || new Error('IndexedDB could not be opened')); };
      request.onblocked = function () { reject(new Error('IndexedDB is blocked by another tab')); };
    });
  }

  function idbGet(key) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readonly');
      var req = tx.objectStore(STORE).get(key);
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function idbSet(key, value) {
    return new Promise(function (resolve, reject) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error); };
      tx.onabort = function () { reject(tx.error || new Error('The write was aborted')); };
    });
  }

  function localStorageWorks() {
    try {
      var probe = '__pie_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return true;
    } catch (err) {
      return false;
    }
  }

  function readLocal() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  var store = {
    init: function () {
      return openIDB()
        .then(function () {
          mode = 'indexeddb';
          return 'indexeddb';
        })
        .catch(function (err) {
          lastError = err;
          if (localStorageWorks()) {
            mode = 'localstorage';
            return 'localstorage';
          }
          mode = 'memory';
          return 'memory';
        });
    },

    get mode() { return mode; },
    get error() { return lastError; },

    modeLabel: function () {
      if (mode === 'indexeddb') return 'IndexedDB';
      if (mode === 'localstorage') return 'Browser storage';
      return 'Memory only';
    },

    load: function () {
      if (mode === 'indexeddb' && db) {
        return idbGet('record').then(function (value) {
          if (value) return value;
          return readLocal();
        }).catch(function (err) {
          lastError = err;
          return readLocal();
        });
      }
      if (mode === 'localstorage') return Promise.resolve(readLocal());
      return Promise.resolve(readLocal());
    },

    save: function (record) {
      if (mode === 'indexeddb' && db) {
        return idbSet('record', record).catch(function (err) {
          lastError = err;
          if (localStorageWorks()) {
            try {
              localStorage.setItem(LS_KEY, JSON.stringify(record));
            } catch (e) { /* ignore */ }
          }
          throw err;
        });
      }
      if (mode === 'localstorage') {
        try {
          localStorage.setItem(LS_KEY, JSON.stringify(record));
          return Promise.resolve();
        } catch (err) {
          lastError = err;
          return Promise.reject(err);
        }
      }
      return Promise.reject(new Error('This browser is not storing data — download a JSON backup now.'));
    },

    clear: function () {
      var jobs = [];
      if (mode === 'indexeddb' && db) {
        jobs.push(new Promise(function (resolve) {
          var tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete('record');
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
        }));
      }
      try { localStorage.removeItem(LS_KEY); } catch (err) { /* ignore */ }
      return Promise.all(jobs);
    }
  };

  PIE.store = store;
})();
