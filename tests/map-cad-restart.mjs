import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const chromePath=process.env.UTU_CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'utu-cad-restart-'));
const pageUrl=pathToFileURL(fileURLToPath(new URL('../index.html',import.meta.url))).href;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let chrome,socket;
async function start(){
    const portFile=path.join(profile,'DevToolsActivePort');if(fs.existsSync(portFile))fs.unlinkSync(portFile);
    chrome=spawn(chromePath,['--headless=new','--no-first-run','--disable-extensions','--no-default-browser-check','--disable-gpu','--mute-audio','--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});
    let port;
    for(let i=0;i<100;i++){try{port=fs.readFileSync(portFile,'utf8').split('\n')[0].trim();if(/^\d+$/.test(port))break;}catch{}await wait(100);}
    if(!port)throw Error('Chrome 실행 실패');
    const pages=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
    socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let id=0;const pending=new Map();
    socket.onmessage=event=>{const msg=JSON.parse(event.data);if(!msg.id||!pending.has(msg.id))return;const {resolve,reject}=pending.get(msg.id);pending.delete(msg.id);msg.error?reject(Error(msg.error.message)):resolve(msg.result);};
    socket.onclose=()=>{for(const item of pending.values())item.reject(Error(`Chrome 연결 종료: ${item.method}`));pending.clear();};
    const send=(method,params={})=>new Promise((resolve,reject)=>{const number=++id;pending.set(number,{resolve,reject,method});socket.send(JSON.stringify({id:number,method,params}));});
    await send('Page.enable');await send('Runtime.enable');
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.requestAnimationFrame=()=>0;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this instanceof HTMLAudioElement?Promise.reject(new DOMException('테스트 중 음악 생략','NotAllowedError')):play.call(this)};`});
    await send('Page.navigate',{url:pageUrl});
    const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.text);return result.result.value;};
    for(let i=0;i<100;i++){try{if(await evaluate(`typeof UTUMapEditor !== 'undefined' && typeof gameState !== 'undefined'`))break;}catch{}await wait(100);}
    await evaluate(`gameState='lobby';lobbyScreen.classList.remove('hidden-screen');document.getElementById('lobbyMapToolButton').hidden=false;openMapTool()`);
    return {evaluate,send};
}
async function close(){
    const exited=new Promise(resolve=>chrome.once('exit',resolve));
    socket.send(JSON.stringify({id:99999,method:'Browser.close'}));
    await Promise.race([exited,wait(10000).then(()=>{throw Error('Chrome 종료 시간 초과');})]);socket.close();
}
try{
    let session=await start();
    await session.evaluate(`window.confirm=()=>true;document.getElementById('cadWidth').value='12';document.getElementById('cadHeight').value='8';document.getElementById('cadResize').click()`);
    const saved=await session.evaluate('UTUMapEditor.getCurrentBlock()');assert.deepEqual(saved.size,{width:12,height:8});
    await close();session=await start();assert.deepEqual(await session.evaluate('UTUMapEditor.getCurrentBlock()'),saved,'Chrome 완전 종료 후 같은 프로필에서 복원');
    console.log('브라우저 종료·재실행 후 자동 저장 복원 통과');await close();
}finally{socket?.close();chrome?.kill();}
