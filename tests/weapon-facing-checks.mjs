// 실제 무기 그리기에 전달되는 각도와 몸/무기 공통 변환을 확인합니다.
import assert from 'node:assert/strict';

export async function checkWeaponFacing({send,evaluate,practice=true}) {
    const records=await evaluate(`(()=>{
        window.__readWeaponRotation=()=>{
            const layer=withPlayerBodyTransform,rotate=ctx.rotate;
            const angles=[],matrices=[];let capturing=false;
            withPlayerBodyTransform=(context,x,y,pose,draw)=>layer(context,x,y,pose,()=>{
                const matrix=context.getTransform();matrices.push([matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f]);
                const previous=capturing;capturing=draw.name==='renderEquippedWeapon';
                try{draw();}finally{capturing=previous;}
            });
            ctx.rotate=function(angle){if(capturing)angles.push(angle);return rotate.call(this,angle);};
            try{__practiceStep(1,0);return{angle:angles[0],matrices,facing:player.facing};}
            finally{withPlayerBodyTransform=layer;ctx.rotate=rotate;}
        };
        const saved={weapon:player.equipment.mainWeapon,facing:player.facing,walk:player.walkTimer,
            lastAttackAngle:player.lastAttackAngle,moveDirX:player.moveDirX,moveDirY:player.moveDirY};
        const enemies=getCombatEnemies().map(enemy=>({enemy,active:enemy.active}));
        const result=[];
        const aim=angle=>{mouseX=(player.x-camera.x+Math.cos(angle)*120)*cameraZoom;mouseY=(player.y-camera.y+Math.sin(angle)*120)*cameraZoom;};
        try{
            enemies.forEach(({enemy})=>enemy.active=false);
            keys={};attackTimer=0;isRightMouseDown=false;player.aimingSkill=null;cancelBowCharging();resetPlayerJump();
            __practiceStep(1,0);
            if(${practice}){
                for(const weapon of ['sword_basic','axe_battle','wand_basic','bow_basic']){
                    choosePracticeWeapon(weapon);
                    for(const facing of PLAYER_DIRECTIONS)for(let point=0;point<4;point++){
                        player.facing=facing;aim(Math.PI/8+point*Math.PI/2);
                        result.push({...__readWeaponRotation(),expected:getPlayerFacingAngle(facing),kind:'대기',weapon});
                    }
                }
                for(const weapon of ['sword_basic','bow_basic']){
                    choosePracticeWeapon(weapon);
                    for(const facing of PLAYER_DIRECTIONS)for(const elapsed of [175,350,525]){
                        const expected=getPlayerFacingAngle(facing);
                        player.jump={elapsed,facing,x:Math.cos(expected),y:Math.sin(expected),blocked:false};
                        aim(expected+Math.PI/2);
                        result.push({...__readWeaponRotation(),expected,kind:'점프',weapon});
                        resetPlayerJump();
                    }
                }
                choosePracticeWeapon('sword_basic');
                player.lastAttackAngle=Math.PI/7;attackTimer=16;aim(Math.PI/7);
                result.push({...__readWeaponRotation(),expected:Math.PI/7,kind:'공격',weapon:'sword_basic'});
            }else{
                for(let point=0;point<4;point++){
                    const expected=Math.PI/8+point*Math.PI/2;aim(expected);
                    result.push({...__readWeaponRotation(),expected,kind:'본게임',weapon:player.equipment.mainWeapon.baseId});
                }
            }
            return result;
        }finally{
            resetPlayerJump();attackTimer=0;isRightMouseDown=false;player.aimingSkill=null;cancelBowCharging();
            player.equipment.mainWeapon=saved.weapon;player.facing=saved.facing;player.walkTimer=saved.walk;
            player.moveDirX=saved.moveDirX;player.moveDirY=saved.moveDirY;player.lastAttackAngle=saved.lastAttackAngle;
            enemies.forEach(({enemy,active})=>enemy.active=active);
            updatePlayerTotalStats();renderEquipSlotsUI();updateArrowCountUI();
            if(isPracticeRoom())renderPracticeMenu();
        }
    })()`);
    assert.equal(records.length,practice?177:4);
    for(const record of records){
        assert.ok(Number.isFinite(record.angle),'무기 그리기 각도 누락');
        assert.ok(Math.abs(Math.sin(record.angle-record.expected))<1e-8&&Math.cos(record.angle-record.expected)>0.999999,
            `${record.kind} ${record.weapon} ${record.facing}: 무기 방향이 기준과 다릅니다.`);
        assert.equal(record.matrices.length,2);
        assert.deepEqual(record.matrices[0],record.matrices[1],'몸과 무기의 점프 변환 유지');
    }
    if(practice){
        await evaluate(`keys={};attackTimer=0;player.aimingSkill=null;isRightMouseDown=false;cancelBowCharging();player.facing='right';`);
        for(const [x,y] of [[80,150],[1150,150],[1150,650],[80,650]]){
            await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
            const record=await evaluate('__readWeaponRotation()');
            assert.equal(record.facing,'right');assert.equal(record.angle,0,'실제 마우스 이동으로 대기 중 무기가 회전하지 않음');
        }
    }
    console.log(practice?'무기 고정 검사 통과: 4무기×8방향×4마우스 위치·점프·공격·실제 마우스 이동':'본게임 무기 마우스 추적 유지 검사 통과');
}
