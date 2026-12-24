// 실제 입력으로 로비 장비 준비와 던전 직행을 확인합니다.
import assert from 'node:assert/strict';

export async function checkLobby({ send, evaluate, until, capture, entryOnly = false, getExceptions }) {
    const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
    const point = selector => evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) throw new Error('입력 대상을 찾지 못했습니다.');
        const r = element.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    const click = async selector => {
        const p = await point(selector);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', clickCount: 1 });
    };
    const tap = async selector => {
        const p = await point(selector);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const resize = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const allItemIds = () => evaluate(`[
        ...personalStorage, ...myInventoryItems,
        ...Object.values(player.equipment).filter(Boolean),
        ...(player.equippedBags || []).filter(Boolean)
    ].map(item => item.id || item.uid).sort()`);
    const drag = async (itemId, destination, touch = false) => {
        const from = await evaluate(`(() => {
            const r = document.getElementById(${JSON.stringify(itemId)}).getBoundingClientRect();
            return {x: r.left + r.width * 0.3, y: r.top + Math.min(23, r.height * 0.4)};
        })()`);
        const to = typeof destination === 'string' ? await point(destination) : destination;
        const middle = { x: from.x + 18, y: from.y + 18 };
        if (touch) {
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
            await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [middle] });
            await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', clickCount: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...middle, button: 'left', buttons: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...to, button: 'left', buttons: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', clickCount: 1 });
        }
        assert.equal(await evaluate('dragItemState.active'), false, '드래그 종료 후 상태가 남았습니다.');
    };

    await resize(1280, 800);
    await evaluate(`localStorage.setItem('utu_visited', 'true')`);
    await tap('.title-screen');
    await until(`gameState === 'login'`);
    await evaluate(`document.getElementById('loginNameInput').value = '로비검사'; submitLogin()`);
    await tap('#animSkipMsg');
    await until(`gameState === 'lobby'`);
    assert.equal(await evaluate(`document.querySelectorAll('.lobby-layout button').length`), 6);
    assert.equal(await evaluate(`document.querySelectorAll('.lobby-layout button:disabled').length`), 1);
    assert.equal(await evaluate(`document.getElementById('wpn_sword')`), null);
    assert.equal(await evaluate('player.equipment.mainWeapon'), null);
    const originalIds = await allItemIds();
    assert.equal(new Set(originalIds).size, originalIds.length);
    console.log('새 로비 메뉴 확인');
    if (capture) await capture('lobby');

    if (!entryOnly) {
    await click('#lobbyStorageButton');
    const opened = await evaluate(`({
        state: gameState, origin: storageOpenedFromLobby,
        inventory: getComputedStyle(document.getElementById('inventoryUI')).display,
        storage: getComputedStyle(document.getElementById('storagePanel')).display,
        aboveLobby: Number(getComputedStyle(document.getElementById('inventoryUI')).zIndex) > Number(getComputedStyle(lobbyScreen).zIndex),
        music: introMusicButton.isConnected
    })`);
    assert.deepEqual(opened, { state: 'storage', origin: true, inventory: 'flex', storage: 'flex', aboveLobby: true, music: true });
    if (capture) await capture('lobby-storage');
    const start = await evaluate(`({x:player.x,y:player.y})`);
    await evaluate(`keys.w = true`);
    await pause(100);
    assert.deepEqual(await evaluate(`({x:player.x,y:player.y})`), start, '로비 창고에서 플레이어가 이동했습니다.');
    await evaluate('keys = {}');

    await drag('item_sword_1', '.slot-mainWeapon');
    assert.equal(await evaluate('player.equipment.mainWeapon?.id'), 'item_sword_1');
    await drag('item_pot_1', '#inventoryBoard_main');
    assert.equal(await evaluate(`myInventoryItems.some(item => item.id === 'item_pot_1')`), true);
    await drag('item_wand_1', { x: 12, y: 12 });
    assert.equal(await evaluate(`personalStorage.find(item => item.id === 'item_wand_1')?.gridX`), 4);
    assert.equal(await evaluate('fieldItems.length'), 0, '로비에서 아이템이 바닥으로 버려졌습니다.');
    assert.deepEqual(await allItemIds(), originalIds, '아이템이 사라지거나 중복됐습니다.');
    await click('.lobby-storage-return');
    assert.equal(await evaluate('gameState'), 'lobby');
    assert.equal(await evaluate('storageOpenedFromLobby'), false);
    assert.equal(await evaluate(`document.getElementById('vpad-container').style.display`), 'none');
    console.log('마우스 장착·가방 이동·잘못된 드롭 복원·로비 복귀 확인');

    for (const [width, height] of [[768, 1024], [390, 844]]) {
        await resize(width, height);
        await tap('#lobbyStorageButton');
        await pause(80);
        const bounds = await evaluate(`(() => {
            const r = document.getElementById('invMainContainer').getBoundingClientRect();
            return { fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
        })()`);
        assert.equal(bounds.fits, true, `${width}px 창고가 화면을 벗어났습니다.`);
        if (width === 768) {
            await drag('item_wand_1', '.slot-mainWeapon', true);
            assert.equal(await evaluate('player.equipment.mainWeapon?.id'), 'item_wand_1');
            assert.equal(await evaluate(`personalStorage.some(item => item.id === 'item_sword_1')`), true);
        }
        await tap('.lobby-storage-return');
        assert.equal(await evaluate('gameState'), 'lobby');
        assert.deepEqual(await allItemIds(), originalIds);
    }
    console.log('태블릿·모바일 화면 크기, 터치 장착과 장비 교환 확인');
    }

    await resize(1280, 800);
    await click('#lobbyStorageButton');
    await drag('item_sword_1', '.slot-mainWeapon');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
    assert.equal(await evaluate('gameState'), 'lobby');
    const prepared = await evaluate(`JSON.stringify({ equipment: player.equipment, items: myInventoryItems, storage: personalStorage })`);
    await click('#lobbyOnlineButton');
    assert.equal(await evaluate(`document.getElementById('inventoryUI').classList.contains('preparation-lobby')`),true);
    await click('.preparation-start');
    const entered = await evaluate(`({ state: gameState, map: currentMap, x: player.x, y: player.y, goblins: MAP_DATA.dungeon.goblins.length, chests: MAP_DATA.dungeon.chests.length, weapon: player.equipment.mainWeapon.id })`);
    assert.deepEqual(entered, { state: 'playing', map: 'dungeon', x: 1500, y: 1500, goblins: 12, chests: 5, weapon: 'item_sword_1' });
    console.log('준비 장비로 던전 직행 확인');
    assert.equal(await evaluate(`JSON.stringify({ equipment: player.equipment, items: myInventoryItems, storage: personalStorage })`), prepared);
    assert.deepEqual(await allItemIds(), originalIds);
    await evaluate('enterWorld()');
    assert.deepEqual(await allItemIds(), originalIds, '중복 입장으로 아이템이 지급됐습니다.');
    await until(`!document.getElementById('introBackgroundMusic')`);

    const yBefore = await evaluate('player.y');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW' });
    // 일부 headless 환경은 화면 프레임을 보류하므로 실제 입력을 한 프레임 처리합니다.
    await evaluate('gameLoop()');
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW' });
    assert.equal(await evaluate('player.y < ' + yBefore), true, `던전 이동 입력이 작동하지 않았습니다: ${getExceptions()}`);
    await evaluate(`player.lastAttackAngle = null`);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 780, y: 400, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 780, y: 400, button: 'left', clickCount: 1 });
    assert.equal(await evaluate(`player.lastAttackAngle !== null`), true, '기본 공격 입력이 작동하지 않았습니다.');

    await evaluate('returnToGuild(); openStorage()');
    assert.equal(await evaluate('storageOpenedFromLobby'), false);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
    assert.equal(await evaluate('gameState'), 'playing');
    assert.equal(await evaluate('currentMap'), 'guild');
    console.log('던전 직행·장비 보존·중복 지급 방지·이동/공격·기존 길드 창고 복귀 확인');
    return { menus: 6, itemCount: originalIds.length, equipment: entered.weapon, dungeon: { goblins: entered.goblins, chests: entered.chests }, screenWidths: entryOnly ? [1280] : [1280, 768, 390] };
}
