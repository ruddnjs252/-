// 맵 테스트 전용 벽타기입니다. 실제 신발·인챈트와 블록 데이터에는 기록하지 않습니다.
const mapTestClimb={enabled:false,speed:1,holdMs:250,down:false,held:0,consumed:false,mustRelease:false,climb:null,fall:null,knockback:null,landingOverlay:null,stun:0,heavy:false,bomb:null};
function clearMapTestClimb(){Object.assign(mapTestClimb,{down:false,held:0,consumed:false,mustRelease:false,climb:null,fall:null,knockback:null,landingOverlay:null,stun:0,bomb:null});}
function resetMapTestClimb(){clearMapTestClimb();Object.assign(mapTestClimb,{enabled:false,speed:1,holdMs:250,heavy:false});renderMapTestClimbControls();}
function mapTestClimbEnabled(){return typeof isMapTestPlay==='function'&&isMapTestPlay()&&mapTestClimb.enabled;}
function mapTestClimbLocked(){return mapTestClimbEnabled()&&(!!mapTestClimb.climb||!!mapTestClimb.fall||!!mapTestClimb.knockback||mapTestClimb.stun>0);}
function mapTestClimbKnockbackPose(){const k=mapTestClimb.knockback||mapTestClimb.fall;if(!mapTestClimbEnabled()||!k)return 0;const t=Math.min(1,k.elapsed/k.duration);return (k.fromHeight||0)*(1-t)+Math.sin(Math.PI*t)*20;}
function mapTestClimbHidden(viewer){return !!(mapTestClimb.climb||mapTestClimb.fall)&&viewer&&!mapTestMayReveal(viewer,mapTestSubject('self'));}
// 벽 뒤에서 시작한 소멸은 꼭대기를 넘기 전과 원래 면으로 낙하하는 동안 유지합니다.
function mapTestClimbRevealAnchor(){
    if(!mapTestClimbEnabled())return null;
    const c=mapTestClimb.climb||mapTestClimb.fall?.c;
    if(!c?.revealAnchor||c.phase!=='climb'||!mapTestState.walls.some(w=>w.id===c.wallId))return null;
    return c.revealAnchor;
}
function mapTestClimbSuppressReveal(){return !!(mapTestClimbEnabled()&&(mapTestClimb.climb||mapTestClimb.fall||mapTestClimb.knockback)&&!mapTestClimbRevealAnchor());}
function mapTestClimbPose(){
    const c=mapTestClimb.climb;if(!mapTestClimbEnabled()||!c)return null;
    const ascent=Math.abs(c.crest[c.axis]-c.start[c.axis]),descent=Math.abs(c.crest[c.axis]-c.target[c.axis]),up=c.progress<=ascent;
    const t=Math.max(0,Math.min(1,up?c.progress/Math.max(1,ascent):(c.progress-ascent)/Math.max(1,descent)));
    const height=c.peakHeight*(up?t:1-t)+Math.sin(Math.PI*t)*3;
    const width=Math.max(12,Math.min(30,(ascent+descent)*.18)),turn=Math.max(0,1-Math.abs(c.progress-ascent)/width);
    return {facing:c.axis==='y'?(c.sign<0?'up':'down'):(c.sign<0?'left':'right'),height,rotation:.26*Math.sin(turn*Math.PI/2),scaleY:1,airborne:true};
}
function mapTestClimbVisualHeight(){if(!mapTestClimbEnabled())return 0;if(mapTestClimb.climb)return mapTestClimbPose().height;return mapTestClimbKnockbackPose();}
// 착지 후 소멸이 열리는 동안 표시가 갑자기 사라지지 않도록 유지합니다.
function updateMapTestClimbLandingOverlay(frame){
    const c=mapTestClimb.landingOverlay;if(!c)return;
    const torso=getPlayerTorsoPoint(),walls=mapTestState.walls.filter(w=>c.allowedWalls.includes(w.id));
    if(!UTUWall.revealInfo(walls,torso.x,torso.y,1,player.y,torso.radius)||frame?.reveal>=.999)mapTestClimb.landingOverlay=null;
}
function mapTestClimbDown(){
    if(!mapTestClimbEnabled())return false;
    if(!mapTestControlsPlayer()||mapTestClimbLocked()||gameState!=='playing'||isMenuOpen)return true;
    if(!mapTestClimb.down){mapTestClimb.down=true;mapTestClimb.held=0;mapTestClimb.consumed=false;}
    return true;
}
function mapTestClimbUp(cancel=false){
    if(!mapTestClimb.down)return false;
    const tap=!cancel&&!mapTestClimb.consumed&&!mapTestClimb.climb&&mapTestClimb.held<mapTestClimb.holdMs;
    mapTestClimb.down=false;
    if(mapTestClimb.climb)finishMapTestClimb('release');
    else if(tap&&mapTestClimbEnabled()&&mapTestClimb.stun<=0)startPlayerJump();
    mapTestClimb.consumed=false;mapTestClimb.mustRelease=false;return true;
}
function mapTestClimbDirection(){
    const input=getPlayerMoveInput(),jump=player.jump;
    const x=input.moving?input.x:jump?jump.x:player.moveDirX,y=input.moving?input.y:jump?jump.y:player.moveDirY;
    if(!x&&!y)return null;
    return Math.abs(x)>Math.abs(y)?{axis:'x',sign:Math.sign(x),tangent:'y'}:{axis:'y',sign:Math.sign(y),tangent:'x'};
}
// 연결된 같은 면은 합쳐 검사하고, 끝 모서리·기둥·외곽벽은 제외합니다.
function findMapTestClimbWall(){
    const preferred=mapTestClimbDirection(),directions=[preferred,{axis:'x',sign:1,tangent:'y'},{axis:'x',sign:-1,tangent:'y'},{axis:'y',sign:1,tangent:'x'},{axis:'y',sign:-1,tangent:'x'}].filter(Boolean);
    for(const direction of directions){
    const {axis,sign,tangent}=direction,size=axis==='x'?'w':'h',tsize=tangent==='x'?'w':'h',foot=getPlayerFootHitbox(),pos=axis==='x'?foot.cx:foot.cy,tp=tangent==='x'?foot.cx:foot.cy;
    const candidates=mapTestState.walls.filter(w=>w.type==='wall'&&!w.destruction?.protected&&tp>=w.hit[tangent]-.001&&tp<=w.hit[tangent]+w.hit[tsize]+.001&&Math.abs((w.hit[axis]+(sign<0?w.hit[size]:0)-pos)*sign-foot.radius)<=4.1);
    for(const wall of candidates){
        const face=wall.hit[axis]+(sign<0?wall.hit[size]:0),spans=mapTestState.walls.filter(w=>w.type==='wall'&&!w.destruction?.protected&&Math.abs(w.hit[axis]+(sign<0?w.hit[size]:0)-face)<.01).map(w=>[w.hit[tangent],w.hit[tangent]+w.hit[tsize]]).sort((a,b)=>a[0]-b[0]);
        const merged=[];for(const span of spans){const last=merged[merged.length-1];if(last&&span[0]<=last[1]+.01)last[1]=Math.max(last[1],span[1]);else merged.push([...span]);}
        const span=merged.find(s=>tp>=s[0]&&tp<=s[1]);if(!span||tp<span[0]+UTUWall.config.cornerRadius||tp>span[1]-UTUWall.config.cornerRadius)continue;
        const allowedWalls=mapTestState.walls.filter(w=>w.type==='wall'&&!w.destruction?.protected&&Math.abs(w.hit[axis]-wall.hit[axis])<.01&&Math.abs(w.hit[size]-wall.hit[size])<.01&&tp+foot.radius>w.hit[tangent]&&tp-foot.radius<w.hit[tangent]+w.hit[tsize]).map(w=>w.id);
        return {wall,allowedWalls,...direction};
    }
    }
    return null;
}
function startMapTestClimb(contact){
    mapTestClimb.landingOverlay=null;
    const {wall,axis,sign}=contact,size=axis==='x'?'w':'h',torso=getPlayerTorsoPoint(),foot=getPlayerFootHitbox();
    const hhFar=wall.physics[axis]+(sign>0?wall.physics[size]:0),hFar=wall.hit[axis]+(sign>0?wall.hit[size]:0);
    const torsoOffset=(axis==='x'?torso.x:torso.y)-player[axis],footOffset=(axis==='x'?foot.cx:foot.cy)-player[axis];
    const threshold=hhFar-torsoOffset+sign*(torso.radius+.1),safeH=hFar-footOffset+sign*(foot.radius+2);
    const end=sign*Math.max(sign*(threshold+sign*18),sign*safeH);
    const start={x:player.x,y:player.y},crest={...start,[axis]:end},target={...start,[axis]:safeH};
    // 발 점의 접촉 허용 오차 때문에 시작점이 h에 살짝 겹쳐도 이전 접촉 순서를 놓치지 않습니다.
    const back=foot.radius+5,fromX=foot.cx-(axis==='x'?sign*back:0),fromY=foot.cy-(axis==='y'?sign*back:0);
    const distance=Math.abs(end-player[axis])+foot.radius+back+1;
    const firstHitbox=UTUWall.firstProjectileHitbox([wall],fromX,fromY,fromX+(axis==='x'?sign*distance:0),fromY+(axis==='y'?sign*distance:0));
    const scale=getPlayerHitboxScale(),crestFoot=getPlayerFootHitbox(crest.x,crest.y,scale),hhTop=wall.physics.y,peakHeight=Math.max(0,(crestFoot.cy-hhTop)/scale);
    const revealWalls=mapTestState.walls.filter(w=>contact.allowedWalls.includes(w.id));
    const revealAnchor=firstHitbox==='hh'&&UTUWall.revealInfo(revealWalls,torso.x,torso.y,1,player.y,torso.radius)?{...torso}:null;
    mapTestClimb.climb={wallId:wall.id,allowedWalls:contact.allowedWalls,axis,sign,start,crest,target,hhFar,hhTop,peakHeight,firstHitbox,revealAnchor,phase:'climb',progress:0,waiting:false};
    resetPlayerJump();player.lastLanding=null;player.walkTimer=0;player.sprintTimer=0;attackTimer=0;if(typeof cancelBowCharging==='function')cancelBowCharging();
    setMapTestMessage('벽타기 시험 · 오르는 중');
}
function mapTestClimbFits(x,y,ignoreId=null){
    const r=player.width/2,ry=player.height/2;if(x<r||y<ry||x>mapTestState.width-r||y>mapTestState.height-ry)return false;
    const ignored=Array.isArray(ignoreId)?ignoreId:[ignoreId];const foot=getPlayerFootHitbox(x,y);return !UTUWall.collides(mapTestState.walls.filter(w=>!ignored.includes(w.id)),{x:foot.x,y:foot.y,w:foot.w,h:foot.h});
}
function mapTestClimbOccupied(x,y){
    const reach=player.width/2;
    return mapTestSubjects().some(s=>s.id!=='self'&&(s.actor.active!==false)&&Math.hypot(s.actor.x-x,s.actor.y-y)<reach+(s.actor.size||s.actor.width||30)/2);
}
function mapTestClimbSafeNear(point,fallback,avoidActors=true,side=()=>true){
    const offsets=[[0,0],[64,0],[-64,0],[0,64],[0,-64],[64,64],[-64,64],[64,-64],[-64,-64]];
    const options=offsets.map(([x,y])=>({x:point.x+x,y:point.y+y})).filter(p=>side(p)&&mapTestClimbFits(p.x,p.y)&&(!avoidActors||!mapTestClimbOccupied(p.x,p.y)));
    if(options.length)return options[Math.floor(Math.random()*options.length)];
    return side(fallback)&&mapTestClimbFits(fallback.x,fallback.y)?fallback:null;
}
function mapTestClimbCrossed(c){const torso=getPlayerTorsoPoint();return c.axis==='y'?torso.y<=c.hhTop:c.sign*(torso.x-c.hhFar)>=0;}
function landMapTestClimb(c,opposite){
    const desired=opposite?c.target:c.start,occupied=mapTestClimbOccupied(desired.x,desired.y);
    let landing=desired;if(!mapTestClimbFits(desired.x,desired.y)||occupied)landing=mapTestClimbSafeNear(desired,c.start);
    if(!landing)landing=c.start;player.x=landing.x;player.y=landing.y;mapTestClimb.fall=null;
    const torso=getPlayerTorsoPoint(),walls=mapTestState.walls.filter(w=>c.allowedWalls.includes(w.id));
    mapTestClimb.landingOverlay=UTUWall.revealInfo(walls,torso.x,torso.y,1,player.y,torso.radius)?c:null;
    if(occupied){mapTestClimb.stun=800;if(typeof addFloatingText==='function')addFloatingText(player.x,player.y-30,'스턴','#ffdc70');setMapTestMessage('벽타기 시험 · 착지 자리 충돌, 스턴');}
    else setMapTestMessage(opposite?'벽타기 시험 · 반대편 착지':'벽타기 시험 · 시작한 면으로 낙하');
}
function finishMapTestClimb(reason){
    const c=mapTestClimb.climb;if(!c)return;
    const opposite=reason==='complete'||(!c.waiting&&mapTestClimbCrossed(c)),fromHeight=mapTestClimbPose()?.height||0;
    mapTestClimb.climb=null;mapTestClimb.bomb=null;mapTestClimb.mustRelease=mapTestClimb.down;player.walkTimer=0;
    if(reason==='complete')landMapTestClimb(c,opposite);
    else {mapTestClimb.fall={from:{x:player.x,y:player.y},to:opposite?c.target:c.start,fromHeight,elapsed:0,duration:250,c,opposite};setMapTestMessage('벽타기 시험 · 낙하 중');}
}
function mapTestClimbOnHit(options={}){
    if(!mapTestClimbEnabled()||!mapTestClimb.climb)return;
    if(mapTestClimb.heavy||options.grab){finishMapTestClimb('hit');mapTestClimb.consumed=true;setMapTestMessage(options.grab?'벽타기 시험 · 멱살 피격으로 취소':'벽타기 시험 · 육중 피격으로 낙하');}
}
function mapTestClimbOnWallDestroyed(id){
    const c=mapTestClimb.climb;if(!c||c.wallId!==id)return;const fromHeight=mapTestClimbPose()?.height||0;
    const landingSide=c.phase==='landing',base=landingSide?c.target:c.start,point={...base,[c.axis]:base[c.axis]+c.sign*(landingSide?64:-64)};
    const side=p=>landingSide?c.sign*(p[c.axis]-c.target[c.axis])>=0:c.sign*(p[c.axis]-c.start[c.axis])<=0;
    const result=mapTestClimbSafeNear(point,base,true,side);
    if(result)mapTestClimb.knockback={from:{x:player.x,y:player.y},to:result,fromHeight,elapsed:0,duration:300,firstHitbox:c.firstHitbox};
    mapTestClimb.climb=null;mapTestClimb.bomb=null;mapTestClimb.consumed=true;mapTestClimb.mustRelease=mapTestClimb.down;mapTestClimb.stun=800;if(typeof addFloatingText==='function')addFloatingText(player.x,player.y-30,'스턴','#ffdc70');setMapTestMessage('벽타기 시험 · 폭발로 날아가 스턴');
}
function updateMapTestClimb(delta){
    if(!mapTestClimbEnabled())return false;
    if(isMenuOpen)return !!mapTestClimb.climb||!!mapTestClimb.fall||!!mapTestClimb.knockback||mapTestClimb.stun>0;
    if(mapTestClimb.bomb){mapTestClimb.bomb.left-=delta;if(mapTestClimb.bomb.left<=0){const id=mapTestClimb.bomb.id;mapTestClimb.bomb=null;const wall=mapTestState.walls.find(w=>w.id===id);if(wall)destroyMapTestWall(wall);}}
    if(mapTestClimb.knockback){const k=mapTestClimb.knockback;k.elapsed=Math.min(k.duration,k.elapsed+delta);const f=k.elapsed/k.duration,x=k.from.x+(k.to.x-k.from.x)*f,y=k.from.y+(k.to.y-k.from.y)*f,foot=getPlayerFootHitbox(),moved=UTUWall.move(mapTestState.walls,foot.cx,foot.cy,x-player.x,y-player.y,foot.w,foot.h,(a,b,w,h)=>mapTestCollision(a,b,w,h));player.x+=moved.x-foot.cx;player.y+=moved.y-foot.cy;if(k.elapsed>=k.duration)mapTestClimb.knockback=null;return true;}
    if(mapTestClimb.fall){const k=mapTestClimb.fall;k.elapsed=Math.min(k.duration,k.elapsed+delta);const f=k.elapsed/k.duration,x=k.from.x+(k.to.x-k.from.x)*f,y=k.from.y+(k.to.y-k.from.y)*f;if(mapTestClimbFits(x,y,k.c.allowedWalls)){player.x=x;player.y=y;}if(k.elapsed>=k.duration)landMapTestClimb(k.c,k.opposite);return true;}
    if(mapTestClimb.stun>0){mapTestClimb.stun=Math.max(0,mapTestClimb.stun-delta);return true;}
    if(mapTestControlsPlayer()&&mapTestClimb.down&&!mapTestClimb.climb&&!mapTestClimb.mustRelease){mapTestClimb.held+=delta;if(mapTestClimb.held>=mapTestClimb.holdMs){mapTestClimb.consumed=true;const wall=findMapTestClimbWall();if(wall)startMapTestClimb(wall);}}
    const c=mapTestClimb.climb;if(!c)return false;
    if(!mapTestState.walls.some(w=>w.id===c.wallId)){mapTestClimbOnWallDestroyed(c.wallId);return true;}
    if(c.waiting)return true;
    const ascent=Math.abs(c.crest[c.axis]-c.start[c.axis]),descent=Math.abs(c.crest[c.axis]-c.target[c.axis]),length=ascent+descent,distance=Math.max(0,player.speed*60*mapTestClimb.speed*delta/1000),steps=Math.max(1,Math.ceil(distance/3));
    for(let i=0;i<steps;i++){
        const next=Math.min(length,c.progress+distance/steps),position=next<=ascent?c.start[c.axis]+c.sign*next:c.crest[c.axis]-c.sign*(next-ascent),p={...c.start,[c.axis]:position};
        if(!mapTestClimbFits(p.x,p.y,c.allowedWalls)){c.waiting=true;setMapTestMessage('벽타기 시험 · 반대편 벽에 막힘, 키를 떼면 시작 면으로 낙하');return true;}
        c.progress=next;player.x=p.x;player.y=p.y;if(next>=ascent)c.phase='landing';
        if(next>=length-.001){finishMapTestClimb('complete');mapTestClimb.consumed=true;return true;}
    }
    return true;
}
function renderMapTestClimbControls(){
    const toggle=document.getElementById('mapTestClimbToggle');if(!toggle)return;
    toggle.textContent=`벽타기 시험: ${mapTestClimb.enabled?'켬':'끔'}`;toggle.setAttribute('aria-pressed',String(mapTestClimb.enabled));
    document.getElementById('mapTestClimbSpeed').value=String(mapTestClimb.speed);document.getElementById('mapTestClimbSpeedValue').textContent=`${mapTestClimb.speed.toFixed(1)}배`;
    document.getElementById('mapTestClimbHold').value=String(mapTestClimb.holdMs);document.getElementById('mapTestClimbHoldValue').textContent=`${mapTestClimb.holdMs}ms`;
    document.getElementById('mapTestClimbHeavy').textContent=`육중 시험: ${mapTestClimb.heavy?'켬':'끔'}`;
}
function installMapTestClimbControls(){
    const controls=mapTestToolbar.querySelector('.map-test-controls');controls.insertAdjacentHTML('beforeend',`<button id="mapTestClimbToggle" type="button" aria-pressed="false">벽타기 시험: 끔</button><details id="mapTestClimbDetails"><summary>벽타기 시험 설정</summary><div class="map-test-controls"><label>오르는 속도 <output id="mapTestClimbSpeedValue">1.0배</output><input id="mapTestClimbSpeed" type="range" min="0.5" max="2" step="0.1" value="1"></label><label>꾹 누르기 기준 <output id="mapTestClimbHoldValue">250ms</output><input id="mapTestClimbHold" type="range" min="100" max="800" step="50" value="250"></label><button id="mapTestClimbHeavy" type="button">육중 시험: 끔</button><button id="mapTestClimbHit" type="button">일반 피격 시험</button><button id="mapTestClimbGrab" type="button">멱살 피격 시험</button><button id="mapTestClimbBomb" type="button">0.1초 뒤 벽 폭파</button></div><div class="map-test-ratio">스페이스 또는 점프 버튼을 길게 눌러 벽타기 · 모든 값과 효과는 시험용</div></details>`);
    document.getElementById('mapTestClimbToggle').addEventListener('click',()=>{if(!isMapTestPlay())return;if(mapTestClimbLocked()){setMapTestMessage('착지와 스턴이 끝난 뒤 벽타기 시험을 바꿔 주세요.');return;}mapTestClimb.enabled=!mapTestClimb.enabled;if(!mapTestClimb.enabled)clearMapTestClimb();renderMapTestClimbControls();setMapTestMessage(`벽타기 시험 · ${mapTestClimb.enabled?'켬':'끔'}`);});
    for(const [id,key] of [['mapTestClimbSpeed','speed'],['mapTestClimbHold','holdMs']]){const el=document.getElementById(id);el.addEventListener('input',()=>{mapTestClimb[key]=Number(el.value);renderMapTestClimbControls();});el.addEventListener('keydown',e=>e.stopPropagation());}
    document.getElementById('mapTestClimbHeavy').addEventListener('click',()=>{mapTestClimb.heavy=!mapTestClimb.heavy;renderMapTestClimbControls();});
    document.getElementById('mapTestClimbHit').addEventListener('click',()=>{if(isMapTestPlay())applyPlayerDamage(1);});
    document.getElementById('mapTestClimbGrab').addEventListener('click',()=>{if(isMapTestPlay())applyPlayerDamage(1,{grab:true});});
    document.getElementById('mapTestClimbBomb').addEventListener('click',()=>{if(mapTestClimb.climb){mapTestClimb.bomb={id:mapTestClimb.climb.wallId,left:100};setMapTestMessage('벽타기 시험 · 0.1초 뒤 벽 폭파');}});
}
installMapTestClimbControls();
