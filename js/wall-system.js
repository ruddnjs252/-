// 벽 설정은 모두 임시값입니다. 그림과 충돌 영역은 같은 벽에 속합니다.
const UTU_WALL_CONFIG = Object.freeze({
    tileSize: 64, defaultBox: Object.freeze({left: 0, top: 0.5, width: 1, height: 0.5}),
    cornerRadius: 8, fadeSeconds: 0.65, fadeSpeed: 1, minFadeSpeed: 0.2, maxFadeSpeed: 3,
    revealRadius: 82, dotSpacing: 10, dotSize: 2.5, wallHeight: 38, legacySegment: 30
});

const UTUWall = (() => {
    const config = UTU_WALL_CONFIG, epsilon = 0.001;
    const isWall = tile => tile === "wall" || tile === "pillar";
    const overlaps = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
    const pointIn = (box,x,y) => x >= box.x && x <= box.x+box.w && y >= box.y && y <= box.y+box.h;
    // hh가 충돌 영역과 그 hh에 연결된 벽 그림을 함께 소유합니다.
    function makeWall(id,type,tile,hit,visual,physics,edge=false){
        return {id,type,tile,hit,hh:{collision:physics,visual},destruction:{bombsRequired:1,bombsReceived:0,protected:edge},get physics(){return this.hh.collision;},get visual(){return this.hh.visual;}};
    }
    // 명시된 설정은 보존하고, 설정이 없는 외곽 벽만 전면 충돌과 가짜벽 없음으로 처리합니다.
    function blockWallSettings(block,x,y,properties) {
        const saved=properties ? properties.get(`${x},${y}`) : (block.wallHitboxes||[]).find(box=>box.x===x&&box.y===y);
        const edge=block.tiles[y]?.[x]==="wall" && block.size && (x===0||y===0||x===block.size.width-1||y===block.size.height-1);
        return {box:saved|| (edge?{left:0,top:0,width:1,height:1}:config.defaultBox),
            fakeHeight:saved?.fakeHeight ?? (edge?0:config.wallHeight/config.tileSize),physicsHeight:saved?.physicsHeight ?? 1};
    }
    function buildBlock(block,size=config.tileSize) {
        const properties=new Map((block.wallHitboxes||[]).map(box=>[`${box.x},${box.y}`,box]));
        const walls=[];
        block.tiles.forEach((row,y)=>row.forEach((type,x)=>{
            if(!isWall(type))return;
            const {box,fakeHeight,physicsHeight}=blockWallSettings(block,x,y,properties);
            const height=fakeHeight*size;
            const edge=!!block.size&&(x===0||y===0||x===block.size.width-1||y===block.size.height-1);
            walls.push(makeWall(`${x},${y}`,type,{x:x*size,y:y*size,w:size,h:size},
                {x:(x+box.left)*size,y:(y+box.top)*size,w:box.width*size,h:box.height*size},
                {x:x*size,y:y*size-height,w:size,h:size+height},{x:x*size,y:(y+1)*size-(size+height)*physicsHeight,w:size,h:(size+height)*physicsHeight},edge));
        }));
        return walls;
    }
    // 기존 던전 좌표는 충돌 영역으로 유지하고, 벽면만 위로 확장합니다.
    function buildDungeon(rectangles) {
        const walls=[];
        rectangles.forEach((rect,index)=>{
            if(rect.h>rect.w){
                for(let offset=0;offset<rect.h;offset+=config.legacySegment){
                    const h=Math.min(config.legacySegment,rect.h-offset),hit={x:rect.x,y:rect.y+offset,w:rect.w,h};
                    const tile={x:hit.x,y:hit.y-config.legacySegment,w:hit.w,h:hit.h+config.legacySegment};
                    walls.push(makeWall(`d${index}:${offset}`,"wall",tile,hit,{...tile},{...tile}));
                }
            }else{
                const hit={...rect},tile={x:hit.x,y:hit.y-config.legacySegment,w:hit.w,h:hit.h+config.legacySegment};walls.push(makeWall(`d${index}`,"wall",tile,hit,{...tile},{...tile}));
            }
        });
        return walls;
    }
    function exposed(walls,wall,right,bottom) {
        const b=wall.hit,x=right?b.x+b.w:b.x,y=bottom?b.y+b.h:b.y;
        const insideX=x+(right?-epsilon:epsilon),insideY=y+(bottom?-epsilon:epsilon);
        return !walls.some(other=>other!==wall&&(pointIn(other.hit,x+(right?epsilon:-epsilon),insideY)||pointIn(other.hit,insideX,y+(bottom?epsilon:-epsilon))));
    }
    // 충돌 검사와 같은 모서리 규칙으로 실제 이동 차단 영역을 표시합니다.
    let debugCorners=new WeakMap();
    // 폭탄만 이 함수를 호출합니다. 벽 하나의 그림과 두 충돌 영역을 함께 제거합니다.
    function applyBomb(walls,id){
        const index=walls.findIndex(w=>w.id===id);if(index<0)return {status:"missing"};
        const wall=walls[index],state=wall.destruction;
        if(!state||state.protected)return {status:"protected"};
        state.bombsReceived+=1;
        if(state.bombsReceived<state.bombsRequired)return {status:"damaged",remaining:state.bombsRequired-state.bombsReceived};
        walls.splice(index,1);debugCorners=new WeakMap();hhEffects.animations.clear();
        return {status:"destroyed",wall};
    }
    function drawHitboxes(ctx,walls,bounds,lineWidth=2) {
        ctx.save();ctx.lineWidth=lineWidth;ctx.strokeStyle="#ff6767";ctx.fillStyle="rgba(255,75,75,0.18)";
        for(const wall of walls){
            const h=wall.hit;if(bounds&&!overlaps(h,bounds))continue;
            let corners=debugCorners.get(wall);
            if(!corners){const r=Math.min(config.cornerRadius,h.w/2,h.h/2);corners=[exposed(walls,wall,false,false)?r:0,exposed(walls,wall,true,false)?r:0,exposed(walls,wall,true,true)?r:0,exposed(walls,wall,false,true)?r:0];debugCorners.set(wall,corners);}
            const [tl,tr,br,bl]=corners,x=h.x,y=h.y,right=x+h.w,bottom=y+h.h;
            ctx.beginPath();ctx.moveTo(x+tl,y);ctx.lineTo(right-tr,y);if(tr)ctx.arcTo(right,y,right,y+tr,tr);else ctx.lineTo(right,y);
            ctx.lineTo(right,bottom-br);if(br)ctx.arcTo(right,bottom,right-br,bottom,br);else ctx.lineTo(right,bottom);
            ctx.lineTo(x+bl,bottom);if(bl)ctx.arcTo(x,bottom,x,bottom-bl,bl);else ctx.lineTo(x,bottom);
            ctx.lineTo(x,y+tl);if(tl)ctx.arcTo(x,y,x+tl,y,tl);else ctx.lineTo(x,y);ctx.closePath();ctx.fill();ctx.stroke();
        }
        ctx.restore();
    }
    function drawPhysicsHitboxes(ctx,walls,bounds,lineWidth=2) {
        ctx.save();ctx.lineWidth=lineWidth;ctx.strokeStyle="#54dcff";ctx.setLineDash([5*lineWidth,3*lineWidth]);
        for(const wall of walls){const b=wall.physics;if(!b||(bounds&&!overlaps(b,bounds)))continue;ctx.strokeRect(b.x,b.y,b.w,b.h);}
        ctx.restore();
    }
    // 투사체의 한 프레임 경로에서 가장 먼저 만나는 2번 면을 찾습니다.
    function traceProjectile(walls,x0,y0,x1,y1,radius=0,field="physics") {
        const dx=x1-x0,dy=y1-y0;let first=null;
        for(const wall of walls){const b=wall[field];if(!b)continue;
            const left=b.x-radius,right=b.x+b.w+radius,top=b.y-radius,bottom=b.y+b.h+radius;
            let enter=0,exit=1,nx=0,ny=0,valid=true;
            for(const [start,delta,min,max,axis] of [[x0,dx,left,right,"x"],[y0,dy,top,bottom,"y"]]){
                if(Math.abs(delta)<1e-9){if(start<min||start>max){valid=false;break;}continue;}
                let a=(min-start)/delta,c=(max-start)/delta,sign=-Math.sign(delta);if(a>c)[a,c]=[c,a];
                if(a>enter){enter=a;nx=axis==="x"?sign:0;ny=axis==="y"?sign:0;}
                exit=Math.min(exit,c);if(enter>exit){valid=false;break;}
            }
            if(!valid||enter<0||enter>1||exit<0)continue;
            if(nx===0&&ny===0){if(Math.abs(dx)>=Math.abs(dy))nx=-Math.sign(dx)||1;else ny=-Math.sign(dy)||1;}
            if(!first||enter<first.t)first={t:enter,exitT:exit,x:x0+dx*enter,y:y0+dy*enter,nx,ny,wall};
        }
        return first;
    }
    // 이동 히트박스의 바깥쪽 둥근 모서리도 기존 이동 충돌과 같은 모양으로 계산합니다.
    function traceMovement(walls,x0,y0,x1,y1){
        const dx=x1-x0,dy=y1-y0,a=dx*dx+dy*dy;let first=null;
        for(const wall of walls){let hit=traceProjectile([wall],x0,y0,x1,y1,0,"hit");if(!hit)continue;
            const b=wall.hit,r=Math.min(config.cornerRadius,b.w/2,b.h/2);let rejected=false;
            for(const [right,bottom] of [[false,false],[true,false],[false,true],[true,true]]){
                const cx=right?b.x+b.w-r:b.x+r,cy=bottom?b.y+b.h-r:b.y+r;
                if((right?hit.x<cx:hit.x>cx)||(bottom?hit.y<cy:hit.y>cy)||!exposed(walls,wall,right,bottom))continue;
                if((hit.x-cx)**2+(hit.y-cy)**2<=r*r+0.000001)break;
                const ox=x0-cx,oy=y0-cy,q=ox*dx+oy*dy,disc=q*q-a*(ox*ox+oy*oy-r*r);
                if(!a||disc<0){rejected=true;break;}
                const t=(-q-Math.sqrt(disc))/a,px=x0+dx*t,py=y0+dy*t;
                if(t<0||t>1||(right?px<cx-0.000001:px>cx+0.000001)||(bottom?py<cy-0.000001:py>cy+0.000001)){rejected=true;break;}
                hit={...hit,t,x:px,y:py,nx:(px-cx)/r,ny:(py-cy)/r};break;
            }
            if(!rejected&&(!first||hit.t<first.t))first=hit;
        }
        return first;
    }
    // 같은 위치에서 둘 다 닿으면 1번을 먼저 만난 것으로 취급합니다.
    function firstProjectileHitbox(walls,x,y,endX,endY){
        const h=traceMovement(walls,x,y,endX,endY),hh=traceProjectile(walls,x,y,endX,endY);
        if(h&&(!hh||h.t<=hh.t+1e-9))return "h";
        return hh?"hh":null;
    }
    // 시작점이 이미 포함된 2번 영역은 빠져나오도록 두고, 그다음 영역의 바깥 면을 찾습니다.
    function nextPhysicsEntry(walls,x,y,endX,endY){
        const entries=[];for(const wall of walls){const hit=traceProjectile([wall],x,y,endX,endY);if(hit)entries.push(hit);}
        entries.sort((a,b)=>a.t-b.t);let group=null;
        for(const entry of entries){
            if(!group||entry.t>group.end+1e-9){if(group&&group.first.t>1e-9)return group.first;group={first:entry,end:entry.exitT};}
            else group.end=Math.max(group.end,entry.exitT);
        }
        return group&&group.first.t>1e-9?group.first:null;
    }
    // 2번을 먼저 만나면 통과하며, 1번을 먼저 만난 투척은 이후 2번에도 충돌합니다.
    function planProjectile(walls,x,y,ux,uy,range,targets=[],options={}) {
        if(!Number.isFinite(range)||range<=0)return null;
        const endX=x+ux*range,endY=y+uy*range;
        let wall=traceMovement(walls,x,y,endX,endY);
        if(options.hhEnabled){const hh=nextPhysicsEntry(walls,x,y,endX,endY);if(hh&&(!wall||hh.t<wall.t-1e-9))wall=hh;}
        let target=null;
        for(const item of targets){let distance;
            if(item.bounds){const contact=traceProjectile([{physics:item.bounds}],x,y,endX,endY);if(!contact)continue;distance=contact.t*range;}
            else {const dx=x-item.x,dy=y-item.y,dot=dx*ux+dy*uy,c=dx*dx+dy*dy-item.radius*item.radius,disc=dot*dot-c;
                if(disc<0)continue;distance=c<=0?0:-dot-Math.sqrt(disc);}
            if(distance<0||distance>range)continue;
            if(!target||distance<target.distance)target={kind:"target",target:item,distance,x:x+ux*distance,y:y+uy*distance};
        }
        if(target&&(!wall||target.distance<wall.t*range-0.000001))return target;
        if(!wall)return null;
        return {kind:"wall",distance:wall.t*range,x:wall.x,y:wall.y,nx:wall.nx,ny:wall.ny,wall:wall.wall};
    }
    function collides(walls,box) {
        for(const wall of walls){
            const b=wall.hit;if(!overlaps(box,b))continue;
            const r=Math.min(config.cornerRadius,b.w/2,b.h/2);
            const l=Math.max(box.x,b.x),t=Math.max(box.y,b.y),right=Math.min(box.x+box.w,b.x+b.w),bottom=Math.min(box.y+box.h,b.y+b.h);
            let rounded=false;
            for(const [isRight,isBottom] of [[false,false],[true,false],[false,true],[true,true]]){
                const cx=isRight?b.x+b.w-r:b.x+r,cy=isBottom?b.y+b.h-r:b.y+r;
                if((isRight?l>=cx:right<=cx)&&(isBottom?t>=cy:bottom<=cy)&&exposed(walls,wall,isRight,isBottom)){
                    const qx=Math.max(l,Math.min(cx,right)),qy=Math.max(t,Math.min(cy,bottom));
                    if((qx-cx)**2+(qy-cy)**2>=r*r){rounded=true;break;}
                }
            }
            if(!rounded)return true;
        }
        return false;
    }
    function move(walls,x,y,dx,dy,w,h,blocked) {
        const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3)),sx=dx/steps,sy=dy/steps;
        let px=x,py=y;
        const hit=(a,b)=>blocked(a-w/2,b-h/2,w,h);
        for(let i=0;i<steps;i++){
            if(!hit(px+sx,py+sy)){px+=sx;py+=sy;continue;}
            // 충돌한 둥근 모서리에서 이동 성분을 접선 방향으로 보냅니다.
            let slide=null;
            for(const wall of walls){
                const b=wall.hit,r=Math.min(config.cornerRadius,b.w/2,b.h/2);
                for(const [right,bottom] of [[false,false],[true,false],[false,true],[true,true]]){
                    if(!exposed(walls,wall,right,bottom))continue;
                    const cx=right?b.x+b.w-r:b.x+r,cy=bottom?b.y+b.h-r:b.y+r;
                    const qx=px+(right?-w/2:w/2),qy=py+(bottom?-h/2:h/2),nx=qx-cx,ny=qy-cy,len=Math.hypot(nx,ny);
                    if(!len||len>r+Math.hypot(sx,sy)+1||(right?nx<0:nx>0)||(bottom?ny<0:ny>0))continue;
                    const dot=(sx*nx+sy*ny)/len;if(dot>=0)continue;
                    const tx=sx-dot*nx/len,ty=sy-dot*ny/len;
                    if(!hit(px+tx,py+ty)){slide={x:tx,y:ty};break;}
                }
                if(slide)break;
            }
            if(slide){px+=slide.x;py+=slide.y;}
            else if(!hit(px+sx,py)){px+=sx;}
            else if(!hit(px,py+sy)){py+=sy;}
        }
        return {x:px,y:py};
    }
    // hh의 시각 효과는 인물별 진행 상태와 관찰자별 화면을 함께 관리합니다.
    const hhEffects={animations:new Map(),speed:config.fadeSpeed};
    let cutCanvas=null,maskCanvas=null;
    function reset(){hhEffects.animations.clear();hhEffects.speed=config.fadeSpeed;}
    function setSpeed(value){hhEffects.speed=Math.max(config.minFadeSpeed,Math.min(config.maxFadeSpeed,Number(value)||config.fadeSpeed));}
    function revealInfo(walls,x,y,radius,bodyY=y,pointRadius=0) {
        // 점의 면적 전체가 벽 뒤에 있어야 합니다. 이웃한 벽의 이음매는 하나의 영역으로 취급합니다.
        const behindAt=(px,py)=>walls.some(w=>pointIn(w.visual||w.tile,px,py)&&py<w.hit.y);
        const points=pointRadius>0?[[-pointRadius,-pointRadius],[pointRadius,-pointRadius],[-pointRadius,pointRadius],[pointRadius,pointRadius]]:[[0,0]];
        if(!points.every(([dx,dy])=>behindAt(x+dx,y+dy)))return null;
        const behind=walls.filter(w=>pointIn(w.visual||w.tile,x,y)&&y<w.hit.y).sort((a,b)=>a.hit.y-b.hit.y)[0];
        return behind ? {x,y:Math.min(bodyY,behind.hit.y-radius),radius,line:behind.hit.y} : null;
    }
    // 벽 뒤 판정은 충돌 중심, 원의 중심은 화면에 그린 몸 중심을 사용합니다.
    function prepareFrame(walls,x,y,scale,now,bodyY=y,bodyWidth=32,bodyHeight=46,torso={x,y,radius:0},options={}) {
        const bounded=value=>Number.isFinite(value)?Math.max(.5,Math.min(2,value)):1;
        const revealScale=bounded(options.revealScale),dotScale=bounded(options.dotScale),dotRows=Number.isInteger(options.dotRows)?Math.max(1,Math.min(6,options.dotRows)):3;
        const radius=config.revealRadius*scale*revealScale,anchor=options.revealAnchor||torso;
        let info=options.suppressReveal?null:revealInfo(walls,anchor.x,anchor.y,radius,bodyY,anchor.radius);
        // 벽 뒤에서 오를 때 판정 기준은 유지하되 소멸 위치는 움직이는 몸을 따라갑니다.
        if(info&&options.revealAnchor)info={...info,x:torso.x};
        const key=options.actorKey||"player",animation=hhEffects.animations.get(key)||{reveal:0,lastTime:0,lastInfo:null};hhEffects.animations.set(key,animation);
        const dt=animation.lastTime?Math.max(0,Math.min((now-animation.lastTime)/1000,0.1)):0;animation.lastTime=now;
        animation.reveal=options.suppressReveal?0:Math.max(0,Math.min(1,animation.reveal+(info?1:-1)*dt*hhEffects.speed/config.fadeSeconds));
        if(info)animation.lastInfo=info;
        if(animation.reveal<=0&&!info)animation.lastInfo=null;
        const reveal=animation.reveal,lastInfo=animation.lastInfo;
        // 떠난 직후에도 원이 줄어들도록 마지막 경계를 유지합니다.
        const current=info||(lastInfo?{...lastInfo,x,y:Math.min(bodyY,lastInfo.line-radius)}:null);
        const cut=current&&reveal>0?{...current,y:Math.min(bodyY,current.line-radius*reveal),radius:radius*reveal}:null;
        const range=Math.max(radius,bodyHeight*scale)+4;
        // 벽타기 중 지면 좌표가 h를 지나가도 기존 소멸이 끝날 때까지 벽을 전경에 둡니다.
        const foregroundY=options.revealAnchor?options.revealAnchor.y:y;
        const foreground=walls.filter(w=>foregroundY<=w.hit.y&&w.visual.x<x+range&&w.visual.x+w.visual.w>x-range&&w.visual.y<bodyY+range&&w.visual.y+w.visual.h>bodyY-range);
        return {foreground,foregroundSet:new Set(foreground),cut,reveal,dotScale,dotRows,targetRadius:radius,body:{x:x-bodyWidth*scale/2,y:bodyY-bodyHeight*scale/2,w:bodyWidth*scale,h:bodyHeight*scale}};
    }
    // 플레이어 뒤에 놓일 벽은 바닥 위에 먼저 그립니다. 전경 벽은 아직 그리지 않습니다.
    function drawBackground(ctx,walls,frame) {
        for(const wall of walls)if(!frame?.foregroundSet.has(wall))drawWall(ctx,wall);
    }
    // 소멸을 공유하지 않는 캐릭터는 다른 사람의 구멍을 통해서도 보이지 않게 합니다.
    function clipActorBehindWalls(context,walls,actorY,bounds){
        for(const wall of walls){const v=wall.visual;
            if(actorY>wall.hit.y||!overlaps(v,bounds))continue;
            context.beginPath();context.rect(-100000,-100000,200000,200000);context.rect(v.x,v.y,v.w,v.h);context.clip("evenodd");
        }
    }
    // 원의 아래·옆에 서로 다른 크기의 점을 일정한 위치로 배치합니다.
    function drawBubbles(layer,cut,reveal,dotScale,walls,bodies,left,top,width,height,targetRadius=cut.radius,dotRows=3){
        const r=cut.radius,gap=config.dotSpacing,start=-24*Math.PI/180,end=204*Math.PI/180;
        layer.save();layer.beginPath();layer.moveTo(cut.x,cut.y);layer.arc(cut.x,cut.y,r*1.12+config.dotSize*dotScale*2,start,end);layer.closePath();layer.clip();
        layer.beginPath();for(const wall of walls){const v=wall.visual;layer.rect(v.x,v.y,v.w,v.h);}layer.clip();
        for(const protectedArea of [...walls.map(w=>w.hit),...bodies]){layer.beginPath();layer.rect(left,top,width,height);layer.rect(protectedArea.x,protectedArea.y,protectedArea.w,protectedArea.h);layer.clip("evenodd");}
        for(let row=0;row<dotRows;row++){
            const factor=1.01-(dotRows-1-row)*.115,ring=r*factor,count=Math.max(6,Math.ceil((end-start)*targetRadius*factor/gap));
            for(let i=0;i<=count;i++){
                const seed=(Math.imul(i+1,2654435761)^Math.imul(row+1,2246822519))>>>0;
                const shift=((seed%101)/100-.5)*.38,angle=start+(end-start)*Math.max(0,Math.min(1,(i+shift)/count));
                const rr=ring+(((seed>>>8)%101)/100-.5)*Math.min(3,r*.035),px=cut.x+Math.cos(angle)*rr,py=cut.y+Math.sin(angle)*rr;
                if(!walls.some(w=>pointIn(w.visual,px,py))||walls.some(w=>pointIn(w.hit,px,py))||bodies.some(b=>pointIn(b,px,py)))continue;
                const variation=.78+((seed>>>16)%45)/100,dot=config.dotSize*dotScale*variation*(.55+.45*reveal);
                layer.fillStyle=`rgba(105,115,130,${Math.min(1,.42+row*.19)*reveal})`;layer.beginPath();layer.arc(px,py,dot,0,Math.PI*2);layer.fill();
            }
        }
        layer.restore();
    }
    // 관찰자가 볼 수 있는 구멍만 합치되 모든 캐릭터의 몸과 벽 충돌 영역은 보호합니다.
    function combineFrames(walls,entries){
        const foregroundSet=new Set(),cuts=[],bodies=[];
        for(const entry of entries){const frame=entry.frame;if(!frame)continue;
            for(const wall of frame.foreground)foregroundSet.add(wall);
            if(entry.bodyVisible!==false)bodies.push(frame.body);if(entry.visible&&frame.cut)cuts.push({cut:frame.cut,reveal:frame.reveal,dotScale:frame.dotScale,dotRows:frame.dotRows,targetRadius:frame.targetRadius});
        }
        return {foreground:[...foregroundSet],foregroundSet,cuts,bodies,allWalls:walls};
    }
    function drawForegroundMulti(ctx,frame){
        for(const wall of frame.foreground){
            const v=wall.visual,visible=frame.cuts.filter(({cut})=>{const p=cut.radius*1.15+config.dotSize*3;return overlaps(v,{x:cut.x-p,y:cut.y-p,w:p*2,h:p*2});});
            if(!visible.length){drawWall(ctx,wall);continue;}
            if(!cutCanvas){cutCanvas=document.createElement("canvas");maskCanvas=document.createElement("canvas");}
            const left=Math.floor(v.x)-2,top=Math.floor(v.y)-2,width=Math.ceil(v.x+v.w+2)-left,height=Math.ceil(v.y+v.h+2)-top;
            if(cutCanvas.width!==width||cutCanvas.height!==height){cutCanvas.width=maskCanvas.width=width;cutCanvas.height=maskCanvas.height=height;}
            const layer=cutCanvas.getContext("2d"),mask=maskCanvas.getContext("2d"),bounds={x:left,y:top,w:width,h:height};
            const nearby=frame.allWalls.filter(w=>overlaps(w.hit,bounds));
            layer.setTransform(1,0,0,1,0,0);layer.clearRect(0,0,width,height);layer.translate(-left,-top);drawWall(layer,wall);
            mask.setTransform(1,0,0,1,0,0);mask.clearRect(0,0,width,height);mask.translate(-left,-top);mask.globalCompositeOperation="source-over";
            for(const {cut} of visible){const r=cut.radius;if(r<.1)continue;const gradient=mask.createRadialGradient(cut.x,cut.y,r*.62,cut.x,cut.y,r);gradient.addColorStop(0,"rgba(0,0,0,1)");gradient.addColorStop(.8,"rgba(0,0,0,.98)");gradient.addColorStop(1,"rgba(0,0,0,0)");mask.fillStyle=gradient;mask.beginPath();mask.arc(cut.x,cut.y,r,0,Math.PI*2);mask.fill();}
            mask.globalCompositeOperation="destination-out";mask.fillStyle="#000";for(const other of nearby){const h=other.hit;mask.fillRect(h.x,h.y,h.w,h.h);}mask.globalCompositeOperation="source-over";
            layer.setTransform(1,0,0,1,0,0);layer.globalCompositeOperation="destination-out";layer.drawImage(maskCanvas,0,0);layer.globalCompositeOperation="source-over";layer.translate(-left,-top);
            layer.save();for(const other of nearby){const h=other.hit;layer.beginPath();layer.rect(left,top,width,height);layer.rect(h.x,h.y,h.w,h.h);layer.clip("evenodd");}
            for(let i=0;i<visible.length;i++){
                const value=visible[i],cut=value.cut;
                // 동일한 원은 한 번만 그리고, 다른 표시 가능한 원 내부는 점을 지웁니다.
                if(visible.some((other,j)=>j<i&&other.cut.x===cut.x&&other.cut.y===cut.y&&other.cut.radius===cut.radius))continue;
                layer.save();
                for(let j=0;j<visible.length;j++){
                    const other=visible[j].cut;
                    if(j===i||(other.x===cut.x&&other.y===cut.y&&other.radius===cut.radius))continue;
                    layer.beginPath();layer.rect(left,top,width,height);layer.moveTo(other.x+other.radius,other.y);layer.arc(other.x,other.y,other.radius,0,Math.PI*2);layer.clip("evenodd");
                }
                drawBubbles(layer,cut,value.reveal,value.dotScale??1,[wall],frame.bodies,left,top,width,height,value.targetRadius,value.dotRows??3);
                layer.restore();
            }
            layer.restore();layer.setTransform(1,0,0,1,0,0);ctx.drawImage(cutCanvas,left,top);
        }
    }
    // 전경만 임시 캔버스에 그려 지우므로 벽 뒤 바닥과 플레이어가 모두 보입니다.
    function drawForeground(ctx,frame) {
        if(!frame)return;
        if(frame.cuts)return drawForegroundMulti(ctx,frame);
        const {foreground,cut,body}=frame;
        if(!cut||cut.radius<0.1){for(const wall of foreground)drawWall(ctx,wall);return;}
        const r=cut.radius,dotScale=frame.dotScale??1,pad=Math.ceil(r*.03+config.dotSize*dotScale*1.3+3),left=Math.floor(cut.x-r-pad),top=Math.floor(cut.y-r-pad),width=Math.ceil(cut.x+r+pad)-left,height=Math.ceil(cut.y+r+pad)-top;
        for(const wall of foreground){
            const v=wall.visual;ctx.save();ctx.beginPath();ctx.rect(v.x,v.y,v.w,v.h);ctx.rect(left,top,width,height);ctx.clip("evenodd");drawWall(ctx,wall);ctx.restore();
        }
        if(!cutCanvas){cutCanvas=document.createElement("canvas");maskCanvas=document.createElement("canvas");}
        if(cutCanvas.width!==width||cutCanvas.height!==height){cutCanvas.width=maskCanvas.width=width;cutCanvas.height=maskCanvas.height=height;}
        const layer=cutCanvas.getContext("2d"),mask=maskCanvas.getContext("2d");
        layer.setTransform(1,0,0,1,0,0);layer.clearRect(0,0,width,height);layer.translate(-left,-top);
        for(const wall of foreground)drawWall(layer,wall);
        mask.setTransform(1,0,0,1,0,0);mask.clearRect(0,0,width,height);mask.translate(-left,-top);
        const gradient=mask.createRadialGradient(cut.x,cut.y,r*0.62,cut.x,cut.y,r);
        gradient.addColorStop(0,"rgba(0,0,0,1)");gradient.addColorStop(0.8,"rgba(0,0,0,0.98)");gradient.addColorStop(1,"rgba(0,0,0,0)");
        mask.fillStyle=gradient;mask.beginPath();mask.arc(cut.x,cut.y,r,0,Math.PI*2);mask.fill();
        // 이웃 타일을 포함한 모든 히트박스는 지우지 않습니다.
        mask.globalCompositeOperation="destination-out";mask.fillStyle="#000";
        for(const wall of foreground){const h=wall.hit;mask.fillRect(h.x,h.y,h.w,h.h);}
        mask.globalCompositeOperation="source-over";
        layer.setTransform(1,0,0,1,0,0);layer.globalCompositeOperation="destination-out";layer.drawImage(maskCanvas,0,0);layer.globalCompositeOperation="source-over";
        layer.translate(-left,-top);
        drawBubbles(layer,cut,frame.reveal,dotScale,foreground,[body],left,top,width,height,frame.targetRadius,frame.dotRows??3);
        layer.setTransform(1,0,0,1,0,0);ctx.drawImage(cutCanvas,left,top);
    }
    function drawWall(ctx,wall){const v=wall.visual;
        // 텍스처가 추가되면 hh의 그림 그리기만 교체하며 동일한 소멸 화면을 사용합니다.
        if(typeof wall.hh?.drawVisual==="function"){wall.hh.drawVisual(ctx,v);return;}
        ctx.fillStyle=wall.type==="pillar"?"#363949":"#272a36";ctx.fillRect(v.x,v.y,v.w,v.h);ctx.strokeStyle="#495066";ctx.lineWidth=2;ctx.strokeRect(v.x+1,v.y+1,v.w-2,v.h-2);
    }
    // 관찰자별 hh 화면을 한 번 만들고 벽 표시와 그 뒤의 물체 가림에 함께 사용합니다.
    let hhCanvases=null;
    function prepareHHView(ctx,walls,frame){
        if(!hhCanvases)hhCanvases={background:document.createElement("canvas"),foreground:document.createElement("canvas"),all:document.createElement("canvas"),content:document.createElement("canvas")};
        const width=ctx.canvas.width,height=ctx.canvas.height,transform=ctx.getTransform();
        for(const canvas of Object.values(hhCanvases))if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
        const clear=canvas=>{const c=canvas.getContext("2d");c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation="source-over";c.clearRect(0,0,width,height);return c;};
        const bg=clear(hhCanvases.background);bg.setTransform(transform);drawBackground(bg,walls,frame);
        const fg=clear(hhCanvases.foreground);fg.setTransform(transform);drawForeground(fg,frame);
        const all=clear(hhCanvases.all);all.drawImage(hhCanvases.background,0,0);all.drawImage(hhCanvases.foreground,0,0);
        return {background:hhCanvases.background,foreground:hhCanvases.foreground,all:hhCanvases.all,content:hhCanvases.content,effects:frame};
    }
    function drawHHLayer(ctx,layer){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(layer,0,0);ctx.restore();}
    function drawBehindHH(ctx,view,paint,mask="all"){
        const canvas=view.content,c=canvas.getContext("2d");c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation="source-over";c.clearRect(0,0,canvas.width,canvas.height);
        c.setTransform(ctx.getTransform());c.save();paint(c);c.restore();
        c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation="destination-out";c.drawImage(view[mask],0,0);c.globalCompositeOperation="source-over";
        drawHHLayer(ctx,canvas);
    }
    return Object.freeze({config,isWall,blockWallSettings,buildBlock,buildDungeon,applyBomb,collides,move,traceProjectile,firstProjectileHitbox,planProjectile,revealInfo,prepareFrame,combineFrames,clipActorBehindWalls,drawBackground,drawWall,drawForeground,prepareHHView,drawHHLayer,drawBehindHH,drawHitboxes,drawPhysicsHitboxes,reset,setSpeed});
})();
