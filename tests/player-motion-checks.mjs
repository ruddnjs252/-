// 실제 키·터치 입력과 검사용 가상 시계로 8방향 이동 및 발 착지를 검증합니다.
import assert from 'node:assert/strict';
import { checkDungeonVisibility } from './dungeon-visibility-checks.mjs';

export async function checkPlayerMotion({ send, evaluate, until, capture }) {
    const near = (actual, expected, message, tolerance = 0.00001) => assert.ok(Math.abs(actual - expected) < tolerance, `${message}: ${actual} / ${expected}`);
    const key = (value, code, down = true, extra = {}) => send('Input.dispatchKeyEvent', {
        type: down ? 'keyDown' : 'keyUp', key: value, code, ...extra
    });
    const click = async selector => {
        const point = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
    };
    const step = (count = 1, milliseconds = 1000 / 60) => evaluate(`__motionStep(${count}, ${milliseconds})`);
    const reset = () => evaluate(`resetPlayerJump(); keys={}; player.x=500; player.y=500; player.moveDirX=0; player.moveDirY=1; player.facing='down'; attackTimer=0; player.dashTimer=0; player.aimingSkill=null; isRightMouseDown=false; cancelBowCharging(); gameState='playing'; player.currentHp=player.maxHp;`);

    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await until('playerSprites.loaded');
    await evaluate(`localStorage.setItem('utu_visited','true')`);
    await click('.title-screen');
    await until(`gameState === 'login'`);
    await evaluate(`document.getElementById('loginNameInput').value='점프검사'; submitLogin(); skipIntroToLobby();`);
    await click('#lobbyOnlineButton');
    await click('.preparation-start');
    assert.equal(await evaluate('currentMap'), 'dungeon');
    const dungeonWall=await evaluate(`(()=>{const original=JSON.stringify(MAP_DATA.dungeon.walls),active=MAP_DATA.dungeon.goblins.map(g=>g.active);MAP_DATA.dungeon.goblins.forEach(g=>g.active=false);
        player.x=1200;player.y=1445;keys={w:true};for(let i=0;i<30;i++)gameLoop();let t=getPlayerTorsoPoint();const front={y:player.y,foot:getPlayerFootHitbox(),body:getPlayerDamageHitbox(),reveal:!!UTUWall.revealInfo(getDungeonWallGeometry(),t.x,t.y,24,player.y,t.radius)};
        player.x=1200;player.y=1340;keys={s:true};for(let i=0;i<30;i++)gameLoop();keys={};t=getPlayerTorsoPoint();const foot=getPlayerFootHitbox(),behind={y:player.y,foot,reveal:!!UTUWall.revealInfo(getDungeonWallGeometry(),t.x,t.y,24,player.y,t.radius),collision:checkObstacleCollision(foot.x,foot.y,foot.w,foot.h)};
        UTUWall.reset();for(let i=1;i<=8;i++)UTUWall.prepareFrame(getDungeonWallGeometry(),player.x,player.y,1,i*100);gameLoop();
        MAP_DATA.dungeon.goblins.forEach((g,i)=>g.active=active[i]);return {front,behind,unchanged:original===JSON.stringify(MAP_DATA.dungeon.walls)}})()`);
    assert.ok(dungeonWall.front.foot.y>=1410-0.001&&!dungeonWall.front.reveal,'던전 벽 앞에서 발이 넘지 않고 소멸하지 않음');
    assert.ok(dungeonWall.front.body.y<1410&&dungeonWall.front.body.y+dungeonWall.front.body.h>1380,'던전 벽 앞에서 몸은 벽과 겹침');
    assert.ok(dungeonWall.behind.foot.y+dungeonWall.behind.foot.h<=1380+0.001&&dungeonWall.behind.y>=1350&&dungeonWall.behind.reveal&&!dungeonWall.behind.collision,'던전 벽 뒤 몸통 판정과 발 충돌');
    assert.equal(dungeonWall.unchanged,true,'던전 원본 벽 배치 유지');
    const dungeonProjectile=await evaluate(`(()=>{const saved=projectiles,effects=visualEffects,active=MAP_DATA.dungeon.goblins.map(g=>g.active),original=JSON.stringify(MAP_DATA.dungeon.walls);try{MAP_DATA.dungeon.goblins.forEach(g=>g.active=false);projectiles=[{type:'arrow',x:1200,y:1320,vx:0,vy:50,angle:Math.PI/2,traveled:0,maxDist:500,damage:1,isPickable:false}];visualEffects=[];const walk=checkObstacleCollision(1198,1358,4,4);gameLoop();return {walk,arrows:projectiles.length,unchanged:JSON.stringify(MAP_DATA.dungeon.walls)===original}}finally{projectiles=saved;visualEffects=effects;MAP_DATA.dungeon.goblins.forEach((g,i)=>g.active=active[i])}})()`);
    assert.equal(dungeonProjectile.walk,false,'던전 가짜벽은 이동 허용');assert.equal(dungeonProjectile.arrows,0,'던전 화살은 가짜벽 2번에 충돌');assert.equal(dungeonProjectile.unchanged,true,'던전 벽 데이터 변경 없음');
    if(capture)await capture('dungeon-wall-reveal');
    const hiddenEnemy=await evaluate(`(()=>{const list=MAP_DATA.dungeon.goblins,saved=list.map(g=>structuredClone(g)),oldDraw=drawGoblinSprite;let calls=0;try{
        for(const g of list)g.active=false;const gob=list[0];Object.assign(gob,{active:true,x:1235,y:1360,speed:0,hp:6,maxHp:6});player.x=1200;player.y=1360;player.moveDirX=1;player.moveDirY=0;player.lockedTarget=null;keys={};UTUWall.reset();
        const p=getPlayerTorsoPoint(),b=getPlayerDamageHitbox(),bodyY=player.y+PLAYER_FOOT_OFFSET-PLAYER_RENDER_HEIGHT/2-getPlayerPose().height,now=performance.now();for(let i=1;i<=8;i++)UTUWall.prepareFrame(getDungeonWallGeometry(),player.x,player.y,1,now-800+i*100,bodyY,b.w,b.h,p);
        drawGoblinSprite=(ctx,g)=>{calls++;ctx.fillStyle='#ff00ff';ctx.fillRect(g.x-6,g.y-6,12,12);return true};gameLoop();const x=Math.round((gob.x-camera.x)*cameraZoom),y=Math.round((gob.y-camera.y)*cameraZoom);return {calls,pixel:Array.from(ctx.getImageData(x,y,1,1).data)};
        }finally{drawGoblinSprite=oldDraw;list.forEach((g,i)=>Object.assign(g,saved[i]));UTUWall.reset()}})()`);
    assert.ok(hiddenEnemy.calls>0,'던전 고블린 표시 경로 실행');assert.ok(!(hiddenEnemy.pixel[0]>180&&hiddenEnemy.pixel[2]>180&&hiddenEnemy.pixel[1]<80),`본인 소멸 구멍과 겹친 던전 적은 벽에 가려짐: ${hiddenEnemy.pixel}`);
    const resetOnTravel=await evaluate(`(()=>{UTUWall.reset();for(let i=1;i<=8;i++)UTUWall.prepareFrame(getDungeonWallGeometry(),player.x,player.y,1,i*100);returnToGuild();enterDungeon();return UTUWall.prepareFrame(getDungeonWallGeometry(),player.x,player.y,1,900).cut})()`);
    assert.equal(resetOnTravel,null,'던전 재입장 시 이전 소멸 상태를 복원하지 않음');
    const visibility = await checkDungeonVisibility({ send, evaluate, capture });
    await evaluate(`returnToGuild(); document.activeElement?.blur();
        window.__motionClock=0; playerMotionTime=0;
        window.__motionStep=(count,delta)=>{for(let i=0;i<count;i++){__motionClock+=delta;gameLoop(__motionClock);}};
        window.__bodyDraws=[];
        const originalDraw=ctx.drawImage;
        ctx.drawImage=function(image,...args){
            if(image instanceof HTMLImageElement && image.src.includes('/assets/player/')) {
                const m=this.getTransform();
                __bodyDraws.push({file:image.src.split('/').pop(),args,matrix:{a:m.a,b:m.b,c:m.c,d:m.d,e:m.e,f:m.f}});
            }
            return originalDraw.call(this,image,...args);
        };`);
    await reset();
    const bounds = await evaluate(`Object.fromEntries(Object.entries(playerSprites.bounds).map(([k,v])=>[k,{...v,renderWidth:Math.round(46*v.width/v.height)}]))`);
    assert.equal(Object.keys(bounds).length, 5);
    for (const bound of Object.values(bounds)) assert.ok(bound.width > 0 && bound.height > 0 && bound.renderWidth > 15 && bound.renderWidth < 48);

    const directions = [
        [['d','KeyD']], [['s','KeyS'],['d','KeyD']], [['s','KeyS']], [['s','KeyS'],['a','KeyA']],
        [['a','KeyA']], [['w','KeyW'],['a','KeyA']], [['w','KeyW']], [['w','KeyW'],['d','KeyD']]
    ];
    const names = ['right','downRight','down','downLeft','left','upLeft','up','upRight'];
    for (let i = 0; i < directions.length; i++) {
        await reset();
        for (const [value, code] of directions[i]) await key(value, code);
        await step();
        const moved = await evaluate(`({x:player.x,y:player.y,facing:player.facing,bounce:getPlayerPose().height,mirror:getPlayerSprite(player.facing).mirror})`);
        near(Math.hypot(moved.x - 500, moved.y - 500), 5, '직선·사선 속도');
        assert.equal(moved.facing, names[i]);
        assert.ok(moved.bounce > 0 && moved.bounce <= 5);
        assert.equal(moved.mirror, ['left','downLeft','upLeft'].includes(names[i]));
        for (const [value, code] of directions[i]) await key(value, code, false);
        await step();
        assert.equal(await evaluate('player.facing'), names[i], '정지 시 마지막 방향');
        assert.equal(await evaluate('getPlayerPose().height'), 0, '정지 시 바운스 중단');
    }
    console.log('8방향 이미지·정지 방향·직선/사선 속도·걷기 바운스 확인');

    for (let i = 0; i < directions.length; i++) {
        await reset();
        for (const [value, code] of directions[i]) await key(value, code);
        await key(' ', 'Space');
        await key(' ', 'Space', false);
        for (const [value, code] of directions[i]) await key(value, code, false);
        assert.equal(await evaluate('player.jump?.facing'), names[i]);
        assert.equal(await evaluate('startPlayerJump()'), false, '공중 중복 점프');
        await step(7, 25);
        const quarter = await evaluate('getPlayerPose()');
        near(quarter.height, 31.5, '상승 곡선');
        if (['up','down'].includes(names[i])) near(Math.abs(quarter.scaleY), 0.08, '앞뒤 구르기 중간 옆면');
        else near(Math.abs(quarter.rotation), Math.PI / 2, '측면·사선 1/4 회전');
        await evaluate(`keys.a=true; keys.s=true`);
        await step(7, 25);
        const middle = await evaluate('({pose:getPlayerPose(),facing:player.facing,walk:player.walkTimer,jump:player.jump})');
        near(middle.pose.height, 42, '점프 꼭대기');
        assert.equal(middle.facing, names[i], '공중 방향 고정');
        assert.equal(middle.walk, 0, '공중 걷기 바운스 없음');
        if (names[i] === 'up' || names[i] === 'down') {
            assert.equal(middle.pose.facing, names[i] === 'up' ? 'down' : 'up');
            near(middle.pose.scaleY, -1, '중간 앞뒤 뒤집힘');
        } else near(Math.abs(middle.pose.rotation), Math.PI, '측면·사선 반 바퀴');
        assert.equal(await evaluate('executeBasicAttack(650,500)'), false);
        assert.equal(await evaluate('startBowCharging()'), false);
        await key(' ', 'Space', true, { autoRepeat: true });
        await key(' ', 'Space', false);
        near(await evaluate('player.jump.elapsed'), 350, '키 반복으로 점프 초기화 금지');
        await evaluate('keys={}; __bodyDraws=[]');
        await step(14, 25);
        const landed = await evaluate(`({jump:player.jump,x:player.x,y:player.y,facing:player.facing,pose:getPlayerPose(),draw:__bodyDraws.at(-1),camera:{...camera}})`);
        assert.equal(landed.jump, null);
        near(Math.hypot(landed.x - 500, landed.y - 500), 150, '8방향 점프 거리');
        assert.equal(landed.facing, names[i]);
        assert.deepEqual([landed.pose.height,landed.pose.rotation,landed.pose.scaleY], [0,0,1]);
        const m = landed.draw.matrix;
        const footX = landed.x, footY = landed.y + 14;
        // 이미지의 아래쪽 중점이 그림자의 접지 기준과 일치해야 합니다.
        near(m.b, 0, '착지 회전 초기화');
        near(m.c, 0, '착지 회전 초기화');
        near(m.d, 1.35, '착지 시 발이 아래를 향함');
        near(m.f, (footY - landed.camera.y) * 1.35, '착지 발끝 높이', 0.001);
        near(m.e, (footX - landed.camera.x) * 1.35, '착지 발끝 가로 위치', 0.001);
    }
    console.log('8방향 포물선·회전/앞뒤 전환·방향 고정·공격/중복 방지·발 착지 확인');

    await reset();
    const weaponLayers = await evaluate(`(() => {
        const saved=player.equipment.mainWeapon;
        player.equipment.mainWeapon=personalStorage.find(item=>item.baseId==='sword_basic');
        const original=withPlayerBodyTransform;
        const results=[];
        withPlayerBodyTransform=(context,x,y,pose,draw)=>original(context,x,y,pose,()=>{
            const m=context.getTransform();
            results.push({weapon:draw.name==='renderEquippedWeapon',facing:pose.facing,m:[m.a,m.b,m.c,m.d,m.e,m.f]});
            draw();
        });
        const frames=[];
        for(const facing of PLAYER_DIRECTIONS) for(const elapsed of [0,175,350,525]) {
            results.length=0;
            player.jump={elapsed,facing,x:facing.includes('Left')||facing==='left'?-1:1,y:0,blocked:false};
            __motionStep(1,0); frames.push(results.slice());
        }
        withPlayerBodyTransform=original;player.equipment.mainWeapon=saved;resetPlayerJump();
        return frames;
    })()`);
    for (const layers of weaponLayers) {
        assert.equal(layers.length, 2);
        assert.deepEqual(layers[0].m, layers[1].m, '무기와 몸이 같은 중심·회전·뒤집힘을 사용');
        assert.equal(layers[0].weapon, layers[0].facing.startsWith('up'), '뒷사선 포함 무기 앞뒤 레이어');
    }
    console.log('검 장착 8방향×4공중 자세: 몸/무기 공통 회전과 앞뒤 레이어 확인');

    await reset();
    // 기존 지형을 바꾸지 않고 검사에서만 가까운 얇은 벽을 배치합니다.
    const wall = await evaluate(`(() => {
        const original=checkObstacleCollision;
        checkObstacleCollision=(x,y,w,h)=> x+w>550 && x<555 && y+h>450 && y<550;
        player.moveDirX=1; player.moveDirY=0; startPlayerJump();
        __motionStep(28,25);
        const result={x:player.x,jump:player.jump,pose:getPlayerPose()};
        checkObstacleCollision=original;
        return result;
    })()`);
    assert.ok(wall.x <= 528 && wall.x > 500);
    assert.equal(wall.jump, null);
    assert.equal(wall.pose.rotation, 0);
    await reset();
    await evaluate(`player.x=WORLD_WIDTH-player.width/2-1; player.moveDirX=1; player.moveDirY=0; startPlayerJump()`);
    await step(28,25);
    assert.ok(await evaluate('player.x <= WORLD_WIDTH-player.width/2 && !player.jump'));
    await reset();
    await evaluate(`startPlayerJump(); __motionStep(7,25); gameState='inventory'`);
    await step(10,25);
    near(await evaluate('player.jump.elapsed'), 175, '가방에서 점프 일시정지');
    await evaluate(`gameState='playing'`);
    await step(21,25);
    assert.equal(await evaluate('player.jump'), null);
    for (const transition of ['enterDungeon()', 'returnToGuild()', 'respawn()']) {
        await reset();
        await evaluate(`startPlayerJump(); ${transition}`);
        assert.equal(await evaluate('player.jump'), null, '맵 이동/부활 점프 초기화');
    }
    await reset();
    await evaluate(`gameState='lobby'`);
    await key(' ', 'Space'); await key(' ', 'Space', false);
    assert.equal(await evaluate('player.jump'), null);
    await reset();
    await evaluate(`player.facing='right'; mouseX=0; mouseY=0; isRightMouseDown=true`);
    await step();
    assert.ok(await evaluate(`player.facing.startsWith('up')`), '기존 마우스 조준');
    await evaluate(`isRightMouseDown=false; attackTimer=0`);
    assert.equal(await evaluate('executeBasicAttack(player.x+100,player.y)'), true, '착지 후 공격');
    await reset();
    console.log('벽·맵 경계·가방 일시정지·맵 이동/부활·로비 입력 차단·기존 조준/공격 확인');

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const button = await evaluate(`(() => {
        const el=document.getElementById('vpad-jump'); const r=el.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height,visible:getComputedStyle(el).display!=='none'};
    })()`);
    assert.equal(button.visible, true);
    assert.ok(button.width > 40 && button.x < 390 && button.y < 844);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x:60,y:600,id:1}] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{x:95,y:565,id:1}] });
    await step(31);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{x:95,y:565,id:1},{x:button.x,y:button.y,id:2}] });
    assert.equal(await evaluate('player.jump?.facing'), 'upRight', '조이스틱과 점프 동시 터치');
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await step(28,25);
    assert.equal(await evaluate('player.jump'), null);
    assert.equal(await evaluate('keys.w || keys.d'), false);
    console.log('390px 모바일 점프 버튼·조이스틱 동시 터치·착지 확인');

    if (capture) {
        await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        await reset();
        await evaluate(`(() => {
            const sheet=document.createElement('canvas'); sheet.width=1280;sheet.height=800;
            sheet.style.cssText='position:fixed;inset:0;z-index:99999;width:1280px;height:800px'; document.body.append(sheet);
            const context=sheet.getContext('2d');context.fillStyle='#242728';context.fillRect(0,0,1280,800);
            context.fillStyle='#eee';context.font='20px sans-serif';context.fillText('8방향 · 측면 덤블링 · 정면 앞뒤 구르기 (검사용 확대)',30,35);
            const labels=['우','우하','하','좌하','좌','좌상','상','우상'];
            function sample(x,y,label,pose) {
                context.save();context.translate(x,y);context.scale(2,2);
                context.fillStyle='#111';context.beginPath();context.ellipse(0,14,14,6,0,0,Math.PI*2);context.fill();
                withPlayerBodyTransform(context,0,0,pose,()=>drawPlayerSprite(context,0,0,pose));context.restore();
                context.fillStyle='#ddd';context.font='16px sans-serif';context.fillText(label,x-30,y+55);
            }
            PLAYER_DIRECTIONS.forEach((facing,i)=>sample(85+i*155,160,labels[i],{facing,height:0,rotation:0,scaleY:1,airborne:false}));
            ['right','down'].forEach((facing,row)=> {
                [0,175,350,525,700].forEach((elapsed,i)=> {
                    player.jump={elapsed,facing,x:facing==='right'?1:0,y:facing==='down'?1:0};
                    sample(130+i*245,420+row*270,(row?'정면 ':'측면 ')+Math.round(elapsed/7)+'%',getPlayerPose());
                });
            }); resetPlayerJump();
        })()`);
        await capture('player-motion-review');
        await evaluate(`document.querySelector('canvas[style*="z-index: 99999"]')?.remove()`);
    }
    await reset();
    await evaluate(`window.requestAnimationFrame=window.__motionOriginalRAF;
        playerMotionTime=performance.now(); requestAnimationFrame(gameLoop);
        window.__liveJumpSamples=[];
        window.__liveJumpStart=0;
        window.addEventListener('keydown',()=>{__liveJumpStart=performance.now();},{once:true});
        window.__liveJumpSampler=setInterval(()=>{if(player.jump)__liveJumpSamples.push(player.jump.elapsed);},10);`);
    await key(' ', 'Space');
    await key(' ', 'Space', false);
    await until('!player.jump');
    const live = await evaluate(`(() => {clearInterval(__liveJumpSampler);return {samples:__liveJumpSamples,elapsed:performance.now()-__liveJumpStart,pose:getPlayerPose()};})()`);
    assert.ok(live.samples.length > 5 && Math.max(...live.samples) > 500, '실제 화면 프레임에서 점프 진행');
    assert.ok(live.elapsed >= 650 && live.elapsed < 2000, '실제 시간의 점프 완료');
    assert.equal(live.pose.height, 0);
    console.log('실제 화면 프레임으로 약 0.7초 점프·착지 확인');
    return { directions: 8, durationMs: 700, height: 42, distance: 150, mobile: '조이스틱+점프 동시 터치 통과', visibility, bounds };
}
