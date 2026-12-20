// 실제 게임의 어둠 처리 직전·직후 픽셀을 비교해 조명 겹침 오류를 확인합니다.
import assert from 'node:assert/strict';

export async function checkDungeonVisibility({ send, evaluate, capture }) {
    await send('Emulation.setDeviceMetricsOverride', { width: 2000, height: 1800, deviceScaleFactor: 1, mobile: false });
    const snapshots = await evaluate(`(() => {
        resizeCanvas();
        const originalDraw=ctx.drawImage;
        const originalTime=playerMotionTime;
        const originalWalls=MAP_DATA.dungeon.walls;
        MAP_DATA.dungeon.walls=[];
        const enemies=MAP_DATA.dungeon.goblins.map(gob=>({gob,active:gob.active}));
        enemies.forEach(({gob})=>gob.active=false);
        const results=[];
        let angle=0;
        const points=[
            ['겹친 조명',20,0,true], ['겹친 조명 왼쪽',25,-Math.PI/12,true],
            ['겹친 조명 오른쪽',25,Math.PI/12,true], ['발밑만',25,Math.PI,true],
            ['부채꼴만',110,0,true], ['60도 안쪽',110,Math.PI/6-0.08,true],
            ['60도 바깥',110,Math.PI/6+0.08,false], ['조명 바깥',100,Math.PI,false],
            ['거리 안쪽',590,0,true], ['거리 바깥',610,0,false]
        ];
        const sample=()=> {
            return points.map(([label,radius,offset,bright])=>{
                const x=player.x+Math.cos(angle+offset)*radius;
                const y=player.y+Math.sin(angle+offset)*radius;
                const screenX=Math.round((x-camera.x)*cameraZoom);
                const screenY=Math.round((y-camera.y)*cameraZoom);
                if(screenX<0||screenY<0||screenX>=canvas.width||screenY>=canvas.height) throw new Error('시야 표본이 캔버스 밖입니다: '+JSON.stringify({screenX,screenY,width:canvas.width,height:canvas.height}));
                return {label,bright,rgba:Array.from(ctx.getImageData(screenX,screenY,1,1).data)};
            });
        };
        try {
            player.x=1500;player.y=1500;player.currentHp=player.maxHp;
            attackTimer=0;keys={};playerMotionTime=0;gameLoop(0);
            ctx.drawImage=function(image,...args) {
                if(image!==visionMaskCanvas) return originalDraw.call(this,image,...args);
                const before=sample();
                const result=originalDraw.call(this,image,...args);
                results.push({angle,elapsed:player.jump?.elapsed??0,before,after:sample()});
                return result;
            };
            for(let direction=0;direction<8;direction++) {
                angle=direction*Math.PI/4;
                player.moveDirX=Math.cos(angle);player.moveDirY=Math.sin(angle);
                // 마우스가 반대 방향을 가리켜도 시야는 이동 방향을 유지한다.
                mouseX=canvas.width/2-Math.cos(angle)*120*cameraZoom;
                mouseY=canvas.height/2-Math.sin(angle)*120*cameraZoom;
                for(const elapsed of [0,175,350,525]) {
                    player.jump=elapsed?{elapsed,facing:'right',x:1,y:0,blocked:false}:null;
                    gameLoop(0);
                }
            }
            return results;
        } finally {
            ctx.drawImage=originalDraw;playerMotionTime=originalTime;MAP_DATA.dungeon.walls=originalWalls;resetPlayerJump();
            enemies.forEach(({gob,active})=>gob.active=active);
        }
    })()`);
    assert.equal(snapshots.length, 32, '8개 조준 방향 × 지상/공중 4자세');
    for (const snapshot of snapshots) {
        for (let i = 0; i < snapshot.before.length; i++) {
            const before = snapshot.before[i];
            const after = snapshot.after[i];
            const label = `${before.label}, 방향 ${snapshot.angle}, 점프 ${snapshot.elapsed}ms`;
            if (before.bright) {
                assert.deepEqual(after.rgba, before.rgba, `밝은 영역을 어둠이 덮었습니다: ${label}`);
            } else {
                const sourceAlpha = 0.75;
                const destinationAlpha = before.rgba[3] / 255;
                const alpha = sourceAlpha + destinationAlpha * (1 - sourceAlpha);
                const source = [6,6,12];
                const expected = source.map((value, channel) => (value * sourceAlpha + before.rgba[channel] * destinationAlpha * (1 - sourceAlpha)) / alpha);
                expected.push(alpha * 255);
                for (let channel = 0; channel < 4; channel++) {
                    assert.ok(Math.abs(after.rgba[channel] - expected[channel]) <= 3, `기존 어둠 농도가 달라졌습니다: ${label}, ${JSON.stringify({before:before.rgba,after:after.rgba,expected})}`);
                }
            }
        }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (capture) {
        // 화면 크기 변경과 로비 퇴장 전환이 끝난 실제 화면 프레임에 캡처합니다.
        await evaluate(`new Promise(resolve=>setTimeout(resolve,550))`);
        await evaluate(`new Promise(resolve=>__motionOriginalRAF(()=>__motionOriginalRAF(()=>{
            resizeCanvas();playerMotionTime=0;mouseX=500;mouseY=100;gameLoop(0);resolve();
        })))`);
        await capture('dungeon-visibility-fixed');
    }
    console.log('시야 픽셀 검사 통과: 8방향×4자세, 조명 겹침·발밑·60도·600px·외부 어둠 유지');
    return { directions: 8, poses: 4, samples: 320 };
}
