import assert from 'node:assert/strict';

// 벽과 투사체가 같은 hh 표시를 사용하는지 실제 Canvas 픽셀로 확인한다.
export async function checkHHView({evaluate}) {
    const result=await evaluate(`(()=>{
        const c=document.createElement('canvas');c.width=240;c.height=190;const g=c.getContext('2d');
        const block={size:{width:1,height:1},tiles:[['wall']],wallHitboxes:[{x:0,y:0,left:0,top:.5,width:1,height:.5,fakeHeight:.5,physicsHeight:.5}]};
        const original=JSON.stringify(block),walls=UTUWall.buildBlock(block),paintAt=(x,y)=>(z=>{z.fillStyle='#ff00ff';z.fillRect(x-2,y-2,4,4)});
        const sample=(frame,x,y,mode='all')=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.translate(80,90);const view=UTUWall.prepareHHView(g,walls,frame);UTUWall.drawBehindHH(g,view,paintAt(x,y),mode);return [...g.getImageData(x+80,y+90,1,1).data]};
        const actual=(frame,x,y)=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.translate(80,90);const view=UTUWall.prepareHHView(g,walls,frame);UTUWall.drawHHLayer(g,view.background);UTUWall.drawBehindHH(g,view,paintAt(x,y),'background');UTUWall.drawHHLayer(g,view.foreground);return [...g.getImageData(x+80,y+90,1,1).data]};
        const options={revealScale:.5,dotScale:1},torso={x:32,y:0,radius:2};UTUWall.reset();let frame=UTUWall.prepareFrame(walls,32,8,1,100,-1,28,46,torso,options),closed=sample(frame,32,0);const closedFrame=frame;
        for(let i=2;i<=8;i++)frame=UTUWall.prepareFrame(walls,32,8,1,i*100,-1,28,46,torso,options);
        const wallPixels=cached=>{g.setTransform(1,0,0,1,0,0);g.fillStyle='#00aa00';g.fillRect(0,0,c.width,c.height);g.translate(80,90);const view=cached?UTUWall.prepareHHView(g,walls,frame):null;if(view)UTUWall.drawHHLayer(g,view.background);else UTUWall.drawBackground(g,walls,frame);g.fillStyle='#ff0000';g.fillRect(18,-24,28,46);if(view)UTUWall.drawHHLayer(g,view.foreground);else UTUWall.drawForeground(g,frame);return g.getImageData(0,0,c.width,c.height).data};
        const direct=wallPixels(false),cached=wallPixels(true);let maxChange=0;for(let i=0;i<direct.length;i++)maxChange=Math.max(maxChange,Math.abs(direct[i]-cached[i]));
        const open=sample(frame,32,0),outside=sample(frame,2,25),hit=sample(frame,32,40),scene=actual(frame,32,0),hidden=sample(UTUWall.combineFrames(walls,[{frame,visible:false}]),32,0),shown=sample(UTUWall.combineFrames(walls,[{frame,visible:true}]),32,0);
        const scaled=f=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.setTransform(1.35,0,0,1.35,80,90);const v=UTUWall.prepareHHView(g,walls,f);UTUWall.drawBehindHH(g,v,paintAt(32,0));return g.getImageData(Math.round(80+32*1.35),90,1,1).data[3]};
        const probe=f=>{const saved=mapTestState.probes;try{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.translate(80,90);const v=UTUWall.prepareHHView(g,walls,f);mapTestState.probes=[{x:32,y:0,vx:1,vy:0,mode:'stick'}];drawMapTestProbes(g,v);return g.getImageData(112,90,1,1).data[3]}finally{mapTestState.probes=saved}};
        const scaledClosed=scaled(closedFrame),scaledOpen=scaled(frame),probeClosed=probe(closedFrame),probeOpen=probe(frame);
        walls[0].hh.drawVisual=(z,v)=>{z.fillStyle='#80552e';z.fillRect(v.x,v.y,v.w,v.h);z.fillStyle='#fff0c0';z.fillRect(v.x,v.y+16,v.w,3)};
        const picture=(f,x,y)=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.translate(80,90);const v=UTUWall.prepareHHView(g,walls,f);UTUWall.drawHHLayer(g,v.background);UTUWall.drawHHLayer(g,v.foreground);return [...g.getImageData(x+80,y+90,1,1).data]};
        const patternedClosed=picture(closedFrame,32,-16),patternedOpen=picture(frame,32,-16),patternedH=picture(frame,32,40);
        const result={closed,open,outside,hit,scene,hidden,shown,scaledClosed,scaledOpen,probeClosed,probeOpen,patternedClosed,patternedOpen,patternedH,maxChange,visual: walls[0].hh.visual,physics:walls[0].hh.collision,unchanged:JSON.stringify(block)===original};UTUWall.reset();return result;
    })()`);
    assert.equal(result.closed[3],0,'닫힌 hh 벽 뒤 투사체는 안 보임');
    assert.ok(result.open[3]>220&&result.scene[0]>220&&result.scene[2]>220,'열린 hh 화면에서 투사체가 보임');
    assert.equal(result.outside[3],0,'소멸 원 밖은 계속 가려짐');assert.equal(result.hit[3],0,'h 영역은 계속 가려짐');
    assert.equal(result.hidden[3],0,'볼 수 없는 인물의 소멸은 화살을 드러내지 않음');assert.ok(result.shown[3]>220,'볼 수 있는 소멸에서는 화살이 보임');
    assert.equal(result.scaledClosed,0);assert.ok(result.scaledOpen>220,'확대된 게임 화면에서도 같은 소멸 구멍에 화살 표시');
    assert.equal(result.probeClosed,0);assert.ok(result.probeOpen>220,'실제 시험 투척은 구멍에서만 보임');
    assert.ok(result.patternedClosed[0]>200&&result.patternedClosed[3]>240,'연결한 무늬가 표시됨');assert.ok(result.patternedOpen[3]<30,'소멸한 곳은 무늬도 함께 사라짐');assert.ok(result.patternedH[3]>240,'무늬 벽의 h 부분은 유지');
    assert.ok(result.maxChange<=2,`공통 hh 화면은 기존 벽 소멸과 같은 모습: 최대 ${result.maxChange}`);
    assert.ok(result.visual.y<result.physics.y,'hh가 그림보다 작아도 그림 전체를 소멸 대상으로 연결');assert.equal(result.unchanged,true,'블록 원본은 바꾸지 않음');
    console.log('hh 단일 화면 합성: 가짜벽·화살·h 보호·관찰자별 소멸 검사 통과');
}
