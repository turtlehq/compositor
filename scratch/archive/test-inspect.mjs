import { spawn } from 'child_process';

const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless',
  '--remote-debugging-port=9334',
  'http://localhost:7777'
]);

await new Promise(r => setTimeout(r, 1200));

try {
  const res = await fetch('http://127.0.0.1:9334/json');
  const tabs = await res.json();
  const page = tabs.find(t => t.url.includes('localhost:7777'));
  if (!page) {
    console.log('page not found');
  } else {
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

    const evalRes = await send('Runtime.evaluate', {
      expression: `(() => {
        const tabBars = Array.from(document.querySelectorAll('.horizon-layout-tabgroup__tab-bar'));
        return tabBars.map(tb => {
          const text = tb.textContent.trim().replace(/\\s+/g, ' ');
          const cs = window.getComputedStyle(tb);
          const rect = tb.getBoundingClientRect();
          const pane = tb.closest('.horizon-layout-split__pane');
          const paneCs = pane ? window.getComputedStyle(pane) : null;
          const body = tb.nextElementSibling;
          const bodyCs = body ? window.getComputedStyle(body) : null;
          return {
            text: text.slice(0, 30),
            tabBar: {
              borderTop: cs.borderTop,
              borderBottom: cs.borderBottom,
              rect: { top: rect.top, height: rect.height, bottom: rect.bottom }
            },
            body: bodyCs ? {
              borderTop: bodyCs.borderTop,
              borderBottom: bodyCs.borderBottom,
              rect: body.getBoundingClientRect()
            } : null,
            pane: pane ? {
              marginTop: paneCs.marginTop,
              borderTop: paneCs.borderTop,
              borderBottom: paneCs.borderBottom,
              rect: pane.getBoundingClientRect()
            } : null
          };
        });
      })()`,
      returnByValue: true
    });
    console.log(JSON.stringify(evalRes.result.value, null, 2));
    ws.close();
  }
} finally {
  proc.kill();
}
