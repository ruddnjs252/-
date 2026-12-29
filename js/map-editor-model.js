// UTU 맵제작툴 1차 임시 형식. 게임의 MAP_DATA와는 별도로 관리합니다.
(function (global) {
    "use strict";
    const FORMAT_VERSION = "0.5";
    // 크기 범위는 편집기 성능을 위한 임시 제한입니다.
    const CONFIG = Object.freeze({ defaultWidth: 18, defaultHeight: 18, minSize: 1, maxSize: 64, historyLimit: 100 });
    const TILE_TYPES = Object.freeze(["floor", "wall", "entrance", "pillar"]);
    const OBJECT_TYPES = Object.freeze(["stairs", "chest", "mobSpawn", "revivalSpawn", "npcSpawn"]);
    // TODO: 기획 확정 필요 — 아래 제안값은 입력 가능한 예시이며, 다른 값도 사용할 수 있습니다.
    const OPTIONS = Object.freeze({ stairDirections: ["up", "down", "left", "right"], chestGrades: [], mobs: ["goblin"] });
    const copy = value => structuredClone(value);
    const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

    const validName = name => typeof name === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(name);
    function createBlock(world = 1, blockId = "001b", width = CONFIG.defaultWidth, height = CONFIG.defaultHeight) {
        if (!positiveInteger(world) || !validName(blockId)) throw new Error("월드는 1 이상, 블록 이름은 영문·숫자·-·_로 입력하세요.");
        checkSize(width, height);
        const block = { version: FORMAT_VERSION, world, blockId, memo: "", size: { width, height },
            tiles: Array.from({ length: height }, () => Array(width).fill("floor")), objects: [] };
        for (let x = 0; x < width; x++) { block.tiles[0][x] = "wall"; block.tiles[height - 1][x] = "wall"; }
        for (let y = 0; y < height; y++) { block.tiles[y][0] = "wall"; block.tiles[y][width - 1] = "wall"; }
        for (const x of [Math.floor((width - 1) / 2), Math.floor(width / 2)]) { block.tiles[0][x] = "entrance"; block.tiles[height - 1][x] = "entrance"; }
        for (const y of [Math.floor((height - 1) / 2), Math.floor(height / 2)]) { block.tiles[y][0] = "entrance"; block.tiles[y][width - 1] = "entrance"; }
        return block;
    }

    function checkSize(width, height) {
        if (!Number.isInteger(width) || !Number.isInteger(height) || width < CONFIG.minSize || height < CONFIG.minSize ||
            width > CONFIG.maxSize || height > CONFIG.maxSize) throw new Error(`가로·세로 크기는 ${CONFIG.minSize}~${CONFIG.maxSize} 사이 정수여야 합니다.`);
    }

    function validate(block) {
        const errors = [], warnings = [];
        if (!block || typeof block !== "object" || Array.isArray(block)) return { errors: ["JSON은 블록 객체여야 합니다."], warnings };
        if (![FORMAT_VERSION,"0.4","0.3","0.2","0.1"].includes(block.version)) errors.push("지원하지 않는 JSON 버전입니다.");
        if (!positiveInteger(block.world)) errors.push("월드 번호는 1 이상의 정수여야 합니다.");
        if (block.version === "0.1" ? (!positiveInteger(block.blockId) || block.blockId > 999) : !validName(block.blockId)) errors.push("블록 이름이 올바르지 않습니다.");
        if (typeof block.memo !== "string") errors.push("의도 메모는 문자열이어야 합니다.");
        const width = block.size?.width, height = block.size?.height;
        let validSize = true;
        try { checkSize(width, height); } catch (error) { validSize = false; errors.push(error.message); }
        if (!Array.isArray(block.tiles) || !validSize || block.tiles.length !== height ||
            block.tiles.some(row => !Array.isArray(row) || row.length !== width || row.some(tile => !TILE_TYPES.includes(tile)))) {
            errors.push("타일 배열의 크기 또는 타일 종류가 올바르지 않습니다.");
        }
        if (!Array.isArray(block.objects)) errors.push("배치물 목록이 올바르지 않습니다.");
        else block.objects.forEach((object, index) => {
            const label = `${index + 1}번째 배치물`;
            if (!object || typeof object !== "object" || Array.isArray(object) || !OBJECT_TYPES.includes(object.type)) {
                errors.push(`${label}의 종류가 올바르지 않습니다.`); return;
            }
            if (!Number.isInteger(object.x) || !Number.isInteger(object.y) || !validSize || object.x < 0 || object.y < 0 || object.x >= width || object.y >= height) {
                errors.push(`${label}의 좌표가 블록 범위를 벗어났습니다.`);
            }
            if (object.type === "npcSpawn" && object.npc !== "" && object.npc !== "undecided") errors.push(`${label}의 NPC 종류는 미정이어야 합니다.`);
            for (const [type, field, labelName] of [["stairs", "direction", "계단 방향"], ["chest", "grade", "상자 등급"], ["mobSpawn", "mob", "몹 종류"]]) {
                if (object.type !== type) continue;
                if (typeof object[field] !== "string") errors.push(`${label}의 ${labelName}이 올바르지 않습니다.`);
                else if (!object[field].trim() || object[field] === "undecided") warnings.push(`${label}의 ${labelName}은 미정입니다.`);
            }
        });
        if (block.wallHitboxes !== undefined) {
            const seen=new Set();
            if(!Array.isArray(block.wallHitboxes)) errors.push("벽 히트박스 목록이 올바르지 않습니다.");
            else for(const box of block.wallHitboxes){
                const key=`${box?.x},${box?.y}`;
                if(!box || !Number.isInteger(box.x) || !Number.isInteger(box.y) || !["wall","pillar"].includes(block.tiles?.[box.y]?.[box.x]) || seen.has(key) ||
                    ![box.left,box.top,box.width,box.height].every(Number.isFinite) || box.left<0 || box.top<0 || box.width<=0 || box.height<=0 || box.left+box.width>1.000001 || box.top+box.height>1.000001 ||
                    (box.fakeHeight!==undefined && (!Number.isFinite(box.fakeHeight)||box.fakeHeight<0||box.fakeHeight>1)) ||
                    (box.physicsHeight!==undefined && (!Number.isFinite(box.physicsHeight)||box.physicsHeight<=0||box.physicsHeight>1)))
                    errors.push("벽 히트박스의 좌표 또는 크기가 올바르지 않습니다.");
                seen.add(key);
            }
        }
        // TODO: 기획 확정 필요 — 출입구 연결·배치 규칙은 여기에서 검증하지 않습니다.
        return { errors, warnings };
    }

    function parse(text) {
        let block;
        try { block = JSON.parse(text); } catch { throw new Error("JSON 파일을 읽을 수 없습니다. 형식을 확인해 주세요."); }
        const result = validate(block);
        if (result.errors.length) throw new Error(result.errors.join("\n"));
        if (block.version === "0.1") { block.version = "0.2"; block.blockId = `${String(block.blockId).padStart(3, "0")}b`; }
        return block;
    }

    function resize(block, width, height) {
        checkSize(width, height);
        const next = copy(block);
        const clipped = next.objects.some(object => object.x >= width || object.y >= height) ||
            next.tiles.some((row, y) => row.some((tile, x) => (x >= width || y >= height) && tile !== "floor"));
        next.tiles = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => block.tiles[y]?.[x] || "floor"));
        next.objects = next.objects.filter(object => object.x < width && object.y < height);
        if(next.wallHitboxes)next.wallHitboxes=next.wallHitboxes.filter(box=>box.x<width && box.y<height);
        next.size = { width, height };
        return { block: next, clipped };
    }

    // 출입구 규칙은 정하지 않고, 사용자가 지정한 타일 좌표만 기록합니다.
    function entrancePositions(block) {
        const positions = [];
        block.tiles.forEach((row, y) => row.forEach((tile, x) => {
            if (tile === "entrance") positions.push({ x, y });
        }));
        return positions;
    }

    function patternCoverage(pattern, width, height) {
        checkSize(width, height);
        if (!pattern || !Array.isArray(pattern.entrances) || !pattern.size) throw new Error("출입구 패턴 형식이 올바르지 않습니다.");
        checkSize(pattern.size.width, pattern.size.height);
        const inside = [], outside = [], seen = new Set();
        for (const position of pattern.entrances) {
            const x = position?.x, y = position?.y, key = `${x},${y}`;
            if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 ||
                x >= pattern.size.width || y >= pattern.size.height || seen.has(key)) throw new Error("출입구 패턴 좌표가 올바르지 않습니다.");
            seen.add(key);
            (x < width && y < height ? inside : outside).push({ x, y });
        }
        return { inside, outside };
    }

    function applyEntrancePattern(block, pattern) {
        const result = patternCoverage(pattern, block.size.width, block.size.height);
        const next = copy(block);
        for (const { x, y } of result.inside) next.tiles[y][x] = "entrance";
        if(next.wallHitboxes){const changed=new Set(result.inside.map(({x,y})=>`${x},${y}`));next.wallHitboxes=next.wallHitboxes.filter(box=>!changed.has(`${box.x},${box.y}`));}
        return { block: next, ...result };
    }

    function makeObject(type, x, y, options = {}) {
        if (!OBJECT_TYPES.includes(type)) throw new Error("알 수 없는 배치물입니다.");
        const object = { type, x, y };
        if (type === "stairs") object.direction = options.direction || "undecided";
        if (type === "chest") object.grade = options.grade || "undecided";
        if (type === "mobSpawn") object.mob = options.mob || "goblin";
        if (type === "npcSpawn") object.npc = "undecided";
        return object;
    }

    function filename(block) { return `${block.world}w-${block.blockId}.json`; }
    function line(x0, y0, x1, y1) {
        const cells=[], dx=Math.abs(x1-x0), dy=Math.abs(y1-y0), sx=x0<x1?1:-1, sy=y0<y1?1:-1;
        let err=dx-dy;
        while (true) { cells.push({x:x0,y:y0}); if(x0===x1 && y0===y1) break; const e=err*2; if(e>-dy){err-=dy;x0+=sx;} if(e<dx){err+=dx;y0+=sy;} }
        return cells;
    }
    function transform(block, kind) {
        const out=copy(block), w=block.size.width, h=block.size.height;
        const point=(x,y)=>kind === "rotate" ? {x:h-1-y,y:x} : {x:w-1-x,y};
        if(kind!=="rotate" && kind!=="flip") throw new Error("알 수 없는 변환입니다.");
        out.size=kind==="rotate" ? {width:h,height:w} : {width:w,height:h};
        out.tiles=Array.from({length:out.size.height},()=>Array(out.size.width).fill("floor"));
        block.tiles.forEach((row,y)=>row.forEach((tile,x)=>{const p=point(x,y);out.tiles[p.y][p.x]=tile;}));
        const directions=kind==="rotate" ? {up:"right",right:"down",down:"left",left:"up"} : {left:"right",right:"left",up:"up",down:"down"};
        out.objects=block.objects.map(object=>{const value={...copy(object),...point(object.x,object.y)};if(value.type==="stairs" && Object.hasOwn(directions,value.direction)) value.direction=directions[value.direction];return value;});
        if(block.wallHitboxes)out.wallHitboxes=block.wallHitboxes.map(box=>({...copy(box),...point(box.x,box.y),...(kind==="rotate"?{left:1-box.top-box.height,top:box.left,width:box.height,height:box.width}:{left:1-box.left-box.width})}));
        return out;
    }
    function copyRegion(block,a,b) {
        const left=Math.min(a.x,b.x),top=Math.min(a.y,b.y),right=Math.max(a.x,b.x),bottom=Math.max(a.y,b.y);
        return {width:right-left+1,height:bottom-top+1,tiles:block.tiles.slice(top,bottom+1).map(row=>row.slice(left,right+1)),
            objects:block.objects.filter(o=>o.x>=left && o.x<=right && o.y>=top && o.y<=bottom).map(o=>({...copy(o),x:o.x-left,y:o.y-top})),
            wallHitboxes:(block.wallHitboxes||[]).filter(o=>o.x>=left&&o.x<=right&&o.y>=top&&o.y<=bottom).map(o=>({...copy(o),x:o.x-left,y:o.y-top}))};
    }
    function pasteRegion(block,region,x,y) {
        const out=copy(block), inside=(px,py)=>px>=0 && py>=0 && px<out.size.width && py<out.size.height;
        let clipped=0;
        for(let ry=0;ry<region.height;ry++) for(let rx=0;rx<region.width;rx++) {
            const px=x+rx,py=y+ry;if(!inside(px,py)){clipped++;continue;}
            out.tiles[py][px]=region.tiles[ry][rx];out.objects=out.objects.filter(o=>o.x!==px || o.y!==py);
            if(region.tiles[ry][rx]==="pillar")out.version=FORMAT_VERSION;
            if(out.wallHitboxes)out.wallHitboxes=out.wallHitboxes.filter(o=>o.x!==px||o.y!==py);
        }
        for(const object of region.objects) if(inside(x+object.x,y+object.y)) out.objects.push({...copy(object),x:x+object.x,y:y+object.y});
        for(const box of region.wallHitboxes||[])if(inside(x+box.x,y+box.y)){out.wallHitboxes ||= [];out.wallHitboxes.push({...copy(box),x:x+box.x,y:y+box.y});out.version=FORMAT_VERSION;}
        return {block:out,clipped};
    }
    global.UTUMapEditorModel = Object.freeze({ FORMAT_VERSION, CONFIG, TILE_TYPES, OBJECT_TYPES, OPTIONS, copy, createBlock, validate, parse, resize, entrancePositions, patternCoverage, applyEntrancePattern, makeObject, filename, validName, line, transform, copyRegion, pasteRegion });
})(globalThis);
