// 맵제작툴의 블록 복사본을 게임 루프에서 독립적으로 시험합니다.
const MAP_TEST_TILE_SIZE = 64;
const mapTestState = { active: false, block: null, width: 0, height: 0, spawn: null, goblins: [], snapshot: null,
    characterScale: 1, revealScale: 1, dotScale: 1, dotRows: 3, probeMode: "off", probes: [], baseWidth: 30, baseHeight: 30, vision: false, monsterAI: true, showHitboxes: false, walls: [], visionWalls: [], visionCells: new Map(), visionCache: null };
function isMapTestPlay() { return mapTestState.active && currentMap === "mapTest"; }
function getMapTestCharacterScale() { return isMapTestPlay() ? mapTestState.characterScale : 1; }
function getActiveWorldBounds() {
    return isMapTestPlay() ? { width: mapTestState.width, height: mapTestState.height } : { width: WORLD_WIDTH, height: WORLD_HEIGHT };
}
function mapTestCollision(x, y, width, height) {
    const map=mapTestState.block;
    if(!map || x<0 || y<0 || x+width>mapTestState.width || y+height>mapTestState.height) return true;
    return UTUWall.collides(mapTestState.walls,{x,y,w:width,h:height});
}
// 연속된 벽을 합쳐 시야 계산에 사용하는 모서리 수를 줄입니다.
function buildMapTestVisionWalls(block,walls=UTUWall.buildBlock(block)) {
    const result=[];
    for(const wall of walls){
        const h=wall.hit,last=result[result.length-1];
        if(last&&last.y===h.y&&last.h===h.h&&Math.abs(last.x+last.w-h.x)<0.001)last.w+=h.w;
        else result.push({...h});
    }
    return result;
}
function buildMapTestVisionCells(block,walls=UTUWall.buildBlock(block)) {
    return new Map(walls.map(wall=>[wall.id,wall.hit]));
}
function getMapTestVisionWalls(radius) {
    if(!isMapTestPlay()||!mapTestState.vision)return [];
    const viewer=typeof mapTestViewer==="function"?mapTestViewer()?.actor:player,x=viewer?.x??player.x,y=viewer?.y??player.y,cache=mapTestState.visionCache;
    if(cache&&cache.x===x&&cache.y===y&&cache.radius===radius)return cache.walls;
    const walls=mapTestState.visionWalls.filter(w=>w.x<=x+radius&&w.x+w.w>=x-radius&&w.y<=y+radius&&w.y+w.h>=y-radius);
    mapTestState.visionCache={x,y,radius,walls};return walls;
}
// 시야도 실제 벽 히트박스를 사용해 벽 그림 위에 섰을 때 검게 막히지 않습니다.
function mapTestRayWallDistance(x,y,dx,dy,limit) {
    const block=mapTestState.block,size=MAP_TEST_TILE_SIZE,cells=mapTestState.visionCells;
    if(!block||limit<=0)return limit;
    let tx=Math.floor(x/size),ty=Math.floor(y/size);
    const sx=Math.sign(dx),sy=Math.sign(dy),stepX=sx?size/Math.abs(dx):Infinity,stepY=sy?size/Math.abs(dy):Infinity;
    let nextX=sx>0?((tx+1)*size-x)/dx:sx<0?(tx*size-x)/dx:Infinity;
    let nextY=sy>0?((ty+1)*size-y)/dy:sy<0?(ty*size-y)/dy:Infinity;
    const hit=(px,py)=>{const wall=cells.get(`${px},${py}`);return wall?visionRayWallDistance(x,y,dx,dy,wall):Infinity;};
    while(tx>=0&&ty>=0&&tx<block.size.width&&ty<block.size.height){
        const end=Math.min(nextX,nextY,limit),distance=hit(tx,ty);
        if(distance<=end+0.000001)return Math.max(0,distance);
        if(end>=limit||!Number.isFinite(end))return limit;
        if(Math.abs(nextX-nextY)<1e-9){
            const corner=Math.min(hit(tx+sx,ty),hit(tx,ty+sy));if(corner<=end+0.000001)return Math.max(0,corner);
            tx+=sx;ty+=sy;nextX+=stepX;nextY+=stepY;
        }else if(nextX<nextY){tx+=sx;nextX+=stepX;}else{ty+=sy;nextY+=stepY;}
    }
    return limit;
}
function createMapTestData(source,playerWidth,playerHeight) {
    const model=window.UTUMapEditorModel,block=model.copy(source),validation=model.validate(block);
    if(validation.errors.length)throw new Error(`블록을 확인해 주세요: ${validation.errors.join(" / ")}`);
    const size=MAP_TEST_TILE_SIZE,width=block.size.width*size,height=block.size.height*size,walls=UTUWall.buildBlock(block);
    const fits=(x,y)=>{
        const left=x-playerWidth/2,top=y-playerHeight/2,right=left+playerWidth,bottom=top+playerHeight;
        if(left<0||top<0||right>width||bottom>height)return false;
        return !UTUWall.collides(walls,getPlayerFootHitbox(x,y,1));
    };
    const position=o=>({x:(o.x+0.5)*size,y:(o.y+0.5)*size});
    const respawns=block.objects.filter(o=>o.type==="revivalSpawn").map(position);
    let spawn=respawns.find(p=>fits(p.x,p.y));
    const fallback=!spawn;
    if(!spawn){
        const candidates=[];
        for(let y=0;y<block.size.height;y++)for(let x=0;x<block.size.width;x++){
            const p=position({x,y});if(fits(p.x,p.y))candidates.push({...p,dist:Math.hypot(p.x-width/2,p.y-height/2)});
        }
        candidates.sort((a,b)=>a.dist-b.dist);if(candidates.length)spawn={x:candidates[0].x,y:candidates[0].y};
    }
    if(!spawn)throw new Error("플레이어가 설 수 있는 칸이 없습니다. 벽을 바꾸거나 안전한 바닥을 만들어 주세요.");
    const goblins=block.objects.filter(o=>o.type==="mobSpawn").map((o,index)=>({
        id:`map-test-goblin-${index}`, ...position(o), size:30, hp:HEALTH_RULES.goblinHearts*2, maxHp:HEALTH_RULES.goblinHearts*2,
        name:o.mob==="goblin"?"고블린":"고블린 (임시)",speed:0.65,damage:attackToHealthDamage(HEALTH_RULES.goblinAttack),expReward:0,active:true,testMap:true
    }));
    const overlapping=block.objects.filter(o=>o.type==="mobSpawn"&&UTUWall.isWall(block.tiles[o.y]?.[o.x])).length;
    return {block,width,height,spawn,goblins,fallback,overlapping,walls,visionWalls:buildMapTestVisionWalls(block),visionCells:buildMapTestVisionCells(block)};
}
const mapTestToolbar=document.createElement("div");
mapTestToolbar.id="mapTestToolbar";mapTestToolbar.hidden=true;
mapTestToolbar.innerHTML=`<div class="map-test-heading"><span id="mapTestMessage">테스트 플레이</span><button id="mapTestSettingsToggle" type="button" aria-expanded="true" aria-controls="mapTestSettings">설정 접기</button><button id="mapTestReturn" type="button">맵제작툴로 돌아가기</button></div>
    <div id="mapTestSettings">
    <div class="map-test-controls"><label for="mapTestSize">캐릭터 크기 <output id="mapTestSizeValue">100%</output><input id="mapTestSize" type="range" min="50" max="200" step="10" value="100"></label>
    <button id="mapTestVision" type="button" aria-pressed="false">60도 시야: 끔</button><button id="mapTestAI" type="button" aria-pressed="true">몹 AI: 켬</button><button id="mapTestHitboxes" type="button" aria-pressed="false">히트박스: 끔</button>
    <label for="mapTestFade">벽 소멸 속도 <output id="mapTestFadeValue">1.0배</output><input id="mapTestFade" type="range" min="0.2" max="3" step="0.1" value="1"></label>
    <label for="mapTestReveal">소멸범위 <output id="mapTestRevealValue">1.0배</output><input id="mapTestReveal" type="range" min="0.5" max="2" step="0.1" value="1"></label>
    <label for="mapTestDots">땡땡이 굵기 <output id="mapTestDotsValue">1.0배</output><input id="mapTestDots" type="range" min="0.5" max="2" step="0.1" value="1"></label>
    <label for="mapTestDotRows">땡땡이 줄 수 <output id="mapTestDotRowsValue">3줄</output><input id="mapTestDotRows" type="range" min="1" max="6" step="1" value="3"></label>
    <label for="mapTestProbeMode">투척·폭탄 시험<select id="mapTestProbeMode"><option value="off">끄기</option><option value="stick">박힘 시험</option><option value="bounce">튕김 시험</option><option value="bomb">폭탄 시험</option></select></label><button id="mapTestClearProbes" type="button">시험 투척 지우기</button></div>
    <div id="mapTestProbeHelp" class="map-test-ratio" hidden>시험 모드에서 화면을 클릭하거나 오른쪽을 터치해 해당 방향으로 던집니다. 왼쪽 터치는 이동입니다.</div>
    <div id="mapTestRatio" class="map-test-ratio"></div><div id="mapTestHitboxLegend" class="map-test-ratio" hidden>빨강: 1번 이동 · 하늘색 점선: 2번 투사체 · 주황: 플레이어 피해 · 초록: 발 · 파랑: 소멸 기준 · 노랑: 고블린</div></div>`;
