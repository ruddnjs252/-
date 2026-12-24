// 타이틀 효과·음악 재생·로그인 전환을 로컬 HTTP 환경의 Chrome에서 확인합니다.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { checkLobby } from './lobby-checks.mjs';
import { checkTitleTransition } from './title-transition-checks.mjs';
import { checkPlayerMotion } from './player-motion-checks.mjs';
import { checkPracticeRoom } from './practice-checks.mjs';
import { checkMapTool } from './map-tool-checks.mjs';
import { checkMapEditor } from './map-editor-checks.mjs';
import { checkMapPatterns } from './map-pattern-checks.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'utu-title-check-'));
const chromePath = process.env.UTU_CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const blockAutoplay = process.argv.includes('--block-autoplay');
const musicOnly = process.argv.includes('--music-only');
const musicIntegration = process.argv.includes('--music-integration');
const lobbyOnly = process.argv.includes('--lobby');
const titleOnly = process.argv.includes('--title-transition');
const playerOnly = process.argv.includes('--player-motion');
const practiceOnly = process.argv.includes('--practice');
const healthOnly = process.argv.includes('--health');
const shieldOnly = process.argv.includes('--shield');
const mapToolOnly = process.argv.includes('--map-tool');
const patternOnly = process.argv.includes('--patterns') || process.argv.includes('--patterns-file');
const editorFileOnly = process.argv.includes('--editor-file') || process.argv.includes('--patterns-file');
const editorOnly = process.argv.includes('--editor') || editorFileOnly || patternOnly;
const goblinOnly = process.argv.includes('--goblin');
const cameraOnly = process.argv.includes('--practice-camera');
const charactersOnly = process.argv.includes('--practice-characters');
const server = http.createServer((request, response) => {
    const requested = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (musicOnly && requested === '/index.html') {
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        response.end(`<!doctype html><html lang="ko"><body>
            <video id="titleBackgroundVideo" muted autoplay style="width:320px;height:180px" src="assets/intro/title.mp4"></video>
            <button data-intro-music-control="true">음악 준비 중</button>
            <script src="js/intro-music.js"></script><script>
            let gameState = 'title';
            const introMusicButton = document.querySelector('button');
            const introMusic = createIntroMusic({tracks:['assets/audio/intro-01.mp3','assets/audio/intro-02.mp3'],onStateChange(state){introMusicButton.dataset.state=state;introMusicButton.textContent=state;}});
            introMusicButton.onclick=()=>introMusic.toggle();
            </script></body></html>`);
        return;
    }
    const target = path.resolve(root, '.' + requested);
    if (!target.startsWith(root) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
        response.writeHead(404).end();
        return;
    }
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg' };
    response.setHeader('Content-Type', types[path.extname(target)] || 'application/octet-stream');
    const size = fs.statSync(target).size;
    response.setHeader('Accept-Ranges', 'bytes');
    if (request.headers.range) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range);
        if (!match) { response.writeHead(416).end(); return; }
        const start = Number(match[1]);
        const end = match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
        if (start > end || start >= size) { response.writeHead(416).end(); return; }
        response.writeHead(206, { 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
        fs.createReadStream(target, { start, end }).pipe(response);
        return;
    }
    response.setHeader('Content-Length', size);
    fs.createReadStream(target).pipe(response);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = editorFileOnly ? pathToFileURL(path.join(root, 'index.html')).href : `http://127.0.0.1:${server.address().port}/index.html`;
let browser;
let socket;
const pending = new Map();
let id = 0;
let pageLoaded = false;
const exceptions = [];
const deadline = setTimeout(() => {
    console.error('브라우저 검사 시간 초과');
    browser?.kill();
    process.exit(1);
}, lobbyOnly || practiceOnly ? 180000 : 90000);

try {
    browser = spawn(chromePath, [
        '--headless=new', '--no-first-run', '--disable-extensions', '--no-default-browser-check',
        '--mute-audio',
        '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
        blockAutoplay ? '--autoplay-policy=document-user-activation-required' : '--autoplay-policy=no-user-gesture-required',
        '--remote-debugging-port=0', `--user-data-dir=${temporary}`, '--window-size=800,600', 'about:blank'
    ], { windowsHide: true, stdio: 'ignore' });
    browser.on('error', error => { console.error(error.message); process.exit(1); });
    const portFile = path.join(temporary, 'DevToolsActivePort');
    let port;
    for (let i = 0; i < 60; i++) {
        try {
            const value = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
            if (/^\d+$/.test(value)) { port = value; break; }
        } catch (error) {
            if (!['ENOENT', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
        }
        await delay(100);
    }
    if (!port) throw new Error('Chrome 검사 포트가 준비되지 않았습니다.');
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(result => result.json());
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    socket.onmessage = event => {
        const message = JSON.parse(event.data);
        if (message.method === 'Page.domContentEventFired') pageLoaded = true;
        if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
        if (!message.id || !pending.has(message.id)) return;
        const { resolve, reject, timer } = pending.get(message.id);
        clearTimeout(timer);
        pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const requestId = ++id;
        const timer = setTimeout(() => { pending.delete(requestId); reject(new Error(`검사 응답 시간 초과: ${method} ${(params.expression || '').slice(0, 120)}`)); }, 20000);
        pending.set(requestId, { resolve, reject, timer });
        socket.send(JSON.stringify({ id: requestId, method, params }));
    });
    const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
        return result.result.value;
    };
    const navigate = async destination => {
        pageLoaded = false;
        await send('Page.navigate', { url: destination });
        for (let attempt = 0; attempt < 100 && !pageLoaded; attempt++) await delay(50);
        assert.equal(pageLoaded, true, '페이지 로딩이 완료되지 않았습니다.');
    };
    const until = async expression => {
        await evaluate(`new Promise((resolve, reject) => {
            const started = performance.now();
            function check() {
                try { if (${expression}) { resolve(true); return; } } catch {}
                if (performance.now() - started > 8000) { reject(new Error('상태 확인 시간 초과')); return; }
                setTimeout(check, 50);
            }
            check();
        })`);
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        if (${patternOnly}) {
            const originalAddEventListener = window.addEventListener;
            window.addEventListener = function(type, ...args) {
                if (type === 'beforeunload') return;
                return originalAddEventListener.call(this, type, ...args);
            };
        }
        window.__titleWebglCalls = 0;
        const originalContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            if (/^webgl/.test(type)) __titleWebglCalls++;
            if ((location.search.includes('fallback') || ${musicIntegration} || ${lobbyOnly}) && /^webgl/.test(type)) return null;
            return originalContext.call(this, type, ...args);
        };
        if (${playerOnly} || ${practiceOnly} || ${healthOnly} || ${shieldOnly} || ${mapToolOnly} || ${editorOnly}) {
            // 검사용 가상 시계로 프레임을 직접 진행해 공중 자세를 정확하게 확인합니다.
            window.__motionOriginalRAF = window.requestAnimationFrame.bind(window);
            window.requestAnimationFrame = () => 0;
        }
        if (${lobbyOnly} || ${titleOnly} || ${playerOnly} || ${practiceOnly} || ${healthOnly} || ${shieldOnly} || ${mapToolOnly} || ${editorOnly}) {
            const originalPlay = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function() {
                if (this instanceof HTMLAudioElement) return Promise.reject(new DOMException('검사 중 음악 출력 생략', 'NotAllowedError'));
                return originalPlay.call(this);
            };
        }
    ` });
    console.log('실제 타이틀 페이지 로딩');
    await navigate(url);
    await until(`typeof introMusic !== 'undefined' && document.getElementById('titleBackgroundVideo').readyState >= 2`);
    if (editorOnly) {
        const capture = process.argv.includes('--screenshot') ? async name => {
            await delay(600);const result=await send('Page.captureScreenshot',{format:'png'});
            const target=path.join(temporary,name+'.png');fs.writeFileSync(target,Buffer.from(result.data,'base64'));console.log(`화면: ${target}`);
        } : null;
        const result=patternOnly
            ? await checkMapPatterns({send,evaluate,until,navigate,url,downloadDir:temporary,capture})
            : await checkMapEditor({send,evaluate,until,downloadDir:temporary,capture});
        assert.deepEqual(exceptions,[],'브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify(result));
    } else if (mapToolOnly) {
        const capture = process.argv.includes('--screenshot') ? async name => {
            await delay(600);
            const result=await send('Page.captureScreenshot',{format:'png'});
            const target=path.join(temporary,name+'.png');
            fs.writeFileSync(target,Buffer.from(result.data,'base64'));
            console.log(`화면: ${target}`);
        } : null;
        const result=await checkMapTool({send,evaluate,until,capture});
        assert.deepEqual(exceptions,[],'브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify(result));
    } else if (shieldOnly) {
        await until('playerSprites.loaded');
        await evaluate(`gameState='lobby';enterPracticeRoom();
            player.currentHp=10;player.bonusHp=2;
            player.equipment.chest={id:'shield-test',baseId:'armor_iron',sockets:[null,null]};
            updatePlayerTotalStats();practiceState.ai=true;
            const enemy=getCombatEnemies()[0];enemy.x=player.x;enemy.y=player.y;enemy.attackWait=0;
            window.__shieldSnapshot=()=>{
                const canvas=document.createElement('canvas');canvas.width=250;canvas.height=120;
                const context=canvas.getContext('2d'),originalPath=heartPath,originalStroke=context.stroke;
                const covers=[];let cracks=0;
                try {
                    heartPath=function(c,x,y,size){if(size===24)covers.push(x);return originalPath(c,x,y,size)};
                    context.stroke=function(...args){if(this.strokeStyle==='#222222'&&this.lineWidth===1.5)cracks++;return originalStroke.apply(this,args)};
                    drawHealthHud(context,0,0);
                } finally {heartPath=originalPath;context.stroke=originalStroke}
                return {red:player.currentHp,yellow:player.bonusHp,shields:getArmorShields(player.equipment.chest).map(s=>s.remaining),covers,cracks};
            };
            window.__oneGoblinHit=()=>{const m=getCombatEnemies()[0];m.x=player.x;m.y=player.y;m.attackWait=0;updatePracticeRoom(1);return __shieldSnapshot()};`);
        const initial=await evaluate('__shieldSnapshot()');
        assert.deepEqual(initial,{red:10,yellow:2,shields:[1,1,1],covers:[8,31,54],cracks:0});
        const captureShield = async name => {
            if (!process.argv.includes('--screenshot')) return;
            await evaluate('gameLoop(performance.now())');
            const result=await send('Page.captureScreenshot',{format:'png'});
            const target=path.join(temporary,name+'.png');
            fs.writeFileSync(target,Buffer.from(result.data,'base64'));
            console.log(`방어막 화면: ${target}`);
        };
        const hits=[];
        for (let i=0;i<15;i++) {
            hits.push(await evaluate('__oneGoblinHit()'));
            if (i===4) await captureShield('shield-broken');
        }
        console.log('고블린 피격별 상태:',JSON.stringify(hits));
        for (let i=0;i<4;i++) assert.deepEqual(hits[i],{red:9-i,yellow:2,shields:[1,1,1],covers:[8,31,54],cracks:0},'방어막 없는 하트부터 반 칸씩 소모');
        assert.deepEqual(hits[4],{red:6,yellow:2,shields:[1,1,0],covers:[8,31],cracks:0},'첫 방어막 파괴');
        assert.deepEqual(hits[5],{red:5,yellow:2,shields:[1,1,0],covers:[8,31],cracks:0},'깨진 방어막 아래 하트가 다음 피해를 받음');
        assert.deepEqual(hits[6],{red:4,yellow:2,shields:[1,1,0],covers:[8,31],cracks:0});
        assert.deepEqual(hits[7],{red:4,yellow:2,shields:[1,0,0],covers:[8],cracks:0});
        assert.deepEqual(hits[8],{red:3,yellow:2,shields:[1,0,0],covers:[8],cracks:0});
        assert.deepEqual(hits[9],{red:2,yellow:2,shields:[1,0,0],covers:[8],cracks:0});
        assert.deepEqual(hits[10],{red:2,yellow:2,shields:[0,0,0],covers:[],cracks:0});
        assert.deepEqual(hits[11],{red:2,yellow:1,shields:[0,0,0],covers:[],cracks:0});
        assert.deepEqual(hits[12],{red:2,yellow:0,shields:[0,0,0],covers:[],cracks:0});
        assert.deepEqual(hits[13],{red:1,yellow:0,shields:[0,0,0],covers:[],cracks:0});
        assert.deepEqual(hits[14],{red:0,yellow:0,shields:[0,0,0],covers:[],cracks:0});
        await evaluate(`player.currentHp=6;player.bonusHp=2;player.heartLayout=null;player.equipment.chest={id:'shield-test-3',baseId:'armor_iron',sockets:[{baseId:'scroll_protection',level:3},null]};updatePlayerTotalStats()`);
        const cracked=await evaluate('__oneGoblinHit()');
        await captureShield('shield-cracked');
        assert.deepEqual(cracked,{red:6,yellow:2,shields:[3,3,2],covers:[8,31,54],cracks:1});
        const stillCracked=await evaluate('__oneGoblinHit()');
        assert.deepEqual(stillCracked,{red:6,yellow:2,shields:[3,3,1],covers:[8,31,54],cracks:1});
        const broken=await evaluate('__oneGoblinHit()');
        assert.deepEqual(broken,{red:6,yellow:2,shields:[3,3,0],covers:[8,31],cracks:0});
        assert.deepEqual(exceptions,[]);
        console.log('연습장 한 대씩 피격: 방어막 없는 하트 우선, 방어막 파괴와 금 표시 통과');
    } else if (healthOnly) {
        await until('playerSprites.loaded');
        await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
        await evaluate(`resizeCanvas();gameState='lobby';titleScreen.style.display='none';loginScreen.style.display='none';animScreen.style.display='none';lobbyScreen.classList.remove('hidden-screen');openPreparationLobby()`);
        const previewBefore = await evaluate(`(()=>{const c=document.getElementById('preparationHealthCanvas');return {label:c.getAttribute('aria-label'),image:c.toDataURL(),old:!!document.querySelector('.preparation-health-track')};})()`);
        assert.equal(previewBefore.old,false,'기존 체력 막대 제거');
        assert.ok(previewBefore.label.includes('방어막 0/0개'));
        const armorDrag = await evaluate(`(()=>{const a=document.getElementById('item_armor_1').getBoundingClientRect(),b=document.querySelector('.slot-chest').getBoundingClientRect();return {from:{x:a.left+a.width*.4,y:a.top+a.height*.4},to:{x:b.left+b.width/2,y:b.top+b.height/2}};})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...armorDrag.from,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:armorDrag.from.x+12,y:armorDrag.from.y+12,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',...armorDrag.to,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...armorDrag.to,button:'left',clickCount:1});
        const previewEquipped = await evaluate(`(()=>{const c=document.getElementById('preparationHealthCanvas');return {item:player.equipment.chest?.baseId,label:c.getAttribute('aria-label'),image:c.toDataURL()};})()`);
        assert.equal(previewEquipped.item,'armor_iron');
        assert.ok(previewEquipped.label.includes('방어막 3/3개'));
        assert.notEqual(previewEquipped.image,previewBefore.image,'갑옷 장착 시 실제 하트 그림 갱신');
        if (process.argv.includes('--screenshot')) {
            const screenshot=await send('Page.captureScreenshot',{format:'png'});
            const screenshotPath=path.join(temporary,'preparation-health.png');
            fs.writeFileSync(screenshotPath,Buffer.from(screenshot.data,'base64'));
            console.log(`준비 화면: ${screenshotPath}`);
        }
        const enchantedPreview=await evaluate(`(()=>{const a=player.equipment.chest;a.sockets=[{baseId:'scroll_protection',level:2},null];updatePlayerTotalStats();return document.getElementById('preparationHealthCanvas').toDataURL();})()`);
        assert.notEqual(enchantedPreview,previewEquipped.image,'보호 인챈트의 방어막 색상 갱신');
        assert.ok((await evaluate(`(()=>{player.equipment.chest.shields[2].remaining=0;renderGridInventory();return document.getElementById('preparationHealthCanvas').getAttribute('aria-label');})()`)).includes('방어막 2/3개'));
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        assert.equal(await evaluate(`(()=>{const h=document.querySelector('.preparation-header').getBoundingClientRect(),c=document.getElementById('preparationHealthCanvas').getBoundingClientRect(),p=document.querySelector('.preparation-start').getBoundingClientRect();return c.left>=h.left&&c.right<=p.left&&p.right<=innerWidth;})()`),true,'작은 화면에서 하트와 플레이 버튼이 겹치지 않음');
        await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
        await evaluate(`(()=>{const a=player.equipment.chest;delete a.shields;a.sockets=[null,null];player.equipment.chest=null;personalStorage.push(a);updatePlayerTotalStats();renderGridInventory();})()`);
        assert.ok((await evaluate(`document.getElementById('preparationHealthCanvas').getAttribute('aria-label')`)).includes('방어막 0/0개'));
        await evaluate('closeUI()');
        assert.equal(await evaluate(`(()=>{spawnDungeonGoblins();return MAP_DATA.dungeon.goblins.every(g=>g.damage===1);})()`),true,'던전 고블린 공격력은 하트 반 칸');
        await evaluate(`gameState='lobby';enterPracticeRoom()`);
        assert.deepEqual(await evaluate(`({player:player.maxHp,monster:getCombatEnemies()[0].maxHp,attack:getPlayerAttack()})`), {player:10,monster:6,attack:.5});
        assert.deepEqual(await evaluate(`(()=>{const m=getCombatEnemies()[0];player.equipment.chest=null;player.bonusHp=0;player.currentHp=10;practiceState.ai=true;m.x=player.x;m.y=player.y;m.attackWait=0;updatePracticeRoom(1);practiceState.ai=false;const result={damage:m.damage,hp:player.currentHp};player.currentHp=10;return result;})()`),{damage:1,hp:9},'연습장에서 피격하면 빨간 하트 반 칸이 닳음');
        await evaluate(`choosePracticeWeapon('sword_basic');const m=getCombatEnemies()[0];m.x=player.x+45;m.y=player.y;attackTimer=0;executeBasicAttack(m.x,m.y)`);
        assert.deepEqual(await evaluate(`({attack:getPlayerAttack(),hp:getCombatEnemies()[0].hp,visible:getCombatEnemies()[0].healthVisibleUntil>performance.now()})`), {attack:1,hp:4,visible:true});
        assert.equal(await evaluate(`(()=>{const m=getCombatEnemies()[0];markEnemyHealthVisible(m,100);return m.healthVisibleUntil===2100;})()`),true);
        assert.deepEqual(await evaluate(`(()=>{
            const potion={id:'browser-potion',baseId:'potion_hp',count:1,rot:0,container:'main',gridX:0,gridY:1};
            myInventoryItems.push(potion);player.currentHp=6;assignConsumable(4,'potion_hp');
            window.dispatchEvent(new KeyboardEvent('keydown',{key:'5',code:'Digit5'}));
            return {hp:player.currentHp,remaining:myInventoryItems.some(i=>i.id==='browser-potion')};
        })()`),{hp:10,remaining:false});
        const consumed = await evaluate(`(()=>{
            const heart={id:'browser-heart',baseId:'heart_pickup',count:2,rot:0,container:'main',gridX:0,gridY:0};
            myInventoryItems.push(heart);player.currentHp=8;player.bonusHp=0;assignConsumable(0,'heart_pickup');
            window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',code:'Digit1'}));
            const first={red:player.currentHp,yellow:player.bonusHp,count:heart.count};
            window.dispatchEvent(new KeyboardEvent('keydown',{key:'1',code:'Digit1'}));
            return {first,red:player.currentHp,yellow:player.bonusHp,remaining:myInventoryItems.some(i=>i.id==='browser-heart')};
        })()`);
        assert.deepEqual(consumed,{first:{red:10,yellow:0,count:1},red:10,yellow:2,remaining:false});
        const enchant = await evaluate(`(()=>{
            const i=personalStorage.findIndex(item=>item.baseId==='armor_iron');const a=personalStorage.splice(i,1)[0];
            a.sockets=[null,null];player.equipment.chest=a;player.currentHp=6;player.heartLayout=null;gameState='storage';currentRightView='enchant';updatePlayerTotalStats();
            selectEquipSlotForEnchant('갑옷','chest');stageEnchant('chest',0,'scroll_protection_1');confirmPendingEnchant();
            myInventoryItems.push({id:'test-protection',baseId:'scroll_protection',container:'main',gridX:1,gridY:0,rot:0});
            stageUpgradeEnchant('chest',0,'test-protection');confirmPendingEnchant();
            const result={level:getProtectionLevel(a),remaining:getArmorShields(a).map(s=>s.remaining),used:!myInventoryItems.some(i=>i.id==='test-protection')};
            gameState='playing';currentRightView='inventory';return result;
        })()`);
        assert.deepEqual(enchant,{level:2,remaining:[2,2,2],used:true});
        const armor = await evaluate(`(()=>{
            const a=player.equipment.chest;
            const initial=getArmorShields(a).map(s=>s.remaining);applyPlayerDamage(2);const cracked=getArmorShields(a)[2].remaining;
            applyPlayerDamage(2);const broken=getArmorShields(a)[2].remaining;applyPlayerDamage(2);applyPlayerDamage(2);
            player.equipment.chest=null;player.equipment.chest=a;
            return {initial,cracked,broken,remaining:getArmorShields(a).map(s=>s.remaining),red:player.currentHp,yellow:player.bonusHp};
        })()`);
        assert.deepEqual(armor,{initial:[2,2,2],cracked:1,broken:0,remaining:[2,1,0],red:4,yellow:2});
        await evaluate(`gameLoop(performance.now())`);
        if (process.argv.includes('--screenshot')) {
            const screenshot = await send('Page.captureScreenshot', {format:'png'});
            const screenshotPath = path.join(temporary, 'health-hud.png');
            fs.writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'));
            console.log(`체력 화면: ${screenshotPath}`);
        }
        assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log('브라우저 체력·무기 피해·퀵슬롯·방어막·표시 검사 통과');
    } else if (charactersOnly) {
        await evaluate(`localStorage.setItem('utu_visited','true')`);
        const titlePoint = await evaluate(`(() => {const r=document.querySelector('.title-screen').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...titlePoint,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...titlePoint,button:'left',clickCount:1});
        await until(`gameState==='login'`);
        await evaluate(`document.getElementById('loginNameInput').value='캐릭터검사';submitLogin();skipIntroToLobby();`);
        await until('playerSprites.loaded');
        await evaluate(`window.__originalPlayerImage=getPlayerSprite('down').image;enterPracticeRoom();document.getElementById('practiceCharacters').click()`);
        assert.equal(await evaluate(`document.querySelectorAll('[data-action="character"]').length`),5);
        for(const color of ['red','blue','white','gray','green']) {
            await evaluate(`document.querySelector('[data-action="character"][data-id="${color}"]').click()`);
            await until(`practiceState.character==='${color}' && !practiceState.characterLoading`);
            const chosen=await evaluate(`(()=>{const names=['down','up','left','right','downRight','downLeft','upRight','upLeft'];return names.map(name=>({src:getPlayerSprite(name).image.src,mirror:getPlayerSprite(name).mirror,bounds:getPlayerSprite(name).bounds.height}))})()`);
            const folder=color==='green'?'green-original':'character-'+color;
            assert(chosen.every(sprite=>sprite.src.includes('/'+folder+'/') && sprite.bounds>0),`${color}: 8방향 이미지`);
            assert.deepEqual(chosen.map(sprite=>sprite.mirror),[false,false,true,false,false,true,false,true]);
        }
        await evaluate(`document.querySelector('[data-action="character"][data-id="red"]').click();document.querySelector('[data-action="character"][data-id="blue"]').click()`);
        await until(`practiceState.character==='blue' && !practiceState.characterLoading`);
        const screenshot=await send('Page.captureScreenshot',{format:'png'});
        const screenshotPath=path.join(temporary,'practice-character-menu.png');fs.writeFileSync(screenshotPath,Buffer.from(screenshot.data,'base64'));
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await evaluate('resizeCanvas()');
        assert.equal(await evaluate(`(()=>{const panel=document.getElementById('practiceFlyout').getBoundingClientRect();return panel.left>=0&&panel.right<=innerWidth&&panel.bottom<=innerHeight})()`),true,'모바일 캐릭터 메뉴가 화면 안에 있어야 합니다.');
        const mobilePoint=await evaluate(`(()=>{const element=document.querySelector('[data-action="character"][data-id="gray"]');element.scrollIntoView({block:'nearest'});const r=element.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[mobilePoint]});
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await until(`practiceState.character==='gray' && !practiceState.characterLoading`);
        await evaluate('exitPracticeRoom()');
        assert.equal(await evaluate(`getPlayerSprite('down').image===__originalPlayerImage`),true,'연습장 퇴장 후 원래 캐릭터 유지');
        await evaluate(`enterPracticeRoom();document.getElementById('practiceCharacters').click();document.querySelector('[data-action="character"][data-id="white"]').click();exitPracticeRoom()`);
        await evaluate(`new Promise(resolve=>setTimeout(resolve,200))`);
        assert.equal(await evaluate(`getPlayerSprite('down').image===__originalPlayerImage`),true,'퇴장 후 이미지 로딩 완료가 원본을 바꾸지 않음');
        assert.deepEqual(exceptions,[]);
        console.log(JSON.stringify({result:'캐릭터 5종·8방향·전환·모바일·퇴장 복원 검사 통과',screenshot:screenshotPath}));
    } else if (cameraOnly) {
        await evaluate(`localStorage.setItem('utu_visited','true')`);
        const titlePoint = await evaluate(`(() => {const r=document.querySelector('.title-screen').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
        await send('Input.dispatchMouseEvent', {type:'mousePressed', ...titlePoint, button:'left', clickCount:1});
        await send('Input.dispatchMouseEvent', {type:'mouseReleased', ...titlePoint, button:'left', clickCount:1});
        await until(`gameState==='login'`);
        await evaluate(`document.getElementById('loginNameInput').value='카메라검사';submitLogin();skipIntroToLobby();`);
        await evaluate(`window.__cameraBefore={camera,zoom:cameraZoom};enterPracticeRoom();updatePracticeCamera()`);
        assert.equal(await evaluate(`practiceState.vision`),false);
        const countVision = () => evaluate(`(()=>{const draw=ctx.drawImage;let count=0;try{ctx.drawImage=function(image,...args){if(image===visionMaskCanvas) count++;return draw.call(this,image,...args)};gameLoop();return count}finally{ctx.drawImage=draw}})()`);
        assert.equal(await countVision(),0,'기본 상태는 시야 제한이 꺼져 있습니다.');
        await evaluate(`document.getElementById('practiceVision').click()`);
        assert.equal(await evaluate(`document.getElementById('practiceVision').getAttribute('aria-pressed')`),'true');
        assert.equal(await countVision(),1,'시야를 켜면 통합 어둠 마스크가 적용됩니다.');
        const wallVision = await evaluate(`(()=>{
            player.x=1450;player.y=1450;player.moveDirX=0;player.moveDirY=-1;keys={};updatePracticeCamera();
            const g=MAP_DATA.practice.goblins[0], draw=drawGoblinSprite, drawImage=ctx.drawImage;
            let draws=0, before=null, after=null;
            const pixel=(x,y)=>Array.from(ctx.getImageData(Math.round((x-camera.x)*cameraZoom),Math.round((y-camera.y)*cameraZoom),1,1).data);
            try {
                g.x=1450;g.y=1280;
                drawGoblinSprite=()=>{draws++;return true};
                ctx.drawImage=function(image,...args){
                    if(image!==visionMaskCanvas) return drawImage.call(this,image,...args);
                    before={front:pixel(1450,1420),behind:pixel(1450,1280)};
                    const result=drawImage.call(this,image,...args);
                    after={front:pixel(1450,1420),behind:pixel(1450,1280)};
                    return result;
                };
                gameLoop();return {draws,before,after};
            } finally {drawGoblinSprite=draw;ctx.drawImage=drawImage;}
        })()`);
        assert.equal(wallVision.draws,0,'벽 뒤 몬스터를 숨깁니다.');
        assert.deepEqual(wallVision.after.front,wallVision.before.front,'벽 앞의 시야는 밝게 유지합니다.');
        assert.ok(wallVision.after.behind[0] < wallVision.before.behind[0], '벽 뒤를 어둡게 표시합니다.');
        const seamAlphas = await evaluate(`(()=>{
            player.x=1350;player.y=1300;player.moveDirX=1;player.moveDirY=0;keys={};gameLoop();
            const result=[];
            for(let x=1150;x<=1188;x+=2){
                const y=1300+(x-1350)*(25/-160);
                const sx=Math.round((x-camera.x)*cameraZoom),sy=Math.round((y-camera.y)*cameraZoom);
                if(sx<0||sy<1||sx>=canvas.width||sy>=canvas.height-1) throw Error('벽 경계 표본이 화면 밖입니다');
                for(let dy=-1;dy<=1;dy++) result.push(visionMaskContext.getImageData(sx,sy+dy,1,1).data[3]);
            }
            return result;
        })()`);
        assert.ok(seamAlphas.every(alpha=>alpha===seamAlphas[0] && alpha>=190 && alpha<=192),'어두운 영역의 벽 경계에 밝은 이음선이 없어야 합니다.');
        const monsterVisibility = await evaluate(`(()=>{
            const g=MAP_DATA.practice.goblins[0];player.x=1450;player.y=1450;player.moveDirX=1;player.moveDirY=0;keys={};
            const draw=drawGoblinSprite,fillText=ctx.fillText;let sprites=0,names=0;
            try {
                drawGoblinSprite=()=>{sprites++;return true};
                ctx.fillText=function(text,...args){if(text===g.name)names++;return fillText.call(this,text,...args)};
                function sample(dx,dy){sprites=0;names=0;g.x=player.x+dx;g.y=player.y+dy;gameLoop();return {sprites,names};}
                const behind=sample(-100,0), inFront=sample(100,0), tooFar=sample(610,0), nearBehind=sample(-20,0);
                practiceState.vision=false;const disabled=sample(-100,0);practiceState.vision=true;
                return {behind,inFront,tooFar,nearBehind,disabled};
            } finally {drawGoblinSprite=draw;ctx.fillText=fillText;}
        })()`);
        assert.deepEqual(monsterVisibility.behind,{sprites:0,names:0},'시야 밖 몬스터와 이름표를 숨깁니다.');
        assert.deepEqual(monsterVisibility.tooFar,{sprites:0,names:0});
        assert.deepEqual(monsterVisibility.inFront,{sprites:1,names:1});
        assert.deepEqual(monsterVisibility.nearBehind,{sprites:1,names:1},'발밑 원형 시야는 유지합니다.');
        assert.deepEqual(monsterVisibility.disabled,{sprites:1,names:1});
        const ripples = await evaluate(`(()=>{
            const g=MAP_DATA.practice.goblins[0];g.x=player.x-100;g.y=player.y;gameLoop();
            g.x-=1;gameLoop();const first=g.movementRipples.length;
            g.x-=12;gameLoop();const overlap=g.movementRipples.length;
            g.x=player.x+100;gameLoop();const stillPresent=g.movementRipples.length;
            return {first,overlap,stillPresent};
        })()`);
        assert.deepEqual(ripples,{first:1,overlap:2,stillPresent:2},'시야 밖 움직임의 파동이 겹치고 남아 있어야 합니다.');
        await evaluate(`document.getElementById('practiceVision').click()`);
        assert.equal(await countVision(),0,'시야를 끄면 어둠 마스크가 사라집니다.');
        const initial = await evaluate(`({zoom:cameraZoom,value:practiceState.zoom,x:camera.x,y:camera.y})`);
        assert.equal(initial.value,50);
        assert.equal(await evaluate(`document.getElementById('practiceZoomValue').value`),'50');
        await evaluate(`document.getElementById('practiceZoom').focus()`);
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'End',code:'End'});
        await send('Input.dispatchKeyEvent',{type:'keyUp',key:'End',code:'End'});
        assert.equal(await evaluate('practiceState.zoom'),100);
        assert.ok(Math.abs(await evaluate('cameraZoom')-initial.zoom*1.5)<1e-9);
        assert.equal(await evaluate(`document.getElementById('practiceZoomValue').value`),'100');
        const before = await evaluate(`(()=>{player.x=1400;player.y=1400;updatePracticeCamera();return {x:camera.x,y:camera.y}})()`);
        const after = await evaluate(`(()=>{player.x=1450;player.y=1420;updatePracticeCamera();return {x:camera.x,y:camera.y}})()`);
        assert.ok(after.x>before.x && after.y>before.y,'확대 카메라가 플레이어를 따라야 합니다.');
        await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
        await evaluate(`resizeCanvas();updatePracticeCamera()`);
        assert.equal(await evaluate(`(()=>{const x=(player.x-camera.x)*cameraZoom,y=(player.y-camera.y)*cameraZoom,p=practicePanel.getBoundingClientRect();return x>=0&&x<p.left&&y>=0&&y<innerHeight})()`),true,'작은 화면에서 플레이어가 보여야 합니다.');
        await evaluate(`document.getElementById('practiceZoom').value='0';document.getElementById('practiceZoom').dispatchEvent(new Event('input',{bubbles:true}));updatePracticeCamera()`);
        assert.equal(await evaluate('practiceState.zoom'),0);
        await evaluate('exitPracticeRoom()');
        assert.equal(await evaluate('camera===__cameraBefore.camera && cameraZoom===__cameraBefore.zoom'),true);
        await evaluate(`enterPracticeRoom()`);
        assert.equal(await evaluate('practiceState.vision'),false,'연습장 재입장 시 시야는 꺼진 상태입니다.');
        assert.equal(await evaluate('practiceState.zoom'),50,'연습장 재입장 시 줌은 50입니다.');
        await evaluate('exitPracticeRoom()');
        assert.deepEqual(exceptions, []);
        console.log('연습장 시야 켜기/끄기·줌·추적·모바일 화면·퇴장 복원 검사 통과');
    } else if (goblinOnly) {
        await until(`Object.values(goblinSprites).every(s => s.image.complete && s.image.naturalWidth > 0)`);
        const result = await evaluate(`(() => {
            const preview = document.createElement('canvas');
            preview.width = 600; preview.height = 140;
            Object.assign(preview.style, {position:'fixed', left:'0', top:'0', zIndex:'99999', width:'1200px', height:'280px', imageRendering:'pixelated', background:'#555'});
            document.body.appendChild(preview);
            const c = preview.getContext('2d');
            const directions = ['down','downRight','right','upRight','up','upLeft','left','downLeft'];
            return directions.map((facing, i) => {
                const gob = {x: 40 + i * 70, y: 85, size: 30, visualFacing:facing, visualWalk:0};
                return drawGoblinSprite(c, gob);
            });
        })()`);
        assert.deepEqual(result, Array(8).fill(true));
        const screenshot = await send('Page.captureScreenshot', { format: 'png' });
        const screenshotPath = path.join(temporary, 'goblin-directions.png');
        fs.writeFileSync(screenshotPath, Buffer.from(screenshot.data, 'base64'));
        assert.deepEqual(exceptions, []);
        console.log(JSON.stringify({ result: '고블린 8방향 이미지 검사 통과', screenshot: screenshotPath }));
    } else if (practiceOnly) {
        const screenshots=[];
        const capture=async name=>{
            const result=await send('Page.captureScreenshot',{format:'png'});
            const target=path.join(temporary,name+'.png');
            fs.writeFileSync(target,Buffer.from(result.data,'base64'));screenshots.push(target);
        };
        const result=await checkPracticeRoom({send,evaluate,until,capture:process.argv.includes('--screenshot')?capture:null,lootEquipOnly:process.argv.includes('--loot-equip-only')});
        assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify({result:'연습장 검사 통과',...result,screenshots}));
    } else if (playerOnly) {
        const screenshots = [];
        const capture = async name => {
            const result = await send('Page.captureScreenshot', { format: 'png' });
            const target = path.join(temporary, name + '.png');
            fs.writeFileSync(target, Buffer.from(result.data, 'base64'));
            screenshots.push(target);
        };
        const result = await checkPlayerMotion({ send, evaluate, until, capture: process.argv.includes('--screenshot') ? capture : null });
        assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify({ result: '사선·덤블링 점프 검사 통과', ...result, screenshots }));
    } else if (lobbyOnly) {
        const screenshots = [];
        const capture = async name => {
            const result = await send('Page.captureScreenshot', { format: 'png' });
            const target = path.join(temporary, name + '.png');
            fs.writeFileSync(target, Buffer.from(result.data, 'base64'));
            screenshots.push(target);
        };
        const result = await checkLobby({ send, evaluate, until, capture: process.argv.includes('--screenshot') ? capture : null, entryOnly: process.argv.includes('--lobby-entry'), getExceptions: () => exceptions });
        assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify({ result: '로비 검사 통과', ...result, screenshots }));
    } else if (titleOnly) {
        const screenshots = [];
        const capture = async name => {
            const result = await send('Page.captureScreenshot', { format: 'png' });
            const target = path.join(temporary, name + '.png');
            fs.writeFileSync(target, Buffer.from(result.data, 'base64'));
            screenshots.push(target);
        };
        const inputs = await checkTitleTransition({ send, evaluate, until, navigate, url, capture: process.argv.includes('--screenshot') ? capture : null });
        assert.equal(await evaluate('__titleWebglCalls'), 0, '타이틀에서 WebGL 컨텍스트를 생성했습니다.');
        assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
        console.log(JSON.stringify({ result: '고정 타이틀 전환 검사 통과', inputs, screenshots }));
    } else {
    const audioState = () => evaluate(`({state: introMusicButton.dataset.state, paused: document.getElementById('introBackgroundMusic').paused, src: document.getElementById('introBackgroundMusic').currentSrc, volume: document.getElementById('introBackgroundMusic').volume})`);
    const clickMusicButton = async () => {
        const point = await evaluate(`(() => { const rect = introMusicButton.getBoundingClientRect(); return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2}; })()`);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    };
    await until(`introMusicButton.dataset.state === '${blockAutoplay ? 'blocked' : 'playing'}'`);
    console.log('자동 재생 정책 확인');
    if (blockAutoplay) {
        assert.equal((await audioState()).paused, true);
        await clickMusicButton();
        await until(`introMusicButton.dataset.state === 'playing'`);
    }
    assert.equal(await evaluate('gameState'), 'title', '음악 버튼이 타이틀을 넘기면 안 됩니다.');
    assert.equal((await audioState()).volume, 0.3);
    if (musicOnly) {
    await until(`document.getElementById('introBackgroundMusic').currentTime > 0.1`);
    await until(`Number.isFinite(document.getElementById('introBackgroundMusic').duration)`);
    await evaluate(`document.getElementById('introBackgroundMusic').currentTime = document.getElementById('introBackgroundMusic').duration - 0.15`);
    await until(`document.getElementById('introBackgroundMusic').currentSrc.endsWith('/intro-02.mp3') && introMusicButton.dataset.state === 'playing'`);
    console.log('1번 곡 종료 후 2번 곡 재생 확인');
    await until(`Number.isFinite(document.getElementById('introBackgroundMusic').duration)`);
    await evaluate(`document.getElementById('introBackgroundMusic').currentTime = document.getElementById('introBackgroundMusic').duration - 0.15`);
    await until(`document.getElementById('introBackgroundMusic').currentSrc.endsWith('/intro-01.mp3') && introMusicButton.dataset.state === 'playing'`);
    await clickMusicButton();
    assert.equal((await audioState()).state, 'muted');
    assert.equal((await audioState()).paused, true);
    await clickMusicButton();
    await until(`introMusicButton.dataset.state === 'playing'`);
    console.log('음악 자동 재생 정책·두 곡 반복·켜기/끄기 통과');
    }
    if (musicOnly) {
        await evaluate('introMusic.fadeOutAndStop(1000)');
        await delay(200);
        assert.equal(await evaluate(`document.getElementById('introBackgroundMusic').volume < 0.3`), true);
        await until(`!document.getElementById('introBackgroundMusic')`);
        console.log(JSON.stringify({result:'음악 전용 검사 통과',autoplay:blockAutoplay?'차단 후 입력 재생':'입력 없이 자동 재생'}));
    } else {
    assert.equal(await evaluate('__titleWebglCalls'), 0, '타이틀은 WebGL을 생성하지 않아야 합니다.');
    let screenshotPath = null;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 280, y: 260 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await until(`gameState === 'login'`);
    const login = await evaluate(`({ paused: titleBackgroundVideo.paused, background: titleScreen.classList.contains('title-login-background'), blur: getComputedStyle(loginScreen).backdropFilter, transform: getComputedStyle(titleBackgroundVideo).transform })`);
    assert.deepEqual(login, { paused: true, background: true, blur: 'blur(8px)', transform: 'none' });
    assert.equal((await audioState()).state, 'playing', '로그인 화면에서도 음악이 이어져야 합니다.');

    console.log('터치·구도 고정·로그인 음악 유지 통과');
    if (process.argv.includes('--check-fallback')) {
    await navigate(url + '?fallback');
    await until(`typeof introMusic !== 'undefined' && document.getElementById('titleBackgroundVideo').readyState >= 2`);
    assert.equal(await evaluate('typeof window.createTitleRippleEffect'), 'undefined');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 200, y: 200, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 200, y: 200, button: 'left', clickCount: 1 });
    assert.equal(await evaluate(`titleScreen.classList.contains('title-fallback-distortion')`), false);
    await until(`gameState === 'login'`);
    await until(`introMusicButton.dataset.state === 'playing'`);
    }
    await evaluate(`localStorage.setItem('utu_visited', 'true'); document.getElementById('loginNameInput').value = '음악검사'; submitLogin()`);
    assert.equal((await audioState()).state, 'playing');
    await evaluate('skipIntroToLobby()');
    assert.equal((await audioState()).state, 'playing');
    await evaluate('enterWorld()');
    await delay(200);
    const fadingVolume = await evaluate(`document.getElementById('introBackgroundMusic')?.volume`);
    assert.equal(fadingVolume > 0 && fadingVolume < 0.3, true, '음량이 점차 줄어야 합니다.');
    await until(`!document.getElementById('introBackgroundMusic')`);
    assert.equal(await evaluate('gameState'), 'playing');
    assert.deepEqual(exceptions, [], '브라우저에서 처리되지 않은 오류가 발생했습니다.');
    console.log(JSON.stringify({ result: '검사 통과', autoplay: blockAutoplay ? '차단 후 입력 재생' : '입력 없이 자동 재생', music: '로그인/로비 유지·게임 입장 음량 감소 통과', login, fallback: process.argv.includes('--check-fallback') ? '검사 통과' : '이번 검사 생략', screenshotPath }));
    }
    }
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
