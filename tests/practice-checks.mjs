// 실제 메뉴·마우스·터치와 원본 참조 보존 여부로 연습장의 격리를 검증합니다.
import assert from 'node:assert/strict';
import { checkWeaponFacing } from './weapon-facing-checks.mjs';
import { checkPracticeAirborne, checkDungeonAirborneHitbox } from './airborne-checks.mjs';

export async function checkPracticeRoom({send,evaluate,until,capture,lootEquipOnly=false}) {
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
    assert.equal(await evaluate('practiceState.zoom'),50,'연습장 기본 줌');
    await evaluate(`document.getElementById('practiceZoom').value='0';document.getElementById('practiceZoom').dispatchEvent(new Event('input',{bubbles:true}))`);await step();
    const entry=await evaluate(`({active:isPracticeRoom(),map:currentMap,state:gameState,ai:practiceState.ai,
        x:player.x,y:player.y,spawn:MAP_DATA.practice.playerSpawn,monsters:getCombatEnemies().length,
        playerClone:player!==__originalState.player,inventoryClone:myInventoryItems!==__originalState.myInventoryItems,
        storageClone:personalStorage!==__originalState.personalStorage,sidebar:!practicePanel.hidden,lobby:lobbyScreen.isConnected})`);
    assert.equal(entry.active,true);assert.equal(entry.map,'practice');assert.equal(entry.state,'playing');assert.equal(entry.ai,false);
    assert.equal(entry.x,entry.spawn.x);assert.equal(entry.y,entry.spawn.y);assert.equal(entry.monsters,1);
    assert.equal(entry.playerClone&&entry.inventoryClone&&entry.storageClone&&entry.sidebar&&entry.lobby,true);
    await until('lootChestSprites.closed.complete && lootChestSprites.closed.naturalWidth && lootChestSprites.open.complete && lootChestSprites.open.naturalWidth');
    assert.equal(await evaluate(`(()=>{let seen=[];const original=ctx.drawImage;try{ctx.drawImage=function(image,...args){seen.push(image);return original.call(this,image,...args)};const c=MAP_DATA.practice.chest;drawLootChest(ctx,c);drawLootChest(ctx,{...c,opened:true});return seen[0]===lootChestSprites.closed&&seen[1]===lootChestSprites.open;}finally{ctx.drawImage=original}})()`),true,'열림 상태에 따라 서로 다른 이미지 표시');
    assert.equal(await evaluate('MAP_DATA.practice.chest.opened'),false);
    assert.equal(await evaluate(`(()=>{const c=MAP_DATA.practice.chest;const before=fieldItems.length;window.dispatchEvent(new KeyboardEvent('keydown',{key:'f',code:'KeyF'}));return c.opened && c.contents.length===5 && c.contents.some(item=>item.baseId==='heart_pickup') && fieldItems.length===before && gameState==='inventory' && !document.getElementById('lootChestPanel').hidden;})()`),true,'F키로 하트를 포함한 상자와 인벤토리를 열며 아이템은 바닥에 나오지 않음');
    assert.equal(await evaluate(`(()=>{const board=document.getElementById('lootChestItems');const bag=MAP_DATA.practice.chest.contents.find(i=>ITEM_DB[i.baseId].type==='bag');const button=document.getElementById('lootChestItems').querySelector('[data-item-id="'+bag.id+'"]');return board.querySelectorAll('.loot-chest-cell').length===24&&getComputedStyle(board).gridTemplateColumns.split(' ').length===3&&button.style.width==='80px'&&button.style.height==='80px';})()`),true,'상자는 3×8칸이며 가방은 2×2칸을 차지함');
    const layoutFits=()=>evaluate(`(()=>{const board=document.getElementById('inventoryBoard_main').getBoundingClientRect();const viewport=document.getElementById('invSectionsContainer');const rect=viewport.getBoundingClientRect();const scale=getInventoryScale();const visibleRight=rect.left+(viewport.clientLeft+viewport.clientWidth)*scale;const panel=document.getElementById('lootChestPanel').getBoundingClientRect();const grid=document.getElementById('lootChestItems').getBoundingClientRect();const container=document.getElementById('invMainContainer').getBoundingClientRect();return board.right<=visibleRight+1&&grid.left>=panel.left&&grid.right<=panel.right&&panel.right<=container.right+1&&container.left>=0&&container.right<=innerWidth;})()`);
    assert.equal(await layoutFits(),true,'데스크톱에서 인벤토리 전체와 상자 격자가 잘리지 않음');
    await evaluate(`(()=>{
        const chest=activeLootChest;
        window.__directEquipSaved={contents:chest.contents,bags:player.equippedBags,weapon:player.equipment.mainWeapon,items:myInventoryItems};
        chest.contents=[{id:'direct_bag',baseId:'bag_small',count:1,rot:0},{id:'direct_sword',baseId:'sword_basic',count:1,rot:0}];
        player.equippedBags=[null,null,null,null,null];player.equipment.mainWeapon=null;
        myInventoryItems=[];window.myInventoryItems=myInventoryItems;renderGridInventory();renderLootChest();
    })()`);
    const dragLootToSlot=async(id,selector,touch=false)=>{
        const pos=await evaluate(`(()=>{const item=document.querySelector('[data-item-id="'+${JSON.stringify(id)}+'"]');const slot=document.querySelector(${JSON.stringify(selector)});const a=item.getBoundingClientRect(),b=slot.getBoundingClientRect();return {sx:a.left+a.width/2,sy:a.top+a.height/2,tx:b.left+b.width/2,ty:b.top+b.height/2};})()`);
        if(touch){
            await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.sx,y:pos.sy}]});
            await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pos.sx+12,y:pos.sy}]});
            await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:pos.tx,y:pos.ty}]});
            await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }else{
            await send('Input.dispatchMouseEvent',{type:'mousePressed',x:pos.sx,y:pos.sy,button:'left',clickCount:1});
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.sx+12,y:pos.sy,button:'left',buttons:1});
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.tx,y:pos.ty,button:'left',buttons:1});
            await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:pos.tx,y:pos.ty,button:'left',clickCount:1});
        }
    };
    await dragLootToSlot('direct_bag','.bag-slot[data-slot-index="0"]');
    assert.equal(await evaluate(`player.equippedBags[0]?.id==='direct_bag' && !activeLootChest.contents.some(i=>i.id==='direct_bag')`),true,'상자에서 빈 가방 슬롯으로 직접 장착');
    await resize(390,844,true);await evaluate('autoScaleInventory()');
    assert.equal(await evaluate(`document.querySelector('.slot-mainWeapon').getBoundingClientRect().width>0`),true,'작은 화면에서 장비 슬롯 표시');
    await dragLootToSlot('direct_sword','.slot-mainWeapon',true);
    assert.equal(await evaluate(`player.equipment.mainWeapon?.id==='direct_sword' && !activeLootChest.contents.some(i=>i.id==='direct_sword')`),true,'상자에서 무기를 터치로 직접 장착');
    await resize(1280,800);await evaluate('autoScaleInventory()');
    await evaluate(`activeLootChest.contents.push({id:'swap_sword',baseId:'sword_basic',count:1,rot:0,sockets:[null,{baseId:'scroll_smite',level:2},null]});renderLootChest()`);
    await dragLootToSlot('swap_sword','.slot-mainWeapon');
    assert.equal(await evaluate(`player.equipment.mainWeapon?.id==='swap_sword' && player.equipment.mainWeapon.sockets[1].level===2 && activeLootChest.contents.some(i=>i.id==='direct_sword')`),true,'무기 교체 시 소켓과 기존 무기 보존');
    await evaluate(`activeLootChest.contents.push({id:'swap_bag',baseId:'bag_medium',count:1,rot:0});renderLootChest()`);
    await dragLootToSlot('swap_bag','.bag-slot[data-slot-index="0"]');
    assert.equal(await evaluate(`player.equippedBags[0]?.id==='swap_bag' && activeLootChest.contents.some(i=>i.id==='direct_bag')`),true,'빈 기존 가방을 상자로 돌려보내며 교체');
    await evaluate(`myInventoryItems.push({id:'bag_content',baseId:'potion_hp',count:1,container:'bag_0',gridX:0,gridY:0,rot:0});renderGridInventory()`);
    await dragLootToSlot('direct_bag','.bag-slot[data-slot-index="0"]');
    assert.equal(await evaluate(`player.equippedBags[0]?.id==='swap_bag' && activeLootChest.contents.some(i=>i.id==='direct_bag') && myInventoryItems.some(i=>i.id==='bag_content')`),true,'내용물이 있는 가방의 교체를 막고 아이템 보존');
    await evaluate(`(()=>{
        player.equipment.mainWeapon={id:'old_axe',baseId:'axe_battle',rot:0};
        activeLootChest.contents=[{id:'full_chest_wand',baseId:'wand_basic',rot:0,chestX:0,chestY:0}];
        for(let y=0;y<8;y++) for(let x=0;x<3;x++) if(x!==0 || y>=3) activeLootChest.contents.push({id:'filler_'+x+'_'+y,baseId:'potion_hp',count:1,rot:0,chestX:x,chestY:y});
        renderGridInventory();renderLootChest();
    })()`);
    await dragLootToSlot('full_chest_wand','.slot-mainWeapon');
    assert.equal(await evaluate(`player.equipment.mainWeapon?.id==='old_axe' && activeLootChest.contents.some(i=>i.id==='full_chest_wand') && activeLootChest.contents.length===22`),true,'기존 무기가 상자에 들어가지 않을 때 양쪽 아이템 보존');
    await evaluate(`(()=>{const s=__directEquipSaved;activeLootChest.contents=s.contents;player.equippedBags=s.bags;player.equipment.mainWeapon=s.weapon;myInventoryItems=s.items;window.myInventoryItems=myInventoryItems;updatePlayerTotalStats();renderGridInventory();renderLootChest()})()`);
    console.log('상자에서 가방·무기 직접 장착, 터치 입력과 가방 교체 보존 확인');
    if (lootEquipOnly) return { lootEquip: true };
    const itemId=await evaluate('MAP_DATA.practice.chest.contents[0].id');
    await click('.loot-chest-item');
    assert.equal(await evaluate(`!myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}) && MAP_DATA.practice.chest.contents.length===5`),true,'클릭만으로 상자 아이템을 가져오지 않음');
    const dragChestToInventory=async(id,x,y,boardId='inventoryBoard_main')=>{
        const coords=await evaluate(`(()=>{const item=document.querySelector('[data-item-id="'+${JSON.stringify(id)}+'"]').getBoundingClientRect(),board=document.getElementById(${JSON.stringify(boardId)}).getBoundingClientRect(),scale=getInventoryScale();return {sx:item.left+20*scale,sy:item.top+20*scale,tx:board.left+(${x}*40+20)*scale,ty:board.top+(${y}*40+20)*scale};})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',x:coords.sx,y:coords.sy,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:coords.sx+12,y:coords.sy,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:coords.tx,y:coords.ty,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:coords.tx,y:coords.ty,button:'left',clickCount:1});
    };
    await dragChestToInventory(itemId,0,5,'lootChestItems');
    assert.equal(await evaluate(`MAP_DATA.practice.chest.contents.some(i=>i.id===${JSON.stringify(itemId)}&&i.chestX===0&&i.chestY===5)`),true,'상자 안의 빈 칸으로 재배치');
    await dragChestToInventory(itemId,0,0);
    assert.equal(await evaluate(`!myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}) && MAP_DATA.practice.chest.contents.some(i=>i.id===${JSON.stringify(itemId)})`),true,'인벤토리의 차 있는 칸에 놓으면 상자에 남음');
    await dragChestToInventory(itemId,3,0);
    assert.equal(await evaluate(`myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}&&i.gridX===3&&i.gridY===0) && MAP_DATA.practice.chest.contents.length===4`),true,'상자 아이템을 원하는 인벤토리 칸으로 드래그');
    const dragInventoryToChest=async(x,y,id=itemId)=>{
        const coords=await evaluate(`(()=>{const item=document.getElementById(${JSON.stringify(id)}).querySelector('.grid-item-block').getBoundingClientRect(),board=document.getElementById('lootChestItems').getBoundingClientRect(),scale=getInventoryScale();return {sx:item.left+item.width/2,sy:item.top+item.height/2,tx:board.left+(${x}*40+20)*scale,ty:board.top+(${y}*40+20)*scale};})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',x:coords.sx,y:coords.sy,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:coords.sx+12,y:coords.sy,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:coords.tx,y:coords.ty,button:'left',buttons:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:coords.tx,y:coords.ty,button:'left',clickCount:1});
    };
    await dragInventoryToChest(1,0);
    assert.equal(await evaluate(`myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}) && MAP_DATA.practice.chest.contents.length===4`),true,'차 있는 상자 칸에 드롭하면 원래 소지품 유지');
    await dragInventoryToChest(0,5);
    assert.equal(await evaluate(`!myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}) && MAP_DATA.practice.chest.contents.some(i=>i.id===${JSON.stringify(itemId)} && i.chestX===0 && i.chestY===5) && fieldItems.length===0`),true,'드래그한 아이템을 지정한 상자 칸에 보관');
    await dragChestToInventory(itemId,3,0);
    assert.equal(await evaluate(`myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)}) && MAP_DATA.practice.chest.contents.length===4`),true,'상자에 넣은 아이템을 다시 가져오기');
    const bagId=await evaluate(`MAP_DATA.practice.chest.contents.find(i=>ITEM_DB[i.baseId].type==='bag').id`);
    await dragChestToInventory(bagId,4,1);
    await dragInventoryToChest(2,7,bagId);
    assert.equal(await evaluate(`myInventoryItems.some(i=>i.id===${JSON.stringify(bagId)})`),true,'2×2 가방이 상자 경계를 벗어나면 원래 소지품 유지');
    await dragInventoryToChest(1,5,bagId);
    assert.equal(await evaluate(`MAP_DATA.practice.chest.contents.some(i=>i.id===${JSON.stringify(bagId)}&&i.chestX===1&&i.chestY===5)`),true,'2×2 가방을 빈 2×2 상자 칸에 보관');
    await evaluate(`(()=>{const c=MAP_DATA.practice.chest;window.__lootTestSaved={items:myInventoryItems,bags:player.equippedBags,contents:c.contents};player.equippedBags=[null,null,null,null,null];myInventoryItems=Array.from({length:24},(_,i)=>({id:'full_'+i,baseId:i===0?'arrow':'potion_hp',count:i===0?40:1,container:'main',gridX:i%8,gridY:Math.floor(i/8),rot:0}));c.contents=[{id:'test_potion',baseId:'potion_hp',count:1,rot:0},{id:'test_arrows',baseId:'arrow',count:30,rot:0}];renderGridInventory();renderLootChest()})()`);
    await dragChestToInventory('test_potion',1,0);
    assert.equal(await evaluate(`MAP_DATA.practice.chest.contents.some(i=>i.id==='test_potion') && myInventoryItems.length===24`),true,'인벤토리가 가득 찼을 때 아이템 보존');
    await dragChestToInventory('test_arrows',0,0);
    assert.equal(await evaluate(`myInventoryItems[0].count===64 && MAP_DATA.practice.chest.contents.find(i=>i.id==='test_arrows')?.count===6`),true,'화살을 기존 묶음에 합치고 초과분은 상자에 보존');
    await evaluate(`(()=>{const saved=window.__lootTestSaved;myInventoryItems=saved.items;window.myInventoryItems=myInventoryItems;player.equippedBags=saved.bags;MAP_DATA.practice.chest.contents=saved.contents;renderGridInventory();renderLootChest()})()`);
    await screenshot('loot-panel');
    const remainingPositions=await evaluate(`JSON.stringify(MAP_DATA.practice.chest.contents.map(({id,chestX,chestY})=>({id,chestX,chestY})))`);
    await click('#lootChestPanel button[aria-label="상자 닫기"]');
    assert.equal(await evaluate(`gameState==='playing' && document.getElementById('lootChestPanel').hidden`),true);
    assert.equal(await evaluate(`(()=>{const c=MAP_DATA.practice.chest;targetedFieldItem=null;const x=(c.x+c.w/2-camera.x)*cameraZoom;const y=(c.y+c.h/2-camera.y)*cameraZoom;const r=canvas.getBoundingClientRect();handleCanvasInteraction(r.left+x*r.width/canvas.width,r.top+y*r.height/canvas.height);return gameState==='inventory'&&c.contents.length===4&&fieldItems.length===0;})()`),true,'클릭으로 재개봉하고 남은 물건을 유지');
    assert.equal(await evaluate(`JSON.stringify(MAP_DATA.practice.chest.contents.map(({id,chestX,chestY})=>({id,chestX,chestY})))`),remainingPositions,'재개봉 시 남은 아이템의 칸 위치 유지');
    await resize(390,844,true);await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await evaluate(`autoScaleInventory();new Promise(resolve=>setTimeout(resolve,150))`);
    assert.equal(await layoutFits(),true,'작은 화면에서도 인벤토리 전체와 상자 격자가 잘리지 않음');
    const touchDrag=await evaluate(`(()=>{const item=document.getElementById(${JSON.stringify(itemId)}).querySelector('.grid-item-block').getBoundingClientRect(),board=document.getElementById('lootChestItems').getBoundingClientRect(),scale=getInventoryScale();return {sx:item.left+item.width*.5,sy:item.top+item.height*.5,tx:board.left+20*scale+12,ty:board.top+220*scale};})()`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touchDrag.sx,y:touchDrag.sy}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchDrag.sx+12,y:touchDrag.sy}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchDrag.tx,y:touchDrag.ty}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await evaluate(`MAP_DATA.practice.chest.contents.some(i=>i.id===${JSON.stringify(itemId)}&&i.chestX===0&&i.chestY===5)&&!myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)})`),true,'작은 화면에서 터치 드래그로 상자에 보관');
    const touchOut=await evaluate(`(()=>{const item=document.querySelector('[data-item-id="'+${JSON.stringify(itemId)}+'"]').getBoundingClientRect(),board=document.getElementById('inventoryBoard_main').getBoundingClientRect(),scale=getInventoryScale();return {sx:item.left+item.width*.2,sy:item.top+item.height*.75,tx:board.left+(3*40+20)*scale,ty:board.top+30*scale};})()`);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touchOut.sx,y:touchOut.sy}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchOut.sx+12,y:touchOut.sy}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchOut.tx,y:touchOut.ty}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await evaluate(`myInventoryItems.some(i=>i.id===${JSON.stringify(itemId)})`),true,'터치 드래그로 상자에서 꺼내기');
    await screenshot('loot-panel-mobile');
    await tap('#lootChestPanel button[aria-label="상자 닫기"]');
    assert.equal(await evaluate(`gameState==='playing'`),true,'작은 화면에서도 터치로 닫기');
    await resize(1280,800);
    await evaluate(`myInventoryItems=myInventoryItems.filter(i=>i.id!==${JSON.stringify(itemId)});window.myInventoryItems=myInventoryItems;renderGridInventory(); MAP_DATA.practice.chest.opened=false; MAP_DATA.practice.chest.contents=null`);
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
    for(const [id,sockets] of [['sword_basic',3],['axe_battle',1],['wand_basic',2],['bow_basic',3]]) {
        await click(`[data-action="weapon"][data-id="${id}"]`);
        assert.equal(await evaluate('player.equipment.mainWeapon.baseId'),id);
        assert.equal(await evaluate(`document.querySelectorAll('[data-action="socket"]').length`),sockets);
    }
    console.log('연습장 진입·원본 사본 분리·접기/펼치기·몬스터 3종·무기 4종/소켓 확인');
    await checkWeaponFacing({send,evaluate});
    await checkPracticeAirborne({send,evaluate});
    await evaluate(`document.getElementById('practiceZoom').value='0';document.getElementById('practiceZoom').dispatchEvent(new Event('input',{bubbles:true}))`);await step();

    await click('[data-action="weapon"][data-id="sword_basic"]');
    const strength=await evaluate('player.stats.str');
    await click('[data-action="socket"][data-index="0"]');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[data-action="enchant"]'),button=>button.dataset.id)`),['scroll_smite']);
    await click('[data-action="enchant"][data-id="scroll_smite"]');
    assert.equal(await evaluate('player.stats.str'),strength+5);
    for(const level of [2,3]) {
        await click('[data-action="socket"][data-index="0"]');
        const preview=await evaluate(`document.querySelector('.practice-upgrade-preview').textContent`);
        assert.ok(preview.includes(`Lv${level-1} → Lv${level}`));
        assert.ok(preview.includes(`힘 +${(level-1)*5} → +${level*5}`));
        if(level===2) await screenshot('practice-enchant-upgrade');
        await click('[data-action="enchant"][data-id="scroll_smite"]');
        assert.equal(await evaluate('player.equipment.mainWeapon.sockets[0].level'),level);
        assert.equal(await evaluate('player.stats.str'),strength+level*5);
        assert.ok((await evaluate(`document.querySelector('[data-action="socket"][data-index="0"]').textContent`)).includes(`Lv${level}`));
    }
    await click('[data-action="weapon"][data-id="wand_basic"]');
    await click('[data-action="weapon"][data-id="sword_basic"]');
    assert.equal(await evaluate('player.equipment.mainWeapon.sockets[0].level'),3,'무기 재선택 후 강화 단계 유지');
    assert.equal(await evaluate('player.stats.str'),strength+15);
    const legacy=await evaluate(`(()=>{
        const weapon=player.equipment.mainWeapon,saved=weapon.sockets[0];
        weapon.sockets[0]='scroll_smite';
        const result=applyPracticeEnchant(0,'scroll_smite');
        const level=weapon.sockets[0].level;
        weapon.sockets[0]=saved;updatePlayerTotalStats();renderPracticeMenu();
        return{result,level};
    })()`);
    assert.deepEqual(legacy,{result:true,level:2},'이전 문자열 형식의 소켓도 1→2 강화');
    await click('[data-action="socket"][data-index="1"]');
    assert.equal(await evaluate('getPracticeEnchantChoices(1).includes("scroll_smite")'),false);
    assert.equal(await evaluate('applyPracticeEnchant(1,"scroll_smite")'),false);
    await click('[data-action="weapon"][data-id="bow_basic"]');
    const replacement=await evaluate(`(()=>{
        player.equipment.mainWeapon.sockets[0]={baseId:'scroll_smite',level:3};
        const result=applyPracticeEnchant(0,'scroll_homing');
        const socket={...player.equipment.mainWeapon.sockets[0]};
        const specialUpgrade=applyPracticeEnchant(0,'scroll_homing');
        player.equipment.mainWeapon.sockets=[null,null,null];updatePlayerTotalStats();renderPracticeMenu();
        return{result,socket,specialUpgrade};
    })()`);
    assert.deepEqual(replacement,{result:true,socket:{baseId:'scroll_homing',level:1},specialUpgrade:false});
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
    console.log('강타 Lv1→2→3·단계/효과 표시·무기 재선택 유지·교체 Lv1·추격/분열 유지·미소모·중복 제한·기존 소켓 연결 확인');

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
    assert.equal(await evaluate('getCombatEnemies()[0].hp<getCombatEnemies()[0].maxHp || !getCombatEnemies()[0].active'),true,'실제 화살 피격');
    assert.equal(await evaluate('fieldItems.length'),0,'연습용 화살이 실제 아이템으로 남지 않음');
    await evaluate(`attackTimer=0;choosePracticeWeapon('sword_basic');spawnPracticeMonster();player.x=1450;player.y=1110;`);await step();
    const melee=await evaluate(`({x:(1450-camera.x)*cameraZoom,y:(1050-camera.y)*cameraZoom})`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...melee,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...melee,button:'left',clickCount:1});
    assert.equal(await evaluate('getCombatEnemies()[0].hp<getCombatEnemies()[0].maxHp'),true,'근접 공격 피격');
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
    assert.ok(await evaluate('getPlayerFootHitbox().y>=MAP_DATA.practice.barrier.y+MAP_DATA.practice.barrier.h-0.001'),'발이 연습장 벽을 넘지 않음');
    assert.ok(await evaluate('getPlayerDamageHitbox().y<MAP_DATA.practice.barrier.y+MAP_DATA.practice.barrier.h'),'몸은 연습장 벽과 겹침');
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
    await tap('[data-action="socket"][data-index="0"]');await tap('[data-action="enchant"][data-id="scroll_smite"]');
    assert.equal(await evaluate('player.equipment.mainWeapon.sockets[0].level'),2,'모바일 같은 소켓 재선택 강화');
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
    await evaluate(`choosePracticeWeapon('bow_basic');exitPracticeRoom();`);
    await evaluate(`new Promise(resolve=>setTimeout(resolve,300))`);
    assert.equal(await evaluate('JSON.stringify({player,myInventoryItems,personalStorage,quest,dolpha,fieldItems})===__originalJson'),true,'연습장 퇴장 후 원본 상태 유지');
    await tap('#lobbyOnlineButton');await tap('.preparation-start');
    assert.equal(await evaluate('currentMap'),'dungeon');
    assert.equal(await evaluate('player.equipment.mainWeapon.id'),await evaluate('__originalState.player.equipment.mainWeapon.id'));
    assert.equal(await evaluate('MAP_DATA.dungeon.goblins.length'),12);assert.equal(await evaluate('MAP_DATA.dungeon.chests.length'),5);
    await checkWeaponFacing({send,evaluate,practice:false});
    await checkDungeonAirborneHitbox({evaluate});
    console.log('퇴장 시 원본 참조·인챈트·소지품·체력 복원·재입장·온라인 던전 입장 확인');
    return{weapons:4,monsters:3,enchants:3,aiDetourSteps:route.steps,originalRestored:true,mobile:true};
}
