// 맵 테스트 전용 인물·시점과 투시 장비입니다. 블록과 본편 데이터에는 저장하지 않습니다.
const MAP_TEST_GOGGLES="dev_test_sight_goggles";

function initMapTestActors(spawn){
    const candidates=[];
    for(let y=0;y<mapTestState.block.size.height;y++)for(let x=0;x<mapTestState.block.size.width;x++){
        const px=(x+.5)*MAP_TEST_TILE_SIZE,py=(y+.5)*MAP_TEST_TILE_SIZE;
        if(px<15||py<15||px>mapTestState.width-15||py>mapTestState.height-15)continue;
        const dist=Math.hypot(px-spawn.x,py-spawn.y);if(dist>1)candidates.push({x:px,y:py,dist});
    }
    candidates.sort((a,b)=>a.dist-b.dist||a.y-b.y||a.x-b.x);
    const safe=[];for(const candidate of candidates){const f=getPlayerFootHitbox(candidate.x,candidate.y,1);if(!mapTestCollision(f.x,f.y,f.w,f.h))safe.push(candidate);if(safe.length===2)break;}
    const make=(id,team,index)=>({id,team,x:safe[index]?.x??spawn.x,y:safe[index]?.y??spawn.y,width:30,height:30,
        facing:"down",moveDirX:0,moveDirY:1,walkTimer:0,equipment:{head:null},savedHead:undefined});
    mapTestState.testActors={ally:make("ally","party",0),enemy:make("enemy","opponents",1)};
    mapTestState.testControl="self";mapTestState.testViewer="self";mapTestState.savedHead=undefined;
    renderMapTestActorControls();
}
function clearMapTestActors(){mapTestState.testActors=null;mapTestState.testControl="self";mapTestState.testViewer="self";mapTestState.savedHead=undefined;}
function mapTestControlsPlayer(){return !isMapTestPlay()||mapTestState.testControl==="self";}
function mapTestSubject(id){
    if(id==="self")return {id:"self",team:"party",actor:player,scale:mapTestState.characterScale};
    const actor=mapTestState.testActors?.[id];return actor?{id,team:actor.team,actor,scale:1}:null;
}
function mapTestViewer(){return mapTestSubject(mapTestState.testViewer||"self")||mapTestSubject("self");}
function mapTestHasGoggles(subject){const id=subject?.actor?.equipment?.head?.baseId;return !!id&&ITEM_DB[id]?.visionEffect==="revealHiddenEnemies";}
function mapTestMayReveal(viewer,subject){return !!viewer&&!!subject&&(viewer.id===subject.id||viewer.team===subject.team||mapTestHasGoggles(viewer));}
function mapTestSubjectGeometry(subject){
    const {actor,scale,id}=subject,x=actor.x,y=actor.y;
    if(id==="self"){
        const body=getPlayerDamageHitbox(x,y,scale),pose=getPlayerPose();
        return {x,y,body,bodyY:y+(PLAYER_FOOT_OFFSET-PLAYER_RENDER_HEIGHT/2-pose.height)*scale,torso:getPlayerTorsoPoint(x,y,scale)};
    }
    if(id.startsWith("gob:"))return {x,y,body:{x:x-actor.size/2,y:y-actor.size/2,w:actor.size,h:actor.size},bodyY:y,torso:{x,y:y-5,radius:2}};
    const sprite=typeof playerSprites!=="undefined"&&playerSprites.loaded?getPlayerSprite(actor.facing):null;
    const width=sprite?.bounds?.height?Math.round(PLAYER_RENDER_HEIGHT*sprite.bounds.width/sprite.bounds.height):PLAYER_HITBOX_CONFIG.fallbackWidth;
    return {x,y,body:{x:x-width/2,y:y+PLAYER_FOOT_OFFSET-PLAYER_RENDER_HEIGHT,w:width,h:PLAYER_RENDER_HEIGHT},bodyY:y+PLAYER_FOOT_OFFSET-PLAYER_RENDER_HEIGHT/2,torso:getPlayerTorsoPoint(x,y,1,false)};
}
function mapTestSubjectInVision(subject){
    const viewer=mapTestViewer();if(!mapTestState.vision||viewer.team===subject.team||viewer.id===subject.id)return true;
    const b=mapTestSubjectGeometry(subject).body,x=viewer.actor.x,y=viewer.actor.y;
    return [[subject.actor.x,subject.actor.y],[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]].some(([px,py])=>isWithinPlayerVisionCone(px,py,x,y));
}
function mapTestSubjects(){
    const subjects=[mapTestSubject("self"),mapTestSubject("ally"),mapTestSubject("enemy")].filter(Boolean);
    for(const gob of mapTestState.goblins)if(gob.active)subjects.push({id:`gob:${gob.id}`,team:"opponents",actor:gob,scale:1});
    return subjects;
}
function updateMapTestActorMovement(input){
    const subject=mapTestSubject(mapTestState.testControl);if(!subject||subject.id==="self")return;
    const a=subject.actor,f=getPlayerFootHitbox(a.x,a.y,1),dx=input.x*player.speed,dy=input.y*player.speed;
    const blocked=(x,y,w,h)=>{const cx=x+w/2,cy=y+h/2-PLAYER_FOOT_OFFSET;return cx<15||cy<15||cx>mapTestState.width-15||cy>mapTestState.height-15||mapTestCollision(x,y,w,h);};
    const moved=UTUWall.move(mapTestState.walls,f.cx,f.cy,dx,dy,f.w,f.h,blocked),oldX=a.x,oldY=a.y;
    a.x+=moved.x-f.cx;a.y+=moved.y-f.cy;
    if(input.moving&&(a.x!==oldX||a.y!==oldY)){a.moveDirX=input.x;a.moveDirY=input.y;a.facing=getPlayerFacing(input.x,input.y);a.walkTimer+=.22;}else a.walkTimer=0;
}
function prepareMapTestWallFrame(now,playerFrame){
    const viewer=mapTestViewer(),subjects=mapTestSubjects(),entries=[];
    for(const subject of subjects){
        let frame=playerFrame;
        if(subject.id!=="self"){
            const g=mapTestSubjectGeometry(subject);
            frame=UTUWall.prepareFrame(mapTestState.walls,g.x,g.y,subject.scale,now,g.bodyY,g.body.w/subject.scale,g.body.h/subject.scale,g.torso,
                {actorKey:subject.id,revealScale:mapTestState.revealScale,dotScale:mapTestState.dotScale,dotRows:mapTestState.dotRows});
        }
        const inVision=mapTestSubjectInVision(subject),visible=mapTestMayReveal(viewer,subject)&&inVision;
        entries.push({subject,frame,visible,bodyVisible:inVision&&!(subject.id==='self'&&mapTestClimbHidden(viewer))&&(visible||!mapTestSubjectBehind(subject))});
    }
    mapTestState.testWallEntries=entries;return UTUWall.combineFrames(mapTestState.walls,entries);
}
function mapTestSubjectBehind(subject){
    const g=mapTestSubjectGeometry(subject);return !!UTUWall.revealInfo(mapTestState.walls,g.torso.x,g.torso.y,1,g.bodyY,g.torso.radius);
}
// 적의 몸은 아군의 구멍과 겹쳐도 각 벽의 실제 그림 영역에서 제외합니다.
function clipMapTestHiddenSubject(context,subject){
    if(!isMapTestPlay()||mapTestMayReveal(mapTestViewer(),subject))return;
    const g=mapTestSubjectGeometry(subject),b={x:g.body.x-5,y:g.body.y-32,w:g.body.w+10,h:g.body.h+40};
    UTUWall.clipActorBehindWalls(context,mapTestState.walls,g.y,b);
}
// 다른 인물 때문에 전경이 된 벽 앞에 서 있으면 그 겹치는 부분만 다시 그립니다.
function clipMapTestFrontSubject(context,subject,frame){
    const g=mapTestSubjectGeometry(subject),b={x:g.body.x-5,y:g.body.y-32,w:g.body.w+10,h:g.body.h+40};
    const overlaps=(a,z)=>a.x<z.x+z.w&&a.x+a.w>z.x&&a.y<z.y+z.h&&a.y+a.h>z.y;
    const front=frame.foreground.filter(w=>g.y>w.hit.y&&overlaps(w.visual,b));if(!front.length)return false;
    context.beginPath();for(const w of front){const v=w.visual;context.rect(v.x,v.y,v.w,v.h);}context.clip();
    UTUWall.clipActorBehindWalls(context,frame.foreground,g.y,b);return true;
}
// 벽타기 중에는 대상 벽에 가려진 부분만 앞에 다시 그립니다. 다른 벽은 그대로 가립니다.
function clipMapTestClimbFront(context,subject,frame){
    const c=mapTestClimb.climb||mapTestClimb.fall?.c||mapTestClimb.landingOverlay;if(!c||subject.id!=='self'||!mapTestMayReveal(mapTestViewer(),subject))return false;
    const own=frame.foreground.filter(w=>c.allowedWalls.includes(w.id));if(!own.length)return false;
    context.beginPath();for(const w of own){const v=w.visual;context.rect(v.x,v.y,v.w,v.h);}context.clip();
    const b=mapTestSubjectGeometry(subject).body;
    for(const wall of frame.foreground){if(c.allowedWalls.includes(wall.id))continue;const v=wall.visual;context.beginPath();context.rect(b.x-100,b.y-100,b.w+200,b.h+200);context.rect(v.x,v.y,v.w,v.h);context.clip('evenodd');}
    return true;
}
function drawMapTestActors(context,frontFrame=null){
    for(const id of ["ally","enemy"]){const subject=mapTestSubject(id);if(!subject||!mapTestSubjectInVision(subject))continue;const a=subject.actor;
        context.save();if(frontFrame&&!clipMapTestFrontSubject(context,subject,frontFrame)){context.restore();continue;}clipMapTestHiddenSubject(context,subject);
        context.fillStyle=id==="ally"?"#4aaedf":"#ed6a61";context.beginPath();context.ellipse(a.x,a.y+13,13,5,0,0,Math.PI*2);context.fill();
        if(typeof playerSprites!=="undefined"&&playerSprites.loaded)drawPlayerSprite(context,a.x,a.y,{facing:a.facing,height:0});
        else{context.fillStyle=id==="ally"?"#4aaedf":"#ed6a61";context.fillRect(a.x-12,a.y-27,24,40);}
        if(mapTestMayReveal(mapTestViewer(),subject)||!mapTestSubjectBehind(subject)){
            context.fillStyle=id==="ally"?"#9de2ff":"#ffb0a7";context.font="bold 11px sans-serif";context.textAlign="center";context.textBaseline="bottom";context.fillText(id==="ally"?"아군":"적",a.x,a.y-35);
        }
        context.restore();
    }
}
function drawMapTestFrontGoblins(context,frame,viewerX,viewerY){
    for(const gob of mapTestState.goblins){if(!gob.active||(mapTestState.vision&&!isMonsterVisibleToPlayer(gob,viewerX,viewerY,{rendering:true})))continue;
        const subject={id:`gob:${gob.id}`,team:"opponents",actor:gob,scale:1};context.save();
        if(clipMapTestFrontSubject(context,subject,frame)){clipMapTestHiddenSubject(context,subject);if(!drawGoblinSprite(context,gob)){context.fillStyle="#32CD32";context.beginPath();context.moveTo(gob.x,gob.y-gob.size/2);context.lineTo(gob.x-gob.size/2,gob.y+gob.size/2);context.lineTo(gob.x+gob.size/2,gob.y+gob.size/2);context.closePath();context.fill();}}
        context.restore();
    }
}
function toggleMapTestGoggles(){
    if(!isMapTestPlay())return;const subject=mapTestViewer(),a=subject.actor,head=a.equipment.head;
    if(gameState!=="playing"||(typeof dragItemState!=="undefined"&&dragItemState.active)){setMapTestMessage("가방을 닫고 아이템을 놓은 뒤 고글을 바꿔 주세요.");return;}
    const savedKey=subject.id==="self"?mapTestState:a;
    if(head?.baseId===MAP_TEST_GOGGLES){a.equipment.head=savedKey.savedHead??null;savedKey.savedHead=undefined;}
    else if(savedKey.savedHead!==undefined){
        if(head){setMapTestMessage("머리 장비가 바뀌어 기존 장비를 자동으로 덮어쓸 수 없습니다.");return;}
        a.equipment.head=savedKey.savedHead;savedKey.savedHead=undefined;setMapTestMessage("기존 머리 장비를 복원했습니다.");
    }
    else{savedKey.savedHead=head;a.equipment.head={id:`test-goggles-${subject.id}`,baseId:MAP_TEST_GOGGLES,sockets:[]};}
    if(subject.id==="self"&&typeof renderEquipSlotsUI==="function")renderEquipSlotsUI();
    renderMapTestActorControls();
}
function renderMapTestActorControls(){
    const control=document.getElementById("mapTestControlActor"),view=document.getElementById("mapTestViewActor"),button=document.getElementById("mapTestGoggles");
    if(!control||!mapTestState.testActors)return;
    if(control.value!==mapTestState.testControl)control.value=mapTestState.testControl;if(view.value!==mapTestState.testViewer)view.value=mapTestState.testViewer;
    const on=mapTestHasGoggles(mapTestViewer()),text=`투시 고글: ${on?"착용 중":"벗음"}`;if(button.textContent!==text)button.textContent=text;if(button.getAttribute("aria-pressed")!==String(on))button.setAttribute("aria-pressed",String(on));
}
function installMapTestActorControls(){
    const controls=mapTestToolbar.querySelector(".map-test-controls");
    controls.insertAdjacentHTML("beforeend",`<label for="mapTestControlActor">조작 대상<select id="mapTestControlActor"><option value="self">나</option><option value="ally">아군</option><option value="enemy">적</option></select></label>
        <label for="mapTestViewActor">보는 시점<select id="mapTestViewActor"><option value="self">나</option><option value="ally">아군</option><option value="enemy">적</option></select></label>
        <button id="mapTestGoggles" type="button" aria-pressed="false">투시 고글: 벗음</button>`);
    document.getElementById("mapTestControlActor").addEventListener("change",event=>{if(!isMapTestPlay())return;if(player.jump||mapTestClimbLocked()){event.currentTarget.value=mapTestState.testControl;setMapTestMessage("점프나 벽타기가 끝난 뒤 조작 대상을 바꿔 주세요.");return;}mapTestClimbUp(true);mapTestState.testControl=event.currentTarget.value;keys={};event.currentTarget.blur();renderMapTestActorControls();});
    document.getElementById("mapTestViewActor").addEventListener("change",event=>{if(!isMapTestPlay())return;mapTestState.testViewer=event.currentTarget.value;mapTestState.visionCache=null;keys={};event.currentTarget.blur();renderMapTestActorControls();});
    for(const id of ["mapTestControlActor","mapTestViewActor"])document.getElementById(id).addEventListener("keydown",event=>event.stopPropagation());
    document.getElementById("mapTestGoggles").addEventListener("click",toggleMapTestGoggles);
}
installMapTestActorControls();
