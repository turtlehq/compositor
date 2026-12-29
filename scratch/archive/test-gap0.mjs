import { spawn } from 'child_process';
import fs from 'fs';

const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless',
  '--remote-debugging-port=9342',
  '--window-size=1200,800',
  'http://localhost:7777'
]);

await new Promise(r => setTimeout(r, 1500));

try {
  const res = await fetch('http://127.0.0.1:9342/json');
  const tabs = await res.json();
  const page = tabs.find(t => t.url.includes('localhost:7777'));
  const ws = new globalThis.WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 1;
  function send(method, params) {
    return new Promise(resolve => {
      const msgId = id++;
      const handler = (event) => {
        const data = JSON.parse(event.data);
        if (data.id === msgId) {
          ws.removeEventListener('message', handler);
          resolve(data.result);
        }
      };
      ws.addEventListener('message', handler);
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  await send('Runtime.evaluate', {
    expression: `(() => {
      document.documentElement.style.setProperty('--hl-tab-gap', '0px');
      document.documentElement.style.setProperty('--tab-gap', '0px');
      const style = document.createElement('style');
      style.textContent = \`
        .horizon-layout-tabgroup__tab-bar,
        .tabrow {
          gap: 0px !important;
        }
        .horizon-layout-tabgroup__tabs {
          gap: 0px !important;
        }
        .horizon-layout-tabgroup__tab-add {
          margin-left: -1px !important;
        }
      \`;
      document.head.appendChild(style);
    })()`
  });

  await new Promise(r => setTimeout(r, 500));

  const screenshotRes = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/tmp/horizon_test_gap0.png', Buffer.from(screenshotRes.data, 'base64'));
  console.log('Saved /tmp/horizon_test_gap0.png');

  ws.close();
} finally {
  proc.kill();
}
