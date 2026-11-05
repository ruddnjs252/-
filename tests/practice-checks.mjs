// 실제 메뉴·마우스·터치와 원본 참조 보존 여부로 연습장의 격리를 검증합니다.
import assert from 'node:assert/strict';

export async function checkPracticeRoom({send,evaluate,until,capture}) {
    const point=selector=>evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    const click=async selector=>{
        const p=await point(selector);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
    };
    const tap=async selector=>{
        const p=await point(selector);
        await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
        await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    };
    const step=(count=1,delta=1000/60)=>evaluate(`__practiceStep(${count},${delta})`);
    const resize=async(width,height,mobile=false)=>{
        await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
        await evaluate('resizeCanvas()');
    };
    const screenshot=async name=>{
        if(!capture)return;
        await evaluate(`new Promise(resolve=>setTimeout(resolve,550))`);
        await evaluate(`new Promise(resolve=>__motionOriginalRAF(()=>__motionOriginalRAF(()=>{__practiceStep(1,0);resolve();})))`);
        await capture(name);
    };
    const originalUnchanged=()=>evaluate(`__originalJson===JSON.stringify(__originalState)`);

    await resize(1280,800);
    await until('playerSprites.loaded');
    await evaluate(`localStorage.setItem('utu_visited','true')`);
    await click('.title-screen');await until(`gameState==='login'`);
    await evaluate(`document.getElementById('loginNameInput').value='연습장검사';submitLogin();skipIntroToLobby();`);
    assert.equal(await evaluate(`document.getElementById('lobbyPracticeButton').disabled`),false);
    await evaluate(`(()=>{
        const take=id=>{const i=personalStorage.findIndex(item=>item.baseId===id);return personalStorage.splice(i,1)[0];};
        const sword=take('sword_basic');sword.sockets=[{baseId:'scroll_smite',level:2},null,null];player.equipment.mainWeapon=sword;
        const arrows=take('arrow');arrows.container='main';arrows.gridX=0;arrows.gridY=0;arrows.count=3;myInventoryItems.push(arrows);
        updatePlayerTotalStats();player.currentHp=4;player.currentMana=5;player.currentStamina=6;
        window.__originalState={player,myInventoryItems,personalStorage,quest,dolpha,fieldItems};
        window.__originalJson=JSON.stringify(__originalState);
        window.__originalDungeon=JSON.stringify(MAP_DATA.dungeon);
        window.__practiceClock=0;playerMotionTime=0;
        window.__practiceStep=(count,delta)=>{for(let i=0;i<count;i++){__practiceClock+=delta;gameLoop(__practiceClock);}};
    })()`);
    await click('#lobbyPracticeButton');await step();
    const entry=await evaluate(`({active:isPracticeRoom(),map:currentMap,state:gameState,ai:practiceState.ai,
        x:player.x,y:player.y,spawn:MAP_DATA.practice.playerSpawn,monsters:getCombatEnemies().length,
        playerClone:player!==__originalState.player,inventoryClone:myInventoryItems!==__originalState.myInventoryItems,
        storageClone:personalStorage!==__originalState.personalStorage,sidebar:!practicePanel.hidden,lobby:lobbyScreen.isConnected})`);
    assert.equal(entry.active,true);assert.equal(entry.map,'practice');assert.equal(entry.state,'playing');assert.equal(entry.ai,false);
    assert.equal(entry.x,entry.spawn.x);assert.equal(entry.y,entry.spawn.y);assert.equal(entry.monsters,1);
    assert.equal(entry.playerClone&&entry.inventoryClone&&entry.storageClone&&entry.sidebar&&entry.lobby,true);
    assert.equal(await evaluate(`getComputedStyle(titleScreen).display`),'none','로그인 배경 영상이 연습장을 가리지 않음');
    assert.equal(await originalUnchanged(),true);
    await screenshot('practice-room');
    await click('#practiceToggle');assert.equal(await evaluate(`practiceState.collapsed`),true);
    await click('#practiceToggle');assert.equal(await evaluate(`practiceState.collapsed`),false);
    await click('#practiceMonsters');assert.equal(await evaluate(`document.querySelectorAll('[data-action="monster"]').length`),3);
    await click('[data-action="monster"][data-level="3"]');assert.equal(await evaluate('getCombatEnemies()[0].name'),'고블린 lv3');
    await click('#practiceWeapons');
    assert.equal(await evaluate(`document.getElementById('practiceMonsters').getAttribute('aria-expanded')`),'false');
    const weapons=await evaluate(`Array.from(document.querySelectorAll('[data-action="weapon"]'),button=>button.dataset.id)`);
    assert.deepEqual(weapons,['sword_basic','axe_battle','wand_basic','bow_basic']);
    for(const [id,sockets] of [['sword_basic',3],['axe_battle',0],['wand_basic',2],['bow_basic',3]]) {
        await click(`[data-action="weapon"][data-id="${id}"]`);
        assert.equal(await evaluate('player.equipment.mainWeapon.baseId'),id);
        assert.equal(await evaluate(`document.querySelectorAll('[data-action="socket"]').length`),sockets);
    }
    console.log('연습장 진입·원본 사본 분리·접기/펼치기·몬스터 3종·무기 4종/소켓 확인');

    await click('[data-action="weapon"][data-id="sword_basic"]');
    const strength=await evaluate('player.stats.str');
    await click('[data-action="socket"][data-index="0"]');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[data-action="enchant"]'),button=>button.dataset.id)`),['scroll_smite']);
    await click('[data-action="enchant"][data-id="scroll_smite"]');
    assert.equal(await evaluate('player.stats.str'),strength+5);
    await click('[data-action="socket"][data-index="1"]');
    assert.equal(await evaluate('getPracticeEnchantChoices(1).includes("scroll_smite")'),false);
    assert.equal(await evaluate('applyPracticeEnchant(1,"scroll_smite")'),false);
    await click('[data-action="weapon"][data-id="bow_basic"]');
    for(const [index,id] of [[0,'scroll_homing'],[1,'scroll_split'],[2,'scroll_smite']]) {
        await click(`[data-action="socket"][data-index="${index}"]`);
        await click(`[data-action="enchant"][data-id="${id}"]`);
    }
    assert.deepEqual(await evaluate('player.equipment.mainWeapon.sockets.map(socket=>socket.baseId)'),['scroll_homing','scroll_split','scroll_smite']);
    assert.equal(await evaluate(`Object.values(player.stats).every(Number.isFinite)`),true,'특수 인챈트의 잘못된 수치 항목 방지');
    assert.equal(await originalUnchanged(),true);
    await screenshot('practice-weapons');
    // 기존 장비창 소켓 경로에서도 소지품 없이 연습용 선택창으로 연결됩니다.
    await evaluate(`gameState='inventory';document.getElementById('inventoryUI').style.display='flex';openEnchantPopup('mainWeapon',1);`);
    assert.equal(await evaluate('gameState'),'playing');assert.equal(await evaluate('practiceState.socket'),1);
    assert.equal(await evaluate('document.querySelectorAll("[data-action=enchant]").length>0'),true);
    console.log('강타 능력치·활 추격/분열·두루마리 미소모·중복 제한·기존 소켓 연결 확인');

    await click('#practiceWeapons');
    await evaluate(`resetPracticePlayer();player.x=1450;player.y=1190;spawnPracticeMonster();`);await step();
    const beforeInventory=await evaluate('JSON.stringify(myInventoryItems)');
    const target=await evaluate(`({x:(1450-camera.x)*cameraZoom,y:(1050-camera.y)*cameraZoom})`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...target,button:'left',clickCount:1});
    await step(20);
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...target,button:'left',clickCount:1});
    assert.equal(await evaluate('projectiles.length'),3,'분열 화살 3발');
    assert.equal(await evaluate('projectiles.every(arrow=>arrow.isHoming)'),true,'추격 인챈트');
    assert.equal(await evaluate('JSON.stringify(myInventoryItems)'),beforeInventory);
    assert.equal(await evaluate('getTotalArrowCount()'),999999);
    await step(35);
    assert.equal(await evaluate('getCombatEnemies()[0].hp<120 || !getCombatEnemies()[0].active'),true,'실제 화살 피격');
    assert.equal(await evaluate('fieldItems.length'),0,'연습용 화살이 실제 아이템으로 남지 않음');
    await evaluate(`attackTimer=0;choosePracticeWeapon('sword_basic');spawnPracticeMonster();player.x=1450;player.y=1110;`);await step();
    const melee=await evaluate(`({x:(1450-camera.x)*cameraZoom,y:(1050-camera.y)*cameraZoom})`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...melee,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...melee,button:'left',clickCount:1});
    assert.equal(await evaluate('getCombatEnemies()[0].hp<120'),true,'근접 공격 피격');
    const rewards=await evaluate('({exp:player.exp,level:player.level,quest:JSON.stringify(quest)})');
    await evaluate(`applyDamageToGoblin(9999,getCombatEnemies()[0]);`);
    assert.equal(await evaluate('getCombatEnemies()[0].active'),false);await step(25,50);
    assert.equal(await evaluate('getCombatEnemies()[0].active'),true);
    assert.deepEqual(await evaluate('({x:getCombatEnemies()[0].x,y:getCombatEnemies()[0].y})'),{x:1450,y:1050});
    assert.deepEqual(await evaluate('({exp:player.exp,level:player.level,quest:JSON.stringify(quest)})'),rewards);
    assert.equal(await evaluate('JSON.stringify(MAP_DATA.dungeon)===__originalDungeon'),true);
    console.log('실제 활 차징·추격/분열·근접 피격·무제한 화살·지정 위치 재등장·보상/던전 격리 확인');

    await evaluate(`resetPracticePlayer();spawnPracticeMonster();`);await step();
    const stopped=await evaluate('({x:getCombatEnemies()[0].x,y:getCombatEnemies()[0].y,hp:player.currentHp})');await step(60);
    assert.deepEqual(await evaluate('({x:getCombatEnemies()[0].x,y:getCombatEnemies()[0].y,hp:player.currentHp})'),stopped);
    await click('#practiceAi');
    const route=await evaluate(`(()=>{
        let collision=false,minX=1450,maxX=1450,steps=0;
        for(;steps<1200&&player.currentHp===player.maxHp;steps++){
            updatePracticeRoom(50);const m=getCombatEnemies()[0];minX=Math.min(minX,m.x);maxX=Math.max(maxX,m.x);
            if(checkObstacleCollision(m.x-15,m.y-15,30,30))collision=true;
        }
        return{collision,minX,maxX,steps,hp:player.currentHp,maxHp:player.maxHp};
    })()`);
    assert.equal(route.collision,false);assert.ok(route.minX<1175||route.maxX>1725,'중앙 벽 우회');assert.ok(route.hp<route.maxHp,'AI 접근·공격');
    await click('#practiceAi');
    const frozen=await evaluate('({x:getCombatEnemies()[0].x,y:getCombatEnemies()[0].y,hp:player.currentHp})');await step(80);
    assert.deepEqual(await evaluate('({x:getCombatEnemies()[0].x,y:getCombatEnemies()[0].y,hp:player.currentHp})'),frozen);
    await evaluate('player.currentHp=0');await step();assert.equal(await evaluate('player.currentHp===player.maxHp'),true);
    assert.deepEqual(await evaluate('({x:player.x,y:player.y})'),{x:1450,y:1495});
    const fixed=await evaluate('JSON.stringify(camera)');await evaluate('keys.d=true');await step(10);await evaluate('keys={}');
    assert.equal(await evaluate('JSON.stringify(camera)'),fixed,'고정 카메라');
    await evaluate(`resetPracticePlayer();player.x=1450;player.y=1430;keys.w=true;`);await step(30);await evaluate('keys={}');
    assert.ok(await evaluate('player.y>=1427'),'플레이어 중앙 벽 충돌');
    console.log('AI 끔 정지·켜기 추적/벽 우회/공격·다시 끄기·플레이어 회복·고정 카메라·벽 충돌 확인');

    await resize(768,1024);await step();
    const tablet=await evaluate(`(()=>{const r=MAP_DATA.practice.bounds,p=practicePanel.getBoundingClientRect();return{
        left:(r.x-camera.x)*cameraZoom,right:(r.x+r.w-camera.x)*cameraZoom,
        top:(r.y-camera.y)*cameraZoom,bottom:(r.y+r.h-camera.y)*cameraZoom,panelLeft:p.left};})()`);
    assert.ok(tablet.left>=0&&tablet.right<tablet.panelLeft&&tablet.top>=0&&tablet.bottom<=1024,'768px 방 전체와 메뉴 배치');
    await resize(390,844,true);await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});await step();
    await tap('#practiceWeapons');await tap('[data-action="weapon"][data-id="wand_basic"]');
    assert.equal(await evaluate('player.equipment.mainWeapon.baseId'),'wand_basic');
    await tap('[data-action="socket"][data-index="0"]');await tap('[data-action="enchant"][data-id="scroll_smite"]');
    assert.equal(await evaluate('player.equipment.mainWeapon.sockets[0].baseId'),'scroll_smite');
    const bounds=await evaluate(`(()=>{const a=practicePanel.getBoundingClientRect(),b=document.getElementById('practiceFlyout').getBoundingClientRect();return{left:b.left,right:a.right,bottom:Math.max(a.bottom,b.bottom),keys:Object.values(keys).some(Boolean)};})()`);
    assert.ok(bounds.left>=0&&bounds.right<=390&&bounds.bottom<=844);assert.equal(bounds.keys,false,'메뉴 터치가 조이스틱으로 처리되지 않음');
    await screenshot('practice-mobile');
    await tap('#practiceToggle');await tap('#practiceToggle');await tap('#practiceWeapons');
    await evaluate('resetPracticePlayer()');await step();
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:50,y:600,id:1}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:82,y:568,id:1}]});await step(31);
    const jump=await point('#vpad-jump');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:82,y:568,id:1},{...jump,id:2}]});
    assert.equal(await evaluate('player.jump?.facing'),'upRight');
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await step(28,25);
    assert.equal(await evaluate('player.jump'),null);assert.equal(await originalUnchanged(),true);
    await evaluate(`choosePracticeWeapon('bow_basic');resetPracticePlayer();player.x=1450;player.y=1190;`);await step();
    await evaluate(`mouseX=(1450-camera.x)*cameraZoom;mouseY=(1050-camera.y)*cameraZoom;`);
    const attack=await point('#vpad-atk');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[attack]});await step(20);
    assert.equal(await evaluate('isBowCharging'),true);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await evaluate('isBowCharging'),false);assert.equal(await evaluate('projectiles.length'),3);
    console.log('390px 메뉴·무기/인챈트 터치·조이스틱 입력 분리·점프 동시 터치·활 누름/해제 발사 확인');

    await evaluate(`resetPracticePlayer();window.requestAnimationFrame=__motionOriginalRAF;playerMotionTime=performance.now();requestAnimationFrame(gameLoop);`);
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD'});
    await until('player.x>MAP_DATA.practice.playerSpawn.x+20');
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD'});
    await evaluate('window.requestAnimationFrame=()=>0');
    assert.equal(await originalUnchanged(),true);
    console.log('실제 화면 프레임에서 연습장 이동·원본 격리 확인');

    await tap('#practiceExit');
    assert.equal(await evaluate('gameState'),'lobby');assert.equal(await originalUnchanged(),true);
    assert.equal(await evaluate('player===__originalState.player&&myInventoryItems===__originalState.myInventoryItems&&personalStorage===__originalState.personalStorage'),true);
    assert.equal(await evaluate('JSON.stringify({player,myInventoryItems,personalStorage,quest,dolpha,fieldItems})===__originalJson'),true);
    assert.equal(await evaluate('practicePanel.hidden'),true);
    assert.equal(await evaluate('window.myInventoryItems===myInventoryItems'),true);
    await tap('#lobbyPracticeButton');await step();
    assert.equal(await evaluate('practiceState.ai'),false);
    await evaluate(`choosePracticeWeapon('bow_basic');player.quickSlots=[MOCK_SKILLS.rapid_shot];player.currentQuickSlotIdx=0;player.aimingSkill='rapid_shot';executeAimingSkill();exitPracticeRoom();`);
    await evaluate(`new Promise(resolve=>setTimeout(resolve,300))`);
    assert.equal(await evaluate('JSON.stringify({player,myInventoryItems,personalStorage,quest,dolpha,fieldItems})===__originalJson'),true,'늦은 연사 예약도 원본 상태를 변경하지 않음');
    await tap('#lobbyOnlineButton .lobby-mode-label');
    assert.equal(await evaluate('currentMap'),'dungeon');
    assert.equal(await evaluate('player.equipment.mainWeapon.id'),await evaluate('__originalState.player.equipment.mainWeapon.id'));
    assert.equal(await evaluate('MAP_DATA.dungeon.goblins.length'),12);assert.equal(await evaluate('MAP_DATA.dungeon.chests.length'),5);
    console.log('퇴장 시 원본 참조·인챈트·소지품·체력 복원·재입장·늦은 연사 취소·온라인 던전 입장 확인');
    return{weapons:4,monsters:3,enchants:3,aiDetourSteps:route.steps,originalRestored:true,mobile:true};
}
