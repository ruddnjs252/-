// 연습 중에는 원본이 아닌 사본을 사용하며, 퇴장 시 원본 참조를 돌려놓습니다.
const practiceState = { active: false, snapshot: null, ai: false, level: 1, collapsed: false, view: null, socket: null, weapons: {}, respawn: 0, session: 0 };

function isPracticeRoom() { return practiceState.active && currentMap === "practice"; }

function getCombatEnemies() {
    if (isPracticeRoom()) return MAP_DATA.practice.goblins;
    if (currentMap !== "dungeon") return [];
    return Array.isArray(MAP_DATA.dungeon.goblins) ? MAP_DATA.dungeon.goblins : [MAP_DATA.dungeon.goblin].filter(Boolean);
}

function clearPracticeActions() {
    keys = {};
    isRightMouseDown = false;
    attackTimer = 0;
    cancelBowCharging();
    resetPlayerJump();
    player.dashTimer = 0;
    player.activeSkillType = null;
    player.aimingSkill = null;
    player.lockedTarget = null;
    targetedFieldItem = null;
    projectiles = [];
    floatingTexts = [];
    visualEffects = [];
    clearEnchantRegistration();
}

function enterPracticeRoom() {
    if (gameState !== "lobby" || storageOpenedFromLobby || practiceState.active || dragItemState.active || dragSkillState.active) return false;
    const original = { player, myInventoryItems, personalStorage, containerMaps, gridMap, storageMap, quest, dolpha,
        fieldItems, projectiles, floatingTexts, visualEffects, camera, zoom: cameraZoom, currentMap, inventory, equipment, totalFreePoints, tempSelectedJobs };
    // 먼저 복사에 성공한 뒤에만 전역 참조를 교체합니다.
    const sandbox = structuredClone(original);
    practiceState.snapshot = original;
    player = sandbox.player;
    myInventoryItems = sandbox.myInventoryItems;
    window.myInventoryItems = myInventoryItems;
    personalStorage = sandbox.personalStorage;
    containerMaps = sandbox.containerMaps; gridMap = sandbox.gridMap; storageMap = sandbox.storageMap;
    quest = sandbox.quest; dolpha = sandbox.dolpha;
    inventory = sandbox.inventory; equipment = sandbox.equipment;
    tempSelectedJobs = sandbox.tempSelectedJobs;
    camera = sandbox.camera;
    fieldItems = [];
    practiceState.active = true;
    practiceState.session++;
    practiceState.ai = false;
    practiceState.level = 1;
    practiceState.collapsed = false;
    practiceState.view = null;
    practiceState.socket = null;
    practiceState.weapons = {};
    currentMap = "practice";
    gameState = "playing";
    clearPracticeActions();
    updatePlayerTotalStats();
    resetPracticePlayer();
    spawnPracticeMonster();
    // 던전 입장과 달리 로비를 재사용하되, 로그인 배경 영상은 완전히 숨깁니다.
    for (const screen of [titleScreen, loginScreen, animScreen]) screen.style.display="none";
    lobbyScreen.classList.add("hidden-screen");
    introMusicButton.style.display = "none";
    document.body.classList.add("practice-mode");
    practicePanel.hidden = false;
    document.getElementById("vpad-container").style.display = "block";
    renderPracticeMenu();
    renderEquipSlotsUI(); updateArrowCountUI();
    document.activeElement?.blur();
    return true;
}

