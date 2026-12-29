import { spawn } from 'child_process';
import fs from 'fs';

const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless',
  '--remote-debugging-port=9340',
  '--window-size=1200,800',
  'http://localhost:7777'
]);

await new Promise(r => setTimeout(r, 1500));

try {
  const res = await fetch('http://127.0.0.1:9340/json');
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

  // Inject CSS patch and add tabs, then select first tab so overflow is on right
  await send('Runtime.evaluate', {
    expression: `(async () => {
      const style = document.createElement('style');
      style.id = 'test-patch';
      style.textContent = \`
        /* 1. Tab bar top border */
        .horizon-layout-tabgroup__tab-bar,
        .tabrow {
          border-top: 1px solid var(--hl-frame) !important;
        }

        /* 2. Overflow scroll indicators: add left border, remove bottom border */
        .horizon-layout-tabgroup__tab-scroll {
          border: 1px solid var(--hl-frame) !important;
          border-bottom: none !important;
        }
        .horizon-layout-tabgroup__tab-scroll--left {
          border-left: 1px solid var(--hl-frame) !important;
          box-shadow: 4px 0 8px -2px rgb(0 0 0 / 0.5) !important;
        }
        .horizon-layout-tabgroup__tab-scroll--right {
          border-left: 1px solid var(--hl-frame) !important;
          box-shadow: -4px 0 8px -2px rgb(0 0 0 / 0.5) !important;
        }

        /* 3. + button left border */
        .horizon-layout-tabgroup__tab-add,
        .tab.add {
          border-left: 1px solid var(--hl-frame) !important;
          border-radius: 0 !important;
          height: calc(var(--hl-tab-h) + 1px) !important;
          margin-bottom: 0 !important;
        }

        /* 4. Tab bar drag handle */
        .horizon-layout-tabgroup__tab-bar-drag {
          min-width: 0 !important;
        }
      \`;
      document.head.appendChild(style);

      // Add tabs to Terminal pane
      const allTabBars = document.querySelectorAll('.horizon-layout-tabgroup__tab-bar');
      const termTb = allTabBars[allTabBars.length - 1];
      const addBtn = termTb.querySelector('.horizon-layout-tabgroup__tab-add');
      for (let i = 0; i < 10; i++) {
        addBtn.click();
        await new Promise(r => setTimeout(r, 50));
      }

      // Click the first tab
      const firstTab = termTb.querySelector('.horizon-layout-tabgroup__tab');
      firstTab.click();
    })()`,
    awaitPromise: true
  });

  await new Promise(r => setTimeout(r, 600));

  const screenshotRes = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('/tmp/horizon_test_overflow_right.png', Buffer.from(screenshotRes.data, 'base64'));
  console.log('Saved /tmp/horizon_test_overflow_right.png');

  ws.close();
} finally {
  proc.kill();
}