document.body.appendChild(mapTestToolbar);
function setMapTestMessage(message) { document.getElementById("mapTestMessage").textContent=message; }
function renderMapTestControls() {
    const size=document.getElementById("mapTestSize"),percent=Math.round(mapTestState.characterScale*100),height=PLAYER_RENDER_HEIGHT*mapTestState.characterScale;
    size.value=String(percent);document.getElementById("mapTestSizeValue").textContent=`${percent}%`;
    document.getElementById("mapTestRatio").textContent=`캐릭터 높이 ${Number(height.toFixed(1))} / 타일 ${MAP_TEST_TILE_SIZE} · 타일 높이의 ${Math.round(height/MAP_TEST_TILE_SIZE*100)}%`;
    const vision=document.getElementById("mapTestVision"),ai=document.getElementById("mapTestAI");
    vision.textContent=`60도 시야: ${mapTestState.vision?"켬":"끔"}`;vision.setAttribute("aria-pressed",String(mapTestState.vision));
    ai.textContent=`몹 AI: ${mapTestState.monsterAI?"켬":"끔"}`;ai.setAttribute("aria-pressed",String(mapTestState.monsterAI));
    const hitboxes=document.getElementById("mapTestHitboxes");hitboxes.textContent=`히트박스: ${mapTestState.showHitboxes?"켬":"끔"}`;hitboxes.setAttribute("aria-pressed",String(mapTestState.showHitboxes));
    document.getElementById("mapTestHitboxLegend").hidden=!mapTestState.showHitboxes;
}
function setMapTestCharacterSize(percent) {
    if(!isMapTestPlay()||!Number.isInteger(percent)||percent<50||percent>200||percent%10!==0)return false;
    const scale=percent/100,width=mapTestState.baseWidth*scale,height=mapTestState.baseHeight*scale;
    const fits=(x,y)=>{const foot=getPlayerFootHitbox(x,y,scale);return x-width/2>=0&&y-height/2>=0&&x+width/2<=mapTestState.width&&y+height/2<=mapTestState.height&&!mapTestCollision(foot.x,foot.y,foot.w,foot.h);};
    if(!fits(player.x,player.y)){
        renderMapTestControls();setMapTestMessage("벽이나 맵 경계에 겹쳐 이 크기로 바꿀 수 없습니다.");return false;
    }
    player.width=width;player.height=height;mapTestState.characterScale=scale;
    if(!fits(mapTestState.spawn.x,mapTestState.spawn.y)){
        mapTestState.spawn={x:player.x,y:player.y};setMapTestMessage("캐릭터 크기 변경 · 안전한 현재 위치로 테스트 부활 지점 변경");
    }else setMapTestMessage("테스트 플레이 · 캐릭터 크기 변경");
    renderMapTestControls();return true;
}
document.getElementById("mapTestSize").addEventListener("input",event=>setMapTestCharacterSize(Number(event.currentTarget.value)));
document.getElementById("mapTestSize").addEventListener("keydown",event=>{if(event.key.startsWith("Arrow"))event.stopPropagation();});
document.getElementById("mapTestFade").addEventListener("input",event=>{const speed=Number(event.currentTarget.value);UTUWall.setSpeed(speed);document.getElementById("mapTestFadeValue").textContent=`${speed.toFixed(1)}배`;});
document.getElementById("mapTestFade").addEventListener("keydown",event=>{if(event.key.startsWith("Arrow"))event.stopPropagation();});
for(const [id,key] of [["mapTestReveal","revealScale"],["mapTestDots","dotScale"]]){
    const input=document.getElementById(id);
    input.addEventListener("input",()=>{if(!isMapTestPlay())return;const value=Number(input.value);if(!Number.isFinite(value)||value<.5||value>2)return;mapTestState[key]=value;document.getElementById(`${id}Value`).textContent=`${value.toFixed(1)}배`;});
    input.addEventListener("keydown",event=>{if(event.key.startsWith("Arrow"))event.stopPropagation();});
}
document.getElementById("mapTestDotRows").addEventListener("input",event=>{
    const value=Number(event.currentTarget.value);if(!isMapTestPlay()||!Number.isInteger(value)||value<1||value>6)return;
    mapTestState.dotRows=value;document.getElementById("mapTestDotRowsValue").textContent=`${value}줄`;
});
document.getElementById("mapTestDotRows").addEventListener("keydown",event=>{if(event.key.startsWith("Arrow"))event.stopPropagation();});
document.getElementById("mapTestProbeMode").addEventListener("change",event=>{
    if(!isMapTestPlay())return;mapTestState.probeMode=event.currentTarget.value;
    if(mapTestState.probeMode!=="off"&&typeof cancelBowCharging==="function")cancelBowCharging();
    const help=document.getElementById("mapTestProbeHelp");help.hidden=mapTestState.probeMode==="off";
    help.textContent=mapTestState.probeMode==="bomb"?"가까운 벽을 클릭하거나 터치해 시험 폭탄을 터뜨립니다. 외곽벽은 파괴되지 않습니다.":"시험 모드에서 화면을 클릭하거나 오른쪽을 터치해 해당 방향으로 던집니다. 왼쪽 터치는 이동입니다.";
    event.currentTarget.blur();
});
document.getElementById("mapTestProbeMode").addEventListener("keydown",event=>event.stopPropagation());
document.getElementById("mapTestClearProbes").addEventListener("click",()=>{mapTestState.probes=[];setMapTestMessage("시험 투척을 지웠습니다.");});
function setMapTestSettingsOpen(open){
    document.getElementById("mapTestSettings").hidden=!open;mapTestToolbar.classList.toggle("is-collapsed",!open);
    const toggle=document.getElementById("mapTestSettingsToggle");toggle.setAttribute("aria-expanded",String(open));toggle.textContent=open?"설정 접기":"설정 펼치기";
    document.getElementById("mapTestReturn").textContent=open?"맵제작툴로 돌아가기":"편집기 복귀";
}
document.getElementById("mapTestSettingsToggle").addEventListener("click",()=>setMapTestSettingsOpen(document.getElementById("mapTestSettings").hidden));
document.getElementById("mapTestVision").addEventListener("click",()=>{
    if(!isMapTestPlay())return;mapTestState.vision=!mapTestState.vision;mapTestState.visionCache=null;
    if(mapTestState.vision&&player.lockedTarget&&typeof isMonsterVisibleToPlayer==="function"&&!isMonsterVisibleToPlayer(player.lockedTarget,player.x,player.y))player.lockedTarget=null;
    renderMapTestControls();setMapTestMessage(`테스트 플레이 · 60도 시야 ${mapTestState.vision?"켬":"끔"}`);
});
document.getElementById("mapTestAI").addEventListener("click",()=>{
    if(!isMapTestPlay())return;mapTestState.monsterAI=!mapTestState.monsterAI;renderMapTestControls();setMapTestMessage(`테스트 플레이 · 몹 AI ${mapTestState.monsterAI?"켬":"끔"}`);
});
document.getElementById("mapTestHitboxes").addEventListener("click",()=>{
    if(!isMapTestPlay())return;mapTestState.showHitboxes=!mapTestState.showHitboxes;renderMapTestControls();setMapTestMessage(`테스트 플레이 · 히트박스 ${mapTestState.showHitboxes?"켬":"끔"}`);
});
function startMapTestPlay(source) {
    if(gameState!=="mapEditor" || mapTestState.active) return {ok:false,message:"맵제작툴에서 테스트를 시작해 주세요."};
    let data,original,sandbox;
    try {
        data=createMapTestData(source,player.width,player.height);
        original={player,myInventoryItems,personalStorage,containerMaps,gridMap,storageMap,quest,dolpha,fieldItems,targetedFieldItem,projectiles,floatingTexts,visualEffects,camera,
            zoom:cameraZoom,currentMap,inventory,equipment,totalFreePoints,tempSelectedJobs,vpadDisplay:document.getElementById("vpad-container").style.display,
            introDisplays:[titleScreen,loginScreen,animScreen].map(layer=>layer.style.display)};
        sandbox=structuredClone(original);
    } catch(error) { return {ok:false,message:error.message||"테스트 맵을 만들지 못했습니다."}; }
    mapTestState.snapshot=original;mapTestState.block=data.block;mapTestState.width=data.width;mapTestState.height=data.height;mapTestState.spawn=data.spawn;mapTestState.goblins=data.goblins;
    mapTestState.walls=data.walls;mapTestState.visionWalls=data.visionWalls;mapTestState.visionCells=data.visionCells;mapTestState.visionCache=null;mapTestState.characterScale=1;mapTestState.revealScale=1;mapTestState.dotScale=1;mapTestState.dotRows=3;mapTestState.baseWidth=sandbox.player.width;mapTestState.baseHeight=sandbox.player.height;mapTestState.vision=false;mapTestState.monsterAI=true;mapTestState.showHitboxes=false;
    UTUWall.reset();resetMapTestClimb();document.getElementById("mapTestFade").value="1";document.getElementById("mapTestFadeValue").textContent="1.0배";
    for(const id of ["mapTestReveal","mapTestDots"]){document.getElementById(id).value="1";document.getElementById(`${id}Value`).textContent="1.0배";}document.getElementById("mapTestDotRows").value="3";document.getElementById("mapTestDotRowsValue").textContent="3줄";mapTestState.probeMode="off";mapTestState.probes=[];document.getElementById("mapTestProbeMode").value="off";document.getElementById("mapTestProbeHelp").hidden=true;setMapTestSettingsOpen(true);
    player=sandbox.player;myInventoryItems=sandbox.myInventoryItems;window.myInventoryItems=myInventoryItems;personalStorage=sandbox.personalStorage;
    containerMaps=sandbox.containerMaps;gridMap=sandbox.gridMap;storageMap=sandbox.storageMap;quest=sandbox.quest;dolpha=sandbox.dolpha;
    inventory=sandbox.inventory;equipment=sandbox.equipment;totalFreePoints=sandbox.totalFreePoints;tempSelectedJobs=sandbox.tempSelectedJobs;camera=sandbox.camera;
    fieldItems=[];projectiles=[];floatingTexts=[];visualEffects=[];dolpha.isFollowing=false;
    // 로그인 배경으로 남은 타이틀을 포함해 게임 캔버스 위의 인트로 레이어를 숨깁니다.
    for(const layer of [titleScreen,loginScreen,animScreen])layer.style.display="none";
    mapTestState.active=true;currentMap="mapTest";gameState="playing";clearPracticeActions();
    player.x=data.spawn.x;player.y=data.spawn.y;player.currentHp=player.maxHp;player.bonusHp=0;player.currentStamina=player.maxStamina;player.currentMana=player.maxMana;
    initMapTestActors(data.spawn);
    if(typeof getPlayerHeartLayout==="function")getPlayerHeartLayout();
    cameraZoom=1.35;window.cameraZoom=cameraZoom;
    mapToolScreen.classList.add("hidden-screen");mapToolScreen.inert=true;mapToolScreen.setAttribute("aria-hidden","true");
    mapTestToolbar.hidden=false;document.getElementById("vpad-container").style.display="block";renderMapTestControls();
    const warnings=[];if(data.fallback)warnings.push("안전한 부활 스폰이 없어 바닥에서 시작");if(data.overlapping)warnings.push(`벽에 겹친 몹 스폰 ${data.overlapping}개`);
    setMapTestMessage(`테스트 플레이${warnings.length?" · "+warnings.join(" · "):""}`);
    document.activeElement?.blur();return {ok:true};
}
function exitMapTestPlay() {
    if(!isMapTestPlay())return false;
    if(dragItemState.active||consumableDragState.active){setMapTestMessage("아이템을 놓은 뒤 편집기로 돌아가세요.");return false;}
    if(gameState==="inventory"||gameState==="storage")closeUI();
    clearPracticeActions();const saved=mapTestState.snapshot;
    player=saved.player;myInventoryItems=saved.myInventoryItems;window.myInventoryItems=myInventoryItems;personalStorage=saved.personalStorage;
    containerMaps=saved.containerMaps;gridMap=saved.gridMap;storageMap=saved.storageMap;quest=saved.quest;dolpha=saved.dolpha;
    fieldItems=saved.fieldItems;targetedFieldItem=saved.targetedFieldItem;projectiles=saved.projectiles;floatingTexts=saved.floatingTexts;visualEffects=saved.visualEffects;
    camera=saved.camera;cameraZoom=saved.zoom;window.cameraZoom=cameraZoom;currentMap=saved.currentMap;
    inventory=saved.inventory;equipment=saved.equipment;totalFreePoints=saved.totalFreePoints;tempSelectedJobs=saved.tempSelectedJobs;
    resetMapTestClimb();clearMapTestActors();mapTestState.active=false;mapTestState.block=null;mapTestState.goblins=[];mapTestState.snapshot=null;mapTestState.walls=[];mapTestState.visionWalls=[];mapTestState.visionCells=new Map();mapTestState.visionCache=null;mapTestState.revealScale=1;mapTestState.dotScale=1;mapTestState.dotRows=3;mapTestState.probeMode="off";mapTestState.probes=[];mapTestState.testWallEntries=null;UTUWall.reset();
    keys={};isMenuOpen=false;sysMenuOverlay.style.display="none";document.getElementById("deathUI").style.display="none";
    document.getElementById("vpad-container").style.display=saved.vpadDisplay;mapTestToolbar.hidden=true;gameState="mapEditor";
    mapToolScreen.inert=false;mapToolScreen.setAttribute("aria-hidden","false");mapToolScreen.classList.remove("hidden-screen");
    [titleScreen,loginScreen,animScreen].forEach((layer,index)=>{layer.style.display=saved.introDisplays[index];});
    if(typeof updateQuickSlotUI==="function")updateQuickSlotUI();
    if(typeof renderEquipSlotsUI==="function")renderEquipSlotsUI();
    window.UTUMapEditor.resume();document.getElementById("cadTestPlay").focus();return true;
}
document.getElementById("mapTestReturn").addEventListener("click",exitMapTestPlay);
function updateMapTestPlay() {
    if(!isMapTestPlay() || gameState!=="playing")return;
    updateMapTestProbes();
    renderMapTestActorControls();
    if(player.currentHp+(player.bonusHp||0)<=0){
        resetPlayerJump();clearMapTestClimb();player.x=mapTestState.spawn.x;player.y=mapTestState.spawn.y;player.currentHp=player.maxHp;player.bonusHp=0;player.currentStamina=player.maxStamina;
        if(typeof getPlayerHeartLayout==="function")getPlayerHeartLayout();setMapTestMessage("테스트 중 체력이 소진되어 시작 위치에서 다시 시작했습니다.");
    }
}
// 시험용 투척은 게임 아이템·인챈트가 아니며 테스트 종료 시 폐기합니다.
function fireMapTestProbe(targetX,targetY){
    if(!isMapTestPlay()||mapTestState.probeMode==="off")return false;
    if(mapTestState.probeMode==="bomb")return explodeMapTestBomb(targetX,targetY);
    const shooter=mapTestSubject(mapTestState.testControl),actor=shooter.actor,x=actor.x,y=actor.y,dx=targetX-x,dy=targetY-y,len=Math.hypot(dx,dy);
    if(len<1)return true;
    mapTestState.probes.push({x,y,vx:dx/len*12,vy:dy/len*12,mode:mapTestState.probeMode,team:shooter.team,shooter:shooter.id,life:240,bounces:0,stuck:false});
    if(mapTestState.probes.length>30)mapTestState.probes.shift();return true;
}
// 타일 하나만 지정하며, 발에서 타일 가장자리까지 한 칸 이내를 인접으로 시험합니다.
function explodeMapTestBomb(targetX,targetY){
    if(!isMapTestPlay()||mapTestState.probeMode!=="bomb")return false;
    const x=Math.floor(targetX/MAP_TEST_TILE_SIZE),y=Math.floor(targetY/MAP_TEST_TILE_SIZE);
    const wall=mapTestState.walls.find(w=>w.id===`${x},${y}`);
    if(!wall){setMapTestMessage("시험 폭탄 · 벽 타일을 선택해 주세요.");return true;}
    const subject=mapTestSubject(mapTestState.testControl);if(!subject)return false;
    const foot=getPlayerFootHitbox(subject.actor.x,subject.actor.y,subject.scale),t=wall.tile;
    const dx=Math.max(t.x-foot.cx,0,foot.cx-(t.x+t.w)),dy=Math.max(t.y-foot.cy,0,foot.cy-(t.y+t.h));
    if(Math.hypot(dx,dy)>MAP_TEST_TILE_SIZE){setMapTestMessage("시험 폭탄 · 벽에 더 가까이 가세요.");return true;}
    const result=destroyMapTestWall(wall);
    if(result.status==="protected"){setMapTestMessage("시험 폭탄 · 외곽벽은 임시로 파괴할 수 없습니다.");return true;}
    if((result.status==="damaged"||result.status==="destroyed")&&typeof addVisualEffect==="function")addVisualEffect(Math.max(t.x,Math.min(foot.cx,t.x+t.w)),Math.max(t.y,Math.min(foot.cy,t.y+t.h)),22,"#ffab45");
    if(result.status==="damaged"){setMapTestMessage(`시험 폭탄 · 파괴까지 ${result.remaining}개 남음`);return true;}
    if(result.status==="destroyed"){
        if(!result.climber)setMapTestMessage("시험 폭탄 · 벽 하나 파괴");
    }
    return true;
}
function destroyMapTestWall(wall){
    const result=UTUWall.applyBomb(mapTestState.walls,wall.id);
    if(result.status==='destroyed'){
        const x=Math.floor(wall.tile.x/MAP_TEST_TILE_SIZE),y=Math.floor(wall.tile.y/MAP_TEST_TILE_SIZE);
        mapTestState.block.tiles[y][x]='floor';mapTestState.visionWalls=buildMapTestVisionWalls(mapTestState.block,mapTestState.walls);
        mapTestState.visionCells=buildMapTestVisionCells(mapTestState.block,mapTestState.walls);mapTestState.visionCache=null;mapTestState.testWallEntries=null;
        result.climber=!!mapTestClimb.climb&&mapTestClimb.climb.wallId===wall.id;mapTestClimbOnWallDestroyed(wall.id);
    }
    return result;
}
function updateMapTestProbes(){
    for(const p of mapTestState.probes){
        if(--p.life<=0||p.stuck)continue;
        const speed=Math.hypot(p.vx,p.vy),ux=p.vx/speed,uy=p.vy/speed,tip=13;
        if(!p.firstHitbox)p.firstHitbox=UTUWall.firstProjectileHitbox(mapTestState.walls,p.x,p.y,p.x+ux*(tip+speed),p.y+uy*(tip+speed));
        const targets=mapTestSubjects().filter(s=>s.id!==p.shooter&&s.team!==p.team).map(s=>s.id.startsWith("gob:")?{x:s.actor.x,y:s.actor.y,radius:s.actor.size/2+12,id:s.id}:{bounds:mapTestSubjectGeometry(s).body,id:s.id});
        const hit=UTUWall.planProjectile(mapTestState.walls,p.x,p.y,ux,uy,p.life*speed+tip,targets,{hhEnabled:p.firstHitbox==="h"});
        if(hit&&hit.distance<=tip+speed+0.000001){
            p.x=hit.x-ux*tip;p.y=hit.y-uy*tip;
            if(hit.kind==="target"){p.stuck=true;p.life=90;p.targetId=hit.target.id;p.contact={x:hit.x,y:hit.y};setMapTestMessage("시험 투척 · 대상 명중");continue;}
            p.contact={x:hit.x,y:hit.y,nx:hit.nx,ny:hit.ny,wallId:hit.wall.id};
            if(p.mode==="stick"){p.stuck=true;p.life=240;}
            else {const dot=p.vx*hit.nx+p.vy*hit.ny;p.vx-=2*dot*hit.nx;p.vy-=2*dot*hit.ny;p.x+=hit.nx*.1;p.y+=hit.ny*.1;p.bounces++;if(p.bounces>=6)p.life=0;}
        }else{p.x+=p.vx;p.y+=p.vy;}
        if(p.x<0||p.y<0||p.x>mapTestState.width||p.y>mapTestState.height)p.life=0;
    }
    mapTestState.probes=mapTestState.probes.filter(p=>p.life>0);
}
function drawMapTestProbes(context,hhView){
    if(!isMapTestPlay()||!mapTestState.probes.length)return;
    const paint=c=>{c.save();c.lineWidth=4;c.lineCap="round";
        for(const p of mapTestState.probes){const a=Math.atan2(p.vy,p.vx);c.strokeStyle=p.mode==="stick"?"#ffde72":"#74eeff";c.beginPath();c.moveTo(p.x-Math.cos(a)*10,p.y-Math.sin(a)*10);c.lineTo(p.x+Math.cos(a)*13,p.y+Math.sin(a)*13);c.stroke();
            if(p.contact){c.fillStyle="#fff";c.beginPath();c.arc(p.contact.x,p.contact.y,3,0,Math.PI*2);c.fill();}}
        c.restore();};
    UTUWall.drawBehindHH(context,hhView||UTUWall.prepareHHView(context,mapTestState.walls,null),paint);
}
function damageMapTestGoblin(damage,gob,hitOptions) {
    if(!isMapTestPlay()||!mapTestState.goblins.includes(gob)||!gob.active)return;
    gob.hp=Math.max(0,gob.hp-damage);addFloatingText(gob.x,gob.y-gob.size,damage/2,"orange");
    if(gob.hp>0 && typeof triggerGoblinHitVisual==="function")triggerGoblinHitVisual(gob,hitOptions);
    if(gob.hp===0){gob.active=false;if(player.lockedTarget===gob)player.lockedTarget=null;}
}
function drawMapTestHitboxes(context,zoom,viewW,viewH) {
    if(!isMapTestPlay()||!mapTestState.showHitboxes)return;
    const width=2/zoom,bounds={x:camera.x-width,y:camera.y-width,w:viewW+2*width,h:viewH+2*width};
    UTUWall.drawHitboxes(context,mapTestState.walls,bounds,width);
    UTUWall.drawPhysicsHitboxes(context,mapTestState.walls,bounds,width);
    context.save();context.lineWidth=width;context.strokeStyle="#ffad4d";context.fillStyle="rgba(255,160,60,0.12)";
    const damage=getPlayerDamageHitbox(),foot=getPlayerFootHitbox(),torso=getPlayerTorsoPoint();
    context.save();clipMapTestHiddenSubject(context,mapTestSubject("self"));
    context.fillRect(damage.x,damage.y,damage.w,damage.h);context.strokeRect(damage.x,damage.y,damage.w,damage.h);
    context.fillStyle="#77ee9d";context.fillRect(foot.x,foot.y,foot.w,foot.h);
    context.fillStyle="#4bb8ff";context.fillRect(torso.x-torso.radius,torso.y-torso.radius,torso.radius*2,torso.radius*2);
    context.restore();
    context.strokeStyle="#ffda67";context.fillStyle="rgba(255,205,70,0.16)";
    for(const gob of mapTestState.goblins)if(gob.active){context.save();clipMapTestHiddenSubject(context,{id:`gob:${gob.id}`,team:"opponents",actor:gob,scale:1});context.fillRect(gob.x-gob.size/2,gob.y-gob.size/2,gob.size,gob.size);context.strokeRect(gob.x-gob.size/2,gob.y-gob.size/2,gob.size,gob.size);context.restore();}
    context.restore();
}
function drawMapTestWorld(context,wallFrame,hhView) {
    const block=mapTestState.block,size=MAP_TEST_TILE_SIZE;
    context.save();context.fillStyle="#292e30";context.fillRect(0,0,mapTestState.width,mapTestState.height);
    for(let y=0;y<block.size.height;y++)for(let x=0;x<block.size.width;x++){
        const tile=block.tiles[y][x],px=x*size,py=y*size;
        if(UTUWall.isWall(tile)){context.fillStyle="#343b38";context.fillRect(px,py,size,size);}
        else {context.fillStyle=tile==="entrance"?"#83693f":"#343b38";context.fillRect(px,py,size,size);context.strokeStyle="#52605a";context.lineWidth=1;context.strokeRect(px,py,size,size);}
    }
    if(hhView)UTUWall.drawHHLayer(context,hhView.background);else UTUWall.drawBackground(context,mapTestState.walls,wallFrame);
    context.textAlign="center";context.textBaseline="middle";context.font="bold 11px sans-serif";
    for(const object of block.objects){
        if(object.type==="mobSpawn")continue;
        const x=(object.x+0.5)*size,y=(object.y+0.5)*size;
        if(object.type==="chest"){
            const image=lootChestSprites.closed;
            if(image.complete&&image.naturalWidth){context.imageSmoothingEnabled=false;context.drawImage(image,64,112,408,296,x-25,y-18,50,36);}
            else {context.fillStyle="#a96b3b";context.fillRect(x-18,y-16,36,32);}
            context.fillStyle="#fff2cc";context.fillText("상자 (표시용)",x,y-25);
        }else if(object.type==="stairs"){
            context.fillStyle="#8999ac";context.fillRect(x-22,y-18,44,36);context.strokeStyle="#364755";context.lineWidth=3;
            for(let i=-1;i<=1;i++){context.beginPath();context.moveTo(x-16,y+i*9);context.lineTo(x+16,y+i*9);context.stroke();}
            context.fillStyle="#fff";context.fillText("계단 · "+object.direction,x,y-27);
        }else if(object.type==="revivalSpawn"){
            context.beginPath();context.arc(x,y,19,0,Math.PI*2);context.fillStyle="#408d85";context.fill();context.fillStyle="#fff";context.fillText("+",x,y);context.fillText("부활 스폰",x,y-28);
        }else if(object.type==="npcSpawn"){
            context.beginPath();context.arc(x,y,17,0,Math.PI*2);context.fillStyle="#826eaa";context.fill();context.fillStyle="#fff";context.fillText("N",x,y);context.fillText("NPC 미정",x,y-27);
        }
    }
    context.restore();
}