function exitPracticeRoom() {
    if (!practiceState.active || dragItemState.active || dragSkillState.active) return false;
    if (gameState === "inventory" || gameState === "storage") closeUI();
    clearPracticeActions();
    const saved = practiceState.snapshot;
    player = saved.player;
    myInventoryItems = saved.myInventoryItems; window.myInventoryItems = myInventoryItems;
    personalStorage = saved.personalStorage;
    containerMaps = saved.containerMaps; gridMap = saved.gridMap; storageMap = saved.storageMap;
    quest = saved.quest; dolpha = saved.dolpha;
    fieldItems = saved.fieldItems; projectiles = saved.projectiles;
    floatingTexts = saved.floatingTexts; visualEffects = saved.visualEffects;
    inventory = saved.inventory; equipment = saved.equipment;
    totalFreePoints = saved.totalFreePoints; tempSelectedJobs = saved.tempSelectedJobs;
    camera = saved.camera; cameraZoom = saved.zoom; window.cameraZoom = cameraZoom;
    currentMap = saved.currentMap;
    practiceState.active = false;
    practiceState.snapshot = null;
    practiceState.weapons = {};
    MAP_DATA.practice.goblins = [];
    isMenuOpen = false;
    sysMenuOverlay.style.display = "none";
    practicePanel.hidden = true;
    document.body.classList.remove("practice-mode");
    document.getElementById("vpad-container").style.display = "none";
    introMusicButton.style.display = "";
    gameState = "lobby";
    lobbyScreen.classList.remove("hidden-screen");
    renderGridInventory(); updateQuickSlotUI(); updateNotiBadges();
    document.getElementById("lobbyPracticeButton").focus();
    return true;
}

function resetPracticePlayer() {
    clearPracticeActions();
    Object.assign(player, MAP_DATA.practice.playerSpawn);
    player.facing = "up"; player.moveDirX = 0; player.moveDirY = -1;
    player.currentHp = player.maxHp;
    player.currentMana = player.maxMana;
    player.currentStamina = player.maxStamina;
    player.skillCooldowns = {};
}

function spawnPracticeMonster(level = practiceState.level) {
    if (!isPracticeRoom() || ![1,2,3].includes(level)) return;
    practiceState.level = level;
    practiceState.respawn = 0;
    player.lockedTarget = null;
    projectiles = [];
    MAP_DATA.practice.goblins = [{ ...MAP_DATA.practice.monsterSpawn, id: "practice-monster", practice: true,
        name: `고블린 lv${level}`, size: 30, hp: 120, maxHp: 120,
        speed: 0.65 + (level - 1) * 0.08, damage: 2, expReward: 0, active: true, attackWait: 0 }];
}

function damagePracticeMonster(damage, monster) {
    if (!isPracticeRoom() || !MAP_DATA.practice.goblins.includes(monster) || !monster.active) return;
    monster.hp = Math.max(0, monster.hp - damage);
    addFloatingText(monster.x, monster.y - monster.size, damage, "orange");
    if (monster.hp === 0) {
        monster.active = false;
        practiceState.respawn = 1200;
        player.lockedTarget = null;
    }
}

function practiceSegmentBlocked(from, to, padding) {
    const wall = MAP_DATA.practice.barrier;
    let low = 0, high = 1;
    for (const [axis, start, end] of [["x", wall.x-padding, wall.x+wall.w+padding], ["y", wall.y-padding, wall.y+wall.h+padding]]) {
        const delta = to[axis] - from[axis];
        if (Math.abs(delta) < 0.00001) {
            if (from[axis] <= start || from[axis] >= end) return false;
        } else {
            const a = (start-from[axis])/delta, b = (end-from[axis])/delta;
            low = Math.max(low, Math.min(a,b)); high = Math.min(high, Math.max(a,b));
            if (low >= high) return false;
        }
    }
    return low < high;
}

function practiceNextWaypoint(monster) {
    const padding = monster.size / 2 + 5;
    if (!practiceSegmentBlocked(monster, player, padding)) return player;
    const wall = MAP_DATA.practice.barrier;
    const margin = padding + 3;
    const nodes = [monster, player, {x:wall.x-margin,y:wall.y-margin}, {x:wall.x+wall.w+margin,y:wall.y-margin},
        {x:wall.x-margin,y:wall.y+wall.h+margin}, {x:wall.x+wall.w+margin,y:wall.y+wall.h+margin}];
    const distance = nodes.map(()=>Infinity), previous = nodes.map(()=>-1), visited = new Set();
    distance[0] = 0;
    for (let count = 0; count < nodes.length; count++) {
        let best = -1;
        nodes.forEach((_, i)=>{if(!visited.has(i) && (best<0 || distance[i]<distance[best])) best=i;});
        if (best<0 || !Number.isFinite(distance[best])) break;
        visited.add(best);
        for (let next = 0; next < nodes.length; next++) {
            if (visited.has(next) || practiceSegmentBlocked(nodes[best],nodes[next],padding)) continue;
            const candidate = distance[best]+Math.hypot(nodes[next].x-nodes[best].x,nodes[next].y-nodes[best].y);
            if (candidate<distance[next]) {distance[next]=candidate;previous[next]=best;}
        }
    }
    let next = 1;
    while(previous[next]>0) next=previous[next];
    return previous[next]===0 ? nodes[next] : monster;
}

