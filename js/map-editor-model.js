// UTU 맵제작툴 1차 임시 형식. 게임의 MAP_DATA와는 별도로 관리합니다.
(function (global) {
    "use strict";
    const FORMAT_VERSION = "0.1";
    // TODO: 기획 확정 필요 — 16×16은 예시이며, 범위는 편집기 성능을 위한 임시 제한입니다.
    const CONFIG = Object.freeze({ defaultWidth: 16, defaultHeight: 16, minSize: 1, maxSize: 64, historyLimit: 100 });
    const TILE_TYPES = Object.freeze(["floor", "wall", "entrance"]);
    const OBJECT_TYPES = Object.freeze(["stairs", "chest", "mobSpawn", "revivalSpawn", "npcSpawn"]);
    // TODO: 기획 확정 필요 — 아래 제안값은 입력 가능한 예시이며, 다른 값도 사용할 수 있습니다.
    const OPTIONS = Object.freeze({ stairDirections: ["up", "down", "left", "right"], chestGrades: [], mobs: ["goblin"] });
    const copy = value => structuredClone(value);
    const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

    function createBlock(world, blockId, width = CONFIG.defaultWidth, height = CONFIG.defaultHeight) {
        if (!positiveInteger(world) || !positiveInteger(blockId) || blockId > 999) throw new Error("월드는 1 이상, 블록 번호는 001~999여야 합니다.");
        checkSize(width, height);
        return { version: FORMAT_VERSION, world, blockId, memo: "", size: { width, height },
            tiles: Array.from({ length: height }, () => Array(width).fill("floor")), objects: [] };
    }

    function checkSize(width, height) {
        if (!Number.isInteger(width) || !Number.isInteger(height) || width < CONFIG.minSize || height < CONFIG.minSize ||
            width > CONFIG.maxSize || height > CONFIG.maxSize) throw new Error(`가로·세로 크기는 ${CONFIG.minSize}~${CONFIG.maxSize} 사이 정수여야 합니다.`);
    }

    function validate(block) {
        const errors = [], warnings = [];
        if (!block || typeof block !== "object" || Array.isArray(block)) return { errors: ["JSON은 블록 객체여야 합니다."], warnings };
        if (block.version !== FORMAT_VERSION) errors.push("지원하지 않는 JSON 버전입니다.");
        if (!positiveInteger(block.world)) errors.push("월드 번호는 1 이상의 정수여야 합니다.");
        if (!positiveInteger(block.blockId) || block.blockId > 999) errors.push("블록 번호는 001~999여야 합니다.");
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
        // TODO: 기획 확정 필요 — 출입구 연결·배치 규칙은 여기에서 검증하지 않습니다.
        return { errors, warnings };
    }

    function parse(text) {
        let block;
        try { block = JSON.parse(text); } catch { throw new Error("JSON 파일을 읽을 수 없습니다. 형식을 확인해 주세요."); }
        const result = validate(block);
        if (result.errors.length) throw new Error(result.errors.join("\n"));
        return block;
    }

    function resize(block, width, height) {
        checkSize(width, height);
        const next = copy(block);
        const clipped = next.objects.some(object => object.x >= width || object.y >= height) ||
            next.tiles.some((row, y) => row.some((tile, x) => (x >= width || y >= height) && tile !== "floor"));
        next.tiles = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => block.tiles[y]?.[x] || "floor"));
        next.objects = next.objects.filter(object => object.x < width && object.y < height);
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

    function filename(block) { return `W${block.world}-${String(block.blockId).padStart(3, "0")}.json`; }
    global.UTUMapEditorModel = Object.freeze({ FORMAT_VERSION, CONFIG, TILE_TYPES, OBJECT_TYPES, OPTIONS, copy, createBlock, validate, parse, resize, entrancePositions, patternCoverage, applyEntrancePattern, makeObject, filename });
})(globalThis);
