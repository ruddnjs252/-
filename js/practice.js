// 연습 중에는 원본이 아닌 사본을 사용하며, 퇴장 시 원본 참조를 돌려놓습니다.
const practiceState = { active: false, snapshot: null, ai: false, level: 1, collapsed: false, zoom: 50, vision: false, view: null, socket: null, weapons: {}, respawn: 0, session: 0, character: "green", characterSprites: null, characterLoading: null, characterError: false, characterRequest: 0 };
const PRACTICE_CHARACTERS = {
    green: { name: "녹색", folder: "green-original" },
    red: { name: "빨강", folder: "character-red" },
    blue: { name: "파랑", folder: "character-blue" },
    white: { name: "하얀색", folder: "character-white" },
    gray: { name: "회색", folder: "character-gray" }
};
const practiceCharacterCache = new Map();

function loadPracticeCharacter(id) {
    if (id === "green") return Promise.resolve(null);
    if (practiceCharacterCache.has(id)) return practiceCharacterCache.get(id);
    const folder = PRACTICE_CHARACTERS[id]?.folder;
    if (!folder) return Promise.reject(new Error("알 수 없는 캐릭터"));
    const set = { bounds: {} };
    const files = { down: "down", up: "up", side: "right", downRight: "down-right", upRight: "up-right" };
    const promise = Promise.all(Object.entries(files).map(([key, name]) => new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
            if (!image.naturalWidth || !image.naturalHeight) { reject(new Error("빈 이미지")); return; }
            set[key] = image;
            set.bounds[key] = measurePlayerSprite(image);
            resolve();
        };
        image.onerror = () => reject(new Error("이미지를 불러오지 못했습니다."));
        image.src = `assets/player/${folder}/${name}.png`;
    }))).then(() => set).catch(error => { practiceCharacterCache.delete(id); throw error; });
    practiceCharacterCache.set(id, promise);
    return promise;
}

async function choosePracticeCharacter(id) {
    if (!isPracticeRoom() || !PRACTICE_CHARACTERS[id]) return;
    const request = ++practiceState.characterRequest;
    const session = practiceState.session;
    practiceState.characterLoading = id;
    practiceState.characterError = false;
    renderPracticeMenu();
    try {
        const sprites = await loadPracticeCharacter(id);
        if (!isPracticeRoom() || practiceState.session !== session || practiceState.characterRequest !== request) return;
        practiceState.characterSprites = sprites;
        practiceState.character = id;
    } catch {
        if (!isPracticeRoom() || practiceState.session !== session || practiceState.characterRequest !== request) return;
        practiceState.characterError = true;
    }
    if (!isPracticeRoom() || practiceState.session !== session || practiceState.characterRequest !== request) return;
    practiceState.characterLoading = null;
    renderPracticeMenu();
}

function isPracticeRoom() { return practiceState.active && currentMap === "practice"; }

const lootChestSprites = { closed: new Image(), open: new Image() };
lootChestSprites.closed.src = "assets/chest/closed.png";
lootChestSprites.open.src = "assets/chest/open.png";

function getCurrentLootChests() {
    if (isPracticeRoom()) return [MAP_DATA.practice.chest];
    if (currentMap === "dungeon") return MAP_DATA.dungeon.chests || [];
    return [];
}

function drawLootChest(context, chest) {
    const image = chest.opened ? lootChestSprites.open : lootChestSprites.closed;
    context.save();
    context.imageSmoothingEnabled = false;
    if (image.complete && image.naturalWidth) {
        // 투명 여백을 제외해 두 원본의 상자 본체 높이를 맞춥니다.
        if (chest.opened) context.drawImage(image, 95, 329, 1009, 653, chest.x - 6, chest.y, 56, chest.h);
        else context.drawImage(image, 64, 112, 408, 296, chest.x - 6, chest.y, 50, chest.h);
    } else {
        context.fillStyle = chest.opened ? "#75452c" : "#a96b3b";
        context.fillRect(chest.x, chest.y, chest.w, chest.h);
    }
    context.fillStyle = chest.opened ? "#eee" : "#fff3c0";
    context.font = "bold 11px sans-serif";
    context.textAlign = "center";
    context.fillText(chest.opened ? "열린 상자 [클릭/F]" : "보물상자 [클릭/F]", chest.x + chest.w / 2, chest.y - 6);
    context.restore();
}

