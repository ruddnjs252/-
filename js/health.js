// 체력 단위: 하트 1개 = 내부 체력 2, 공격력 0.5 = 내부 피해 1.
const HEALTH_RULES = Object.freeze({
    startingHearts: 5,
    goblinHearts: 3,
    baseAttack: 0.5,
    goblinAttack: 0.5, // 개발용 공격력: 하트 반 칸.
    enemyHealthVisibleMs: 2000,
    // TODO: 기획 확정 필요 — 보호 없는 갑옷, 강한 타격, 노란 하트 한도.
    defaultShieldHits: 1,
    maxBonusHeartsPerBaseHeart: 1,
    // TODO: 기획 확정 필요 — 검 이외 무기 및 활 차징의 개발용 공격력.
    otherWeaponAttack: 0.5,
    perfectBowMultiplier: 2,
    strengthEnchantAttackPerPoint: 0.1
});

const EQUIPMENT_GRADES = Object.freeze({
    common: { name: "일반", slots: 1 },
    uncommon: { name: "고급", slots: 2 },
    rare: { name: "레어", slots: 3 },
    epic: { name: "에픽", slots: 4 },
    legendary: { name: "레전드", slots: 5 }
});

function getProtectionLevel(item) {
    let level = 0;
    for (const socket of item?.sockets || []) {
        const id = typeof socket === "string" ? socket : socket?.baseId;
        if (ITEM_DB[id]?.enchantEffect?.type === "protection") {
            level = Math.max(level, typeof socket === "string" ? 1 : (socket.level || 1));
        }
    }
    return Math.min(5, Math.max(0, level));
}

function getArmorShields(item) {
    const base = item && ITEM_DB[item.baseId];
    if (!base || base.equipSlot !== "chest") return [];
    // TODO: 기획 확정 필요 — 철갑옷의 방어막 3개는 등급·소켓과 별도인 개발용 예외.
    const count = base.devShieldCount ?? EQUIPMENT_GRADES[base.grade]?.slots ?? 0;
    const maxHits = getProtectionLevel(item) || HEALTH_RULES.defaultShieldHits;
    if (!Array.isArray(item.shields)) {
        item.shields = Array.from({ length: count }, () => ({ remaining: maxHits, maxHits }));
    }
    for (const shield of item.shields) {
        if (shield.maxHits !== maxHits) {
            const damageTaken = Math.max(0, shield.maxHits - shield.remaining);
            // 깨진 방어막을 인챈트 변경으로 수리할 수는 없습니다.
            shield.remaining = shield.remaining <= 0 ? 0 : Math.max(1, maxHits - damageTaken);
            shield.maxHits = maxHits;
        }
    }
    return item.shields;
}

function hasWorkingArmor(item) {
    return getArmorShields(item).some(shield => shield.remaining > 0);
}

function getPlayerAttack() {
    const weapon = player.equipment?.mainWeapon;
    const base = weapon && ITEM_DB[weapon.baseId];
    let attack = HEALTH_RULES.baseAttack + (base ? (base.attack ?? HEALTH_RULES.otherWeaponAttack) : 0);
    // TODO: 기획 확정 필요 — 기존 힘 인챈트가 작동하도록 공격력으로 임시 환산.
    for (const socket of weapon?.sockets || []) {
        const id = typeof socket === "string" ? socket : socket?.baseId;
        const effect = ITEM_DB[id]?.enchantEffect;
        if (effect?.stat === "str" && Number.isFinite(effect.value)) {
            attack += effect.value * (typeof socket === "string" ? 1 : (socket.level || 1)) * HEALTH_RULES.strengthEnchantAttackPerPoint;
        }
    }
    return attack;
}

function attackToHealthDamage(attack) {
    return Math.max(0, Math.round(attack * 2));
}

// 현재 총 체력과 별도로 각 하트에 남은 반 칸을 기억합니다.
// 서로 떨어진 방어막을 착용해도 피해가 엉뚱한 하트로 옮겨가지 않습니다.
function getPlayerHeartLayout() {
    const count = Math.ceil(player.maxHp / 2);
    if (!player.heartLayout) player.heartLayout = { red: [], yellow: [] };
    const layout = player.heartLayout;
    const sync = (cells, target, limitFor) => {
        while (cells.length < count) cells.push(0);
        // 하트 수가 바뀌더라도 남은 체력은 빈 칸에 다시 배치합니다.
        cells.length = count;
        let total = cells.reduce((sum, value) => sum + value, 0);
        if (total > target) {
            for (let i = count - 1; i >= 0 && total > target; i--) {
                const amount = Math.min(cells[i], total - target);
                cells[i] -= amount; total -= amount;
            }
        } else if (total < target) {
            for (let i = 0; i < count && total < target; i++) {
                const amount = Math.min(limitFor(i) - cells[i], target - total);
                if (amount > 0) { cells[i] += amount; total += amount; }
            }
        }
    };
    sync(layout.red, player.currentHp, i => Math.min(2, Math.max(0, player.maxHp - i * 2)));
    sync(layout.yellow, player.bonusHp || 0, () => 2);
    return layout;
}

