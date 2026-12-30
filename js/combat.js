// [MOD-015: 전투 연산 로직]
// [MOD-015-0: 타격 이펙트 및 플로팅 텍스트 유틸리티]
function addFloatingText(x, y, text, color) {
    floatingTexts.push({ x: x + (Math.random() * 20 - 10), y: y - 10, text: text, color: color, alpha: 1.0, timer: 30 });
}

function addVisualEffect(x, y, radius, color) {
    visualEffects.push({ x: x, y: y, radius: radius, color: color, alpha: 0.6, timer: 15 });
}

player.width = 44;
player.height = 44;

// [활 장착 시 퀵슬롯 가운데 위 화살 수량 표시 UI 갱신]
function updateArrowCountUI() {
    const el = document.getElementById("arrow-count-display");
    if (!el) return;

    if (typeof player === "undefined" || !player.equipment) {
        el.style.display = "none";
        return;
    }

    const wpn = player.equipment.mainWeapon;
    const isBow = wpn && (wpn.baseId === "bow_basic" || (typeof ITEM_DB !== "undefined" && ITEM_DB[wpn.baseId]?.weaponType === "bow"));

    if (!isBow) {
        el.style.display = "none";
        return;
    }

    const totalArrows = typeof getTotalArrowCount === "function" ? getTotalArrowCount() : 0;
    el.style.display = "block";
    el.innerText = typeof isPracticeRoom === "function" && isPracticeRoom() ? "연습용 화살: 무제한" : `🏹 화살: ${totalArrows}개`;

    if (totalArrows <= 0) {
        el.classList.add("empty-arrow");
    } else {
        el.classList.remove("empty-arrow");
    }
}
window.updateArrowCountUI = updateArrowCountUI;

// [활 차징 공격 시스템]
function startBowCharging() {
    if (gameState !== "playing" || player.jump || (typeof mapTestClimbLocked==='function'&&mapTestClimbLocked())) return false;
    const wpn = player.equipment?.mainWeapon;
    const isBow = wpn && (wpn.baseId === "bow_basic" || (typeof ITEM_DB !== "undefined" && ITEM_DB[wpn.baseId]?.weaponType === "bow"));
    if (!isBow) return false;

    const totalArrows = typeof getTotalArrowCount === "function" ? getTotalArrowCount() : 0;
    if (totalArrows <= 0) {
        if (typeof addFloatingText === "function") {
            addFloatingText(player.x, player.y - 30, "화살이 없습니다!", "red");
        }
        return false;
    }

    isBowCharging = true;
    bowChargeTime = 0;
    bowChargeRatio = 0;
    return true;
}
window.startBowCharging = startBowCharging;

function cancelBowCharging() {
    isBowCharging = false;
    bowChargeTime = 0;
    bowChargeRatio = 0;
}
window.cancelBowCharging = cancelBowCharging;