function getCombatEnemies() {
    if (typeof isMapTestPlay === "function" && isMapTestPlay()) return mapTestState.goblins;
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
    player.lockedTarget = null;
    targetedFieldItem = null;
    projectiles = [];
    floatingTexts = [];
    visualEffects = [];
    clearEnchantRegistration();
}

function enterPracticeRoom() {
    if (gameState !== "lobby" || storageOpenedFromLobby || practiceState.active || dragItemState.active || consumableDragState.active) return false;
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
    practiceState.zoom = 50;
    practiceState.vision = false;
    practiceState.character = "green";
    practiceState.characterSprites = null;
    practiceState.characterLoading = null;
    practiceState.characterError = false;
    practiceState.characterRequest++;
    practiceState.view = null;
    practiceState.socket = null;
    practiceState.weapons = {};
    currentMap = "practice";
    MAP_DATA.practice.chest.opened = false;
    MAP_DATA.practice.chest.contents = null;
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
    if (!practiceState.active || dragItemState.active || consumableDragState.active) return false;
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
    practiceState.characterRequest++;
    practiceState.characterSprites = null;
    practiceState.characterLoading = null;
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
}

function spawnPracticeMonster(level = practiceState.level) {
    if (!isPracticeRoom() || ![1,2,3].includes(level)) return;
    practiceState.level = level;
    practiceState.respawn = 0;
    player.lockedTarget = null;
    projectiles = [];
    MAP_DATA.practice.goblins = [{ ...MAP_DATA.practice.monsterSpawn, id: "practice-monster", practice: true,
        name: `고블린 lv${level}`, size: 30, hp: HEALTH_RULES.goblinHearts * 2, maxHp: HEALTH_RULES.goblinHearts * 2,
        speed: 0.65 + (level - 1) * 0.08, damage: attackToHealthDamage(HEALTH_RULES.goblinAttack), expReward: 0, active: true, attackWait: 0 }];
}

function damagePracticeMonster(damage, monster, hitOptions = {}) {
    if (!isPracticeRoom() || !MAP_DATA.practice.goblins.includes(monster) || !monster.active) return;
    monster.hp = Math.max(0, monster.hp - damage);
    addFloatingText(monster.x, monster.y - monster.size, damage / 2, "orange");
    if (monster.hp > 0 && typeof triggerGoblinHitVisual === "function") {
        triggerGoblinHitVisual(monster, hitOptions);
    }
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
    if (player.currentHp + (player.bonusHp || 0) <= 0) { resetPracticePlayer(); addFloatingText(player.x,player.y-35,"연습 위치에서 회복했습니다","white"); }
    if (practiceState.respawn>0) {
        practiceState.respawn -= milliseconds;
        if(practiceState.respawn<=0) spawnPracticeMonster();
    }
    if (!practiceState.ai) return;
    const monster = MAP_DATA.practice.goblins[0];
    if (!monster?.active) return;
    monster.attackWait = Math.max(0,monster.attackWait-milliseconds);
    if (!playerDamageHitboxIntersectsCircle(monster.x,monster.y,monster.size/2)) {
        const target = practiceNextWaypoint(monster);
        const dx=target.x-monster.x, dy=target.y-monster.y, length=Math.hypot(dx,dy);
        if(length>0.001) {
            const speed=Math.min(length,monster.speed*milliseconds/(1000/60));
            const x=monster.x+dx/length*speed,y=monster.y+dy/length*speed;
            if(!checkObstacleCollision(x-monster.size/2,y-monster.size/2,monster.size,monster.size)) {monster.x=x;monster.y=y;}
        }
    } else if(monster.attackWait===0 && !isPlayerAirborne()) {
        const hit = applyPlayerDamage(monster.damage);
        monster.attackWait=900;
        addFloatingText(player.x,player.y-20,hit.absorbed ? "방어막" : hit.damage / 2,"red");
    }
}

