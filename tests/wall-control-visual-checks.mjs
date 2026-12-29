import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// 실제 Canvas에서 각 극값의 소멸 원·점·보호 영역을 비교한다.
export async function checkWallControlVisual({evaluate,downloadDir,capture}) {
    const result=await evaluate(`(()=>{
        const cases=[],pictures=[],scenes=[['벽','wall',38/64],['기둥','pillar',38/64],['f50 벽','wall',.5],['f100 벽','wall',1]];
        const render=(type,fake,revealScale,dotScale,frames=8)=>{
            const c=document.createElement('canvas');c.width=320;c.height=260;const g=c.getContext('2d');
            const block={size:{width:5,height:1},tiles:[[type,type,type,type,type]],wallHitboxes:Array.from({length:5},(_,x)=>({x,y:0,left:0,top:.5,width:1,height:.5,fakeHeight:fake}))};
            const walls=UTUWall.buildBlock(block),torso={x:160,y:3,radius:2},options={revealScale,dotScale};
            UTUWall.reset();let frame;for(let i=1;i<=frames;i++)frame=UTUWall.prepareFrame(walls,160,8,1,i*100,-1,28,46,torso,options);
            const dots=[],original=CanvasRenderingContext2D.prototype.arc;
            try{CanvasRenderingContext2D.prototype.arc=function(x,y,r,...rest){if(typeof this.fillStyle==='string'&&this.fillStyle.includes('105, 115, 130'))dots.push({x,y,r});return original.call(this,x,y,r,...rest)};
                g.fillStyle='#008f39';g.fillRect(0,0,c.width,c.height);g.translate(0,185);UTUWall.drawBackground(g,walls,frame);g.fillStyle='#ee1010';g.fillRect(146,-24,28,46);UTUWall.drawForeground(g,frame);
            }finally{CanvasRenderingContext2D.prototype.arc=original;}
            const pixels=g.getImageData(0,0,c.width,c.height).data;
            return {c,frame,dots,pixels,partial:!!UTUWall.revealInfo(walls,160,-64*fake+1,82,-1,2),inside:!!UTUWall.revealInfo(walls,160,-64*fake+2,82,-1,2)};
        };
        for(const [label,type,fake] of scenes){
            const byRadius=new Map();
            for(const radius of [.5,1,2]){
                const byDot=new Map();
                for(const dot of [.5,1,2]){
                    const a=render(type,fake,radius,dot);byDot.set(dot,a);
                    const rings=new Set(a.dots.map(d=>Math.round((Math.hypot(d.x-a.frame.cut.x,d.y-a.frame.cut.y)/a.frame.cut.radius-.78)/.115)));
                    const repeat=radius===1&&dot===1?render(type,fake,radius,dot):null;
                    let transitionStable=true;if(repeat){const p=render(type,fake,1,1,5),q=render(type,fake,1,1,6),angles=scene=>new Set(scene.dots.map(d=>Math.atan2(d.y-scene.frame.cut.y,d.x-scene.frame.cut.x).toFixed(5))),first=angles(p),second=angles(q);transitionStable=[...first].filter(v=>second.has(v)).length>=2;}
                    cases.push({label,radius,dot,cutRadius:a.frame.cut?.radius,bottom:a.frame.cut?.y+a.frame.cut?.radius,line:a.frame.cut?.line,partial:a.partial,inside:a.inside,dots:a.dots.length,rings:rings.size,stable:!repeat||JSON.stringify(a.dots)===JSON.stringify(repeat.dots),transitionStable,meanDot:a.dots.reduce((n,d)=>n+d.r,0)/(a.dots.length||1),centres:a.dots.every(d=>{const angle=Math.atan2(d.y-a.frame.cut.y,d.x-a.frame.cut.x)*180/Math.PI;return !(angle< -24&&angle> -156)})});
                    if(${!!capture}&&((dot===1)||(radius===1&&(dot===.5||dot===2))))pictures.push({label,radius,dot,url:a.c.toDataURL()});
                }
                const small=byDot.get(.5),large=byDot.get(2);let bodyChanges=0,hitChanges=0,topChanges=0;
                const p=small.pixels,q=large.pixels,cut=small.frame.cut;
                for(let y=0;y<260;y++)for(let x=0;x<320;x++){
                    const i=(y*320+x)*4;if(p[i]===q[i]&&p[i+1]===q[i+1]&&p[i+2]===q[i+2]&&p[i+3]===q[i+3])continue;
                    const wy=y-185;if(x>=147&&x<173&&wy>=-23&&wy<21)bodyChanges++;
                    if(x>=1&&x<319&&wy>=33&&wy<63)hitChanges++;
                    const angle=Math.atan2(wy-cut.y,x-cut.x)*180/Math.PI;if(angle< -40&&angle> -140)topChanges++;
                }
                byRadius.set(radius,{bodyChanges,hitChanges,topChanges});
            }
            cases.push({label,checks:[...byRadius].map(([radius,v])=>({radius,...v}))});
        }
        const solid=UTUWall.buildBlock({size:{width:1,height:1},tiles:[['wall']],wallHitboxes:[{x:0,y:0,left:0,top:0,width:1,height:1,fakeHeight:0}]});
        const solidTrigger=!!UTUWall.revealInfo(solid,32,2,82,2,2);UTUWall.reset();return {cases,pictures,solidTrigger};
    })()`);
    assert.equal(result.solidTrigger,false,'h100 f0에는 벽 뒤 판정이 가능한 영역이 없음');
    for(const item of result.cases){
        if(item.checks){for(const c of item.checks){assert.equal(c.bodyChanges,0,`${item.label}: 점 굵기 변경이 몸을 덮지 않음`);assert.equal(c.hitChanges,0,`${item.label}: 점 굵기 변경이 히트박스를 덮지 않음`);assert.equal(c.topChanges,0,`${item.label}: 점은 위쪽에 그리지 않음`);}continue;}
        assert.equal(item.cutRadius,82*item.radius,`${item.label}: 소멸 범위`);
        assert.ok(item.bottom<=item.line+0.001,`${item.label}: 원이 충돌선 아래로 나가지 않음`);
        assert.equal(item.partial,false,`${item.label}: 몸통 점 일부 진입`);assert.equal(item.inside,true,`${item.label}: 몸통 점 전체 진입`);
        assert.ok(item.dots>0&&item.centres,`${item.label}: 아래·옆 가장자리에 점 표시`);
        if(item.radius===1&&item.dot===1){assert.ok(item.rings>=2,`${item.label}: 점 두 줄 이상`);assert.equal(item.stable,true,`${item.label}: 점의 위치가 프레임마다 안정적`);assert.equal(item.transitionStable,true,`${item.label}: 소멸이 커지는 동안에도 점들이 같은 방향을 유지`);}
    }
    for(const label of ['벽','기둥','f50 벽','f100 벽'])for(const radius of [.5,1,2]){
        const a=result.cases.find(c=>c.label===label&&c.radius===radius&&c.dot===.5),b=result.cases.find(c=>c.label===label&&c.radius===radius&&c.dot===2);
        assert.ok(Math.abs(b.meanDot/a.meanDot-4)<1e-7,`${label}: 점 굵기 최소·최대 적용`);
    }
    const union=await evaluate(`(()=>{
        const wall={type:'wall',visual:{x:0,y:0,w:320,h:200},hit:{x:0,y:180,w:320,h:20}},walls=[wall];
        const make=(x,rows=3)=>({foreground:walls,cut:{x,y:90,radius:82},reveal:1,dotScale:1,dotRows:rows,targetRadius:82,body:{x:-100,y:-100,w:1,h:1}});
        const render=(xs,rows,shown=xs.map(()=>true))=>{
            const c=document.createElement('canvas');c.width=320;c.height=200;const g=c.getContext('2d');g.fillStyle='#008f39';g.fillRect(0,0,320,200);
            const frame=UTUWall.combineFrames(walls,xs.map((x,i)=>({frame:make(x,rows),visible:shown[i]})));UTUWall.drawForeground(g,frame);return g.getImageData(0,0,320,200).data;
        };
        const one=render([120],3),onePlain=render([120],0),merged=render([120,200],3),plain=render([120,200],0),same=render([120,120],3),samePlain=render([120,120],0),hidden=render([120,200],3,[true,false]),few=render([120],1),many=render([120],6);
        let interior=0,outer=0,sameDots=0,oneDots=0,fewDots=0,manyDots=0,hiddenDiff=0;
        for(let y=1;y<179;y++)for(let x=1;x<319;x++){
            const p=(y*320+x)*4,diff=(a,b)=>a[p]!==b[p]||a[p+1]!==b[p+1]||a[p+2]!==b[p+2];
            const d1=Math.hypot(x-120,y-90),d2=Math.hypot(x-200,y-90);
            if(diff(merged,plain)){if(d1<79&&d2<79)interior++;else outer++;}
            if(diff(one,onePlain))oneDots++;if(diff(same,samePlain))sameDots++;
            if(diff(few,onePlain))fewDots++;if(diff(many,onePlain))manyDots++;if(diff(hidden,one))hiddenDiff++;
        }
        return {interior,outer,sameDots,oneDots,fewDots,manyDots,hiddenDiff};
    })()`);
    assert.equal(union.interior,0,`겹친 원 내부의 점 제거: ${JSON.stringify(union)}`);
    assert.ok(union.outer>0,'합쳐진 소멸의 바깥쪽 점 유지');
    assert.ok(union.sameDots>0&&Math.abs(union.sameDots-union.oneDots)<20,'완전히 겹친 소멸에도 점을 한 번 표시');
    assert.ok(union.manyDots>union.fewDots*2,'줄 수를 늘리면 실제 표시되는 점이 증가');
    assert.equal(union.hiddenDiff,0,'보이지 않는 적의 소멸은 표시된 범위와 합치지 않음');
    if(capture&&downloadDir){for(const pic of result.pictures){const name=`wall-${pic.label}-${pic.radius}-${pic.dot}.png`,file=path.join(downloadDir,name);fs.writeFileSync(file,Buffer.from(pic.url.split(',')[1],'base64'));}console.log(`소멸범위·점 굵기 장면: ${downloadDir}`);}
    console.log('벽·기둥·f50·f100: 범위·굵기 최소/기본/최대와 몸·히트박스·윗부분 보호 검사 통과');
}