function releaseBowShot(wMouseX, wMouseY) {
    if (player.jump || (typeof mapTestClimbLocked==='function'&&mapTestClimbLocked())) { cancelBowCharging(); return false; }
    if (!isBowCharging) return false;

    const wpn = player.equipment?.mainWeapon;
    const isBow = wpn && (wpn.baseId === "bow_basic" || (typeof ITEM_DB !== "undefined" && ITEM_DB[wpn.baseId]?.weaponType === "bow"));
    if (!isBow) {
        cancelBowCharging();
        return false;
    }

    const ratio = Math.min(1.0, bowChargeRatio);
    isBowCharging = false;
    bowChargeTime = 0;
    bowChargeRatio = 0;

    const pCenterX = player.x + player.width / 2;
    const pCenterY = player.y + player.height / 2;
    const clickAngle = Math.atan2(wMouseY - pCenterY, wMouseX - pCenterX);

    // ★ 구간 3: 5분의 5 (0.80 ~ 1.00) = 빨간색 실패 구간!
    if (ratio >= 0.8) {
        if (typeof addFloatingText === "function") {
            addFloatingText(player.x, player.y - 30, "공격 실패!", "#ff3333");
        }
        attackTimer = 15;
        player.lastAttackAngle = clickAngle;
        return false;
    }

    // 화살 유무 재확인
    const totalArrows = typeof getTotalArrowCount === "function" ? getTotalArrowCount() : 0;
    if (totalArrows <= 0) {
        if (typeof addFloatingText === "function") {
            addFloatingText(player.x, player.y - 30, "화살이 없습니다!", "red");
        }
        return false;
    }

    // 화살 1개 소모
    if (typeof consumeArrow === "function") consumeArrow();

    attackTimer = 20;
    player.lastAttackAngle = clickAngle;

    // 주무기 소켓에서 인챈트 확인 (homing, split 검사)
    let hasHoming = false, hasSplit = false;
    if (wpn && Array.isArray(wpn.sockets)) {
        hasHoming = wpn.sockets.some(s => {
            if (!s) return false;
            let bId = typeof s === "string" ? s : s.baseId;
            return bId === 'scroll_homing' || ITEM_DB[bId]?.enchantEffect?.type === 'homing';
        });
        hasSplit = wpn.sockets.some(s => {
            if (!s) return false;
            let bId = typeof s === "string" ? s : s.baseId;
            return bId === 'scroll_split' || ITEM_DB[bId]?.enchantEffect?.type === 'split';
        });
    }

    let arrowSpeed = 14;
    let maxDist = 380;
    let arrowDmg = attackToHealthDamage(getPlayerAttack());
    let effectColor = "#FFD700";

    // ★ 구간 2: 5분의 4 (0.60 ~ 0.80) = 녹색 퍼펙트 구간!
    if (ratio >= 0.6) {
        arrowSpeed = 24;
        maxDist = 650;
        arrowDmg = attackToHealthDamage(getPlayerAttack() * HEALTH_RULES.perfectBowMultiplier);
        effectColor = "#00FF66";
        if (typeof addFloatingText === "function") {
            addFloatingText(player.x, player.y - 35, "PERFECT SHOT!", "#00FF66");
        }
    } else {
        // ★ 구간 1: 5분의 3 (0.00 ~ 0.60) = 노란색 약한 공격 구간
        arrowSpeed = 14;
        maxDist = 380;
        arrowDmg = attackToHealthDamage(getPlayerAttack());
        effectColor = "#FFD700";
    }

    if (typeof projectiles !== "undefined") {
        // 1. 메인 화살 생성 (isPickable: true -> 빗나가거나 사거리 다하면 필드 회수 가능!)
        projectiles.push({
            type: "arrow",
            x: pCenterX + Math.cos(clickAngle) * 20,
            y: pCenterY + Math.sin(clickAngle) * 20,
            launchX: pCenterX, launchY: pCenterY,
            vx: Math.cos(clickAngle) * arrowSpeed,
            vy: Math.sin(clickAngle) * arrowSpeed,
            angle: clickAngle,
            traveled: 0,
            maxDist: maxDist,
            damage: arrowDmg,
            isHoming: hasHoming,
            isPickable: true // 땅에 박혀 줍기 가능!
        });

        // 2. [분열] 인챈트: 부채꼴 좌우 2발 추가 발사
        if (hasSplit) {
            [-0.24, 0.24].forEach(spread => {
                const spAngle = clickAngle + spread;
                projectiles.push({
                    type: "arrow",
                    x: pCenterX + Math.cos(spAngle) * 20,
                    y: pCenterY + Math.sin(spAngle) * 20,
                    launchX: pCenterX, launchY: pCenterY,
                    vx: Math.cos(spAngle) * arrowSpeed,
                    vy: Math.sin(spAngle) * arrowSpeed,
                    angle: spAngle,
                    traveled: 0,
                    maxDist: maxDist,
                    damage: Math.max(1, Math.round(arrowDmg * 0.85)),
                    isHoming: hasHoming,
                    isPickable: false // ★ 분열로 늘어난 화살은 주울 수 없음!
                });
            });
        }
    }

    if (typeof addVisualEffect === "function") {
        addVisualEffect(pCenterX, pCenterY, ratio >= 0.6 ? 24 : 14, effectColor);
    }
    return true;
}
window.releaseBowShot = releaseBowShot;

