/**
 * Client-side isolated JavaScript code runner using an opaque-origin
 * <iframe sandbox="allow-scripts"> (NO allow-same-origin) + strict CSP +
 * Web Worker 2000ms termination watchdog.
 */

const SANDBOX_SRCDOC = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:;" />
</head>
<body>
<script>
(function () {
  function buildWorkerSource() {
    return \`
      self.fetch = undefined;
      self.XMLHttpRequest = undefined;
      self.WebSocket = undefined;
      self.EventSource = undefined;
      self.importScripts = undefined;

      function deepEqual(a, b) {
        if (Object.is(a, b)) return true;
        if (typeof a !== typeof b) return false;
        if (a === null || b === null) return a === b;
        if (Array.isArray(a) || Array.isArray(b)) {
          if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
          for (var i = 0; i < a.length; i++) {
            if (!deepEqual(a[i], b[i])) return false;
          }
          return true;
        }
        if (typeof a === 'object') {
          var keysA = Object.keys(a);
          var keysB = Object.keys(b);
          if (keysA.length !== keysB.length) return false;
          for (var j = 0; j < keysA.length; j++) {
            var k = keysA[j];
            if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;
          }
          return true;
        }
        return false;
      }

      self.onmessage = function (ev) {
        var data = ev.data || {};
        if (data.probeOnly) {
          self.postMessage({
            type: 'probe',
            fetchDisabled: typeof self.fetch === 'undefined',
            xhrDisabled: typeof self.XMLHttpRequest === 'undefined',
            wsDisabled: typeof self.WebSocket === 'undefined',
            importScriptsDisabled: typeof self.importScripts === 'undefined',
          });
          return;
        }

        var logs = [];
        var console = {
          log: function () {
            if (logs.length < 20) {
              var parts = [];
              for (var i = 0; i < arguments.length; i++) {
                try {
                  parts.push(
                    arguments[i] === undefined
                      ? 'undefined'
                      : typeof arguments[i] === 'string'
                        ? arguments[i]
                        : JSON.stringify(arguments[i])
                  );
                } catch (_) {
                  parts.push(String(arguments[i]));
                }
              }
              logs.push(parts.join(' '));
            }
          },
        };
        console.warn = console.log;
        console.error = console.log;

        try {
          var fnName = String(data.functionName || '').replace(/[^a-zA-Z0-9_$]/g, '');
          var userSrc = String(data.code || '');
          var testCases = Array.isArray(data.testCases) ? data.testCases : [];
          var factory = new Function(
            'console',
            userSrc + (fnName ? '; return typeof ' + fnName + ' === "function" ? ' + fnName + ' : null;' : '; return null;')
          );
          var targetFn = factory(console);

          if (fnName && typeof targetFn !== 'function') {
            self.postMessage({
              type: 'result',
              ran: true,
              passedCount: 0,
              totalCount: testCases.length,
              timedOut: false,
              error: 'Function "' + fnName + '" was not found in your code.',
              logs: logs,
              results: [],
            });
            return;
          }

          var results = [];
          var passedCount = 0;
          for (var c = 0; c < testCases.length; c++) {
            var tc = testCases[c];
            var args = Array.isArray(tc.inputArgs) ? tc.inputArgs : [];
            try {
              var actual = targetFn ? targetFn.apply(null, args) : undefined;
              var pass = deepEqual(actual, tc.expected);
              if (pass) passedCount++;
              results.push({
                label: tc.label || ('Check #' + (c + 1)),
                passed: pass,
                actual: actual === undefined ? 'undefined' : actual,
                expected: tc.expected === undefined ? 'undefined' : tc.expected,
              });
            } catch (callErr) {
              results.push({
                label: tc.label || ('Check #' + (c + 1)),
                passed: false,
                actual: 'Error: ' + (callErr && callErr.message ? callErr.message : String(callErr)),
                expected: tc.expected,
              });
            }
          }

          self.postMessage({
            type: 'result',
            ran: true,
            passedCount: passedCount,
            totalCount: testCases.length,
            timedOut: false,
            error: null,
            logs: logs,
            results: results,
          });
        } catch (err) {
          self.postMessage({
            type: 'result',
            ran: true,
            passedCount: 0,
            totalCount: Array.isArray(data.testCases) ? data.testCases.length : 0,
            timedOut: false,
            error: err && err.message ? err.message : String(err),
            logs: logs,
            results: [],
          });
        }
      };
    \`;
  }

  window.addEventListener('message', function (ev) {
    var req = ev.data || {};
    if (!req.runId) return;

    if (req.mode === 'probe') {
      var originVal = String(window.location.origin);
      var cookieBlocked = false;
      try {
        document.cookie = 'rz_test=1';
        cookieBlocked = document.cookie.indexOf('rz_test=1') === -1;
      } catch (_) {
        cookieBlocked = true;
      }
      var lsBlocked = false;
      try {
        window.localStorage.setItem('rz_test', '1');
      } catch (_) {
        lsBlocked = true;
      }
      var parentDocBlocked = false;
      try {
        void window.parent.document.title;
      } catch (_) {
        parentDocBlocked = true;
      }

      var blob = new Blob([buildWorkerSource()], { type: 'application/javascript' });
      var blobUrl = URL.createObjectURL(blob);
      var w = new Worker(blobUrl);
      var probeTimer = setTimeout(function () {
        w.terminate();
        URL.revokeObjectURL(blobUrl);
        window.parent.postMessage({
          runId: req.runId,
          origin: originVal,
          cookieBlocked: cookieBlocked,
          localStorageBlocked: lsBlocked,
          parentAccessBlocked: parentDocBlocked,
          workerTimeout: true,
        }, '*');
      }, 1200);
      w.onmessage = function (we) {
        clearTimeout(probeTimer);
        w.terminate();
        URL.revokeObjectURL(blobUrl);
        window.parent.postMessage({
          runId: req.runId,
          origin: originVal,
          cookieBlocked: cookieBlocked,
          localStorageBlocked: lsBlocked,
          parentAccessBlocked: parentDocBlocked,
          fetchDisabledInWorker: Boolean(we.data && we.data.fetchDisabled),
          xhrDisabledInWorker: Boolean(we.data && we.data.xhrDisabled),
        }, '*');
      };
      w.postMessage({ probeOnly: true });
      return;
    }

    var timeoutMs = Math.max(200, Number(req.timeoutMs) || 2000);
    var total = Array.isArray(req.testCases) ? req.testCases.length : 0;
    var workerBlob = new Blob([buildWorkerSource()], { type: 'application/javascript' });
    var workerUrl = URL.createObjectURL(workerBlob);
    var worker;
    var finished = false;

    function finish(payload) {
      if (finished) return;
      finished = true;
      if (timerId) clearTimeout(timerId);
      if (worker) {
        try { worker.terminate(); } catch (_) {}
      }
      try { URL.revokeObjectURL(workerUrl); } catch (_) {}
      window.parent.postMessage(Object.assign({ runId: req.runId }, payload), '*');
    }

    try {
      worker = new Worker(workerUrl);
    } catch (workerErr) {
      finish({
        ran: false,
        passedCount: 0,
        totalCount: total,
        timedOut: false,
        error: 'Sandbox worker blocked: ' + (workerErr && workerErr.message ? workerErr.message : String(workerErr)),
        logs: [],
        results: [],
      });
      return;
    }

    var timerId = setTimeout(function () {
      finish({
        ran: true,
        passedCount: 0,
        totalCount: total,
        timedOut: true,
        error: 'Timed out after ' + timeoutMs + 'ms (possible infinite loop).',
        logs: [],
        results: [],
      });
    }, timeoutMs);

    worker.onmessage = function (workerEv) {
      finish(workerEv.data || {});
    };
    worker.onerror = function (errEv) {
      finish({
        ran: true,
        passedCount: 0,
        totalCount: total,
        timedOut: false,
        error: errEv && errEv.message ? errEv.message : 'Worker syntax or runtime error.',
        logs: [],
        results: [],
      });
    };

    worker.postMessage({
      code: req.code || '',
      functionName: req.functionName || '',
      testCases: req.testCases || [],
    });
  });
})();
</script>
</body>
</html>`;

function executeInsideOpaqueIframe(payload, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const runId = `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('data-testid', 'cs-sandbox-iframe');
    iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;opacity:0;';
    iframe.srcdoc = SANDBOX_SRCDOC;

    let settled = false;
    let failsafeTimer = null;

    const cleanup = () => {
      if (failsafeTimer) clearTimeout(failsafeTimer);
      window.removeEventListener('message', onMessage);
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    const done = (res) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(res);
    };

    const onMessage = (ev) => {
      if (ev.source !== iframe.contentWindow) return;
      if (!ev.data || ev.data.runId !== runId) return;
      done(ev.data);
    };

    window.addEventListener('message', onMessage);

    failsafeTimer = setTimeout(() => {
      done({
        ran: true,
        passedCount: 0,
        totalCount: Array.isArray(payload.testCases) ? payload.testCases.length : 0,
        timedOut: true,
        error: `Timed out after ${timeoutMs}ms (possible infinite loop).`,
        logs: [],
        results: [],
      });
    }, timeoutMs + 700);

    iframe.onload = () => {
      try {
        iframe.contentWindow.postMessage({ ...payload, runId, timeoutMs }, '*');
      } catch (err) {
        done({
          ran: false,
          passedCount: 0,
          totalCount: 0,
          timedOut: false,
          error: err?.message || 'Could not post code to sandbox.',
          logs: [],
          results: [],
        });
      }
    };

    document.body.appendChild(iframe);
  });
}

export async function runCodeInSandbox({
  code = '',
  functionName = '',
  testCases = [],
  timeoutMs = 2000,
}) {
  return executeInsideOpaqueIframe(
    {
      mode: 'run',
      code: String(code || ''),
      functionName: String(functionName || ''),
      testCases: Array.isArray(testCases) ? testCases : [],
    },
    timeoutMs
  );
}

export async function runSnippetInSandbox({ code = '', timeoutMs = 2000 } = {}) {
  const res = await runCodeInSandbox({
    code: String(code || ''),
    functionName: '',
    testCases: [],
    timeoutMs,
  });
  return {
    ok: Boolean(res.ran) && !res.error && !res.timedOut,
    output: Array.isArray(res.logs) ? res.logs.join('\n') : '',
    logs: Array.isArray(res.logs) ? res.logs : [],
    error: res.error || null,
    timedOut: Boolean(res.timedOut),
    sandboxVersion: 'iframe-worker-v1',
  };
}

export async function probeSandboxIsolation() {
  return executeInsideOpaqueIframe({ mode: 'probe', testCases: [] }, 1500);
}

if (typeof window !== 'undefined') {
  window.__csSandboxRunner = { runCodeInSandbox, runSnippetInSandbox, probeSandboxIsolation };
}
