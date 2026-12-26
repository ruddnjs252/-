import assert from 'node:assert/strict';

export async function checkMapTool({ send, evaluate, until, capture }) {
    const click = async selector => {
        const point = await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
    };
    const state = () => evaluate(`({
        expanded:document.getElementById('lobbyDeveloperButton').getAttribute('aria-expanded'),
        hidden:document.getElementById('lobbyMapToolButton').hidden,
        dimmed:document.querySelector('.lobby-weapons').classList.contains('developer-open'),
        cards:document.querySelectorAll('.lobby-weapon-card').length
    })`);
    const closed = {expanded:'false',hidden:true,dimmed:false,cards:3};
    const opened = {expanded:'true',hidden:false,dimmed:true,cards:3};
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await until('playerSprites.loaded');
    await evaluate(`resizeCanvas();gameState='lobby';titleScreen.style.display='none';loginScreen.style.display='none';animScreen.style.display='none';lobbyScreen.classList.remove('hidden-screen')`);
    const initialItems=await evaluate(`JSON.stringify({equipment:player.equipment,storage:personalStorage,items:myInventoryItems})`);
    assert.deepEqual(await state(),closed);
    assert.equal(await evaluate(`document.getElementById('lobbyDeveloperButton').disabled`),false);
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('.lobby-navigation button')).find(b=>b.textContent==='설정').disabled`),true,'기존 설정 미구현 상태 유지');

    await click('#lobbyDeveloperButton');
    assert.deepEqual(await state(),opened);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.lobby-weapon-card')).filter`),'brightness(0.3)');
    if (capture) await capture('developer-menu');
    await click('#lobbyDeveloperButton');
    assert.deepEqual(await state(),closed);
    await click('#lobbyDeveloperButton');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    assert.deepEqual(await state(),closed);
    await click('#lobbyDeveloperButton');
    await click('#lobbyStorageButton');
    assert.equal(await evaluate('gameState'),'storage');
    assert.deepEqual(await state(),closed);
    await evaluate('closeUI()');
    assert.equal(await evaluate('gameState'),'lobby');

    await click('#lobbyDeveloperButton');
    await click('#lobbyOnlineButton');
    assert.equal(await evaluate(`gameState==='storage' && document.getElementById('inventoryUI').classList.contains('preparation-lobby')`),true);
    assert.deepEqual(await state(),closed);
    await evaluate('closeUI()');

    await click('#lobbyDeveloperButton');
    await click('#lobbyPracticeButton');
    assert.equal(await evaluate('isPracticeRoom()'),true);
    assert.deepEqual(await state(),closed);
    await evaluate('exitPracticeRoom()');
    assert.equal(await evaluate('gameState'),'lobby');
    assert.equal(await evaluate(`JSON.stringify({equipment:player.equipment,storage:personalStorage,items:myInventoryItems})`),initialItems,'로비 이동으로 아이템이 바뀌지 않음');

    await click('#lobbyDeveloperButton');
    await click('#lobbyMapToolButton');
    assert.equal(await evaluate(`gameState==='mapEditor' && !mapToolScreen.classList.contains('hidden-screen') && lobbyScreen.classList.contains('hidden-screen')`),true);
    assert.equal(await evaluate(`lobbyScreen.inert && !mapToolScreen.inert && mapToolScreen.getAttribute('aria-hidden')==='false'`),true);
    assert.equal(await evaluate(`!!document.getElementById('cadCanvas') && !!document.getElementById('cadSave')`),true,'맵 편집 보드와 JSON 저장 버튼 표시');
    assert.deepEqual(await state(),closed);
    if (capture) await capture('map-tool');
    const before=await evaluate('({x:player.x,y:player.y})');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'w',code:'KeyW'});
    await evaluate('gameLoop()');
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'w',code:'KeyW'});
    assert.deepEqual(await evaluate('({x:player.x,y:player.y})'),before,'툴에서 게임 이동 입력 차단');
    await click('#mapToolBackButton');
    assert.equal(await evaluate(`gameState==='lobby' && !lobbyScreen.classList.contains('hidden-screen')`),true);
    assert.equal(await evaluate(`!lobbyScreen.inert && mapToolScreen.inert && mapToolScreen.getAttribute('aria-hidden')==='true'`),true);
    assert.deepEqual(await state(),closed);

    await click('#lobbyDeveloperButton');
    await click('#lobbyMapToolButton');
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
    assert.equal(await evaluate('gameState'),'mapEditor','Esc는 편집기를 닫지 않고 선택을 취소');
    await click('#mapToolBackButton');
    assert.deepEqual(await state(),closed);

    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await evaluate('resizeCanvas()');
    await click('#lobbyDeveloperButton');
    const mobile = await evaluate(`(()=>{const b=document.getElementById('lobbyMapToolButton'),r=b.getBoundingClientRect(),p=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {visible:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,hit:p===b||b.contains(p)};})()`);
    assert.deepEqual(mobile,{visible:true,hit:true},'작은 화면에서도 맵제작툴 버튼을 누를 수 있음');
    if (capture) await capture('developer-mobile');
    await click('#lobbyMapToolButton');
    assert.equal(await evaluate('gameState'),'mapEditor');
    const bounds=await evaluate(`(()=>{const r=document.querySelector('.map-tool-shell').getBoundingClientRect();return {fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};})()`);
    assert.equal(bounds.fits,true);
    await click('#mapToolBackButton');
    assert.deepEqual(await state(),closed);
    assert.equal(await evaluate(`JSON.stringify({equipment:player.equipment,storage:personalStorage,items:myInventoryItems})`),initialItems);
    return { developerMenu:'확인', mapTool:'편집 화면과 복귀 확인', otherMenus:'플레이·창고·연습장 확인', mobile:'390px 화면 확인' };
}