// [좌클릭 기본 공격 로직: 근접 무기(검/도끼/지팡이)]
function executeBasicAttack(wMouseX, wMouseY) {
    if (gameState !== "playing" || player.jump || (typeof mapTestClimbLocked==='function'&&mapTestClimbLocked())) return false;
    if (typeof attackTimer !== 'undefined' && attackTimer > 0) return false;

    const wpn = player.equipment?.mainWeapon;
    const isBow = wpn && (wpn.baseId === "bow_basic" || (typeof ITEM_DB !== "undefined" && ITEM_DB[wpn.baseId]?.weaponType === "bow"));
    if (isBow) {
        // 활은 차징 릴리즈 시스템으로 동작
        return false;
    }

    const pCenterX = player.x + player.width / 2;
    const pCenterY = player.y + player.height / 2;
    const clickAngle = Math.atan2(wMouseY - pCenterY, wMouseX - pCenterX);

    attackTimer = 30; // 스윙 애니메이션 및 기본 공격 쿨타임 (30프레임 = 0.5초)
    player.lastAttackAngle = clickAngle;

    const baseRange = 85;
    const totalDmg = attackToHealthDamage(getPlayerAttack());

    // 던전 고블린 적중 판정 (사거리 내 + 마우스 부채꼴 방향 판정)
    if (getCombatEnemies().length) {
        const gobList = getCombatEnemies();
        gobList.forEach(gob => {
            if (!gob.active) return;
            const dist = Math.hypot(gob.x - pCenterX, gob.y - pCenterY);
            if (dist <= baseRange + gob.size / 2) {
                let angleToGob = Math.atan2(gob.y - pCenterY, gob.x - pCenterX);
                let diffAngle = Math.abs(clickAngle - angleToGob);
                if (diffAngle > Math.PI) diffAngle = 2 * Math.PI - diffAngle;

                if (diffAngle < Math.PI * 0.45 || player.lockedTarget === gob) {
                    applyDamageToGoblin(totalDmg, gob);
                }
            }
        });
    }
    return true;
}

// [MOD-015-4: 타격 및 경험치/레벨업 로직]
function applyDamageToGoblin(dmg, targetGob, hitOptions = {}) {
    let gob = targetGob || getCombatEnemies()[0];
    if (!gob || !gob.active) return;
    markEnemyHealthVisible(gob);
    if (gob.testMap && typeof isMapTestPlay === "function" && isMapTestPlay()) { damageMapTestGoblin(dmg, gob, hitOptions); return; }
    if (gob.practice) { damagePracticeMonster(dmg, gob, hitOptions); return; }

    gob.hp -= dmg;
    addFloatingText(gob.x, gob.y - gob.size, dmg / 2, "orange"); // 공격력 단위로 표시
    if (gob.hp > 0 && typeof triggerGoblinHitVisual === "function") {
        triggerGoblinHitVisual(gob, hitOptions);
    }
    
    // 고블린 체력 소진 시 미로 통로 랜덤 위치에 리스폰 및 경험치 처리
    if (gob.hp <= 0) {
        gob.hp = gob.maxHp;
        gob.healthVisibleUntil = 0;
        
        // 미로 스폰 포인트 목록에서 랜덤 선택
        if (typeof GOBLIN_SPAWN_POINTS !== "undefined" && GOBLIN_SPAWN_POINTS.length > 0) {
            const randPt = GOBLIN_SPAWN_POINTS[Math.floor(Math.random() * GOBLIN_SPAWN_POINTS.length)];
            gob.x = randPt.x + (Math.random() * 40 - 20);
            gob.y = randPt.y + (Math.random() * 40 - 20);
        } else {
            gob.x = Math.random() * 800 + 1100;
            gob.y = Math.random() * 800 + 1100;
        }
        
        if (player.lockedTarget === gob) {
            player.lockedTarget = null; // 죽었으므로 락온 해제
        }

        player.exp += gob.expReward;
        // 경험치 임계치 도달 시 레벨업 및 상태 풀 회복
        if (player.exp >= player.maxExp) {
            player.level++;
            player.exp -= player.maxExp;
            player.maxExp = Math.floor(player.maxExp * 1.5); // 다음 요구 경험치 1.5배 증가
            player.currentHp = player.maxHp;
            player.currentStamina = player.maxStamina;
            player.currentMana = player.maxMana;
            addFloatingText(player.x, player.y - 30, "LEVEL UP!", "gold");
        }
    }
}

setTimeout(() => {
    if (typeof updateQuickSlotUI === "function") updateQuickSlotUI();
    if (typeof updateArrowCountUI === "function") updateArrowCountUI();
}, 100); // 로드 시 UI 강제 갱신
// [MOD-015-END]
