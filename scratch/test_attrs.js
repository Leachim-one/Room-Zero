import { spawn } from 'child_process';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9226',
    '--no-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ]);

  await new Promise(r => setTimeout(r, 2000));

  try {
    const targetRes = await fetch('http://localhost:9226/json/new?about:blank', { method: 'PUT' });
    const target = await targetRes.json();

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(r => ws.onopen = r);

    let id = 1;
    const send = (method, params = {}) => new Promise((resolve) => {
      const msgId = id++;
      const handler = (e) => {
        const data = JSON.parse(e.data);
        if (data.id === msgId) {
          ws.removeEventListener('message', handler);
          resolve(data.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });

    // Test getContext with different attribute combinations
    const evalRes = await send('Runtime.evaluate', {
      expression: `
        (() => {
          const results = {};
          
          const testOpts = [
            { name: 'default', opts: {} },
            { name: 'antialias_only', opts: { antialias: true } },
            { name: 'high_perf_only', opts: { powerPreference: 'high-performance' } },
            { name: 'alpha_false_only', opts: { alpha: false } },
            { name: 'all_three', opts: { antialias: true, alpha: false, powerPreference: 'high-performance' } },
          ];

          for (const t of testOpts) {
            const canvas = document.createElement('canvas');
            canvas.width = 400;
            canvas.height = 280;
            const gl2 = canvas.getContext('webgl2', t.opts);
            const gl1 = canvas.getContext('webgl', t.opts);
            const activeGL = gl2 || gl1;
            const prec = activeGL ? activeGL.getShaderPrecisionFormat(activeGL.VERTEX_SHADER, activeGL.HIGH_FLOAT) : null;
            results[t.name] = {
              hasGL: !!activeGL,
              isGL2: !!gl2,
              hasPrec: !!prec,
              precision: prec ? prec.precision : null
            };
          }

          return results;
        })()
      `,
      returnByValue: true
    });

    console.log('Results:', JSON.stringify(evalRes.result.value, null, 2));
    ws.close();
  } catch (e) {
    console.error(e);
  } finally {
    try { chrome.kill(); } catch (e) {}
  }
}

main();
