import assert from 'node:assert/strict';

// 외부 이미지 없이 실제 Canvas 픽셀로 벽 비움·복구와 인접 히트박스를 검사한다.
export async function checkWallVisual({evaluate}) {
    const baselineHash=await evaluate(`(()=>{const render=options=>{let hash=2166136261;for(const [type,fake] of [['wall',38/64],['pillar',38/64],['wall',.5]]){
        const c=document.createElement('canvas');c.width=240;c.height=190;const g=c.getContext('2d'),block={size:{width:1,height:1},tiles:[[type]],wallHitboxes:[{x:0,y:0,left:0,top:.5,width:1,height:.5,fakeHeight:fake}]},walls=UTUWall.buildBlock(block);
        UTUWall.reset();let frame;for(let i=1;i<=8;i++)frame=UTUWall.prepareFrame(walls,32,8,1,i*100,-1,28,46,{x:32,y:3,radius:2},options);
        g.fillStyle='#00aa00';g.fillRect(0,0,c.width,c.height);g.translate(80,90);UTUWall.drawBackground(g,walls,frame);g.fillStyle='#ff0000';g.fillRect(18,-24,28,46);UTUWall.drawForeground(g,frame);
        for(const value of g.getImageData(0,0,c.width,c.height).data)hash=Math.imul(hash^value,16777619)>>>0;
    }UTUWall.reset();return hash};return {default:render(undefined),explicit:render({revealScale:1,dotScale:1})}})()`);
    assert.equal(baselineHash.default,baselineHash.explicit,'기본 설정과 1.0배 설정 화면의 픽셀 일치');
    console.log('소멸 기본 화면 픽셀 해시:',baselineHash.default);
    const result=await evaluate(`(()=>{
        const c=document.createElement('canvas');c.width=320;c.height=220;const g=c.getContext('2d');
        const block={size:{width:2,height:1},tiles:[['wall','wall']],wallHitboxes:[{x:0,y:0,left:0,top:.5,width:1,height:.5,fakeHeight:38/64},{x:1,y:0,left:0,top:.25,width:1,height:.75,fakeHeight:38/64}]};
        const walls=UTUWall.buildBlock(block),sample=(x,y)=>Array.from(g.getImageData(x+80,y+90,1,1).data);
        const paint=frame=>{g.setTransform(1,0,0,1,0,0);g.fillStyle='#00aa00';g.fillRect(0,0,c.width,c.height);g.translate(80,90);UTUWall.drawBackground(g,walls,frame);g.fillStyle='#ff0000';g.fillRect(38,-14,20,35);UTUWall.drawForeground(g,frame);return {floor:sample(72,0),otherHitbox:sample(78,20),ownHitbox:sample(48,40),body:sample(48,8),outside:sample(20,-1)};};
        UTUWall.reset();let frame=UTUWall.prepareFrame(walls,48,8,1,100,-1,46,46);const before=paint(frame);
        for(let i=2;i<=8;i++)frame=UTUWall.prepareFrame(walls,48,8,1,i*100,-1,46,46);const open=paint(frame);
        frame=UTUWall.prepareFrame(walls,48,-39,1,900,-48,46,46);const closing=paint(frame),closingAmount=frame.reveal;
        for(let i=10;i<=17;i++)frame=UTUWall.prepareFrame(walls,48,-39,1,i*100,-48,46,46);const closed=paint(frame);
        UTUWall.reset();const upper=walls[0],upperFrame=(torso,time)=>UTUWall.prepareFrame([upper],32,-31,1,time,-40,28,46,{x:32,y:torso,radius:2});
        const upperPaint=frame=>{g.setTransform(1,0,0,1,0,0);g.fillStyle='#00aa00';g.fillRect(0,0,c.width,c.height);g.translate(80,90);UTUWall.drawBackground(g,[upper],frame);UTUWall.drawForeground(g,frame);return {edge:sample(32,-37),hit:sample(32,40)}};
        const upperBefore=upperPaint(upperFrame(-39,100)),upperAfter=upperPaint(upperFrame(-36,200));
        UTUWall.reset();return {before,open,closing,closed,closingAmount,upperBefore,upperAfter};
    })()`);
    assert.ok(result.open.floor[1]>result.before.floor[1]+50,'소멸한 부분에서 바닥이 실제로 드러남');
    assert.deepEqual(result.open.otherHitbox,result.before.otherHitbox,'높이가 다른 이웃 벽의 히트박스는 지우지 않음');
    assert.deepEqual(result.open.ownHitbox,result.before.ownHitbox,'현재 벽의 히트박스는 지우지 않음');
    assert.ok(result.open.body[0]>180&&result.open.body[1]<60,'플레이어 몸은 가리지 않음');
    assert.ok(result.closingAmount>0&&result.closingAmount<1,'벽을 벗어난 뒤에도 서서히 복구');
    assert.ok(result.closing.floor[1]>result.closed.floor[1]+10,'복구 중 원이 남아 있음');
    assert.deepEqual(result.closed.floor,result.before.floor,'복구가 끝나면 벽이 돌아옴');
    assert.ok(result.upperAfter.edge[1]>result.upperBefore.edge[1]+20,'발이 닿기 전 벽 그림 위쪽에서 실제로 소멸 시작');
    assert.deepEqual(result.upperAfter.hit,result.upperBefore.hit,'일찍 시작해도 히트박스 그림은 보존');
    console.log('벽 소멸 픽셀 검사 통과: 바닥·몸 노출, 서로 다른 히트박스 보호, 부드러운 복구');
}
