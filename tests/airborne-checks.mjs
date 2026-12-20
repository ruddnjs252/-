// 이륙·착지 경계에서 실제 연습장 피해 처리와 공중 상태의 수명을 확인합니다.
import assert from 'node:assert/strict';

export async function checkPracticeAirborne({send,evaluate}) {
    const setup=()=>evaluate(`resetPracticePlayer();spawnPracticeMonster();practiceState.ai=true;
        player.x=1450;player.y=1190;player.moveDirX=1;player.moveDirY=0;
        window.__airHp=player.currentHp;
        window.__underPlayer=()=>{const m=getCombatEnemies()[0];m.x=player.x;m.y=player.y;m.attackWait=0;};
        __underPlayer();`);
    const frames=(count,delta)=>evaluate(`for(let i=0;i<${count};i++){__underPlayer();__practiceStep(1,${delta});}`);
    const launch=async()=>{
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space'});
        await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space'});
        assert.equal(await evaluate('isPlayerAirborne()'),true);
    };
    const airState=()=>evaluate('({air:getPlayerAirState(),hp:player.currentHp,landing:player.lastLanding})');
    await setup();await launch();
    await evaluate('updatePracticeRoom(0)');
    let state=await airState();assert.equal(state.hp,await evaluate('__airHp'));assert.equal(state.air.airTimeMs,0);
    for(const [phase,time] of [['rising',175],['apex',350],['falling',525]]) {
        await frames(7,25);state=await airState();
        assert.equal(state.air.phase,phase);assert.equal(state.air.airTimeMs,time);
        assert.equal(state.air.jumpsUsed,1);assert.equal(state.hp,await evaluate('__airHp'));
        assert.equal(state.landing,null);
    }
    await frames(6,25);await frames(1,24);state=await airState();
    assert.equal(state.air.airTimeMs,699);assert.equal(state.air.airborne,true);assert.ok(state.air.height>0);
    assert.equal(state.hp,await evaluate('__airHp'),'착지 직전까지 피해 없음');
    assert.equal(await evaluate('startPlayerJump()'),false,'에어워크는 아직 구현하지 않음');
    await frames(1,1);state=await airState();
    assert.equal(state.air.airborne,false);assert.equal(state.air.height,0);
    assert.equal(state.hp,await evaluate('__airHp-2'),'착지한 바로 그 프레임부터 다시 피격');
    assert.equal(state.landing.airTimeMs,700);assert.equal(state.landing.jumpsUsed,1);
    assert.ok(Math.abs(state.landing.x-1600)<0.00001);assert.equal(state.landing.y,1190);
    const consumed=await evaluate('consumePlayerLandingEvent()');assert.equal(consumed.sequence,state.landing.sequence);
    assert.equal(await evaluate('consumePlayerLandingEvent()'),null);

    await setup();await evaluate('keys.d=true');await frames(1,25);state=await airState();
    assert.equal(state.air.airborne,false);assert.equal(state.air.height,0);
    assert.ok(await evaluate('getPlayerPose().height>0'));assert.equal(state.hp,await evaluate('__airHp-2'),'걷기 바운스는 피격 가능');
    await setup();await evaluate('player.dashDirX=1;player.dashDirY=0;player.dashSpeed=15;player.dashTimer=6');
    await frames(1,25);assert.equal(await evaluate('isPlayerAirborne()'),false);
    assert.equal(await evaluate('player.currentHp'),await evaluate('__airHp-2'),'지상 대시는 피격 가능');

    await setup();await launch();await frames(7,25);
    await evaluate("gameState='inventory'");await frames(20,50);
    assert.equal((await airState()).air.airTimeMs,175,'가방 정지 시간을 체공에 더하지 않음');
    await evaluate("gameState='playing';isMenuOpen=true");await frames(20,50);
    assert.equal((await airState()).air.airTimeMs,175,'시스템 메뉴 정지 시간을 체공에 더하지 않음');
    assert.equal(await evaluate('player.currentHp'),await evaluate('__airHp'));
    await evaluate('isMenuOpen=false');await frames(10,50);await frames(1,25);
    assert.equal((await airState()).landing.airTimeMs,700);

    await setup();await evaluate('player.y=1428;player.moveDirX=0;player.moveDirY=-1');await launch();await frames(7,25);
    assert.equal(await evaluate('player.jump.blocked'),true);
    assert.equal(await evaluate('player.y'),1428);
    assert.equal(await evaluate('isPlayerAirborne()'),true,'벽에 전진이 막혀도 공중 유지');
    assert.equal(await evaluate('player.currentHp'),await evaluate('__airHp'));
    await frames(21,25);assert.equal((await airState()).landing.airTimeMs,700);
    assert.equal(await evaluate('player.currentHp'),await evaluate('__airHp-2'));

    await setup();await launch();await frames(7,25);
    const beforeDeath=await evaluate('player.landingSequence');
    await evaluate('player.currentHp=0');await frames(1,25);
    assert.equal(await evaluate('isPlayerAirborne()'),false);assert.equal(await evaluate('consumePlayerLandingEvent()'),null);
    assert.equal(await evaluate('player.landingSequence'),beforeDeath,'사망·회복은 정상 착지가 아님');
    await setup();await launch();await frames(7,25);
    const restored=await evaluate(`(()=>{
        const original=practiceState.snapshot.player;
        exitPracticeRoom();
        const result=player===original&&player.lastLanding===original.lastLanding;
        enterPracticeRoom();practiceState.view='weapons';renderPracticeMenu();
        return result;
    })()`);
    assert.equal(restored,true);assert.equal(await evaluate('isPlayerAirborne()'),false);
    assert.equal(await evaluate('consumePlayerLandingEvent()'),null,'퇴장·재입장은 착지 이벤트 없음');
    console.log('연습장 공중 피격 검사 통과: 이륙·상승·정점·하강·699/700ms 경계·걷기/대시 구분·정지 시간 제외·벽·중단·원본 복원');
}

export async function checkDungeonAirborneUnchanged({evaluate}) {
    const result=await evaluate(`(()=>{
        const enemies=getCombatEnemies().map(enemy=>({enemy,x:enemy.x,y:enemy.y,active:enemy.active}));
        const random=Math.random,hp=player.currentHp;
        try{
            enemies.forEach(({enemy})=>enemy.active=false);
            const enemy=getCombatEnemies()[0];enemy.active=true;enemy.x=player.x;enemy.y=player.y;
            keys={};attackTimer=0;player.jump={elapsed:350,airTimeMs:350,jumpsUsed:1,facing:'right',x:1,y:0,blocked:true};
            Math.random=()=>0;
            __practiceStep(1,0);
            return{hp:player.currentHp,expected:Math.max(0,hp-enemy.damage),airborne:isPlayerAirborne()};
        }finally{
            Math.random=random;player.currentHp=hp;resetPlayerJump();
            enemies.forEach(({enemy,x,y,active})=>Object.assign(enemy,{x,y,active}));
        }
    })()`);
    assert.equal(result.airborne,true);assert.equal(result.hp,result.expected,'본게임의 기존 공중 피해 규칙 유지');
    console.log('본게임 피해 규칙 미변경 검사 통과');
}