function updatePracticeRoom(milliseconds) {
    if (!isPracticeRoom() || gameState !== "playing" || isMenuOpen) return;
    if (player.currentHp <= 0) { resetPracticePlayer(); addFloatingText(player.x,player.y-35,"연습 위치에서 회복했습니다","white"); }
    if (practiceState.respawn>0) {
        practiceState.respawn -= milliseconds;
        if(practiceState.respawn<=0) spawnPracticeMonster();
    }
    if (!practiceState.ai) return;
    const monster = MAP_DATA.practice.goblins[0];
    if (!monster?.active) return;
    monster.attackWait = Math.max(0,monster.attackWait-milliseconds);
    if (Math.hypot(player.x-monster.x,player.y-monster.y)>28) {
        const target = practiceNextWaypoint(monster);
        const dx=target.x-monster.x, dy=target.y-monster.y, length=Math.hypot(dx,dy);
        if(length>0.001) {
            const speed=Math.min(length,monster.speed*milliseconds/(1000/60));
            const x=monster.x+dx/length*speed,y=monster.y+dy/length*speed;
            if(!checkObstacleCollision(x-monster.size/2,y-monster.size/2,monster.size,monster.size)) {monster.x=x;monster.y=y;}
        }
    } else if(monster.attackWait===0) {
        player.currentHp=Math.max(0,player.currentHp-monster.damage);
        monster.attackWait=900;
        addFloatingText(player.x,player.y-20,monster.damage,"red");
    }
}

function updatePracticeCamera() {
    const room=MAP_DATA.practice.bounds;
    const panel=practicePanel.getBoundingClientRect();
    const width=Math.max(100,canvas.width-panel.width-36);
    const height=Math.max(100,canvas.height-90-Math.min(170,canvas.height*.24));
    cameraZoom=Math.min(width/room.w,height/room.h);
    window.cameraZoom=cameraZoom;
    camera.x=room.x-(12+(width-room.w*cameraZoom)/2)/cameraZoom;
    camera.y=room.y-(90+(height-room.h*cameraZoom)/2)/cameraZoom;
}

function drawPracticeWorld(context) {
    const room=MAP_DATA.practice.bounds, wall=MAP_DATA.practice.barrier;
    context.save();
    context.fillStyle="#7b8182";context.fillRect(room.x,room.y,room.w,room.h);
    context.strokeStyle="#464e50";context.lineWidth=1.5;
    for(let row=0;row<Math.ceil(room.h/80);row++) {
        const y=room.y+row*80;
        context.beginPath();context.moveTo(room.x,y);context.lineTo(room.x+room.w,y);context.stroke();
        for(let x=room.x+(row%2?100:0);x<room.x+room.w;x+=200) {
            context.beginPath();context.moveTo(x,y);context.lineTo(x,Math.min(room.y+room.h,y+80));context.stroke();
        }
    }
    context.strokeStyle="#30383a";context.lineWidth=16;context.strokeRect(room.x+8,room.y+8,room.w-16,room.h-16);
    context.fillStyle="#41494c";context.fillRect(wall.x,wall.y,wall.w,wall.h);
    context.strokeStyle="#252d30";context.lineWidth=3;context.strokeRect(wall.x,wall.y,wall.w,wall.h);
    const spawn=MAP_DATA.practice.playerSpawn;
    context.beginPath();context.arc(spawn.x,spawn.y,36,0,Math.PI*2);context.fillStyle="#eef1eb";context.fill();
    const target=MAP_DATA.practice.monsterSpawn;
    context.beginPath();context.moveTo(target.x,target.y-23);context.lineTo(target.x-25,target.y+19);context.lineTo(target.x+25,target.y+19);context.closePath();
    context.strokeStyle="#d6f3b7";context.lineWidth=2;context.stroke();
    context.restore();
}

