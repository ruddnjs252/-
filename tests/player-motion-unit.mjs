// 브라우저와 독립적으로 실제 점프 함수를 실행하는 가벼운 계산 검사입니다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({
    Math, Object, Number, Image: class {},
    playerSprites: { down: {}, up: {}, side: {}, upRight: {}, downRight: {}, bounds: {} },
    player: { x: 500, y: 500, width: 44, height: 44, currentHp: 9, moveDirX: 0, moveDirY: 1, facing: 'down', walkTimer: 0, jump: null, dashTimer: 0 },
    keys: {}, gameState: 'playing', isMenuOpen: false, attackTimer: 0, isRightMouseDown: false, isBowCharging: false,
    WORLD_WIDTH: 3000, WORLD_HEIGHT: 3000,
    cancelBowCharging() {}, checkObstacleCollision() { return false; }
});
vm.runInContext(fs.readFileSync(new URL('../js/player-motion.js', import.meta.url), 'utf8'), context);
const run = code => vm.runInContext(code, context);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} ≠ ${b}`);
const reset = () => run(`player.x=500;player.y=500;player.currentHp=9;player.moveDirX=0;player.moveDirY=1;player.facing='down';player.dashTimer=0;attackTimer=0;keys={};gameState='playing';isMenuOpen=false;resetPlayerJump();checkObstacleCollision=()=>false;`);
const step = duration => run(`for(let ms=0;ms<${duration};ms+=25){const next=advancePlayerJump(25);player.x=next.x;player.y=next.y;}`);

const plain=value=>JSON.parse(JSON.stringify(value));
assert.deepEqual(plain(run('getPlayerFootHitbox()')),{x:497,y:511,w:6,h:6,cx:500,cy:514,radius:3},'발에 작은 이동 충돌점');
assert.deepEqual(plain(run('getPlayerTorsoPoint()')),{x:500,y:495,radius:2},'몸통에 별도의 소멸 판정점');
assert.deepEqual(plain(run('getPlayerDamageHitbox()')),{x:486,y:468,w:28,h:46},'캐릭터 크기에 맞춘 피해 범위');
assert.equal(run('playerDamageHitboxIntersectsCircle(500,470,2)'),true,'몸에 닿는 공격은 적중');
assert.equal(run('playerDamageHitboxIntersectsCircle(550,500,2)'),false,'몸에서 떨어진 공격은 빗나감');
assert.deepEqual(plain(run('getPlayerFootHitbox(500,500,2)')),{x:494,y:522,w:12,h:12,cx:500,cy:528,radius:6},'테스트 크기에 따라 발 판정도 변경');

const directions = [
    [{d:true},'right'], [{d:true,s:true},'downRight'], [{s:true},'down'], [{s:true,a:true},'downLeft'],
    [{a:true},'left'], [{a:true,w:true},'upLeft'], [{w:true},'up'], [{w:true,d:true},'upRight']
];
for (const [keys, facing] of directions) {
    reset(); context.keys = keys;
    near(run('Math.hypot(getPlayerMoveInput().x,getPlayerMoveInput().y)'), 1);
    assert.equal(run('startPlayerJump()'), true);
    assert.equal(context.player.facing, facing);
    const angle=run(`getPlayerFacingAngle(${JSON.stringify(facing)})`);
    assert.equal(run(`getPlayerFacing(Math.cos(${angle}),Math.sin(${angle}))`),facing,'8방향 무기 각도 변환');
    assert.equal(run('startPlayerJump()'), false);
    step(175);
    near(run('getPlayerPose().height'), 31.5);
    step(175);
    near(run('getPlayerPose().height'), 42);
    assert.equal(context.player.walkTimer, 0);
    if (facing === 'up' || facing === 'down') {
        assert.equal(run('getPlayerPose().facing'), facing === 'up' ? 'down' : 'up');
        near(run('getPlayerPose().scaleY'), -1);
    } else near(run('Math.abs(getPlayerPose().rotation)'), Math.PI);
    context.keys = {a:true}; run('updatePlayerFacing(0)');
    assert.equal(context.player.facing, facing);
    step(350);
    assert.equal(context.player.jump, null);
    near(Math.hypot(context.player.x - 500, context.player.y - 500), 150);
    near(run('getPlayerPose().height'), 0);
    near(run('getPlayerPose().rotation'), 0);
    near(run('getPlayerPose().scaleY'), 1);
}
reset();
context.keys = {w:true,s:true,a:true,d:true};
assert.equal(run('getPlayerMoveInput().moving'), false);
reset();
run('startPlayerJump();for(let i=0;i<28;i++){const next=advancePlayerJump(24.999999999999996);player.x=next.x;player.y=next.y;}');
assert.equal(context.player.jump, null, '소수점 누적 오차에서도 정확히 착지');
reset();
run('player.moveDirX=1;player.moveDirY=0;checkObstacleCollision=(x,y,w)=>x+w>550;startPlayerJump();');
step(700);
assert.ok(context.player.x <= 528 && context.player.x > 500);
assert.equal(context.player.jump, null);
reset();
run('player.x=2977;player.moveDirX=1;player.moveDirY=0;startPlayerJump();');
step(700);
assert.ok(context.player.x <= 2978);
for (const guard of ["gameState='lobby'",'attackTimer=1','isMenuOpen=true','player.currentHp=0']) {
    reset(); run(guard); assert.equal(run('startPlayerJump()'), false);
    assert.equal(run('isPlayerAirborne()'),false,'실패한 점프 입력은 공중이 아님');
}
reset();
run('player.walkTimer=Math.PI/2');
near(run('getPlayerPose().height'),5);
near(run('getPlayerAirState().height'),0);
assert.equal(run('isPlayerAirborne()'),false,'걷기 바운스는 지상');
reset();
const sequenceBefore=context.player.landingSequence||0;
assert.equal(run('startPlayerJump()'),true);
assert.equal(run('isPlayerAirborne()'),true,'성공한 이륙 순간부터 공중');
near(run('getPlayerAirState().airTimeMs'),0);
assert.equal(run('getPlayerAirState().jumpsUsed'),1);
step(175);assert.equal(run('getPlayerAirState().phase'),'rising');near(run('getPlayerAirState().airTimeMs'),175);
run('advancePlayerJump(0)');near(run('getPlayerAirState().airTimeMs'),175,'정지 시간 제외');
step(175);assert.equal(run('getPlayerAirState().phase'),'apex');near(run('getPlayerAirState().height'),42);
step(175);assert.equal(run('getPlayerAirState().phase'),'falling');
step(175);
assert.equal(run('isPlayerAirborne()'),false);
const landing=run('consumePlayerLandingEvent()');
assert.equal(landing.sequence,sequenceBefore+1);near(landing.airTimeMs,700);assert.equal(landing.jumpsUsed,1);
near(landing.x,500);near(landing.y,650);assert.equal(Object.isFrozen(landing),true);
assert.equal(run('consumePlayerLandingEvent()'),null,'착지 기록은 한 번만 소비');
run('advancePlayerJump(25)');assert.equal(context.player.landingSequence,sequenceBefore+1,'지상 갱신은 착지 재발행 안 함');
reset();run('startPlayerJump()');step(175);
const beforeCancel=context.player.landingSequence;
run('resetPlayerJump()');assert.equal(run('consumePlayerLandingEvent()'),null);assert.equal(context.player.landingSequence,beforeCancel);
// 인챈트를 구현하지 않고 단계 시간과 연속 체공 시간이 분리되어 있는지 모의 상태로 확인합니다.
reset();run('startPlayerJump()');step(175);
run('player.jump.elapsed=0;player.jump.jumpsUsed=2');step(175);
near(run('getPlayerAirState().airTimeMs'),350);assert.equal(run('getPlayerAirState().jumpsUsed'),2);
assert.equal(run('startPlayerJump()'),false,'실제 다단 점프 입력은 아직 없음');
step(525);
const continuous=run('consumePlayerLandingEvent()');near(continuous.airTimeMs,875);assert.equal(continuous.jumpsUsed,2);
console.log('점프 계산 검사 통과: 8방향·속도 정규화·700ms/150px/42px·회전·발 착지 자세·벽/경계·입력 차단');
console.log('공중 상태 검사 통과: 걷기와 구분·상승/정점/하강·체공 누적·단계 시간 분리·정상 착지 1회·중단 취소');
