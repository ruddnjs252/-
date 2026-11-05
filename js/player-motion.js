// 정지 이미지의 8방향 표시와 통통 걷기에서 독립된 덤블링 점프입니다.
const PLAYER_JUMP = Object.freeze({ duration: 700, height: 42, distance: 150 });
const PLAYER_RENDER_HEIGHT = 46;
const PLAYER_FOOT_OFFSET = 14;
const PLAYER_DIRECTIONS = ["right", "downRight", "down", "downLeft", "left", "upLeft", "up", "upRight"];

function getPlayerMoveInput() {
    const x = Number(!!(keys.d || keys.ArrowRight)) - Number(!!(keys.a || keys.ArrowLeft));
    const y = Number(!!(keys.s || keys.ArrowDown)) - Number(!!(keys.w || keys.ArrowUp));
    const length = Math.hypot(x, y);
    return { x: length ? x / length : 0, y: length ? y / length : 0, moving: length > 0 };
}

function getPlayerFacing(x, y) {
    const sector = Math.round(Math.atan2(y, x) / (Math.PI / 4));
    return PLAYER_DIRECTIONS[(sector + 8) % 8];
}

function resetPlayerJump() {
    player.jump = null;
    player.walkTimer = 0;
}

function startPlayerJump() {
    if (gameState !== "playing" || (typeof isMenuOpen !== "undefined" && isMenuOpen) ||
        player.jump || player.dashTimer > 0 || attackTimer > 0 || player.currentHp <= 0) return false;
    const input = getPlayerMoveInput();
    const x = input.moving ? input.x : player.moveDirX;
    const y = input.moving ? input.y : player.moveDirY;
    player.moveDirX = x;
    player.moveDirY = y;
    player.facing = getPlayerFacing(x, y);
    player.jump = { elapsed: 0, x, y, facing: player.facing, blocked: false };
    player.walkTimer = 0;
    player.sprintTimer = 0;
    player.aimingSkill = null;
    if (typeof cancelBowCharging === "function") cancelBowCharging();
    return true;
}

function advancePlayerJump(milliseconds) {
    const jump = player.jump;
    const elapsed = jump.elapsed + Math.max(0, milliseconds);
    // 소수점 프레임 시간이 누적되어도 마지막 자세를 한 프레임 더 붙잡지 않습니다.
    const nextTime = PLAYER_JUMP.duration - elapsed < 0.000001 ? PLAYER_JUMP.duration : elapsed;
    const distance = (nextTime - jump.elapsed) / PLAYER_JUMP.duration * PLAYER_JUMP.distance;
    const radius = player.width / 2;
    // 얇은 벽도 건너뛰지 않도록 한 번에 최대 4px씩 충돌을 확인합니다.
    const steps = Math.max(1, Math.ceil(distance / 4));
    let x = player.x, y = player.y;
    if (!jump.blocked) {
        for (let step = 0; step < steps; step++) {
            const nextX = x + jump.x * distance / steps;
            const nextY = y + jump.y * distance / steps;
            if (nextX < radius || nextY < radius || nextX > WORLD_WIDTH - radius || nextY > WORLD_HEIGHT - radius ||
                checkObstacleCollision(nextX - radius, nextY - radius, player.width, player.height)) {
                jump.blocked = true;
                break;
            }
            x = nextX;
            y = nextY;
        }
    }
    jump.elapsed = nextTime;
    player.facing = jump.facing;
    player.walkTimer = 0;
    if (nextTime === PLAYER_JUMP.duration) resetPlayerJump();
    return { x, y };
}

function updatePlayerFacing(aimAngle) {
    if (player.jump) {
        player.facing = player.jump.facing;
    } else if (gameState === "playing" && (isRightMouseDown || player.aimingSkill || attackTimer > 0 || isBowCharging)) {
        player.facing = getPlayerFacing(Math.cos(aimAngle), Math.sin(aimAngle));
    }
}