function updatePracticeCamera() {
    const room=MAP_DATA.practice.bounds;
    const panel=practicePanel.getBoundingClientRect();
    const width=Math.max(100,canvas.width-panel.width-36);
    const height=Math.max(100,canvas.height-90-Math.min(170,canvas.height*.24));
    const fitZoom=Math.min(width/room.w,height/room.h);
    cameraZoom=fitZoom*(1+2*practiceState.zoom/100);
    window.cameraZoom=cameraZoom;
    // 전체 방보다 화면이 넓으면 방을 가운데에 두고, 확대 중에는 방 경계 안에서 플레이어를 추적한다.
    function follow(value, start, size, inset, extent) {
        const min=start-inset/cameraZoom;
        const max=start+size-(inset+extent)/cameraZoom;
        if (min>max) return (min+max)/2;
        return Math.max(min,Math.min(max,value-(inset+extent/2)/cameraZoom));
    }
    camera.x=follow(player.x,room.x,room.w,12,width);
    camera.y=follow(player.y,room.y,room.h,90,height);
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
    drawLootChest(context, MAP_DATA.practice.chest);
    context.restore();
}

function practiceCanConfigure() {
    return isPracticeRoom() && gameState === "playing" && !isMenuOpen && !player.jump && !dragItemState.active;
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
    return Object.entries(ITEM_DB).filter(([id,item])=>item.type==="enchant" && item.enchantEffect?.type!=="protection" &&
        (!item.enchantEffect?.type || weapon.baseId==="bow_basic" || base.weaponType==="bow") &&
        !(weapon.sockets||[]).some((socket,i)=>i!==index && (typeof socket==="string"?socket:socket?.baseId)===id)).map(([id])=>id);
}

function applyPracticeEnchant(index, baseId) {
    if(!practiceCanConfigure() || !getPracticeEnchantChoices(index).includes(baseId)) return false;
    const weapon=player.equipment.mainWeapon;
    if(!weapon.sockets) weapon.sockets=Array(ITEM_DB[weapon.baseId].maxSockets||0).fill(null);
    const current=getPracticeSocketInfo(weapon.sockets[index]);
    const effect=ITEM_DB[baseId].enchantEffect;
    const same=current.baseId===baseId;
    // 같은 수치형 인챈트는 강화하고, 종류를 바꿀 때만 1레벨로 장착합니다.
    if(same && (!effect?.stat || !Number.isFinite(effect.value))) return false;
    const level=same?current.level+1:1;
    if(!Number.isSafeInteger(level)) return false;
    weapon.sockets[index]={baseId,level};
    practiceState.socket=null;
    updatePlayerTotalStats();renderEquipSlotsUI();renderPracticeMenu();
    return true;
}