function practiceCanConfigure() {
    return isPracticeRoom() && gameState === "playing" && !isMenuOpen && !player.jump && player.dashTimer<=0 && !dragItemState.active;
}

function choosePracticeWeapon(baseId) {
    const base=ITEM_DB[baseId];
    if(!practiceCanConfigure() || !base || base.type!=="equip" || base.equipSlot!=="mainWeapon") return false;
    if(!practiceState.weapons[baseId]) practiceState.weapons[baseId]={id:`practice_${practiceState.session}_${baseId}`,baseId,rot:0,sockets:Array(base.maxSockets||0).fill(null)};
    player.equipment.mainWeapon=practiceState.weapons[baseId];
    practiceState.socket=null;
    clearPracticeActions();updatePlayerTotalStats();renderEquipSlotsUI();updateArrowCountUI();renderPracticeMenu();
    return true;
}

function getPracticeEnchantChoices(index) {
    const weapon=player.equipment.mainWeapon, base=weapon && ITEM_DB[weapon.baseId];
    if(!base || !Number.isInteger(index) || index<0 || index>=(base.maxSockets||0)) return [];
    return Object.entries(ITEM_DB).filter(([id,item])=>item.type==="enchant" &&
        (!item.enchantEffect?.type || weapon.baseId==="bow_basic" || base.weaponType==="bow") &&
        !(weapon.sockets||[]).some((socket,i)=>i!==index && (typeof socket==="string"?socket:socket?.baseId)===id)).map(([id])=>id);
}

function applyPracticeEnchant(index, baseId) {
    if(!practiceCanConfigure() || !getPracticeEnchantChoices(index).includes(baseId)) return false;
    const weapon=player.equipment.mainWeapon;
    if(!weapon.sockets) weapon.sockets=Array(ITEM_DB[weapon.baseId].maxSockets||0).fill(null);
    weapon.sockets[index]={baseId,level:1};
    practiceState.socket=null;
    updatePlayerTotalStats();renderEquipSlotsUI();renderPracticeMenu();
    return true;
}

function openPracticeEnchantSocket(index) {
    if (!isPracticeRoom()) return;
    if (gameState === "inventory" || gameState === "storage") closeUI();
    if (!practiceCanConfigure()) return;
    practiceState.collapsed=false;practiceState.view="weapons";practiceState.socket=index;
    renderPracticeMenu();
}

const practicePanel=document.createElement("aside");
practicePanel.id="practicePanel";practicePanel.hidden=true;practicePanel.setAttribute("aria-label","연습장 메뉴");
practicePanel.innerHTML=`<div class="practice-sidebar">
    <button type="button" id="practiceToggle" data-action="collapse" aria-expanded="true">접기 ››</button>
    <h2 class="practice-title">연습장</h2>
    <button type="button" id="practiceAi" data-action="ai" aria-pressed="false">몬스터 AI: 꺼짐</button>
    <button type="button" id="practiceMonsters" data-action="monsters" aria-expanded="false">‹ 몬스터 선택</button>
    <button type="button" id="practiceWeapons" data-action="weapons" aria-expanded="false">‹ 무기 선택</button>
    <p class="practice-hint">무기와 두루마리를 자유롭게 시험하세요.<br>나가면 입장 전 상태로 돌아갑니다.</p>
    <p id="practiceStatus" role="status" aria-live="polite"></p>
    <button type="button" id="practiceExit" data-action="exit">나가기</button>
    </div><section class="practice-flyout" id="practiceFlyout" hidden aria-label="추가 선택 메뉴"></section>`;
