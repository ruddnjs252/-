// 고블린의 이동 방향과 시각 효과만 관리합니다. 실제 위치와 충돌 판정은 바꾸지 않습니다.
const goblinSprites = {};
const GOBLIN_HIT_RED_MS = 80;
const GOBLIN_HIT_WHITE_MS = 80;
for (const [facing, file] of Object.entries({ down: 'down', up: 'up', right: 'right', downRight: 'down-right', upRight: 'up-right' })) {
    const image = new Image();
    image.src = `assets/goblin/${file}.png`;
    goblinSprites[facing] = { image, bounds: null };
}

function updateGoblinVisual(gob, milliseconds, movingAllowed) {
    if (gob.hitVisual) {
        gob.hitVisual.elapsed += Math.max(0, milliseconds || 0);
        if (gob.hitVisual.elapsed >= GOBLIN_HIT_RED_MS + GOBLIN_HIT_WHITE_MS) {
            gob.hitVisual = null;
        }
    }
    const dx = gob.x - (gob.visualX ?? gob.x);
    const dy = gob.y - (gob.visualY ?? gob.y);
    const distance = Math.hypot(dx, dy);
    gob.visualX = gob.x;
    gob.visualY = gob.y;
    if (movingAllowed && distance > 0.001 && distance < gob.size * 2) {
        gob.visualFacing = getPlayerFacing(dx, dy);
        gob.visualWalk = (gob.visualWalk || 0) + 0.22 * Math.max(0, milliseconds) / (1000 / 60);
    } else {
        gob.visualWalk = 0;
    }
}

// 피격 연출은 렌더링 변환값만 보관한다. 고블린의 x/y와 충돌 영역은 건드리지 않는다.
function triggerGoblinHitVisual(gob, options = {}) {
    if (!gob) return;
    const playerCenterX = typeof player !== "undefined" ? player.x + (player.width || 0) / 2 : gob.x - 1;
    const playerCenterY = typeof player !== "undefined" ? player.y + (player.height || 0) / 2 : gob.y;
    const sourceX = Number.isFinite(options.sourceX) ? options.sourceX : playerCenterX;
    const sourceY = Number.isFinite(options.sourceY) ? options.sourceY : playerCenterY;
    const dx = gob.x - sourceX;
    const dy = gob.y - sourceY;
    const distance = Math.hypot(dx, dy) || 1;
    gob.hitVisual = {
        elapsed: 0,
        directionX: dx / distance,
        directionY: dy / distance,
        maxLean: (options.critical ? 40 : 20) * Math.PI / 180
    };
}

function getGoblinHitPose(gob) {
    const hit = gob.hitVisual;
    if (!hit) return { tint: null, lean: 0 };

    let strength = 0;
    let tint = null;
    if (hit.elapsed < GOBLIN_HIT_RED_MS) {
        const progress = hit.elapsed / GOBLIN_HIT_RED_MS;
        strength = Math.sin(progress * Math.PI / 2);
        tint = "red";
    } else if (hit.elapsed < GOBLIN_HIT_RED_MS + GOBLIN_HIT_WHITE_MS) {
        const progress = (hit.elapsed - GOBLIN_HIT_RED_MS) / GOBLIN_HIT_WHITE_MS;
        strength = Math.cos(progress * Math.PI / 2);
        tint = "white";
    } else {
        return { tint: null, lean: 0 };
    }

    // 좌우 공격은 맞은 반대 방향으로 기울인다. 정면·후면 공격도 어느 한쪽으로
    // 쓰러지게 해 발을 축으로 한 자세 변화가 보이도록 한다.
    const leanDirection = Math.abs(hit.directionX) > 0.01
        ? Math.sign(hit.directionX)
        : (hit.directionY >= 0 ? 1 : -1);
    return { tint, lean: leanDirection * hit.maxLean * strength };
}

function drawGoblinSprite(context, gob) {
    const facing = gob.visualFacing || 'down';
    const directions = {
        down: ['down', false], up: ['up', false], right: ['right', false], left: ['right', true],
        downRight: ['downRight', false], downLeft: ['downRight', true],
        upRight: ['upRight', false], upLeft: ['upRight', true]
    };
    const [key, mirror] = directions[facing] || directions.down;
    const sprite = goblinSprites[key];
    if (!sprite.image.complete || !sprite.image.naturalWidth) return false;
    if (!sprite.bounds) sprite.bounds = measurePlayerSprite(sprite.image);
    const bounds = sprite.bounds;
    const height = 40;
    const width = Math.round(height * bounds.width / bounds.height);
    const bounce = gob.visualWalk ? Math.abs(Math.sin(gob.visualWalk)) * 5 : 0;
    const footY = gob.y + gob.size / 2;
    const hitPose = getGoblinHitPose(gob);
    context.save();
    context.beginPath();
    const shadowScale = 1 - bounce / 5 * 0.25;
    context.ellipse(gob.x, footY - 2, 12 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.fill();
    context.imageSmoothingEnabled = false;
    context.translate(gob.x, footY - bounce);
    context.rotate(hitPose.lean);
    context.scale(mirror ? -1 : 1, 1);
    if (hitPose.tint === "red") {
        context.filter = "brightness(0) saturate(100%) invert(14%) sepia(94%) saturate(6900%) hue-rotate(1deg) brightness(106%) contrast(120%)";
    } else if (hitPose.tint === "white") {
        context.filter = "brightness(0) invert(1)";
    }
    context.drawImage(sprite.image, bounds.x, bounds.y, bounds.width, bounds.height, -width / 2, -height, width, height);
    context.restore();
    return true;
}
