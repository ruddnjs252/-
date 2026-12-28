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
    // 명시된 설정은 보존하고, 설정이 없는 외곽 벽만 전면 충돌과 가짜벽 없음으로 처리합니다.
    function blockWallSettings(block,x,y,properties) {
        const saved=properties ? properties.get(`${x},${y}`) : (block.wallHitboxes||[]).find(box=>box.x===x&&box.y===y);
        const edge=block.tiles[y]?.[x]==="wall" && block.size && (x===0||y===0||x===block.size.width-1||y===block.size.height-1);
        return {box:saved|| (edge?{left:0,top:0,width:1,height:1}:config.defaultBox),
            fakeHeight:saved?.fakeHeight ?? (edge?0:config.wallHeight/config.tileSize)};
    }
    function buildBlock(block,size=config.tileSize) {
        const properties=new Map((block.wallHitboxes||[]).map(box=>[`${box.x},${box.y}`,box]));
        const walls=[];
        block.tiles.forEach((row,y)=>row.forEach((type,x)=>{
            if(!isWall(type))return;
            const {box,fakeHeight}=blockWallSettings(block,x,y,properties);
            const height=fakeHeight*size;
            walls.push({id:`${x},${y}`,type,tile:{x:x*size,y:y*size,w:size,h:size},visual:{x:x*size,y:y*size-height,w:size,h:size+height},
                hit:{x:(x+box.left)*size,y:(y+box.top)*size,w:box.width*size,h:box.height*size}});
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
                    walls.push({id:`d${index}:${offset}`,type:"wall",hit,tile,visual:{...tile}});
                }
            }else{
                const hit={...rect},tile={x:hit.x,y:hit.y-config.legacySegment,w:hit.w,h:hit.h+config.legacySegment};walls.push({id:`d${index}`,type:"wall",hit,tile,visual:{...tile}});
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
    const debugCorners=new WeakMap();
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
    let reveal=0,lastTime=0,speed=config.fadeSpeed,lastInfo=null;
    let cutCanvas=null,maskCanvas=null;
    function reset(){reveal=0;lastTime=0;speed=config.fadeSpeed;lastInfo=null;}
    function setSpeed(value){speed=Math.max(config.minFadeSpeed,Math.min(config.maxFadeSpeed,Number(value)||config.fadeSpeed));}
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
        const revealScale=bounded(options.revealScale),dotScale=bounded(options.dotScale);
        const radius=config.revealRadius*scale*revealScale,info=revealInfo(walls,torso.x,torso.y,radius,bodyY,torso.radius);
        const dt=lastTime?Math.max(0,Math.min((now-lastTime)/1000,0.1)):0;lastTime=now;
        reveal=Math.max(0,Math.min(1,reveal+(info?1:-1)*dt*speed/config.fadeSeconds));
        if(info)lastInfo=info;
        if(reveal<=0&&!info)lastInfo=null;
        // 떠난 직후에도 원이 줄어들도록 마지막 경계를 유지합니다.
        const current=info||(lastInfo?{...lastInfo,x,y:Math.min(bodyY,lastInfo.line-radius)}:null);
        const cut=current&&reveal>0?{...current,y:Math.min(bodyY,current.line-radius*reveal),radius:radius*reveal}:null;
        const range=Math.max(radius,bodyHeight*scale)+4;
        const foreground=walls.filter(w=>y<=w.hit.y&&w.visual.x<x+range&&w.visual.x+w.visual.w>x-range&&w.visual.y<bodyY+range&&w.visual.y+w.visual.h>bodyY-range);
        return {foreground,foregroundSet:new Set(foreground),cut,reveal,dotScale,body:{x:x-bodyWidth*scale/2,y:bodyY-bodyHeight*scale/2,w:bodyWidth*scale,h:bodyHeight*scale}};
    }
    // 플레이어 뒤에 놓일 벽은 바닥 위에 먼저 그립니다. 전경 벽은 아직 그리지 않습니다.
    function drawBackground(ctx,walls,frame) {
        for(const wall of walls)if(!frame?.foregroundSet.has(wall))drawWall(ctx,wall);
    }
    // 전경만 임시 캔버스에 그려 지우므로 벽 뒤 바닥과 플레이어가 모두 보입니다.
    function drawForeground(ctx,frame) {
        if(!frame)return;
        const {foreground,cut,body}=frame;
        if(!cut||cut.radius<0.1){for(const wall of foreground)drawWall(ctx,wall);return;}
        const r=cut.radius,dotScale=frame.dotScale??1,pad=dotScale>1?Math.ceil(r*.03+config.dotSize*dotScale*1.15+2):2,left=Math.floor(cut.x-r-pad),top=Math.floor(cut.y-r-pad),width=Math.ceil(cut.x+r+pad)-left,height=Math.ceil(cut.y+r+pad)-top;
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
        const gap=config.dotSpacing,inner=r*0.76,outer=r*1.03;
        layer.save();
        if(dotScale>1){
            // 굵어진 점의 가장자리도 위쪽으로 넘어가지 않도록 기존 점 배치 각도로 자릅니다.
            layer.beginPath();layer.moveTo(cut.x,cut.y);layer.arc(cut.x,cut.y,outer+config.dotSize*dotScale*1.15+2,-24*Math.PI/180,204*Math.PI/180);layer.closePath();layer.clip();
        }
        for(const protectedArea of [...foreground.map(w=>w.hit),body]){
            layer.beginPath();layer.rect(left,top,width,height);layer.rect(protectedArea.x,protectedArea.y,protectedArea.w,protectedArea.h);layer.clip("evenodd");
        }
        for(let py=Math.floor((cut.y-outer)/gap)*gap;py<=cut.y+outer;py+=gap)for(let px=Math.floor((cut.x-outer)/gap)*gap;px<=cut.x+outer;px+=gap){
            const dx=px-cut.x,dy=py-cut.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx)*180/Math.PI;
            if(d<inner||d>outer||(angle< -24&&angle> -156)||pointIn(body,px,py))continue;
            if(!foreground.some(w=>pointIn(w.visual,px,py))||foreground.some(w=>pointIn(w.hit,px,py)))continue;
            const weight=(d-inner)/(outer-inner),dot=config.dotSize*dotScale*(0.3+0.85*weight)*(0.55+0.45*frame.reveal);
            layer.fillStyle=`rgba(105,115,130,${(0.3+0.64*weight)*frame.reveal})`;layer.beginPath();layer.arc(px,py,dot,0,Math.PI*2);layer.fill();
        }
        layer.restore();
        layer.setTransform(1,0,0,1,0,0);ctx.drawImage(cutCanvas,left,top);
    }
    function drawWall(ctx,wall){const v=wall.visual;ctx.fillStyle=wall.type==="pillar"?"#363949":"#272a36";ctx.fillRect(v.x,v.y,v.w,v.h);ctx.strokeStyle="#495066";ctx.lineWidth=2;ctx.strokeRect(v.x+1,v.y+1,v.w-2,v.h-2);}
    return Object.freeze({config,isWall,blockWallSettings,buildBlock,buildDungeon,collides,move,revealInfo,prepareFrame,drawBackground,drawWall,drawForeground,drawHitboxes,reset,setSpeed});
})();