function getPlayerPose() {
    if (!player.jump) {
        const bounce = player.walkTimer > 0 ? Math.abs(Math.sin(player.walkTimer)) * 5 : 0;
        return { facing: player.facing, height: bounce, rotation: 0, scaleY: 1, airborne: false };
    }
    const progress = player.jump.elapsed / PLAYER_JUMP.duration;
    const phase = progress * Math.PI * 2;
    const pose = {
        facing: player.jump.facing,
        height: 4 * PLAYER_JUMP.height * progress * (1 - progress),
        rotation: 0, scaleY: 1, airborne: true
    };
    if (pose.facing === "up" || pose.facing === "down") {
        // 세로 방향 덤블링은 앞·뒤를 바꾸며 수평축을 중심으로 한 바퀴 구릅니다.
        const cosine = Math.cos(phase);
        pose.scaleY = (cosine < 0 ? -1 : 1) * Math.max(0.08, Math.abs(cosine));
        if (cosine < 0) pose.facing = pose.facing === "up" ? "down" : "up";
    } else {
        pose.rotation = phase * (player.jump.x < 0 ? -1 : 1);
    }
    return pose;
}

function withPlayerBodyTransform(context, x, y, pose, draw) {
    const centerY = y + PLAYER_FOOT_OFFSET - PLAYER_RENDER_HEIGHT / 2 - pose.height;
    context.save();
    context.translate(x, centerY);
    context.rotate(pose.rotation);
    context.scale(1, pose.scaleY);
    context.translate(-x, -centerY);
    draw();
    context.restore();
}

function getPlayerHandOffset(facing) {
    const offsets = {
        down: [-13, 2], up: [13, 2], right: [8, 3], left: [-8, 3],
        downRight: [-9, 3], downLeft: [9, 3], upRight: [10, 2], upLeft: [-10, 2]
    };
    const offset = offsets[facing] || offsets.down;
    return { x: offset[0], y: offset[1] };
}

function getPlayerSprite(facing) {
    const mapping = {
        down: ["down", false], up: ["up", false],
        left: ["side", false], right: ["side", true],
        upRight: ["upRight", false], upLeft: ["upRight", true],
        downRight: ["downRight", false], downLeft: ["downRight", true]
    };
    let [key, mirror] = mapping[facing] || mapping.down;
    if (!playerSprites[key].naturalWidth) {
        key = facing.startsWith("up") ? "up" : "down";
        mirror = false;
    }
    const image = playerSprites[key];
    const bounds = playerSprites.bounds[key] || { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
    return { image, bounds, mirror };
}

function drawPlayerSprite(context, x, y, pose) {
    const { image, bounds, mirror } = getPlayerSprite(pose.facing);
    if (!bounds.height) return;
    const width = Math.round(PLAYER_RENDER_HEIGHT * bounds.width / bounds.height);
    context.save();
    context.imageSmoothingEnabled = false;
    context.translate(x, y + PLAYER_FOOT_OFFSET - pose.height);
    context.scale(mirror ? -1 : 1, 1);
    context.drawImage(image, bounds.x, bounds.y, bounds.width, bounds.height,
        -width / 2, -PLAYER_RENDER_HEIGHT, width, PLAYER_RENDER_HEIGHT);
    context.restore();
}

function measurePlayerSprite(image) {
    const full = { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
    // 원본을 수정하지 않고, 한 번 측정한 투명 여백을 그리기에서만 제외합니다.
    try {
        const surface = document.createElement("canvas");
        surface.width = full.width;
        surface.height = full.height;
        const context = surface.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, full.width, full.height).data;
        let left = full.width, top = full.height, right = -1, bottom = -1;
        for (let y = 0; y < full.height; y++) {
            for (let x = 0; x < full.width; x++) {
                if (pixels[(y * full.width + x) * 4 + 3] < 96) continue;
                left = Math.min(left, x); right = Math.max(right, x);
                top = Math.min(top, y); bottom = Math.max(bottom, y);
            }
        }
        return right < 0 ? full : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
    } catch {
        // 파일 직접 열기의 보안 제한에서는 전체 원본으로 표시합니다.
        return full;
    }
}

const playerSpriteSources = {
    down: "assets/player/player_down.png", up: "assets/player/player_up.png",
    side: "assets/player/player_side_static.png",
    upRight: "assets/player/player_diagonal_up_right.png",
    downRight: "assets/player/player_diagonal_down_right.png"
};
let playerSpritesSettled = 0;
for (const [key, source] of Object.entries(playerSpriteSources)) {
    const image = playerSprites[key];
    const finish = () => {
        if (image.naturalWidth) playerSprites.bounds[key] = measurePlayerSprite(image);
        playerSpritesSettled++;
        playerSprites.loaded = playerSpritesSettled === 5 && playerSprites.down.naturalWidth > 0 && playerSprites.up.naturalWidth > 0;
    };
    image.onload = finish;
    image.onerror = finish;
    image.src = source;
}
