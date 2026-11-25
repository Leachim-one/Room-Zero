import { spawn } from 'child_process';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testFlags(flags) {
  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9223',
    '--no-sandbox',
    ...flags,
  ]);

  await new Promise(r => setTimeout(r, 2000));

  try {
    const res = await fetch('http://localhost:9223/json/version');
    const version = await res.json();
    
    const targetRes = await fetch('http://localhost:9223/json/new?about:blank', { method: 'PUT' });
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
          const canvas = document.createElement('canvas');
          const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
          if (!gl) return { hasGL: false };
          const prec = gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT);
          return {
            hasGL: true,
            hasPrec: !!prec,
            precision: prec ? prec.precision : null
          };
        })()
      `,
      returnByValue: true
    });

    console.log('Flags:', flags.join(' '), '=>', evalRes.result.value);
    ws.close();
  } catch (e) {
    console.error('Error with flags:', flags, e.message);
  } finally {
    try { chrome.kill(); } catch (e) {}
  }
}

async function main() {
  await testFlags([]);
  await testFlags(['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle']);
  await testFlags(['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=d3d11']);
  await testFlags(['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=swiftshader']);
}

main();
