// 타이틀 굴절 파동과 로그인 전환을 로컬 HTTP 환경의 Chrome에서 확인합니다.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'utu-title-check-'));
const chromePath = process.env.UTU_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((request, response) => {
    const requested = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const target = path.resolve(root, '.' + requested);
    if (!target.startsWith(root) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
        response.writeHead(404).end();
        return;
    }
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
    response.setHeader('Content-Type', types[path.extname(target)] || 'application/octet-stream');
    fs.createReadStream(target).pipe(response);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
let browser;
let socket;
const pending = new Map();
let id = 0;
const exceptions = [];
const deadline = setTimeout(() => { console.error('브라우저 검사 시간 초과'); process.exit(1); }, 60000);

try {
    browser = spawn(chromePath, [
        '--headless=new', '--no-first-run', '--disable-extensions', '--no-default-browser-check',
        '--autoplay-policy=no-user-gesture-required', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--remote-debugging-port=0', `--user-data-dir=${temporary}`, '--window-size=800,600', 'about:blank'
    ], { windowsHide: true, stdio: 'ignore' });
    browser.on('error', error => { console.error(error.message); process.exit(1); });
    const portFile = path.join(temporary, 'DevToolsActivePort');
    for (let i = 0; i < 60 && !fs.existsSync(portFile); i++) await delay(100);
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(result => result.json());
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
        if (!message.id || !pending.has(message.id)) return;
        const { resolve, reject, timer } = pending.get(message.id);
        clearTimeout(timer);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const requestId = ++id;
        const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(`검사 응답 시간 초과: ${method}`)); }, 20000);
        pending.set(requestId, { resolve, reject, timer });
        socket.send(JSON.stringify({ id: requestId, method, params }));
    });
    const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
        return result.result.value;
    };
    const until = async expression => {
        for (let i = 0; i < 60; i++) {
            try { if (await evaluate(expression)) return; } catch { /* 페이지 전환 중에는 다시 확인합니다. */ }
            await delay(60);
        }
        throw new Error(`상태 확인 시간 초과: ${expression}`);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.__titleProbe = { frames: 0, errors: [], nonBlack: false };
        const originalContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            if (location.search.includes('fallback') && /^webgl/.test(type)) return null;
            return originalContext.call(this, type, ...args);
        };
        const originalDraw = WebGLRenderingContext.prototype.drawArrays;
        WebGLRenderingContext.prototype.drawArrays = function(...args) {
            originalDraw.apply(this, args);
            if (!this.canvas.classList.contains('title-distortion-canvas')) return;
            __titleProbe.frames++;
            const error = this.getError();
            if (error) __titleProbe.errors.push(error);
            if (__titleProbe.frames === 1) {
                const pixel = new Uint8Array(4);
                this.readPixels(this.canvas.width >> 1, this.canvas.height >> 1, 1, 1, this.RGBA, this.UNSIGNED_BYTE, pixel);
                __titleProbe.nonBlack = pixel[0] + pixel[1] + pixel[2] > 0;
            }
        };
    ` });
    console.log('실제 타이틀 페이지 로딩');
    await send('Page.navigate', { url });
    await until(`typeof titleRippleEffect !== 'undefined' && document.getElementById('titleBackgroundVideo').readyState >= 2`);
    assert.equal(await evaluate('titleRippleEffect.isAvailable()'), true, 'WebGL 초기화 실패');
    assert.equal(await evaluate('__titleProbe.frames'), 0, '입력 전에는 렌더링하지 않아야 합니다.');

    // 검수용으로만 재생 시간을 늘려 굴절 중간 프레임을 확보합니다.
    await evaluate('titleRippleEffect.play(280, 260, 7000)');
    await until('__titleProbe.frames >= 3');
    await delay(450);
    const screenshot = await send('Page.captureScreenshot', { format: 'png' });
    const screenshotPath = path.join(temporary, 'distortion.png');
    fs.writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'));
    const rendering = await evaluate('({...__titleProbe})');
    assert.equal(rendering.nonBlack, true, '영상 텍스처가 검게 렌더링됐습니다.');
    assert.deepEqual(rendering.errors, [], 'WebGL 오류 발생');
    await evaluate('titleRippleEffect.stop()');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 280, y: 260 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(`gameState === 'login'`);
    const login = await evaluate(`({ paused: titleBackgroundVideo.paused, background: titleScreen.classList.contains('title-login-background'), blur: getComputedStyle(loginScreen).backdropFilter, active: titleRippleEffect.canvas.dataset.active })`);
    assert.deepEqual(login, { paused: true, background: true, blur: 'blur(8px)', active: 'false' });

    console.log('WebGL과 터치 전환 통과, 미지원 상황 검사');
    await send('Page.navigate', { url: url + '?fallback' });
    await until(`typeof titleRippleEffect !== 'undefined' && document.getElementById('titleBackgroundVideo').readyState >= 2`);
    assert.equal(await evaluate('titleRippleEffect.isAvailable()'), false);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 200, y: 200, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 200, y: 200, button: 'left', clickCount: 1 });
    assert.equal(await evaluate(`titleScreen.classList.contains('title-fallback-distortion')`), true);
    await until(`gameState === 'login'`);
    assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
    console.log(JSON.stringify({ result: '검사 통과', rendering, login, fallback: '대체 효과와 로그인 전환 통과', screenshotPath }));
    socket.send(JSON.stringify({ id: ++id, method: 'Browser.close' }));
} finally {
    clearTimeout(deadline);
    for (const entry of pending.values()) clearTimeout(entry.timer);
    socket?.close();
    server.closeAllConnections();
    server.close();
    await delay(300);
    browser?.kill();
}
