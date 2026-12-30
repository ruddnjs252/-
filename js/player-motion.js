// 정지 이미지의 8방향 표시와 통통 걷기에서 독립된 덤블링 점프입니다.
const PLAYER_JUMP = Object.freeze({ duration: 700, height: 42, distance: 150 });
const PLAYER_RENDER_HEIGHT = 46;
const PLAYER_FOOT_OFFSET = 14;
// 발과 몸통 판정점의 크기는 조절 가능한 임시 개발값입니다.
const PLAYER_HITBOX_CONFIG = Object.freeze({ footRadius: 3, torsoRadius: 2, torsoOffsetY: -5, fallbackWidth: 28 });
const PLAYER_DIRECTIONS = ["right", "downRight", "down", "downLeft", "left", "upLeft", "up", "upRight"];

function getPlayerHitboxScale() {
    return typeof getMapTestCharacterScale === "function" ? getMapTestCharacterScale() : 1;
}
function getPlayerFootHitbox(x=player.x,y=player.y,scale=getPlayerHitboxScale()) {
    const radius=PLAYER_HITBOX_CONFIG.footRadius*scale,cx=x,cy=y+PLAYER_FOOT_OFFSET*scale;
    return {x:cx-radius,y:cy-radius,w:radius*2,h:radius*2,cx,cy,radius};
}
function getPlayerTorsoPoint(x=player.x,y=player.y,scale=getPlayerHitboxScale(),includeClimb=true) {
    const height=includeClimb&&typeof mapTestClimbVisualHeight==='function'?mapTestClimbVisualHeight():0;
    return {x,y:y+(PLAYER_HITBOX_CONFIG.torsoOffsetY-height)*scale,radius:PLAYER_HITBOX_CONFIG.torsoRadius*scale};
}
// 표시되는 스프라이트의 크기와 자세를 따라 피해 판정 영역을 계산합니다.
function getPlayerDamageHitbox(x=player.x,y=player.y,scale=getPlayerHitboxScale()) {
    const pose=getPlayerPose();let width=PLAYER_HITBOX_CONFIG.fallbackWidth;
    if(typeof playerSprites!=="undefined" && playerSprites.loaded){const sprite=getPlayerSprite(pose.facing);if(sprite.bounds.height)width=Math.round(PLAYER_RENDER_HEIGHT*sprite.bounds.width/sprite.bounds.height);}
    const cos=Math.abs(Math.cos(pose.rotation)),sin=Math.abs(Math.sin(pose.rotation)),height=PLAYER_RENDER_HEIGHT*Math.abs(pose.scaleY);
    const w=(cos*width+sin*height)*scale,h=(sin*width+cos*height)*scale;
    const cy=y+(PLAYER_FOOT_OFFSET-PLAYER_RENDER_HEIGHT/2-pose.height)*scale;
    return {x:x-w/2,y:cy-h/2,w,h};
}
function playerDamageHitboxIntersectsCircle(x,y,radius) {
    const box=getPlayerDamageHitbox(),qx=Math.max(box.x,Math.min(x,box.x+box.w)),qy=Math.max(box.y,Math.min(y,box.y+box.h));
    return (x-qx)**2+(y-qy)**2<=radius**2;
}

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

function getPlayerFacingAngle(facing) {
    const index = PLAYER_DIRECTIONS.indexOf(facing);
    return (index < 0 ? 2 : index > 4 ? index - 8 : index) * Math.PI / 4;
}

function resetPlayerJump() {
    player.jump = null;
    player.walkTimer = 0;
    // 사망·맵 이동 등 중단을 정상 착지로 처리하지 않습니다.
    player.lastLanding = null;
}

function getPlayerAirState() {
    const jump = player.jump;
    if (!jump) return { airborne: false, height: 0, airTimeMs: 0, jumpsUsed: 0, phase: "grounded", progress: 0 };
    const progress = Math.max(0, Math.min(1, jump.elapsed / PLAYER_JUMP.duration));
    return {
        airborne: progress < 1,
        height: 4 * PLAYER_JUMP.height * progress * (1 - progress),
        airTimeMs: jump.airTimeMs ?? jump.elapsed,
        jumpsUsed: jump.jumpsUsed ?? 1,
        phase: progress >= 1 ? "grounded" : progress < 0.5 ? "rising" : progress > 0.5 ? "falling" : "apex",
        progress
    };
}

function isPlayerAirborne() { return getPlayerAirState().airborne; }

function consumePlayerLandingEvent() {
    const landing = player.lastLanding;
    player.lastLanding = null;
    return landing;
}

function startPlayerJump() {
    if (gameState !== "playing" || (typeof isMenuOpen !== "undefined" && isMenuOpen) ||
        player.jump || attackTimer > 0 || player.currentHp + (player.bonusHp || 0) <= 0) return false;
    if(typeof isMapTestPlay==="function"&&isMapTestPlay()&&typeof mapTestControlsPlayer==="function"&&!mapTestControlsPlayer())return false;
    const input = getPlayerMoveInput();
    const x = input.moving ? input.x : player.moveDirX;
    const y = input.moving ? input.y : player.moveDirY;
    player.moveDirX = x;
    player.moveDirY = y;
    player.facing = getPlayerFacing(x, y);
    player.jump = { elapsed: 0, airTimeMs: 0, jumpsUsed: 1, x, y, facing: player.facing, blocked: false };
    player.lastLanding = null;
    player.walkTimer = 0;
    player.sprintTimer = 0;
    if (typeof cancelBowCharging === "function") cancelBowCharging();
    return true;
}

