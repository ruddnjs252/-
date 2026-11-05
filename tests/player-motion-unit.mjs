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

const directions = [
    [{d:true},'right'], [{d:true,s:true},'downRight'], [{s:true},'down'], [{s:true,a:true},'downLeft'],
    [{a:true},'left'], [{a:true,w:true},'upLeft'], [{w:true},'up'], [{w:true,d:true},'upRight']
];
for (const [keys, facing] of directions) {
    reset(); context.keys = keys;
    near(run('Math.hypot(getPlayerMoveInput().x,getPlayerMoveInput().y)'), 1);
    assert.equal(run('startPlayerJump()'), true);
    assert.equal(context.player.facing, facing);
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
for (const guard of ["gameState='lobby'",'player.dashTimer=1','attackTimer=1','isMenuOpen=true','player.currentHp=0']) {
    reset(); run(guard); assert.equal(run('startPlayerJump()'), false);
}
console.log('점프 계산 검사 통과: 8방향·속도 정규화·700ms/150px/42px·회전·발 착지 자세·벽/경계·입력 차단');
