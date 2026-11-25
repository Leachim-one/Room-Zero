import { spawn } from 'child_process';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9225',
    '--no-sandbox',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
  ]);

  await new Promise(r => setTimeout(r, 2000));

  try {
    const targetRes = await fetch('http://localhost:9225/json/new?about:blank', { method: 'PUT' });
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

    const evalRes = await send('Runtime.evaluate', {
      expression: `
        (() => {
          const c1 = document.createElement('canvas');
          const gl2 = c1.getContext('webgl2');
          let gl2Prec = null;
          if (gl2) {
            const p = gl2.getShaderPrecisionFormat(gl2.VERTEX_SHADER, gl2.HIGH_FLOAT);
            gl2Prec = p ? p.precision : 'p is null';
          }

          const c2 = document.createElement('canvas');
          const gl1 = c2.getContext('webgl');
          let gl1Prec = null;
          if (gl1) {
            const p = gl1.getShaderPrecisionFormat(gl1.VERTEX_SHADER, gl1.HIGH_FLOAT);
            gl1Prec = p ? p.precision : 'p is null';
          }

          return {
            hasWebGL2: !!gl2,
            gl2Prec,
            hasWebGL1: !!gl1,
            gl1Prec
          };
        })()
      `,
      returnByValue: true
    });

    console.log('Result:', evalRes.result.value);
    ws.close();
  } catch (e) {
    console.error(e);
  } finally {
    try { chrome.kill(); } catch (e) {}
  }
}

main();