function advancePlayerJump(milliseconds) {
    const jump = player.jump;
    if (!jump) return { x: player.x, y: player.y };
    const elapsed = jump.elapsed + Math.max(0, milliseconds);
    // 소수점 프레임 시간이 누적되어도 마지막 자세를 한 프레임 더 붙잡지 않습니다.
    const nextTime = PLAYER_JUMP.duration - elapsed < 0.000001 ? PLAYER_JUMP.duration : elapsed;
    const stepTime = nextTime - jump.elapsed;
    const distance = stepTime / PLAYER_JUMP.duration * PLAYER_JUMP.distance;
    const radius = player.width / 2;
    const radiusY = typeof isMapTestPlay === "function" && isMapTestPlay() ? player.height / 2 : radius;
    // 얇은 벽도 건너뛰지 않도록 한 번에 최대 4px씩 충돌을 확인합니다.
    const steps = Math.max(1, Math.ceil(distance / 4));
    let x = player.x, y = player.y;
    if (!jump.blocked) {
        for (let step = 0; step < steps; step++) {
            const nextX = x + jump.x * distance / steps;
            const nextY = y + jump.y * distance / steps;
            const bounds = typeof getActiveWorldBounds === "function" ? getActiveWorldBounds() : { width: WORLD_WIDTH, height: WORLD_HEIGHT };
            const wallMode=typeof isPlayerFootWallMode === "function" && isPlayerFootWallMode();
            const foot=wallMode?getPlayerFootHitbox(nextX,nextY):null;
            const blocked=wallMode?checkObstacleCollision(foot.x,foot.y,foot.w,foot.h):checkObstacleCollision(nextX-radius,nextY-radiusY,player.width,player.height);
            if (nextX < radius || nextY < radiusY || nextX > bounds.width - radius || nextY > bounds.height - radiusY || blocked) {
                jump.blocked = true;
                break;
            }
            x = nextX;
            y = nextY;
        }
    }
    // 단계별 점프 시간과 연속 체공 누적 시간은 분리합니다.
    jump.airTimeMs = (jump.airTimeMs ?? jump.elapsed) + stepTime;
    jump.jumpsUsed ??= 1;
    jump.elapsed = nextTime;
    player.facing = jump.facing;
    player.walkTimer = 0;
    if (nextTime === PLAYER_JUMP.duration) {
        const landing = Object.freeze({ sequence: (player.landingSequence || 0) + 1, x, y,
            airTimeMs: jump.airTimeMs, jumpsUsed: jump.jumpsUsed });
        resetPlayerJump();
        player.landingSequence = landing.sequence;
        player.lastLanding = landing;
    }
    return { x, y };
}

function updatePlayerFacing(aimAngle) {
    if (player.jump) {
        player.facing = player.jump.facing;
    } else if (gameState === "playing" && (isRightMouseDown || attackTimer > 0 || isBowCharging)) {
        player.facing = getPlayerFacing(Math.cos(aimAngle), Math.sin(aimAngle));
    }
}

function getPlayerPose() {
    if(typeof mapTestClimbKnockbackPose==='function'&&typeof mapTestClimb!=='undefined'&&(mapTestClimb.knockback||mapTestClimb.fall)){
        return {facing:player.facing,height:mapTestClimbKnockbackPose(),rotation:0,scaleY:1,airborne:true};
    }
    const climbing=typeof mapTestClimbPose==='function'?mapTestClimbPose():null;if(climbing)return climbing;
    if (!player.jump) {
        const bounce = player.walkTimer > 0 ? Math.abs(Math.sin(player.walkTimer)) * 5 : 0;
        return { facing: player.facing, height: bounce, rotation: 0, scaleY: 1, airborne: false };
    }
    const airState = getPlayerAirState();
    const progress = airState.progress;
    const phase = progress * Math.PI * 2;
    const pose = {
        facing: player.jump.facing,
        height: airState.height,
        rotation: 0, scaleY: 1, airborne: airState.airborne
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
    const scale = typeof getMapTestCharacterScale === "function" ? getMapTestCharacterScale() : 1;
    context.translate(x, y);
    context.scale(scale, scale);
    context.translate(-x, -y);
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
    const sprites = typeof practiceState !== "undefined" && practiceState.active && practiceState.characterSprites
        ? practiceState.characterSprites : playerSprites;
    const mapping = {
        down: ["down", false], up: ["up", false],
        left: ["side", true], right: ["side", false],
        upRight: ["upRight", false], upLeft: ["upRight", true],
        downRight: ["downRight", false], downLeft: ["downRight", true]
    };
    let [key, mirror] = mapping[facing] || mapping.down;
    if (!sprites[key].naturalWidth) {
        key = facing.startsWith("up") ? "up" : "down";
        mirror = false;
    }
    const image = sprites[key];
    const bounds = sprites.bounds[key] || { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight };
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
    down: "assets/player/green-original/down.png", up: "assets/player/green-original/up.png",
    side: "assets/player/green-original/right.png",
    upRight: "assets/player/green-original/up-right.png",
    downRight: "assets/player/green-original/down-right.png"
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
