// 벽 설정은 모두 임시값입니다. 그림과 충돌 영역은 같은 벽에 속합니다.
const UTU_WALL_CONFIG = Object.freeze({
    tileSize: 64, defaultBox: Object.freeze({left: 0, top: 0.5, width: 1, height: 0.5}),
    cornerRadius: 8, fadeSeconds: 0.65, fadeSpeed: 1, minFadeSpeed: 0.2, maxFadeSpeed: 3,
    revealRadius: 24, dotSpacing: 6, dotSize: 1.4, dotBand: 7, legacySegment: 30
});

const UTUWall = (() => {
    const config = UTU_WALL_CONFIG, epsilon = 0.001;
    const isWall = tile => tile === "wall" || tile === "pillar";
    const overlaps = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
    const pointIn = (box,x,y) => x >= box.x && x <= box.x+box.w && y >= box.y && y <= box.y+box.h;
    function buildBlock(block,size=config.tileSize) {
        const properties=new Map((block.wallHitboxes||[]).map(box=>[`${box.x},${box.y}`,box]));
        const walls=[];
        block.tiles.forEach((row,y)=>row.forEach((type,x)=>{
            if(!isWall(type))return;
            const box=properties.get(`${x},${y}`)||config.defaultBox;
            walls.push({id:`${x},${y}`,type,visual:{x:x*size,y:y*size,w:size,h:size},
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
                    walls.push({id:`d${index}:${offset}`,type:"wall",hit,visual:{x:hit.x,y:hit.y-config.legacySegment,w:hit.w,h:hit.h+config.legacySegment}});
                }
            }else{
                const hit={...rect};walls.push({id:`d${index}`,type:"wall",hit,visual:{x:hit.x,y:hit.y-config.legacySegment,w:hit.w,h:hit.h+config.legacySegment}});
            }
        });
        return walls;
    }
    function exposed(walls,wall,right,bottom) {
        const b=wall.hit,x=right?b.x+b.w:b.x,y=bottom?b.y+b.h:b.y;
        const insideX=x+(right?-epsilon:epsilon),insideY=y+(bottom?-epsilon:epsilon);
        return !walls.some(other=>other!==wall&&(pointIn(other.hit,x+(right?epsilon:-epsilon),insideY)||pointIn(other.hit,insideX,y+(bottom?epsilon:-epsilon))));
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
    let reveal=0,lastTime=0,speed=config.fadeSpeed;
    function reset(){reveal=0;lastTime=0;speed=config.fadeSpeed;}
    function setSpeed(value){speed=Math.max(config.minFadeSpeed,Math.min(config.maxFadeSpeed,Number(value)||config.fadeSpeed));}
    function revealInfo(walls,x,y,radius) {
        const behind=walls.find(w=>pointIn(w.visual,x,y)&&y<w.hit.y);
        return behind ? {x,y:Math.min(y,behind.hit.y-radius),radius,line:behind.hit.y} : null;
    }
    // 플레이어를 그린 뒤 벽 전경만 다시 그려 소멸 부분이 몸을 가리지 않게 합니다.
    function drawForeground(ctx,walls,x,y,scale,now) {
        const radius=config.revealRadius*scale,info=revealInfo(walls,x,y,radius);
        const dt=lastTime?Math.max(0,Math.min((now-lastTime)/1000,0.1)):0;lastTime=now;
        reveal=Math.max(0,Math.min(1,reveal+(info?1:-1)*dt*speed/config.fadeSeconds));
        const near=walls.filter(w=>y<=w.hit.y&&w.visual.x<x+radius*2&&w.visual.x+w.visual.w>x-radius*2&&w.visual.y<y+radius*2&&w.visual.y+w.visual.h>y-radius*2);
        for(const wall of near){
            const v=wall.visual;
            ctx.save();ctx.beginPath();ctx.rect(v.x,v.y,v.w,v.h);ctx.clip();
            if(info&&reveal>0&&Math.abs(wall.hit.y-info.line)<epsilon){
                ctx.save();ctx.beginPath();ctx.rect(v.x,v.y,v.w,v.h);ctx.moveTo(info.x+info.radius,info.y);ctx.arc(info.x,info.y,info.radius,0,Math.PI*2,true);ctx.clip("evenodd");drawWall(ctx,wall);ctx.restore();
                ctx.save();ctx.beginPath();ctx.arc(info.x,info.y,info.radius,0,Math.PI*2);ctx.clip();ctx.globalAlpha=1-reveal;drawWall(ctx,wall);ctx.restore();
                ctx.save();ctx.beginPath();ctx.arc(info.x,info.y,info.radius,0,Math.PI*2);ctx.clip();ctx.globalAlpha=reveal*0.65;ctx.fillStyle="#abb3bb";
                const gap=config.dotSpacing,band=config.dotBand;
                for(let py=Math.floor((info.y-info.radius)/gap)*gap;py<=info.y+info.radius;py+=gap)for(let px=Math.floor((info.x-info.radius)/gap)*gap;px<=info.x+info.radius;px+=gap){
                    const dx=px-info.x,dy=py-info.y,d=Math.hypot(dx,dy);
                    if(d>info.radius-band&&d<info.radius&&(dy>0||Math.abs(dx)>info.radius*0.65)&&py<info.line)ctx.fillRect(px,py,config.dotSize,config.dotSize);
                }
                ctx.restore();
            }else drawWall(ctx,wall);
            ctx.restore();
        }
    }
    function drawWall(ctx,wall){const v=wall.visual;ctx.fillStyle=wall.type==="pillar"?"#363949":"#272a36";ctx.fillRect(v.x,v.y,v.w,v.h);ctx.strokeStyle="#495066";ctx.lineWidth=2;ctx.strokeRect(v.x+1,v.y+1,v.w-2,v.h-2);}
    return Object.freeze({config,isWall,buildBlock,buildDungeon,collides,move,revealInfo,drawWall,drawForeground,reset,setSpeed});
})();