document.body.appendChild(practicePanel);
practicePanel.addEventListener("pointerdown",event=>event.stopPropagation());
practicePanel.addEventListener("touchstart",event=>event.stopPropagation(),{passive:true});
practicePanel.addEventListener("keydown",event=>{if(event.code==="Space" || event.key==="Enter") event.stopPropagation();});
practicePanel.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button || !isPracticeRoom()) return;
    const action=button.dataset.action;
    if(action==="exit") {exitPracticeRoom();return;}
    if(action==="collapse") {practiceState.collapsed=!practiceState.collapsed;practiceState.view=null;}
    else if(action==="ai") practiceState.ai=!practiceState.ai;
    else if(action==="monsters" || action==="weapons") {practiceState.view=practiceState.view===action?null:action;practiceState.socket=null;}
    else if(action==="monster" && practiceCanConfigure()) spawnPracticeMonster(Number(button.dataset.level));
    else if(action==="weapon") choosePracticeWeapon(button.dataset.id);
    else if(action==="socket" && practiceCanConfigure()) practiceState.socket=Number(button.dataset.index);
    else if(action==="enchant") applyPracticeEnchant(practiceState.socket,button.dataset.id);
    renderPracticeMenu();button.blur();
});

function renderPracticeMenu() {
    practicePanel.classList.toggle("is-collapsed",practiceState.collapsed);
    const toggle=document.getElementById("practiceToggle");
    toggle.textContent=practiceState.collapsed?"‹‹":"접기 ››";toggle.setAttribute("aria-label",practiceState.collapsed?"연습장 메뉴 펼치기":"연습장 메뉴 접기");
    toggle.setAttribute("aria-expanded",String(!practiceState.collapsed));
    const ai=document.getElementById("practiceAi");ai.textContent=`몬스터 AI: ${practiceState.ai?"켜짐":"꺼짐"}`;ai.setAttribute("aria-pressed",String(practiceState.ai));
    for(const name of ["monsters","weapons"]) document.getElementById(name==="monsters"?"practiceMonsters":"practiceWeapons").setAttribute("aria-expanded",String(practiceState.view===name));
    const weapon=player.equipment.mainWeapon;
    document.getElementById("practiceStatus").textContent=`몬스터: 고블린 lv${practiceState.level}\n무기: ${weapon?ITEM_DB[weapon.baseId]?.name:"장착 안 함"}`;
    const flyout=document.getElementById("practiceFlyout");flyout.hidden=!practiceState.view||practiceState.collapsed;flyout.replaceChildren();
    if(flyout.hidden) return;
    const heading=document.createElement("h3");heading.textContent=practiceState.view==="monsters"?"몬스터 선택":"무기 선택";flyout.append(heading);
    const options=document.createElement("div");options.className="practice-options";flyout.append(options);
    const addButton=(parent,text,action,data={})=>{
        const button=document.createElement("button");button.type="button";button.textContent=text;button.dataset.action=action;
        Object.assign(button.dataset,data);parent.append(button);return button;
    };
    if(practiceState.view==="monsters") {
        for(const level of [1,2,3]) addButton(options,`고블린 lv${level}`,"monster",{level}).setAttribute("aria-current",String(level===practiceState.level));
    } else {
        for(const [id,item] of Object.entries(ITEM_DB)) if(item.type==="equip" && item.equipSlot==="mainWeapon") addButton(options,item.name,"weapon",{id}).setAttribute("aria-current",String(weapon?.baseId===id));
        if(!weapon) return;
        const sockets=document.createElement("div");sockets.className="practice-sockets";flyout.append(sockets);
        const count=ITEM_DB[weapon.baseId].maxSockets||0;
        if(!count) {sockets.textContent="이 무기는 소켓이 없습니다.";return;}
        for(let i=0;i<count;i++) {
            const socket=weapon.sockets?.[i],id=typeof socket==="string"?socket:socket?.baseId;
            addButton(sockets,`소켓 ${i+1}: ${id?ITEM_DB[id]?.name:"비어 있음"}`,"socket",{index:i});
        }
        if(practiceState.socket!==null) {
            const list=document.createElement("div");list.className="practice-enchants";
            const text=document.createElement("p");text.textContent="연습용 두루마리 · 소지품 소모 없음";list.append(text);
            for(const id of getPracticeEnchantChoices(practiceState.socket)) addButton(list,ITEM_DB[id].name,"enchant",{id});
            sockets.append(list);
        }
    }
}