function applyPlayerDamage(damage,options={}) {
    if (!Number.isFinite(damage) || damage <= 0) return { absorbed: false, damage: 0 };
    if(typeof mapTestClimbOnHit==='function')mapTestClimbOnHit(options);
    const armor = player.equipment?.chest;
    const shields = getArmorShields(armor);
    const layout = getPlayerHeartLayout();
    let remaining = damage;
    let dealt = 0;
    // 보호되지 않은 노란 하트, 빨간 하트 순으로 오른쪽부터 닳습니다.
    for (const type of ["yellow", "red"]) {
        for (let i = layout[type].length - 1; i >= 0 && remaining > 0; i--) {
            if (shields[i]?.remaining > 0) continue;
            const amount = Math.min(layout[type][i], remaining);
            if (amount <= 0) continue;
            layout[type][i] -= amount;
            if (type === "yellow") player.bonusHp -= amount;
            else player.currentHp -= amount;
            remaining -= amount;
            dealt += amount;
        }
    }
    // TODO: 기획 확정 필요 — 남은 피해를 같은 공격에서 방어막으로 넘기지 않습니다.
    if (dealt > 0) return { absorbed: false, damage: dealt };

    // 화면 오른쪽에 있는 방어막부터 차례대로 닳습니다.
    let shield = null;
    for (let i = shields.length - 1; i >= 0; i--) {
        if (shields[i].remaining > 0) { shield = shields[i]; break; }
    }
    if (shield) {
        // TODO: 기획 확정 필요 — 한 타격은 방어막 하나에만 적용하고 남은 피해는 넘기지 않습니다.
        shield.remaining = Math.max(0, shield.remaining - 1);
        if (!hasWorkingArmor(armor) && typeof updatePlayerTotalStats === "function") updatePlayerTotalStats();
        return { absorbed: true, broken: shield.remaining === 0, damage: 0 };
    }
    return { absorbed: false, damage: 0 };
}

function consumeHeartPickup(amount = 2) {
    const beforeRed = player.currentHp;
    const beforeBonus = player.bonusHp || 0;
    const red = Math.min(Math.max(0, player.maxHp - beforeRed), amount);
    player.currentHp += red;
    // TODO: 기획 확정 필요 — 초과 회복은 이어서 노란 하트로, 한도는 기본 하트당 1개.
    const bonusCap = player.maxHp * HEALTH_RULES.maxBonusHeartsPerBaseHeart;
    player.bonusHp = Math.min(bonusCap, beforeBonus + amount - red);
    return player.currentHp !== beforeRed || player.bonusHp !== beforeBonus;
}

function markEnemyHealthVisible(enemy, now = performance.now()) {
    enemy.healthVisibleUntil = now + HEALTH_RULES.enemyHealthVisibleMs;
}

function heartPath(context, x, y, size) {
    context.beginPath();
    context.moveTo(x + size / 2, y + size * .92);
    context.bezierCurveTo(x + size * .40, y + size * .78, x, y + size * .52, x, y + size * .27);
    context.bezierCurveTo(x, y, x + size * .34, y - size * .04, x + size / 2, y + size * .18);
    context.bezierCurveTo(x + size * .66, y - size * .04, x + size, y, x + size, y + size * .27);
    context.bezierCurveTo(x + size, y + size * .52, x + size * .60, y + size * .78, x + size / 2, y + size * .92);
    context.closePath();
}

function drawHeart(context, x, y, size, amount, fill, outline = "#62131b") {
    context.save();
    heartPath(context, x, y, size);
    context.fillStyle = "#30343e"; context.fill();
    if (amount > 0) {
        context.save();
        context.beginPath(); context.rect(x, y - 1, size * Math.min(1, amount / 2), size + 2); context.clip();
        heartPath(context, x, y, size); context.fillStyle = fill; context.fill();
        context.restore();
    }
    heartPath(context, x, y, size);
    context.strokeStyle = amount > 0 ? outline : "#79818f"; context.lineWidth = Math.max(1, size * .065); context.stroke();
    context.restore();
}

function healthHudHeight() {
    return 37 + Math.max(1, Math.ceil(Math.ceil(player.maxHp / 2) / 10)) * 24 +
        Math.max(1, Math.ceil(player.maxStamina / 10)) * 13 + 17;
}

