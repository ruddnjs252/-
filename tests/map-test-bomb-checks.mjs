import assert from 'node:assert/strict';

// 편집 원본은 보존하면서 실제 입력과 게임 루프에서 벽 파괴를 확인합니다.
export async function checkMapTestBomb({evaluate,send,frames,press}) {
    await evaluate(`(()=>{const input=document.getElementById('mapTestProbeMode');input.value='bomb';input.dispatchEvent(new Event('change',{bubbles:true}));mapTestState.monsterAI=false;mapTestState.vision=true;mapTestState.visionCache=null;player.x=352;player.y=304;keys={};gameLoop()})()`);
    const before=await evaluate(`(()=>{const w=mapTestState.walls.find(w=>w.id==='6,4');return {count:mapTestState.walls.length,blocked:mapTestCollision(416,304,1,1),vision:mapTestState.visionCells.has(w.id),source:UTUMapEditor.getCurrentBlock().tiles[4][6],near:!!mapTestState.walls.find(v=>v.id==='7,4'),info:!!UTUWall.revealInfo([w],416,260,10)}})()`);
    assert.deepEqual(before,{count:before.count,blocked:true,vision:true,source:'wall',near:true,info:true});
    await evaluate(`fireMapTestProbe(96,32)`);assert.match(await evaluate(`document.getElementById('mapTestMessage').textContent`),/가까이/,'멀리 있는 벽은 파괴하지 않음');
    await evaluate(`player.x=96;player.y=96;fireMapTestProbe(96,32)`);assert.match(await evaluate(`document.getElementById('mapTestMessage').textContent`),/외곽벽/,'외곽벽 보호 안내');assert.equal(await evaluate(`mapTestState.walls.some(w=>w.id==='1,0')`),true);
    await evaluate(`player.x=352;player.y=304;keys={};gameLoop()`);
    const p=await evaluate(`(()=>{const r=canvas.getBoundingClientRect();return {x:r.left+((416-camera.x)*cameraZoom)*r.width/canvas.width,y:r.top+((304-camera.y)*cameraZoom)*r.height/canvas.height}})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});
    const after=await evaluate(`(()=>{const wall=mapTestState.walls.find(w=>w.id==='6,4');return {count:mapTestState.walls.length,wall:!!wall,blocked:mapTestCollision(416,304,1,1),hh:!!UTUWall.traceProjectile(mapTestState.walls,400,260,430,260),vision:mapTestState.visionCells.has('6,4'),ray:mapTestRayWallDistance(416,250,0,1,72),source:UTUMapEditor.getCurrentBlock().tiles[4][6],copy:mapTestState.block.tiles[4][6],near:!!mapTestState.walls.find(v=>v.id==='7,4'),reveal:!!UTUWall.revealInfo(mapTestState.walls,416,260,10)}})()`);
    assert.equal(after.count,before.count-1);assert.equal(after.wall,false);assert.equal(after.blocked,false);assert.equal(after.hh,false);assert.equal(after.vision,false);assert.equal(after.ray,72);assert.equal(after.source,'wall');assert.equal(after.copy,'floor');assert.equal(after.near,true);assert.equal(after.reveal,false);
    const visible=await evaluate(`(()=>{const c=document.createElement('canvas');c.width=80;c.height=80;const g=c.getContext('2d');g.translate(-384,-256);const view=UTUWall.prepareHHView(g,mapTestState.walls,null);UTUWall.drawHHLayer(g,view.background);UTUWall.drawHHLayer(g,view.foreground);const alpha=g.getImageData(32,48,1,1).data[3];let h=0,hh=0;const stroke=g.stroke,strokeRect=g.strokeRect;try{g.stroke=function(...a){h++;return stroke.apply(this,a)};g.strokeRect=function(...a){hh++;return strokeRect.apply(this,a)};const bounds={x:400,y:300,w:32,h:12};UTUWall.drawHitboxes(g,mapTestState.walls,bounds);UTUWall.drawPhysicsHitboxes(g,mapTestState.walls,bounds)}finally{g.stroke=stroke;g.strokeRect=strokeRect}return {alpha,h,hh}})()`);
    assert.deepEqual(visible,{alpha:0,h:0,hh:0},'파괴된 위치에 벽 그림과 h·hh 표시가 남지 않음');
    await press('KeyD','d','down');await frames(35);await press('KeyD','d','up');assert.ok(await evaluate('player.x')>410,'파괴된 벽의 자리로 실제 이동');
    await send('Emulation.setDeviceMetricsOverride',{width:768,height:540,deviceScaleFactor:1,mobile:true});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    await evaluate(`(()=>{setMapTestSettingsOpen(false);const w=mapTestState.walls.find(w=>w.id==='10,4');player.x=w.tile.x+w.tile.w+15;player.y=w.tile.y+32;keys={};resizeCanvas();gameLoop()})()`);
    const touch=await evaluate(`(()=>{const w=mapTestState.walls.find(w=>w.id==='10,4'),r=canvas.getBoundingClientRect();return {x:r.left+(w.tile.x+32-camera.x)*cameraZoom*r.width/canvas.width,y:r.top+(w.tile.y+32-camera.y)*cameraZoom*r.height/canvas.height}})()`);
    assert.ok(touch.x<384,'모바일 왼쪽 화면 벽 선택');await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...touch,id:1}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await evaluate(`mapTestState.walls.some(w=>w.id==='10,4')`),false,'모바일 터치로 기둥을 파괴');
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await evaluate(`setMapTestSettingsOpen(true);resizeCanvas();gameLoop()`);
    await evaluate(`(()=>{const input=document.getElementById('mapTestProbeMode');input.value='off';input.dispatchEvent(new Event('change',{bubbles:true}));mapTestState.vision=false;mapTestState.visionCache=null;mapTestState.monsterAI=true;player.x=288;player.y=288;keys={};gameLoop()})()`);
    console.log('시험 폭탄 마우스·모바일 터치·내부 한 칸 파괴·이동·시야와 외곽벽 보호 검사 통과');
}
