// [MAIN: 메인 게임 루프 및 초기 킥오프]

// [MOD-018: 메인 게임 루프 (60프레임 반복 렌더링)]
        const VISION_DISTANCE = 600;
        const VISION_HALF_ANGLE = Math.PI / 6;
        const VISION_NEAR_RADIUS = 35;
        function isVisionEnabled() {
            return currentMap === "dungeon" || (isPracticeRoom() && practiceState.vision) ||
                (typeof isMapTestPlay === "function" && isMapTestPlay() && mapTestState.vision);
        }
        function getVisionWalls() {
            if (isPracticeRoom()) return [MAP_DATA.practice.barrier];
            if (typeof isMapTestPlay === "function" && isMapTestPlay()) return getMapTestVisionWalls(VISION_DISTANCE);
            return currentMap === "dungeon" ? (MAP_DATA.dungeon.walls || []) : [];
        }
        // 몸이 벽과 겹치면 시야 광선은 벽을 넘지 않은 발 위치에서 시작한다.
        function getPlayerVisionOrigin(centerX, centerY, walls = getVisionWalls()) {
            if (typeof isPlayerFootWallMode === "function" && isPlayerFootWallMode() &&
                walls.some(wall => centerX >= wall.x && centerX <= wall.x + wall.w && centerY >= wall.y && centerY <= wall.y + wall.h)) {
                const scale=typeof isMapTestPlay==="function"&&isMapTestPlay()?mapTestViewer().scale:undefined;
                const foot = getPlayerFootHitbox(centerX, centerY,scale);
                return { x: foot.cx, y: foot.cy };
            }
            return { x: centerX, y: centerY };
        }
        // 광선과 직사각형 벽의 첫 교차 거리를 구한다.
        function visionRayWallDistance(x, y, dx, dy, wall) {
            let near = -Infinity, far = Infinity;
            for (const [origin, direction, min, max] of [[x, dx, wall.x, wall.x + wall.w], [y, dy, wall.y, wall.y + wall.h]]) {
                if (Math.abs(direction) < 1e-10) {
                    if (origin < min || origin > max) return Infinity;
                    continue;
                }
                const a = (min - origin) / direction, b = (max - origin) / direction;
                near = Math.max(near, Math.min(a, b));
                far = Math.min(far, Math.max(a, b));
                if (near > far) return Infinity;
            }
            return far < 0 ? Infinity : Math.max(0, near);
        }
        function buildVisionPolygon(x, y, walls, radius) {
            const angles = Array.from({ length: 64 }, (_, i) => i * Math.PI * 2 / 64);
            for (const wall of walls) {
                for (const [cx, cy] of [[wall.x, wall.y], [wall.x + wall.w, wall.y], [wall.x, wall.y + wall.h], [wall.x + wall.w, wall.y + wall.h]]) {
                    const angle = Math.atan2(cy - y, cx - x);
                    for (const offset of [-0.00001, 0, 0.00001]) angles.push((angle + offset + Math.PI * 2) % (Math.PI * 2));
                }
            }
            angles.sort((a, b) => a - b);
            return angles.map(angle => {
                const dx = Math.cos(angle), dy = Math.sin(angle);
                let distance = radius;
                if (typeof isMapTestPlay === "function" && isMapTestPlay() && mapTestState.vision) distance = mapTestRayWallDistance(x, y, dx, dy, radius);
                else for (const wall of walls) distance = Math.min(distance, visionRayWallDistance(x, y, dx, dy, wall));
                return { x: x + dx * distance, y: y + dy * distance };
            });
        }
        function traceVisionPolygon(context, polygon) {
            context.moveTo(polygon[0].x, polygon[0].y);
            for (let i = 1; i < polygon.length; i++) context.lineTo(polygon[i].x, polygon[i].y);
            context.closePath();
        }
        function getLockedMonsterTarget() {
            const target = player.lockedTarget;
            if (!target || typeof getCombatEnemies !== "function") return null;
            if (target.active && target.hp > 0 && getCombatEnemies().includes(target)) return target;
            player.lockedTarget = null;
            return null;
        }
        function getVisionAimAngle(centerX, centerY) {
            if(typeof isMapTestPlay==="function"&&isMapTestPlay()&&mapTestState.testViewer!=="self"){
                const actor=mapTestViewer().actor;return Math.atan2(actor.moveDirY,actor.moveDirX);
            }
            const target = getLockedMonsterTarget();
            if (target) return Math.atan2(target.y - centerY, target.x - centerX);
            return Math.atan2(player.moveDirY, player.moveDirX);
        }
        function isInsidePlayerVision(x, y, centerX, centerY) {
            const origin = getPlayerVisionOrigin(centerX, centerY);
            const rayX = x - origin.x, rayY = y - origin.y;
            const rayDistance = Math.hypot(rayX, rayY);
            if (rayDistance > 0) {
                const blocked = typeof isMapTestPlay === "function" && isMapTestPlay() && mapTestState.vision
                    ? mapTestRayWallDistance(origin.x, origin.y, rayX / rayDistance, rayY / rayDistance, rayDistance) < rayDistance - 0.001
                    : getVisionWalls().some(wall => visionRayWallDistance(origin.x, origin.y, rayX / rayDistance, rayY / rayDistance, wall) < rayDistance - 0.001);
                if (blocked) return false;
            }
            return isWithinPlayerVisionCone(x,y,centerX,centerY);
        }
        function isWithinPlayerVisionCone(x,y,centerX,centerY) {
            const dx=x-centerX,dy=y-centerY,distance=Math.hypot(dx,dy);
            const scale=typeof isMapTestPlay==="function"&&isMapTestPlay()?mapTestViewer().scale:(typeof getMapTestCharacterScale === "function" ? getMapTestCharacterScale() : 1);
            const nearRadius = VISION_NEAR_RADIUS * scale;
            if (distance <= nearRadius) return true;
            if (distance > VISION_DISTANCE) return false;
            const angle = getVisionAimAngle(centerX, centerY);
            return dx * Math.cos(angle) + dy * Math.sin(angle) >= distance * Math.cos(VISION_HALF_ANGLE);
        }
        function isMonsterVisibleToPlayer(monster, centerX, centerY, options={}) {
            const visionEnabled = isVisionEnabled();
            if (!visionEnabled) return true;
            const viewer=typeof isMapTestPlay==="function"&&isMapTestPlay()?mapTestViewer():null;
            const goggles=!!options.rendering&&!!viewer&&(mapTestHasGoggles(viewer)||viewer.team==="opponents");
            const radius = monster.size / 2;
            const visible=(x,y)=>goggles?isWithinPlayerVisionCone(x,y,centerX,centerY):isInsidePlayerVision(x,y,centerX,centerY);
            if (visible(monster.x, monster.y)) return true;
            // 몬스터의 몸체 가장자리 중 한 점이라도 시야에 있으면 발견한 대상으로 처리한다.
            for (let step = 0; step < 24; step++) {
                const angle = step * Math.PI * 2 / 24;
                if (visible(monster.x + Math.cos(angle) * radius, monster.y + Math.sin(angle) * radius)) return true;
            }
            return false;
        }
        const RIPPLE_STEP_DISTANCE = 12;
        const RIPPLE_LIFETIME = 650;
        function updateMonsterRipples(gob, distance, milliseconds, hidden, visionEnabled, running) {
            if (!visionEnabled) {
                gob.movementRipples = [];
                gob.rippleWalking = false;
                gob.rippleDistance = 0;
                return;
            }
            if (!running) return;
            const ripples = gob.movementRipples || (gob.movementRipples = []);
            for (const ripple of ripples) ripple.age += milliseconds;
            gob.movementRipples = ripples.filter(ripple => ripple.age < RIPPLE_LIFETIME);
            if (!hidden || distance <= 0.001 || distance >= gob.size * 2) {
                gob.rippleWalking = false;
                gob.rippleDistance = 0;
                return;
            }
            if (!gob.rippleWalking) {
                gob.rippleWalking = true;
                gob.rippleDistance = 0;
                gob.movementRipples.push({ x: gob.x, y: gob.y + gob.size / 2, age: 0 });
            } else {
                gob.rippleDistance += distance;
                if (gob.rippleDistance >= RIPPLE_STEP_DISTANCE) {
                    gob.rippleDistance %= RIPPLE_STEP_DISTANCE;
                    gob.movementRipples.push({ x: gob.x, y: gob.y + gob.size / 2, age: 0 });
                }
            }
        }
        function drawMonsterRipples(context, gob) {
            for (const ripple of gob.movementRipples || []) {
                const progress = ripple.age / RIPPLE_LIFETIME;
                const radius = 8 + 28 * progress;
                context.save();
                context.globalAlpha = 0.6 * (1 - progress) ** 2;
                context.strokeStyle = '#d4e9da';
                context.lineWidth = 1.5;
                context.beginPath();
                context.ellipse(ripple.x, ripple.y, radius, radius * 0.45, 0, 0, Math.PI * 2);
                context.stroke();
                context.restore();
            }
        }
        const visionMaskCanvas = document.createElement("canvas");
        const visionMaskContext = visionMaskCanvas.getContext("2d");
        let playerMotionTime = performance.now();
        function gameLoop(now = performance.now()) {
            const motionDelta = Math.max(0, Math.min(50, now - playerMotionTime));
            playerMotionTime = now;
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            if (player.jump && (gameState === "dead" || gameState === "knockback" || player.currentHp + (player.bonusHp || 0) <= 0)) resetPlayerJump();

            // 타이틀, 로그인, 로비 화면일 때는 무거운 월드 렌더링을 건너뜀
            if (storageOpenedFromLobby || gameState === "title" || gameState === "login" || gameState === "intro" || gameState === "lobby" || gameState === "mapEditor" || gameState === "charCreation" || gameState === "npcMenu") {
                requestAnimationFrame(gameLoop); return; 
            }
            const activeBounds = typeof getActiveWorldBounds === "function" ? getActiveWorldBounds() : { width: WORLD_WIDTH, height: WORLD_HEIGHT };
            if (typeof isMapTestPlay === "function" && isMapTestPlay()) updateMapTestPlay();

            if (isPracticeRoom()) {
                updatePracticeCamera();
            }

            let pCenterX = player.x;
            let pCenterY = player.y;
            const playerRadius = player.width / 2;
            const playerRadiusY = typeof isMapTestPlay === "function" && isMapTestPlay() ? player.height / 2 : playerRadius;
            
            if (gameState === "playing") {
                const curZoom = (typeof cameraZoom !== "undefined") ? cameraZoom : 1.0;
                let wMouseX = (mouseX / curZoom) + camera.x;
                let wMouseY = (mouseY / curZoom) + camera.y;
                let minScore = Infinity;
                let bestTarget = null;
                const PICKUP_RADIUS = 105; 

                for (let i = 0; i < fieldItems.length; i++) {
                    let fItem = fieldItems[i];
                    if (fItem.pickupDelay > 0) fItem.pickupDelay--;
                    if (fItem.errorFlashTimer > 0) fItem.errorFlashTimer--;

                    let distToPlayer = Math.hypot(fItem.x - pCenterX, fItem.y - pCenterY);
                    
                    if (distToPlayer <= PICKUP_RADIUS) {
                        let distToMouse = Math.hypot(fItem.x - wMouseX, fItem.y - wMouseY);
                        let score = distToMouse < 45 ? distToMouse : distToPlayer + 100;
                        if (score < minScore) {
                            minScore = score;
                            bestTarget = fItem;
                        }
                    }
                }
                targetedFieldItem = bestTarget;

                // [모바일 상자 접근 감지 및 vpad-e 버튼 동적 전환]
                let isNearChest = false;
                if (currentMap === "guild" && typeof MAP_DATA !== "undefined" && MAP_DATA.guild && MAP_DATA.guild.personalChest) {
                    const chs = MAP_DATA.guild.personalChest;
                    const distToChest = Math.hypot((chs.x + chs.w / 2) - pCenterX, (chs.y + chs.h / 2) - pCenterY);
                    if (distToChest < 130) {
                        isNearChest = true;
                    }
                }
                window.isNearPersonalChest = isNearChest;
                const vpadE = document.getElementById("vpad-e");
                if (vpadE) {
                    if (isNearChest) {
                        if (vpadE.innerText !== "상자") {
                            vpadE.innerText = "상자";
                            vpadE.classList.add("vpad-chest");
                        }
                    } else {
                        if (vpadE.innerText !== "가방") {
                            vpadE.innerText = "가방";
                            vpadE.classList.remove("vpad-chest");
                        }
                    }
                }
            }

            if (gameState === "playing") {
                let nextX = player.x;
                let nextY = player.y;

                if(typeof isMapTestPlay==="function"&&isMapTestPlay()&&updateMapTestClimb(isMenuOpen?0:motionDelta)){
                    nextX=player.x;nextY=player.y;
                } else if(typeof isMapTestPlay==="function"&&isMapTestPlay()&&!mapTestControlsPlayer()){
                    updateMapTestActorMovement(typeof isMenuOpen!=="undefined"&&isMenuOpen?{x:0,y:0,moving:false}:getPlayerMoveInput());player.walkTimer=0;
                } else if (player.jump) {
                    const next = advancePlayerJump(typeof isMenuOpen !== "undefined" && isMenuOpen ? 0 : motionDelta);
                    nextX = next.x;
                    nextY = next.y;
                } else {
                    const moveInput = getPlayerMoveInput();
                    const isMoving = moveInput.moving;
                    let currentSpeed = player.speed;
                    let isSprinting = false;

                    if (keys["Shift"] && isMoving && player.currentStamina >= 1) {
                        isSprinting = true;
                        currentSpeed = player.speed * 1.6;
                        player.sprintTimer = (player.sprintTimer || 0) + 1;
                        if (player.sprintTimer >= 60) {
                            player.currentStamina -= 1;
                            player.sprintTimer = 0;
                        }
                    } else {
                        player.sprintTimer = 0;
                    }

                    nextX += moveInput.x * currentSpeed;
                    nextY += moveInput.y * currentSpeed;

                    nextX = Math.max(playerRadius, Math.min(nextX, activeBounds.width - playerRadius));
                    nextY = Math.max(playerRadiusY, Math.min(nextY, activeBounds.height - playerRadiusY));

                    if (isPlayerFootWallMode()) {
                        const foot=getPlayerFootHitbox(),offsetY=foot.cy-player.y;
                        const blocked=(x,y,w,h)=>{const cx=x+w/2,cy=y+h/2-offsetY;return cx<playerRadius||cx>activeBounds.width-playerRadius||cy<playerRadiusY||cy>activeBounds.height-playerRadiusY||checkObstacleCollision(x,y,w,h);};
                        const moved=UTUWall.move(getActiveWallGeometry(),foot.cx,foot.cy,nextX-player.x,nextY-player.y,foot.w,foot.h,blocked);
                        nextX=player.x+moved.x-foot.cx;nextY=player.y+moved.y-foot.cy;
                    } else if (checkObstacleCollision(nextX-playerRadius,nextY-playerRadiusY)) { nextX=player.x;nextY=player.y; }

                    if (!isSprinting && player.currentStamina < player.maxStamina) {
                        player.staminaRegenTimer++;
                        if (player.staminaRegenTimer >= 60) {
                            player.currentStamina = Math.min(player.maxStamina, player.currentStamina + 1);
                            player.staminaRegenTimer = 0;
                        }
                    } else {
                        player.staminaRegenTimer = 0;
                    }

                    // [통통 튀는 바운스 걸음 타이머 계산: else 블록 내부로 안전하게 배치]
                    const actuallyMoved = (nextX !== player.x || nextY !== player.y);
                    if (isMoving && actuallyMoved) {
                        player.moveDirX = moveInput.x;
                        player.moveDirY = moveInput.y;
                        player.facing = getPlayerFacing(moveInput.x, moveInput.y);
                        const stepSpeed = isSprinting ? 0.35 : 0.22;
                        player.walkTimer = (player.walkTimer || 0) + stepSpeed;
                    } else {
                        player.walkTimer = 0;
                    }
                }

                player.x = nextX;
                player.y = nextY;

                // 착지 여부를 갱신한 뒤 연습장 공격을 판정합니다.
                if (isPracticeRoom()) updatePracticeRoom(motionDelta);

                // [MOD-012: 용병 돌프하 추종 및 전투 AI 업데이트]
                if (typeof updateDolphaAI === "function" && !(typeof isMapTestPlay === "function" && isMapTestPlay())) {
                    updateDolphaAI();
                }

                if (attackTimer > 0) attackTimer--;

                // [활 차징 진행 업데이트]
                if (typeof isBowCharging !== "undefined" && isBowCharging) {
                    bowChargeTime++;
                    // 50프레임(약 0.83초) 동안 게이지가 0.0 -> 1.0으로 풀 충전
                    bowChargeRatio = Math.min(1.0, bowChargeTime / 50);
                }

                // [원거리 투사체(화살) 이동, 유도 및 피격 처리]
                if (typeof projectiles !== "undefined" && projectiles.length > 0) {
                    for (let i = projectiles.length - 1; i >= 0; i--) {
                        let p = projectiles[i];

                        // ★ [추격(Homing) 인챈트 유도 비행: 가장 가까운 살아있는 고블린 탐색]
                        if (p.isHoming && getCombatEnemies().length) {
                            const gobList = getCombatEnemies();
                            let closestGob = null;
                            let closestDist = 500;
                            for (const g of gobList) {
                                if (!g.active || g.hp <= 0) continue;
                                const d = Math.hypot(g.x - p.x, g.y - p.y);
                                if (d < closestDist) {
                                    closestDist = d;
                                    closestGob = g;
                                }
                            }
                            if (closestGob) {
                                const targetAngle = Math.atan2(closestGob.y - p.y, closestGob.x - p.x);
                                let curAngle = Math.atan2(p.vy, p.vx);
                                let diff = targetAngle - curAngle;
                                while (diff < -Math.PI) diff += Math.PI * 2;
                                while (diff > Math.PI) diff -= Math.PI * 2;
                                const turnSpeed = 0.09;
                                const newAngle = curAngle + Math.max(-turnSpeed, Math.min(turnSpeed, diff));
                                const speed = Math.hypot(p.vx, p.vy);
                                p.vx = Math.cos(newAngle) * speed;
                                p.vy = Math.sin(newAngle) * speed;
                                p.angle = newAngle;
                            }
                        }

                        const wallProjectile=currentMap==="dungeon"||(typeof isMapTestPlay==="function"&&isMapTestPlay());
                        const projectileSpeed=Math.hypot(p.vx,p.vy),tipX=projectileSpeed?p.vx/projectileSpeed*17:0,tipY=projectileSpeed?p.vy/projectileSpeed*17:0;
                        const wallGeometry=wallProjectile?getActiveWallGeometry():null;
                        let wallHit=null,resolvedTarget=null;
                        if(wallProjectile&&!p.isHoming&&projectileSpeed){
                            const ux=p.vx/projectileSpeed,uy=p.vy/projectileSpeed,fromX=p.launchX??p.x,fromY=p.launchY??p.y;
                            const offset=Math.max(0,(p.x-fromX)*ux+(p.y-fromY)*uy),range=Math.max(0,p.maxDist-p.traveled)+offset+17;
                            const targets=getCombatEnemies().filter(g=>g.active&&g.hp>0).map(g=>({x:g.x,y:g.y,radius:g.size/2+12,actor:g}));
                            const event=UTUWall.planProjectile(wallGeometry,fromX,fromY,ux,uy,range,targets);delete p.launchX;delete p.launchY;
                            if(event&&event.distance<=offset+17+projectileSpeed+0.000001){
                                p.x=event.x-tipX;p.y=event.y-tipY;p.traveled+=Math.max(0,event.distance-offset-17);
                                if(event.kind==="wall")wallHit=event;else resolvedTarget=event.target.actor;
                            }else{p.x+=p.vx;p.y+=p.vy;p.traveled+=projectileSpeed;}
                        }else{
                            // 유도 화살의 경로 재검사는 추후 작업으로 남깁니다.
                            const initialHit=wallProjectile?UTUWall.traceProjectile(wallGeometry,p.x,p.y,p.x+tipX,p.y+tipY):null;
                            wallHit=initialHit||(wallProjectile?UTUWall.traceProjectile(wallGeometry,p.x+tipX,p.y+tipY,p.x+tipX+p.vx,p.y+tipY+p.vy):null);
                            if(initialHit){if(initialHit.t>0){p.x=initialHit.x-tipX;p.y=initialHit.y-tipY;}}
                            else {p.x += p.vx*(wallHit?.t??1);p.y += p.vy*(wallHit?.t??1);p.traveled += projectileSpeed*(wallHit?.t??1);}
                        }

                        // 벽/장애물 충돌 검사
                        if (wallHit || (!wallProjectile && typeof checkObstacleCollision === "function" && checkObstacleCollision(p.x - 5, p.y - 5, ...(isPracticeRoom() ? [10,10] : [])))) {
                            if (typeof addVisualEffect === "function") addVisualEffect(p.x, p.y, 10, "gray");
                            // 빗나간 화살은 땅에 박혀 F키/마우스로 회수 가능 (복제 화살 제외)
                            if (p.isPickable && !isPracticeRoom() && typeof fieldItems !== "undefined") {
                                fieldItems.push({
                                    id: "arrow_drop_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
                                    baseId: "arrow",
                                    count: 1,
                                    rot: 0,
                                    wallImpact: !!wallHit,
                                    x: Math.max(20, Math.min(activeBounds.width - 20, p.x)),
                                    y: Math.max(20, Math.min(activeBounds.height - 20, p.y))
                                });
                            }
                            projectiles.splice(i, 1);
                            continue;
                        }

                        // 던전 고블린 피격 검사 (몬스터에 박힌 화살은 회수 불가!)
                        if (getCombatEnemies().length) {
                            const gobList = getCombatEnemies();
                            let hitGob = resolvedTarget;
                            for (const gob of (wallProjectile&&!p.isHoming?[]:gobList)) {
                                if (!gob.active || gob.hp <= 0) continue;
                                if (Math.hypot(gob.x - p.x, gob.y - p.y) < gob.size / 2 + 12) {
                                    hitGob = gob;
                                    break;
                                }
                            }
                            if (hitGob) {
                                if (typeof applyDamageToGoblin === "function") {
                                    applyDamageToGoblin(p.damage, hitGob, { sourceX: p.x - p.vx, sourceY: p.y - p.vy });
                                }
                                if (typeof addVisualEffect === "function") addVisualEffect(p.x, p.y, 25, "red");
                                projectiles.splice(i, 1);
                                continue;
                            }
                        }

                        // 최대 사거리 도달 또는 맵 경계 이탈 시 소멸 (사거리가 다한 화살은 땅에 박힘)
                        if (p.traveled >= p.maxDist || p.x < 0 || p.x > activeBounds.width || p.y < 0 || p.y > activeBounds.height) {
                            if (p.isPickable && !isPracticeRoom() && typeof fieldItems !== "undefined" && p.x >= 0 && p.x <= activeBounds.width && p.y >= 0 && p.y <= activeBounds.height) {
                                fieldItems.push({
                                    id: "arrow_drop_" + Date.now() + "_" + Math.random().toString(36).substr(2, 4),
                                    baseId: "arrow",
                                    count: 1,
                                    rot: 0,
                                    x: Math.max(20, Math.min(activeBounds.width - 20, p.x)),
                                    y: Math.max(20, Math.min(activeBounds.height - 20, p.y))
                                });
                            }
                            projectiles.splice(i, 1);
                        }
                    }
                }

            } else if (gameState === "knockback") {
                player.x += player.knockbackDirX * 25;
                player.y += player.knockbackDirY * 5;
                
                if (player.x <= playerRadius || player.x >= activeBounds.width - playerRadius || player.y <= playerRadius) {
                    player.x = Math.max(playerRadius, Math.min(player.x, activeBounds.width - playerRadius));
                    gameState = "dead";
                    document.getElementById("deathUI").style.display = "flex";
                }
            }

            // 이동 처리 후의 위치를 몸·무기·그림자에 함께 사용합니다.
            pCenterX = player.x;
            pCenterY = player.y;
            if (isPracticeRoom()) updatePracticeCamera();
            const curZoom = (typeof cameraZoom !== "undefined") ? cameraZoom : 1.0;
            const viewW = canvas.width / curZoom;
            const viewH = canvas.height / curZoom;
            const testViewer=typeof isMapTestPlay==="function"&&isMapTestPlay()?mapTestViewer():null;
            const visionCenterX=testViewer?.actor.x??pCenterX,visionCenterY=testViewer?.actor.y??pCenterY;
            if (!isPracticeRoom()) {
                camera.x = visionCenterX - viewW / 2;
                camera.y = visionCenterY - viewH / 2;
                const smallTestMap = typeof isMapTestPlay === "function" && isMapTestPlay();
                camera.x = smallTestMap && activeBounds.width < viewW ? (activeBounds.width - viewW) / 2 : Math.max(0, Math.min(camera.x, activeBounds.width - viewW));
                camera.y = smallTestMap && activeBounds.height < viewH ? (activeBounds.height - viewH) / 2 : Math.max(0, Math.min(camera.y, activeBounds.height - viewH));
            }

            const wallScene = gameState === "playing" && (currentMap === "dungeon" || (typeof isMapTestPlay === "function" && isMapTestPlay()));
            const wallScale = typeof getMapTestCharacterScale === "function" ? getMapTestCharacterScale() : 1;
            const wallBodyY = pCenterY + (PLAYER_FOOT_OFFSET - PLAYER_RENDER_HEIGHT / 2 - getPlayerPose().height) * wallScale;
            const wallTorso = getPlayerTorsoPoint(pCenterX,pCenterY,wallScale),wallDamage = getPlayerDamageHitbox(pCenterX,pCenterY,wallScale);
            const wallOptions = typeof isMapTestPlay === "function" && isMapTestPlay() ? {revealScale:mapTestState.revealScale,dotScale:mapTestState.dotScale,dotRows:mapTestState.dotRows,suppressReveal:mapTestClimbSuppressReveal(),revealAnchor:mapTestClimbRevealAnchor()} : undefined;
            const wallNow=performance.now();
            const playerWallFrame = wallScene ? UTUWall.prepareFrame(getActiveWallGeometry(),pCenterX,pCenterY,wallScale,wallNow,wallBodyY,wallDamage.w/wallScale,wallDamage.h/wallScale,wallTorso,wallOptions) : null;
            if(testViewer)updateMapTestClimbLandingOverlay(playerWallFrame);
            const wallFrame=testViewer&&playerWallFrame?prepareMapTestWallFrame(wallNow,playerWallFrame):playerWallFrame;

            // === [월드 렌더링 시작 (카메라 줌인 스케일 적용)] ===
            ctx.save();
            ctx.scale(curZoom, curZoom);
            ctx.translate(-camera.x, -camera.y);
            const hhView=wallScene?UTUWall.prepareHHView(ctx,getActiveWallGeometry(),wallFrame):null;

            // 타일 격자
            ctx.strokeStyle = "#3a3a3a";
            ctx.lineWidth = 1;
            for(let i = 0; i <= activeBounds.width; i += 100) {
                ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, activeBounds.height); ctx.stroke();
            }
            for(let i = 0; i <= activeBounds.height; i += 100) {
                ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(activeBounds.width, i); ctx.stroke();
            }

            // 길드 오브젝트
            if (typeof isMapTestPlay === "function" && isMapTestPlay()) {
                drawMapTestWorld(ctx,wallFrame,hhView);
            } else if (isPracticeRoom()) {
                drawPracticeWorld(ctx);
            } else if (currentMap === "guild" && typeof MAP_DATA !== "undefined") {
                const por = MAP_DATA.guild.portal;
                const chs = MAP_DATA.guild.personalChest;

                ctx.fillStyle = por.color; ctx.fillRect(por.x, por.y, por.w, por.h);
                ctx.fillStyle = "white"; ctx.font = "bold 14px sans-serif"; 
                ctx.textAlign = "center"; ctx.textBaseline = "middle";
                ctx.fillText("포탈", por.x + por.w/2, por.y - 15);

                ctx.fillStyle = chs.color; ctx.fillRect(chs.x, chs.y, chs.w, chs.h);
                ctx.strokeStyle = "#8B6508"; ctx.lineWidth = 3; ctx.strokeRect(chs.x, chs.y, chs.w, chs.h);
                ctx.fillStyle = "white"; ctx.font = "bold 12px sans-serif";
                ctx.textAlign = "center"; ctx.textBaseline = "middle";
                ctx.fillText("개인 창고", chs.x + chs.w/2, chs.y - 10);
            } 
            // 던전 맵 오브젝트 (미로 벽, 보물 상자, 포탈, 다수 고블린)
            else if (currentMap === "dungeon" && typeof MAP_DATA !== "undefined" && MAP_DATA.dungeon) {
                // 1. 던전 임시 미로 벽 렌더링
                if(hhView)UTUWall.drawHHLayer(ctx,hhView.background);else UTUWall.drawBackground(ctx,getDungeonWallGeometry(),wallFrame);

                // 2. 던전 귀환 포탈 렌더링
                if (MAP_DATA.dungeon.portal) {
                    const dPor = MAP_DATA.dungeon.portal;
                    ctx.fillStyle = dPor.color; ctx.fillRect(dPor.x, dPor.y, dPor.w, dPor.h);
                    ctx.strokeStyle = "#4B0082"; ctx.lineWidth = 2; ctx.strokeRect(dPor.x, dPor.y, dPor.w, dPor.h);
                    ctx.fillStyle = "white"; ctx.font = "bold 13px sans-serif";
                    ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText("길드 귀환", dPor.x + dPor.w/2, dPor.y - 12);
                }

                // 3. 던전 보물 상자 렌더링
                if (Array.isArray(MAP_DATA.dungeon.chests)) {
                    MAP_DATA.dungeon.chests.forEach(ch => drawLootChest(ctx, ch));
                }

            }
            if (currentMap === "dungeon" || isPracticeRoom() || (typeof isMapTestPlay === "function" && isMapTestPlay())) {
                // 던전과 연습장이 같은 몬스터 표시·피격 처리를 사용합니다.
                const gobList = getCombatEnemies();
                gobList.forEach(gob => {
                    if (!gob.active) return;
                    const dx = pCenterX - gob.x, dy = pCenterY - gob.y;
                    const dist = Math.hypot(dx, dy);

                    if (gameState === "playing" && !isPracticeRoom() && !(typeof isMapTestPlay === "function" && isMapTestPlay() && !mapTestState.monsterAI)) {
                        const playerInReach=playerDamageHitboxIntersectsCircle(gob.x,gob.y,gob.size/2);
                        if (!playerInReach && dist > 0.001) {
                            let nextGx = gob.x + (dx / dist) * gob.speed;
                            let nextGy = gob.y + (dy / dist) * gob.speed;
                            if (typeof checkObstacleCollision === "function") {
                                if (!checkObstacleCollision(nextGx - gob.size/2, nextGy - gob.size/2, gob.size, gob.size)) {
                                    gob.x = nextGx; gob.y = nextGy;
                                } else if (!checkObstacleCollision(nextGx - gob.size/2, gob.y - gob.size/2, gob.size, gob.size)) {
                                    gob.x = nextGx;
                                } else if (!checkObstacleCollision(gob.x - gob.size/2, nextGy - gob.size/2, gob.size, gob.size)) {
                                    gob.y = nextGy;
                                }
                            } else {
                                gob.x = nextGx; gob.y = nextGy;
                            }
                        } else if (playerInReach) {
                            if (Math.random() < 0.04) { 
                                const hit = applyPlayerDamage(gob.damage);
                                addFloatingText(pCenterX, player.y - 10, hit.absorbed ? "방어막" : hit.damage / 2, "red");
                            }
                        }
                    }

                    const moved = Math.hypot(gob.x - (gob.visualX ?? gob.x), gob.y - (gob.visualY ?? gob.y));
                    const running = gameState === "playing" && !isMenuOpen;
                    updateGoblinVisual(gob, motionDelta, running);
                    const visionEnabled = isVisionEnabled();
                    const hidden = visionEnabled && (typeof isMapTestPlay === "function" && isMapTestPlay()
                        ? !isMonsterVisibleToPlayer(gob, visionCenterX, visionCenterY,{rendering:true}) : !isInsidePlayerVision(gob.x, gob.y, pCenterX, pCenterY));
                    updateMonsterRipples(gob, moved, motionDelta, hidden, visionEnabled, running);
                    if (gameState === "playing" && hidden) return;

                    ctx.save();if(testViewer)clipMapTestHiddenSubject(ctx,{id:`gob:${gob.id}`,team:"opponents",actor:gob,scale:1});
                    else if(currentMap==="dungeon")UTUWall.clipActorBehindWalls(ctx,getDungeonWallGeometry(),gob.y,{x:gob.x-gob.size/2-5,y:gob.y-gob.size-35,w:gob.size+10,h:gob.size*2+40});
                    if (player.lockedTarget === gob) {
                        ctx.beginPath();
                        ctx.arc(gob.x, gob.y, gob.size / 2, 0, Math.PI * 2);
                        ctx.strokeStyle = "#ff3b30";
                        ctx.lineWidth = 3;
                        ctx.shadowColor = "rgba(255, 59, 48, 0.75)";
                        ctx.shadowBlur = 7;
                        ctx.setLineDash([]);
                        ctx.stroke();
                        ctx.shadowBlur = 0;
                    }

                    if (!drawGoblinSprite(ctx, gob)) {
                        // 이미지 로딩 전이나 실패 시 기존 표시를 유지합니다.
                        const hitPose = typeof getGoblinHitPose === "function" ? getGoblinHitPose(gob) : { tint: null, lean: 0 };
                        const footY = gob.y + gob.size / 2;
                        ctx.save();
                        ctx.translate(gob.x, footY);
                        ctx.rotate(hitPose.lean);
                        ctx.translate(-gob.x, -footY);
                        if (hitPose.tint === "red") ctx.fillStyle = "#ff3028";
                        else if (hitPose.tint === "white") ctx.fillStyle = "#ffffff";
                        else ctx.fillStyle = "#32CD32";
                        ctx.beginPath();
                        ctx.moveTo(gob.x, gob.y - gob.size / 2);
                        ctx.lineTo(gob.x - gob.size / 2, gob.y + gob.size / 2);
                        ctx.lineTo(gob.x + gob.size / 2, gob.y + gob.size / 2);
                        ctx.closePath();
                        ctx.fill();
                        ctx.strokeStyle = "#1b5e20";
                        ctx.lineWidth = 1.5;
                        ctx.stroke();
                        ctx.restore();
                    }

                    const tagY = gob.y - gob.size - 18;
                    ctx.fillStyle = "rgba(0, 0, 0, 0.6)"; ctx.fillRect(gob.x - 25, tagY, 50, 12);
                    ctx.fillStyle = "white"; ctx.font = "bold 9px sans-serif"; 
                    ctx.textAlign = "center"; ctx.textBaseline = "middle";
                    ctx.fillText(gob.name, gob.x, tagY + 6);
                    drawEnemyHearts(ctx, gob, now);
                    ctx.restore();
                });
            }

            // 필드 아이템 렌더링
            const FIELD_CELL_SIZE = 18; 
            const SHADOW_OFFSET_X = -5; 
            const SHADOW_OFFSET_Y = 3;  

            fieldItems.forEach(fItem => {
                const baseItem = ITEM_DB[fItem.baseId];
                if (!baseItem) return;
                const shape = getRotatedShape(baseItem.shape, fItem.rot);
                const h = shape.length, w = shape[0].length;
                const itemPixelW = w * FIELD_CELL_SIZE;
                const itemPixelH = h * FIELD_CELL_SIZE;
                const startX = fItem.x - itemPixelW / 2;
                const startY = fItem.y - itemPixelH / 2;

                const isTarget = (fItem === targetedFieldItem);
                const isError = (fItem.errorFlashTimer > 0);
                const drawFieldItem=ctx=>{ctx.save();

                ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
                for(let r = 0; r < h; r++) {
                    for(let c = 0; c < w; c++) {
                        if (shape[r][c] === 1) {
                            let shadowX = startX + c * FIELD_CELL_SIZE + SHADOW_OFFSET_X;
                            let shadowY = startY + r * FIELD_CELL_SIZE + SHADOW_OFFSET_Y;
                            ctx.fillRect(shadowX, shadowY, FIELD_CELL_SIZE, FIELD_CELL_SIZE);
                        }
                    }
                }

                for(let r = 0; r < h; r++) {
                    for(let c = 0; c < w; c++) {
                        if (shape[r][c] === 1) {
                            let bx = startX + c * FIELD_CELL_SIZE;
                            let by = startY + r * FIELD_CELL_SIZE;

                            ctx.fillStyle = baseItem.color;
                            ctx.fillRect(bx, by, FIELD_CELL_SIZE, FIELD_CELL_SIZE);

                            if (isError) {
                                ctx.strokeStyle = "#ff2222"; ctx.lineWidth = 2.5;
                            } else if (isTarget) {
                                ctx.strokeStyle = "#ffd700"; ctx.lineWidth = 2.5;
                            } else {
                                ctx.strokeStyle = "rgba(255, 255, 255, 0.4)"; ctx.lineWidth = 1;
                            }
                            ctx.strokeRect(bx, by, FIELD_CELL_SIZE, FIELD_CELL_SIZE);
                        }
                    }
                }

                ctx.save();
                ctx.font = isTarget ? "bold 12px sans-serif" : "11px sans-serif";
                ctx.textAlign = "center"; ctx.textBaseline = "bottom";
                ctx.fillStyle = isError ? "#ff4444" : (isTarget ? "#ffe066" : "rgba(255, 255, 255, 0.85)");
                ctx.shadowColor = "black"; ctx.shadowBlur = 3;
                ctx.fillText(baseItem.name, fItem.x, startY - 3);
                ctx.restore();
                ctx.restore();
                };
                if(hhView&&fItem.wallImpact)UTUWall.drawBehindHH(ctx,hhView,drawFieldItem,"background");else drawFieldItem(ctx);
            });

            for (let i = visualEffects.length - 1; i >= 0; i--) {
                let eff = visualEffects[i];
                ctx.save(); ctx.beginPath(); ctx.arc(eff.x, eff.y, eff.radius, 0, Math.PI * 2);
                ctx.fillStyle = eff.color; ctx.globalAlpha = eff.alpha; ctx.fill(); ctx.restore();
                eff.alpha -= 0.04; eff.timer--;
                if (eff.timer <= 0) visualEffects.splice(i, 1);
            }

            // 플레이어 조준 각도 및 바라보는 방향 계산
            let wMouseX = (mouseX / curZoom) + camera.x;
            let wMouseY = (mouseY / curZoom) + camera.y;
            const aimAngle = player.jump ? Math.atan2(player.jump.y, player.jump.x) : Math.atan2(wMouseY - pCenterY, wMouseX - pCenterX);
            updatePlayerFacing(aimAngle);
            const playerPose = getPlayerPose();
            const visualFacing = playerPose.facing;
            const weaponBehindPlayer = visualFacing.startsWith("up");
            // 연습장의 대기 자세는 캐릭터 방향 기준입니다. 점프는 출발 방향을 유지합니다.
            const weaponRestAngle = isPracticeRoom() ? getPlayerFacingAngle(player.jump?.facing || player.facing) : aimAngle;

            // 0. 걸을 때 통통 튀는 바운스(Bounce) 연산
            const isWalking = !playerPose.airborne && player.walkTimer > 0;
            const bounceY = -playerPose.height;

            const hideLocalPlayer=!!testViewer&&(!mapTestSubjectInVision(mapTestSubject("self"))||mapTestClimbHidden(testViewer));
            const clipLocalPlayer=!!testViewer&&(hideLocalPlayer||!mapTestMayReveal(testViewer,mapTestSubject("self")));
            function clipTestPlayer(){if(hideLocalPlayer){ctx.beginPath();ctx.rect(0,0,0,0);ctx.clip();}else clipMapTestHiddenSubject(ctx,mapTestSubject("self"));}
            if(clipLocalPlayer){ctx.save();clipTestPlayer();}

            // 1. 발밑 그림자 (원근감 및 입체감)
            ctx.save();
            ctx.beginPath();
            const shadowScale = playerPose.airborne ? Math.max(0.25, 1 - playerPose.height / PLAYER_JUMP.height * 0.45) :
                (isWalking ? Math.max(0.7, 1 - (Math.abs(bounceY) / 5) * 0.25) : 1);
            const characterScale = typeof getMapTestCharacterScale === "function" ? getMapTestCharacterScale() : 1;
            ctx.ellipse(pCenterX, pCenterY + 12 * characterScale, 14 * shadowScale * characterScale, 6 * shadowScale * characterScale, 0, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
            ctx.fill();
            ctx.restore();

            // [용병 돌프하 렌더링 함수]
            function renderDolpha() {
                if (typeof dolpha === "undefined") return;
                if (dolpha.currentMap !== currentMap) return;

                const dCenterX = dolpha.x + dolpha.width / 2;
                const dCenterY = dolpha.y + dolpha.height / 2;

                // 0. 보행 바운스 계산
                const isDolphaWalking = (typeof dolpha.walkTimer === "number" && dolpha.walkTimer > 0);
                const dBounceY = isDolphaWalking ? -Math.abs(Math.sin(dolpha.walkTimer)) * 4 : 0;

                // 1. 발밑 그림자
                ctx.save();
                ctx.beginPath();
                ctx.ellipse(dCenterX, dCenterY + 14, 13, 6, 0, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
                ctx.fill();
                ctx.restore();

                // 2. 공격 스윙 이펙트
                if (dolpha.attackTimer > 0) {
                    ctx.save();
                    ctx.beginPath();
                    const swingDir = (dolpha.facing === "left") ? -1 : 1;
                    ctx.arc(dCenterX + (swingDir * 16), dCenterY, 32, -Math.PI / 3, Math.PI / 3);
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
                    ctx.lineWidth = 4;
                    ctx.stroke();
                    ctx.restore();
                }

                // 3. 스프라이트 렌더링
                if (typeof dolphaSprites !== "undefined" && dolphaSprites.loaded) {
                    ctx.save();
                    ctx.imageSmoothingEnabled = false;

                    const renderH = dolpha.height || 46;
                    const footY = dCenterY + 14;
                    const drawY = footY - renderH + dBounceY;

                    if (dolpha.facing === "down") {
                        const renderW = Math.round(renderH * (340 / 735)); // 약 21px
                        ctx.drawImage(dolphaSprites.down, dCenterX - renderW / 2, drawY, renderW, renderH);
                    } else if (dolpha.facing === "up") {
                        const renderW = Math.round(renderH * (315 / 735)); // 약 20px
                        ctx.drawImage(dolphaSprites.up, dCenterX - renderW / 2, drawY, renderW, renderH);
                    } else if (dolpha.facing === "right") {
                        const renderW = Math.round(renderH * (260 / 735)); // 약 16px
                        ctx.drawImage(dolphaSprites.side, dCenterX - renderW / 2, drawY, renderW, renderH);
                    } else if (dolpha.facing === "left") {
                        const renderW = Math.round(renderH * (260 / 735)); // 약 16px
                        ctx.save();
                        ctx.translate(dCenterX, 0);
                        ctx.scale(-1, 1);
                        ctx.drawImage(dolphaSprites.side, -renderW / 2, drawY, renderW, renderH);
                        ctx.restore();
                    }
                    ctx.restore();
                } else {
                    ctx.save();
                    ctx.fillStyle = "#8B4513";
                    ctx.fillRect(dolpha.x, dolpha.y, dolpha.width, dolpha.height);
                    ctx.restore();
                }

                // 4. 머리 위 이름표 및 체력바
                ctx.save();
                const tagY = dCenterY - dolpha.height / 2 - 16;
                ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
                ctx.fillRect(dCenterX - 35, tagY, 70, 14);
                ctx.fillStyle = dolpha.isFollowing ? "#4ade80" : "#facc15";
                ctx.font = "bold 10px sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("[용병] 돌프하", dCenterX, tagY + 7);

                // 던전에서 동행 중일 때 체력 게이지
                if (currentMap === "dungeon" && dolpha.isFollowing) {
                    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
                    ctx.fillRect(dCenterX - 20, tagY + 16, 40, 3);
                    ctx.fillStyle = "#22c55e";
                    ctx.fillRect(dCenterX - 20, tagY + 16, 40 * Math.max(0, dolpha.hp / dolpha.maxHp), 3);
                }
                ctx.restore();
            }

            // [장착 무기 렌더링 함수]: 캐릭터 시선(up)에 따라 몸체 뒤/앞 레이어 분기 렌더링
            function renderEquippedWeapon() {
                const wpn = player.equipment?.mainWeapon;
                const isBowEquipped = wpn && (wpn.baseId === "bow_basic" || (typeof ITEM_DB !== "undefined" && ITEM_DB[wpn.baseId]?.weaponType === "bow"));

                if (isBowEquipped) {
                    // ★ 활(Bow) 무기 외형 렌더링
                    ctx.save();
                    ctx.translate(pCenterX, pCenterY + bounceY);
                    ctx.rotate(weaponRestAngle);
                    ctx.translate(playerRadius / characterScale + 8, 0);

                    // 활대 (갈색 우드 곡선)
                    ctx.beginPath();
                    ctx.arc(0, 0, 26, -Math.PI / 2.3, Math.PI / 2.3);
                    ctx.strokeStyle = "#8B5A2B";
                    ctx.lineWidth = 4;
                    ctx.stroke();

                    // 활시위 (연한 흰색)
                    const stringTopY = -Math.sin(Math.PI / 2.3) * 26;
                    const stringBotY = Math.sin(Math.PI / 2.3) * 26;
                    const stringX = Math.cos(Math.PI / 2.3) * 26;
                    
                    let pullX = stringX - 10;
                    if (typeof isBowCharging !== "undefined" && isBowCharging) {
                        pullX = stringX - 10 - (bowChargeRatio * 16);
                    } else if (attackTimer > 0) {
                        pullX = stringX - (attackTimer / 22) * 14;
                    }
                    ctx.beginPath();
                    ctx.moveTo(stringX, stringTopY);
                    ctx.lineTo(pullX, 0);
                    ctx.lineTo(stringX, stringBotY);
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    ctx.restore();

                    // ★ [활 차징 3색 게이지 바 렌더링]
                    const barW = 7;
                    const barH = 50;
                    const barX = pCenterX + playerRadius / characterScale + 10;
                    const barY = pCenterY - barH / 2;

                    ctx.save();
                    // 1. 게이지 바 배경 프레임
                    ctx.fillStyle = "rgba(15, 15, 20, 0.75)";
                    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
                    ctx.lineWidth = 1;
                    ctx.strokeRect(barX - 1, barY - 1, barW + 2, barH + 2);

                    // 2. 3구간 배경 (비활성 은은한 가이드 색상)
                    ctx.fillStyle = "rgba(231, 76, 60, 0.35)";
                    ctx.fillRect(barX, barY, barW, 10);
                    ctx.fillStyle = "rgba(46, 204, 113, 0.35)";
                    ctx.fillRect(barX, barY + 10, barW, 10);
                    ctx.fillStyle = "rgba(241, 196, 15, 0.35)";
                    ctx.fillRect(barX, barY + 20, barW, 30);

                    // 구분선
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
                    ctx.beginPath();
                    ctx.moveTo(barX, barY + 10); ctx.lineTo(barX + barW, barY + 10);
                    ctx.moveTo(barX, barY + 20); ctx.lineTo(barX + barW, barY + 20);
                    ctx.stroke();

                    // 3. 차징 진행 시 채워지는 게이지 바
                    const curRatio = (typeof bowChargeRatio !== "undefined") ? bowChargeRatio : 0;
                    if (curRatio > 0) {
                        const fillH = Math.min(barH, barH * curRatio);
                        const fillY = barY + barH - fillH;

                        let fillColor = "#FFD700";
                        if (curRatio >= 0.8) {
                            fillColor = "#FF3333";
                        } else if (curRatio >= 0.6) {
                            fillColor = "#00FF66";
                        }

                        if (curRatio >= 0.6 && curRatio < 0.8) {
                            ctx.shadowColor = "#00FF66";
                            ctx.shadowBlur = 8;
                        } else if (curRatio >= 0.8) {
                            ctx.shadowColor = "#FF3333";
                            ctx.shadowBlur = 8;
                        }

                        ctx.fillStyle = fillColor;
                        ctx.fillRect(barX, fillY, barW, fillH);

                        // 인디케이터 화살표
                        ctx.shadowBlur = 0;
                        ctx.fillStyle = "#ffffff";
                        ctx.beginPath();
                        ctx.moveTo(barX + barW + 1, fillY);
                        ctx.lineTo(barX + barW + 5, fillY - 3);
                        ctx.lineTo(barX + barW + 5, fillY + 3);
                        ctx.closePath();
                        ctx.fill();
                    }
                    ctx.restore();
                } else {
                    const weaponLength = 48, weaponWidth = 10;
                    
                    // 방향별 캐릭터 오른손 오프셋 계산 (bounceY 연동)
                    const handOffset = getPlayerHandOffset(visualFacing);
                    const handOffsetX = handOffset.x, handOffsetY = handOffset.y;

                    const handX = pCenterX + handOffsetX;
                    const handY = pCenterY + handOffsetY + bounceY;

                    let currentAngle = weaponRestAngle;
                    let isSwinging = (attackTimer > 0 && player.lastAttackAngle !== undefined);
                    let wristAngle = -Math.PI / 6; 

                    if (isSwinging) {
                        let progress = 1.0 - (attackTimer / 30);
                        let startAngle = player.lastAttackAngle - Math.PI / 3;
                        let endAngle = player.lastAttackAngle + Math.PI / 3;
                        currentAngle = startAngle + (endAngle - startAngle) * progress;
                        wristAngle = (-Math.PI / 6) * (1 - Math.sin(progress * Math.PI));

                        ctx.beginPath();
                        ctx.arc(handX, handY, weaponLength, startAngle, currentAngle);
                        ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
                        ctx.lineWidth = 15;
                        ctx.stroke();
                    }

                    // 검(주무기)을 장착하고 있을 때만 손에 무기 외형 렌더링
                    if (wpn) {
                        const itemData = (typeof ITEM_DB !== "undefined") ? ITEM_DB[wpn.baseId] : null;
                        const iconPath = wpn.icon || itemData?.icon;
                        const wpnImg = (typeof getItemImage === "function" && iconPath) ? getItemImage(iconPath) : null;

                        ctx.save();
                        ctx.translate(handX, handY);
                        ctx.rotate(currentAngle);
                        ctx.rotate(wristAngle);

                        if (wpnImg && wpnImg.complete && wpnImg.naturalWidth > 0) {
                            // 원본 세로 비율 1:3.13, 전체 높이 50px, 가로폭 16px
                            const drawH = 50;
                            const drawW = 16;
                            // 손잡이(자루) 중심 위치: 이미지 상단 가죽 손잡이 중심 (8px)
                            const gripY = 8;

                            // 세로 이미지의 아래쪽(칼끝)이 조준 방향(+X축)을 향하도록 -90도(반시계) 회전
                            ctx.rotate(-Math.PI / 2);
                            ctx.drawImage(wpnImg, -drawW / 2, -gripY, drawW, drawH);
                        } else {
                            // 폴백 (이미지 없거나 로딩 중일 때 기본 막대기)
                            ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
                            ctx.fillRect(0, -weaponWidth / 2, weaponLength, weaponWidth);
                            ctx.strokeStyle = "red";
                            ctx.lineWidth = 1.5;
                            ctx.strokeRect(0, -weaponWidth / 2, weaponLength, weaponWidth);
                        }

                        // 오른손 주먹(칼 손잡이를 쥔 손)
                        ctx.beginPath();
                        ctx.arc(0, 0, 4, 0, Math.PI * 2);
                        ctx.fillStyle = "white";
                        ctx.fill();
                        ctx.strokeStyle = "black";
                        ctx.lineWidth = 1.5;
                        ctx.stroke();

                        ctx.restore();
                    }
                } // isBowEquipped else 종료
            }

            // [Z-Order 1]: 캐릭터가 뒤돌아 서 있을 때는 몸체보다 무기를 먼저(등 뒤 레이어) 렌더링
            if (weaponBehindPlayer && gameState === "playing") {
                withPlayerBodyTransform(ctx, pCenterX, pCenterY, playerPose, renderEquippedWeapon);
            }

            // 2. 플레이어 캐릭터 스프라이트 렌더링
            if (typeof playerSprites !== "undefined" && playerSprites.loaded) {
                ctx.save();
                ctx.imageSmoothingEnabled = false; // 도트 픽셀 아트 선명도 유지

                withPlayerBodyTransform(ctx, pCenterX, pCenterY, playerPose,
                    () => drawPlayerSprite(ctx, pCenterX, pCenterY, playerPose));
                ctx.restore();
            } else {
                // 스프라이트 로딩 전 폴백 (기존 원형)
                ctx.beginPath();
                ctx.arc(player.x, player.y, playerRadius, 0, Math.PI * 2);
                ctx.fillStyle = "#00a2ff"; 
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = "#004488"; 
                ctx.stroke();
            }
            if(clipLocalPlayer)ctx.restore();

            // [MOD-012: 용병 돌프하 렌더링]
            renderDolpha();

            // 무기 및 조준선 렌더링
            if (gameState === "playing") {

                // [원거리 화살 투사체 렌더링]
                if (typeof projectiles !== "undefined" && projectiles.length) {
                    const drawArrows=ctx=>projectiles.forEach(p => {
                        ctx.save();
                        ctx.translate(p.x, p.y);
                        ctx.rotate(p.angle);
                        
                        // 화살대 (갈색)
                        ctx.strokeStyle = "#8B5A2B";
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.moveTo(-15, 0);
                        ctx.lineTo(15, 0);
                        ctx.stroke();

                        // 화살촉 (은색 메탈)
                        ctx.fillStyle = "#E0E0E0";
                        ctx.beginPath();
                        ctx.moveTo(17, 0);
                        ctx.lineTo(9, -5);
                        ctx.lineTo(9, 5);
                        ctx.closePath();
                        ctx.fill();

                        // 화살 깃털 (흰색)
                        ctx.fillStyle = "white";
                        ctx.beginPath();
                        ctx.moveTo(-15, 0);
                        ctx.lineTo(-21, -4);
                        ctx.lineTo(-13, 0);
                        ctx.lineTo(-21, 4);
                        ctx.closePath();
                        ctx.fill();

                        ctx.restore();
                    });
                    if(hhView)UTUWall.drawBehindHH(ctx,hhView,drawArrows,"background");else drawArrows(ctx);
                }

                // [Z-Order 2]: 정면이나 측면을 볼 때는 무기를 캐릭터 몸체 앞(나중에)에 렌더링
                if (!weaponBehindPlayer) {
                    if(clipLocalPlayer){ctx.save();clipTestPlayer();}
                    withPlayerBodyTransform(ctx, pCenterX, pCenterY, playerPose, renderEquippedWeapon);
                    if(clipLocalPlayer)ctx.restore();
                }
            }

            if(testViewer)drawMapTestActors(ctx);
            if(hhView)UTUWall.drawHHLayer(ctx,hhView.foreground);
            if(testViewer&&wallFrame){
                const subject=mapTestSubject("self");ctx.save();
                if(!hideLocalPlayer&&(clipMapTestClimbFront(ctx,subject,wallFrame)||clipMapTestFrontSubject(ctx,subject,wallFrame))){
                    if(clipLocalPlayer)clipTestPlayer();
                    if(weaponBehindPlayer&&gameState==="playing")withPlayerBodyTransform(ctx,pCenterX,pCenterY,playerPose,renderEquippedWeapon);
                    if(typeof playerSprites!=="undefined"&&playerSprites.loaded)withPlayerBodyTransform(ctx,pCenterX,pCenterY,playerPose,()=>drawPlayerSprite(ctx,pCenterX,pCenterY,playerPose));
                    else{ctx.beginPath();ctx.arc(player.x,player.y,playerRadius,0,Math.PI*2);ctx.fillStyle="#00a2ff";ctx.fill();}
                    if(!weaponBehindPlayer&&gameState==="playing")withPlayerBodyTransform(ctx,pCenterX,pCenterY,playerPose,renderEquippedWeapon);
                }
                ctx.restore();drawMapTestActors(ctx,wallFrame);drawMapTestFrontGoblins(ctx,wallFrame,visionCenterX,visionCenterY);
            }
            if(testViewer)drawMapTestProbes(ctx,hhView);

            // ★ [던전 60도 부채꼴 시야각 제한 및 암흑 마스킹 효과 (투명도 부여: 0.75)]
            if (isVisionEnabled() && gameState === "playing") {
                ctx.save();
                // 1. 전체 화면을 덮는 외부 사각형
                const curZoom = (typeof cameraZoom !== "undefined") ? cameraZoom : 1.0;
                const viewW = canvas.width / curZoom;
                const viewH = canvas.height / curZoom;
                const pad = 200;
                const walls = getVisionWalls();
                const visionOrigin = getPlayerVisionOrigin(visionCenterX, visionCenterY, walls);
                const polygon = walls.length ? buildVisionPolygon(visionOrigin.x, visionOrigin.y, walls, Math.hypot(viewW, viewH) + pad * 4) : null;
                const fovRadius = VISION_DISTANCE;
                const fovHalfAngle = VISION_HALF_ANGLE;
                const curAimAngle = getVisionAimAngle(visionCenterX, visionCenterY);
                // 어둠을 한 장으로 만든 후 벽에 가려지지 않은 조명 영역만 지운다.
                if (visionMaskCanvas.width !== canvas.width || visionMaskCanvas.height !== canvas.height) {
                    visionMaskCanvas.width = canvas.width;
                    visionMaskCanvas.height = canvas.height;
                }
                const mask = visionMaskContext;
                mask.setTransform(1, 0, 0, 1, 0, 0);
                mask.clearRect(0, 0, canvas.width, canvas.height);
                mask.globalCompositeOperation = "source-over";
                mask.fillStyle = "rgba(6, 6, 12, 0.75)";
                mask.fillRect(0, 0, canvas.width, canvas.height);
                mask.save();
                mask.setTransform(ctx.getTransform());
                if (polygon) { mask.beginPath(); traceVisionPolygon(mask, polygon); mask.clip(); }
                mask.globalCompositeOperation = "destination-out";
                mask.fillStyle = "#000";
                mask.beginPath();
                mask.moveTo(visionCenterX, visionCenterY);
                mask.arc(visionCenterX, visionCenterY, fovRadius, curAimAngle - fovHalfAngle, curAimAngle + fovHalfAngle);
                mask.closePath();
                mask.fill();
                mask.beginPath();
                mask.arc(visionCenterX, visionCenterY, VISION_NEAR_RADIUS * (testViewer?.scale??characterScale), 0, Math.PI * 2);
                mask.fill();
                mask.restore();
                if(testViewer&&mapTestState.testWallEntries){
                    mask.save();mask.setTransform(ctx.getTransform());mask.beginPath();mask.moveTo(visionCenterX,visionCenterY);
                    mask.arc(visionCenterX,visionCenterY,fovRadius,curAimAngle-fovHalfAngle,curAimAngle+fovHalfAngle);mask.closePath();
                    const near=VISION_NEAR_RADIUS*testViewer.scale;mask.moveTo(visionCenterX+near,visionCenterY);mask.arc(visionCenterX,visionCenterY,near,0,Math.PI*2);mask.clip();
                    mask.globalCompositeOperation="destination-out";mask.fillStyle="#000";
                    for(const entry of mapTestState.testWallEntries){const cut=entry.frame.cut;
                        if(!entry.visible||entry.subject.id===testViewer.id||!cut||!isWithinPlayerVisionCone(entry.subject.actor.x,entry.subject.actor.y,visionCenterX,visionCenterY))continue;
                        mask.beginPath();mask.arc(cut.x,cut.y,cut.radius,0,Math.PI*2);mask.fill();
                    }
                    mask.restore();
                }
                // 벽과 겹친 자기 캐릭터는 시야 가림에 묻히지 않도록 한다.
                if (visionOrigin.x !== visionCenterX || visionOrigin.y !== visionCenterY) {
                    const body = testViewer?mapTestSubjectGeometry(testViewer).body:getPlayerDamageHitbox(pCenterX, pCenterY, characterScale);
                    mask.save();
                    mask.setTransform(ctx.getTransform());
                    mask.globalCompositeOperation = "destination-out";
                    mask.fillStyle = "#000";
                    mask.fillRect(body.x, body.y, body.w, body.h);
                    mask.restore();
                }
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.drawImage(visionMaskCanvas, 0, 0);
                ctx.restore();

                if (polygon) {
                    ctx.save();
                    ctx.beginPath(); traceVisionPolygon(ctx, polygon); ctx.clip();
                }

                // 시야 부채꼴 빛 테두리
                ctx.strokeStyle = "rgba(255, 230, 160, 0.25)";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(visionCenterX, visionCenterY, fovRadius, curAimAngle - fovHalfAngle, curAimAngle + fovHalfAngle);
                ctx.stroke();

                if (polygon) ctx.restore();

                ctx.restore();
            }

            if (gameState === "playing" && isVisionEnabled()) {
                for (const gob of getCombatEnemies()) if (gob.active) drawMonsterRipples(ctx, gob);
            }

            if(gameState === "playing" && typeof isMapTestPlay === "function" && isMapTestPlay()) {
                drawMapTestHitboxes(ctx,curZoom,viewW,viewH);
            }

            for (let i = floatingTexts.length - 1; i >= 0; i--) {
                let ft = floatingTexts[i];
                ctx.fillStyle = ft.color; ctx.globalAlpha = ft.alpha;
                ctx.font = "bold 16px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
                ctx.fillText(ft.text, ft.x, ft.y);
                ft.y -= 1; ft.alpha -= 0.03; ft.timer--;
                if (ft.timer <= 0) floatingTexts.splice(i, 1); 
            }
            ctx.globalAlpha = 1.0; 

            ctx.restore(); 

            // 체력, 추가 하트, 방어막 및 스태미나 HUD.
            drawHealthHud(ctx, 10, 10);

            requestAnimationFrame(gameLoop);
        }
        // [MOD-018-END]

// [MOD-023: 인트로 퀵슬롯 깜빡임 방지 즉시 실행]
(function hideVpadInstantly() {
    const vpad = document.getElementById("vpad-container");
    if (vpad && (gameState === "title" || gameState === "login" || gameState === "intro" || gameState === "lobby")) {
        vpad.style.display = "none";
    }
})();

// [MOD-019: 메인 실행부 킥오프]
gameLoop();