function drawHealthHud(context, x, y) {
    const heartCount = Math.ceil(player.maxHp / 2);
    const layout = getPlayerHeartLayout();
    const columns = 10, size = 20, gap = 3;
    const heartRows = Math.max(1, Math.ceil(heartCount / columns));
    const staminaRows = Math.max(1, Math.ceil(player.maxStamina / 10));
    const height = healthHudHeight();
    context.save();
    context.fillStyle = "rgba(0, 0, 0, 0.75)"; context.fillRect(x, y, 250, height);
    context.fillStyle = "white"; context.font = "bold 13px sans-serif"; context.textAlign = "left"; context.textBaseline = "top";
    context.fillText(`[Lv.${player.level}] ${player.name}`, x + 10, y + 8);
    const armor = player.equipment?.chest;
    const shields = getArmorShields(armor);
    const colors = ["#aeb3bf", "#bd7445", "#e9ba3f", "#50a4f3", "#b65de1"];
    const color = colors[Math.max(0, (getProtectionLevel(armor) || 1) - 1)];
    for (let i = 0; i < heartCount; i++) {
        const hx = x + 10 + (i % columns) * (size + gap), hy = y + 29 + Math.floor(i / columns) * 24;
        drawHeart(context, hx, hy, size, layout.red[i] || 0, "#ec3543");
        const yellow = layout.yellow[i] || 0;
        if (yellow) drawHeart(context, hx + 5, hy + 5, 10, yellow, "#f5d35e", "#b38d20");
        const shield = shields[i];
        if (shield && shield.remaining > 0) {
            context.save();
            heartPath(context, hx - 2, hy - 2, size + 4);
            context.strokeStyle = color; context.lineWidth = 3; context.stroke();
            if (shield.remaining < shield.maxHits) {
                context.beginPath(); context.moveTo(hx + 10, hy + 1); context.lineTo(hx + 7, hy + 8); context.lineTo(hx + 12, hy + 11); context.lineTo(hx + 8, hy + 18);
                context.strokeStyle = "#222"; context.lineWidth = 1.5; context.stroke();
            }
            context.restore();
        }
    }
    const sy = y + 33 + heartRows * 24;
    for (let i = 0; i < player.maxStamina; i++) {
        context.beginPath(); context.arc(x + 15 + (i % 10) * 17, sy + Math.floor(i / 10) * 13, 5, 0, Math.PI * 2);
        context.fillStyle = i < player.currentStamina ? "#4bbcd9" : "#30343e"; context.fill();
        context.strokeStyle = "#a8d7e7"; context.lineWidth = 1; context.stroke();
    }
    const expY = sy + staminaRows * 13;
    context.fillStyle = "#202020"; context.fillRect(x + 10, expY, 200, 5);
    context.fillStyle = "#64cf62"; context.fillRect(x + 10, expY, 200 * (player.exp / player.maxExp), 5);
    context.restore();
}

function renderPreparationHealth() {
    const inventory = document.getElementById("inventoryUI");
    const canvas = document.getElementById("preparationHealthCanvas");
    if (!canvas || !inventory?.classList.contains("preparation-lobby")) return;
    const scale = 2;
    const heartCount = Math.ceil(player.maxHp / 2);
    const heartRows = Math.max(1, Math.ceil(heartCount / 10));
    const staminaRows = Math.max(1, Math.ceil(player.maxStamina / 10));
    const viewWidth = Math.min(250, Math.max(140, Math.min(heartCount, 10) * 23 + 15, Math.min(player.maxStamina, 10) * 17 + 15));
    const viewHeight = 8 + heartRows * 24 + staminaRows * 13;
    const hud = document.createElement("canvas");
    hud.width = 250 * scale;
    hud.height = healthHudHeight() * scale;
    const hudContext = hud.getContext("2d");
    if (!hudContext) return;
    hudContext.scale(scale, scale);
    drawHealthHud(hudContext, 0, 0);
    canvas.width = viewWidth * scale;
    canvas.height = viewHeight * scale;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.scale(scale, scale);
    // 게임 HUD에서 하트와 스태미나 부분을 그대로 가져와 준비창에 크게 표시합니다.
    context.drawImage(hud, 0, 25 * scale, viewWidth * scale, viewHeight * scale, 0, 0, viewWidth, viewHeight);
    const shields = getArmorShields(player.equipment?.chest);
    const remaining = shields.filter(shield => shield.remaining > 0).length;
    canvas.setAttribute("aria-label", `체력 ${player.currentHp / 2}/${player.maxHp / 2} 하트, 추가 체력 ${(player.bonusHp || 0) / 2} 하트, 방어막 ${remaining}/${shields.length}개, 스태미나 ${player.currentStamina}/${player.maxStamina}`);
}

function drawEnemyHearts(context, enemy, now) {
    if (!enemy.healthVisibleUntil || now >= enemy.healthVisibleUntil) return;
    const count = Math.ceil(enemy.maxHp / 2), size = 11, gap = 2;
    const start = enemy.x - count * (size + gap) / 2;
    const y = enemy.y - enemy.size - 34;
    for (let i = 0; i < count; i++) {
        drawHeart(context, start + i * (size + gap), y, size, Math.max(0, Math.min(2, enemy.hp - i * 2)), "#ef3645");
    }
}