function getPracticeSocketInfo(socket) {
    return {
        baseId:typeof socket==="string"?socket:socket?.baseId,
        level:Number.isSafeInteger(socket?.level)&&socket.level>0?socket.level:1
    };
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
    <button type="button" id="practiceVision" data-action="vision" aria-pressed="false">60도 시야각: 꺼짐</button>
    <button type="button" id="practiceCharacters" data-action="characters" aria-expanded="false">‹ 캐릭터 선택</button>
    <button type="button" id="practiceMonsters" data-action="monsters" aria-expanded="false">‹ 몬스터 선택</button>
    <button type="button" id="practiceWeapons" data-action="weapons" aria-expanded="false">‹ 무기 선택</button>
    <label class="practice-zoom" for="practiceZoom"><span>카메라 줌 <output id="practiceZoomValue" for="practiceZoom">50</output></span>
        <input id="practiceZoom" type="range" min="0" max="100" step="1" value="50"></label>
    <p class="practice-hint">무기와 두루마리를 자유롭게 시험하세요.<br>나가면 입장 전 상태로 돌아갑니다.</p>
    <p id="practiceStatus" role="status" aria-live="polite"></p>
    <button type="button" id="practiceExit" data-action="exit">나가기</button>
    </div><section class="practice-flyout" id="practiceFlyout" hidden aria-label="추가 선택 메뉴"></section>`;
document.body.appendChild(practicePanel);
practicePanel.addEventListener("pointerdown",event=>event.stopPropagation());
practicePanel.addEventListener("touchstart",event=>event.stopPropagation(),{passive:true});
practicePanel.addEventListener("keydown",event=>{if(event.target.id==="practiceZoom" || event.code==="Space" || event.key==="Enter") event.stopPropagation();});
practicePanel.addEventListener("keyup",event=>{if(event.target.id==="practiceZoom") event.stopPropagation();});
practicePanel.addEventListener("input",event=>{
    if (event.target.id!=="practiceZoom" || !isPracticeRoom()) return;
    practiceState.zoom=Math.max(0,Math.min(100,Number(event.target.value)||0));
    document.getElementById("practiceZoomValue").value=String(practiceState.zoom);
    updatePracticeCamera();
});
practicePanel.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button || !isPracticeRoom()) return;
    const action=button.dataset.action;
    if(action==="exit") {exitPracticeRoom();return;}
    if(action==="collapse") {practiceState.collapsed=!practiceState.collapsed;practiceState.view=null;}
    else if(action==="ai") practiceState.ai=!practiceState.ai;
    else if(action==="vision") practiceState.vision=!practiceState.vision;
    else if(action==="monsters" || action==="weapons" || action==="characters") {practiceState.view=practiceState.view===action?null:action;practiceState.socket=null;}
    else if(action==="character") {choosePracticeCharacter(button.dataset.id);return;}
    else if(action==="monster" && practiceCanConfigure()) spawnPracticeMonster(Number(button.dataset.level));
    else if(action==="weapon") choosePracticeWeapon(button.dataset.id);
    else if(action==="socket" && practiceCanConfigure()) practiceState.socket=Number(button.dataset.index);
    else if(action==="enchant") applyPracticeEnchant(practiceState.socket,button.dataset.id);
    renderPracticeMenu();button.blur();
});

function renderPracticeMenu() {
    practicePanel.classList.toggle("is-collapsed",practiceState.collapsed);
    document.getElementById("practiceZoom").value=String(practiceState.zoom);
    document.getElementById("practiceZoomValue").value=String(practiceState.zoom);
    const toggle=document.getElementById("practiceToggle");
    toggle.textContent=practiceState.collapsed?"‹‹":"접기 ››";toggle.setAttribute("aria-label",practiceState.collapsed?"연습장 메뉴 펼치기":"연습장 메뉴 접기");
    toggle.setAttribute("aria-expanded",String(!practiceState.collapsed));
    const ai=document.getElementById("practiceAi");ai.textContent=`몬스터 AI: ${practiceState.ai?"켜짐":"꺼짐"}`;ai.setAttribute("aria-pressed",String(practiceState.ai));
    const vision=document.getElementById("practiceVision");vision.textContent=`60도 시야각: ${practiceState.vision?"켜짐":"꺼짐"}`;vision.setAttribute("aria-pressed",String(practiceState.vision));
    for(const [name,id] of [["monsters","practiceMonsters"],["weapons","practiceWeapons"],["characters","practiceCharacters"]]) document.getElementById(id).setAttribute("aria-expanded",String(practiceState.view===name));
    const weapon=player.equipment.mainWeapon;
    document.getElementById("practiceStatus").textContent=`캐릭터: ${PRACTICE_CHARACTERS[practiceState.character].name}${practiceState.characterLoading?" (불러오는 중)":practiceState.characterError?" (불러오기 실패)":""}\n몬스터: 고블린 lv${practiceState.level}\n무기: ${weapon?ITEM_DB[weapon.baseId]?.name:"장착 안 함"}`;
    const flyout=document.getElementById("practiceFlyout");flyout.hidden=!practiceState.view||practiceState.collapsed;flyout.replaceChildren();
    if(flyout.hidden) return;
    const heading=document.createElement("h3");heading.textContent=practiceState.view==="characters"?"캐릭터 선택":practiceState.view==="monsters"?"몬스터 선택":"무기 선택";flyout.append(heading);
    const options=document.createElement("div");options.className="practice-options";flyout.append(options);
    const addButton=(parent,text,action,data={})=>{
        const button=document.createElement("button");button.type="button";button.textContent=text;button.dataset.action=action;
        Object.assign(button.dataset,data);parent.append(button);return button;
    };
    if(practiceState.view==="characters") {
        options.classList.add("practice-character-options");
        for(const [id, character] of Object.entries(PRACTICE_CHARACTERS)) {
            const button=addButton(options, "", "character", {id});
            button.setAttribute("aria-current",String(practiceState.character===id));
            const image=document.createElement("img");image.src=`assets/player/${character.folder}/down.png`;image.alt="";
            const label=document.createElement("span");label.textContent=character.name+(practiceState.characterLoading===id?" · 불러오는 중":"");
            button.append(image,label);
        }
        if(practiceState.characterError) {const error=document.createElement("p");error.textContent="이미지를 불러오지 못했습니다. 다시 선택해 주세요.";options.append(error);}
    } else if(practiceState.view==="monsters") {
        for(const level of [1,2,3]) addButton(options,`고블린 lv${level}`,"monster",{level}).setAttribute("aria-current",String(level===practiceState.level));
    } else {
        for(const [id,item] of Object.entries(ITEM_DB)) if(item.type==="equip" && item.equipSlot==="mainWeapon") addButton(options,item.name,"weapon",{id}).setAttribute("aria-current",String(weapon?.baseId===id));
        if(!weapon) return;
        const sockets=document.createElement("div");sockets.className="practice-sockets";flyout.append(sockets);
        const count=ITEM_DB[weapon.baseId].maxSockets||0;
        if(!count) {sockets.textContent="이 무기는 소켓이 없습니다.";return;}
        for(let i=0;i<count;i++) {
            const socket=getPracticeSocketInfo(weapon.sockets?.[i]);
            addButton(sockets,`소켓 ${i+1}: ${socket.baseId?`${ITEM_DB[socket.baseId]?.name} Lv${socket.level}`:"비어 있음"}`,"socket",{index:i});
        }
        if(practiceState.socket!==null) {
            const list=document.createElement("div");list.className="practice-enchants";
            const current=getPracticeSocketInfo(weapon.sockets?.[practiceState.socket]);
            const effect=ITEM_DB[current.baseId]?.enchantEffect;
            const canUpgrade=!!effect?.stat&&Number.isFinite(effect.value);
            const text=document.createElement("p");
            text.textContent=`${current.baseId?"인챈트 강화·교체":"인챈트 선택"} · 소지품 소모 없음`;list.append(text);
            if(current.baseId && canUpgrade) {
                const statNames={hp:"체력",str:"힘",dex:"민첩",mana:"마나",stamina:"지구력",charm:"매력"};
                const preview=document.createElement("p");preview.className="practice-upgrade-preview";
                preview.textContent=`${ITEM_DB[current.baseId].name} Lv${current.level} → Lv${current.level+1} / ${statNames[effect.stat]||"능력치"} +${effect.value*current.level} → +${effect.value*(current.level+1)}`;
                list.append(preview);
            }
            for(const id of getPracticeEnchantChoices(practiceState.socket)) {
                const same=id===current.baseId;
                const label=same?(canUpgrade?`강화하기: ${ITEM_DB[id].name} Lv${current.level} → Lv${current.level+1}`:`${ITEM_DB[id].name} (장착 중)`):
                    (current.baseId?`${ITEM_DB[id].name}로 교체 (Lv1)`:ITEM_DB[id].name);
                const button=addButton(list,label,"enchant",{id});
                if(same && !canUpgrade) button.disabled=true;
            }
            sockets.append(list);
        }
    }
}
