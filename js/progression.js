// [PROGRESSION: 플레이어 성장, 스탯 및 전직 시스템]

// [MOD-014: 캐릭터 생성(스탯 분배 및 직업 선택) 로직]
// [MOD-014-1: 육각형 레이더 차트 렌더링 (폭 150px 비율 초압축 최적화)]
function drawRadarChart(canvasId) {
    const rc = document.getElementById(canvasId);
    if (!rc) return;
    const rctx = rc.getContext("2d");
    
    const w = rc.width;
    const h = rc.height;
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2); 
    
    let maxR = 0;
    let fontSize = 12;
    let textOffset = 35;
    
    let labelsContainer = document.getElementById(canvasId + "_labels");
    if (labelsContainer) labelsContainer.innerHTML = "";
    
    if (canvasId === "infoRadarCanvas") {
        const inPreparation = document.getElementById("inventoryUI")?.classList.contains("preparation-lobby");
        maxR = inPreparation ? 110 : 52;
        fontSize = 10;
        textOffset = 18; 
    } else {
        maxR = (Math.min(w, h) / 2) - 35;
    }

    rctx.clearRect(0, 0, w, h);

    const labels = ["체력", "힘", "민첩", "마나", "지구력", "매력"];
    const statKeys = ["hp", "str", "dex", "mana", "stamina", "charm"];
    const total = 6;
    const angleStep = (Math.PI * 2) / total;

    // 1. 방사형 가이드라인 (동심원 4단계)
    rctx.strokeStyle = "#444";
    rctx.lineWidth = 1;
    for (let level = 1; level <= 4; level++) {
        const r = (maxR / 4) * level;
        rctx.beginPath();
        for (let i = 0; i < total; i++) {
            const angle = i * angleStep - Math.PI / 2;
            const x = cx + r * Math.cos(angle);
            const y = cy + r * Math.sin(angle);
            if (i === 0) rctx.moveTo(x, y);
            else rctx.lineTo(x, y);
        }
        rctx.closePath();
        rctx.stroke();
    }

    // 2. 축 선 그리기 및 HTML 라벨 배치
    rctx.strokeStyle = "#555";
    for (let i = 0; i < total; i++) {
        const angle = i * angleStep - Math.PI / 2;
        const x = cx + maxR * Math.cos(angle);
        const y = cy + maxR * Math.sin(angle);
        rctx.beginPath();
        rctx.moveTo(cx, cy);
        rctx.lineTo(x, y);
        rctx.stroke();

        let lx = cx + (maxR + textOffset) * Math.cos(angle);
        let ly = cy + (maxR + textOffset) * Math.sin(angle);

        if (canvasId === "infoRadarCanvas") {
            if (labelsContainer) {
                const span = document.createElement("span");
                span.innerText = labels[i];
                span.style.position = "absolute";
                span.style.fontSize = "10px";
                span.style.fontWeight = "bold";
                span.style.color = "#ccc";
                span.style.pointerEvents = "none";
                span.style.whiteSpace = "nowrap";

                let alignX = "-50%";
                let alignY = "-50%";

                if (i === 0) { ly += 6; }
                else if (i === 1) { alignX = "-100%"; lx -= 2; }
                else if (i === 2) { alignX = "-100%"; lx -= 2; }
                else if (i === 3) { ly -= 6; }
                else if (i === 4) { alignX = "0%"; lx += 2; }
                else if (i === 5) { alignX = "0%"; lx += 2; }

                // 캔버스 내부 좌표를 화면에 표시되는 크기에 맞춰 변환합니다.
                const displayWidth = rc.clientWidth || 150;
                const displayHeight = rc.clientHeight || 205;
                span.style.left = `${lx * displayWidth / w}px`;
                span.style.top = `${ly * displayHeight / h}px`;
                span.style.transform = `translate(${alignX}, ${alignY})`;
                labelsContainer.appendChild(span);
            }
        } else {
            rctx.fillStyle = "#aaa";
            rctx.font = `${fontSize}px sans-serif`;
            rctx.textAlign = "center";
            rctx.textBaseline = "middle";
            rctx.fillText(labels[i], lx, ly);
        }
    }

    // 3. 실제 스탯 다각형 그리기
    const currentStats = player.stats;
    const maxStatValue = 20;

    rctx.fillStyle = "rgba(0, 255, 204, 0.4)";
    rctx.strokeStyle = "#00ffcc";
    rctx.lineWidth = 2;

    rctx.beginPath();
    for (let i = 0; i < total; i++) {
        const angle = i * angleStep - Math.PI / 2;
        const val = currentStats[statKeys[i]] || 3;
        const ratio = Math.min(val / maxStatValue, 1.0);
        const r = maxR * Math.max(ratio, 0.1);
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);

        if (i === 0) rctx.moveTo(x, y);
        else rctx.lineTo(x, y);
    }
    rctx.closePath();
    rctx.fill();
    rctx.stroke();
}
// [MOD-014-1-END]

// [MOD-014-2: 스탯 증감 및 UI 업데이트]
function adjustStat(stat, amount) {
    if (amount > 0 && totalFreePoints > 0) {
        player.stats[stat] += 1;
        totalFreePoints -= 1;
    } else if (amount < 0 && player.stats[stat] > 3) {
        player.stats[stat] -= 1;
        totalFreePoints += 1;
    }
    updateCharCreationUI();
}

function updateCharCreationUI() {
    document.getElementById("ccFreePoints").innerText = totalFreePoints;
    statKeys.forEach(k => {
        const el = document.getElementById(`st_${k}`);
        if (el) el.innerText = player.stats[k];
    });
    drawRadarChart("ccRadarCanvas");
    renderClassList();
    checkStartBtn();
}

// [MOD-014-3: 직업 요구사항 확인 및 토글]
function toggleJob(job) {
    let canPick = true;
    if (job.req) {
        job.req.forEach(r => {
            if (player.stats[r] < job.reqVal) canPick = false;
        });
    }

    if (!canPick) {
        alert("스탯 요구조건을 충족하지 못했습니다!");
        return;
    }

    if (job.type === "basic") {
        tempSelectedJobs = tempSelectedJobs.filter(j => j.type !== "basic");
        tempSelectedJobs.push(job);
    } else {
        const idx = tempSelectedJobs.findIndex(j => j.name === job.name);
        if (idx >= 0) {
            tempSelectedJobs.splice(idx, 1);
        } else {
            if (tempSelectedJobs.filter(j => j.type === "special").length >= 2) {
                alert("특수 직업은 최대 2개까지만 선택 가능합니다!");
                return;
            }
            tempSelectedJobs.push(job);
        }
    }
    renderClassList();
    checkStartBtn();
}

function checkStartBtn() {
    const btn = document.getElementById("ccStartBtn");
    const hasBasic = tempSelectedJobs.some(j => j.type === "basic");
    if (totalFreePoints === 0 && hasBasic) {
        btn.disabled = false;
    } else {
        btn.disabled = true;
    }
}

function renderClassList() {
    const list = document.getElementById("ccClassList");
    if (!list) return;
    list.innerHTML = "";

    if (typeof JOB_DATA !== "undefined") {
        JOB_DATA.forEach(job => {
            let locked = false;
            if (job.req) {
                job.req.forEach(r => {
                    if (player.stats[r] < job.reqVal) locked = true;
                });
            }

            const isSelected = tempSelectedJobs.some(j => j.name === job.name);
            const div = document.createElement("div");
            div.className = `class-item ${locked ? "locked" : ""} ${isSelected ? "selected" : ""}`;
            
            let normalDesc = job.normal ? `<br><small style="color:#aaa;">기본: ${job.normal.desc}</small>` : '';
            
            div.innerHTML = `<div>${job.name} <small>(${job.desc})</small>${normalDesc}</div>`;
            div.onclick = () => toggleJob(job);
            list.appendChild(div);
        });
    }
}

// [MOD-014-4: 스탯 최종 반영]
function finishGuildJoin() {
    const nameInput = document.getElementById("ccPlayerName");
    if (nameInput && nameInput.value.trim() !== "") {
        player.name = nameInput.value.trim();
    }
    
    player.baseStats = { ...player.stats };
    player.acquiredJobs = [...tempSelectedJobs];
    
    const basicJob = player.acquiredJobs.find(j => j.type === "basic");
    player.job = basicJob ? basicJob.name : "견습 기사";

    player.maxHp = player.baseMaxHp;
    player.currentHp = player.maxHp;
    player.maxStamina = player.stats.stamina * 3;
    player.currentStamina = player.maxStamina;
    player.maxMana = player.stats.mana * 3;
    player.currentMana = player.maxMana;

    gameState = "playing"; // 게임 상태 복귀
    document.getElementById("charCreationUI").style.display = "none";
}
// [MOD-014-END]

// [스탯 합산 계산 함수]
function updatePlayerTotalStats() {
    let totalStats = { ...player.baseStats };

    if (player.equipment) {
        for (let slotKey in player.equipment) {
            let item = player.equipment[slotKey];
            if (!item) continue;
            let baseItem = ITEM_DB[item.baseId];
            if (!baseItem) continue;

            // 갑옷이 완전히 파손되면 장비 효과와 인챈트를 적용하지 않습니다.
            if (baseItem.equipSlot === "chest" && !hasWorkingArmor(item)) continue;

            if (baseItem.stats) {
                for (let s in baseItem.stats) {
                    totalStats[s] = (totalStats[s] || 0) + baseItem.stats[s];
                }
            }

            if (item.sockets) {
                item.sockets.forEach(sock => {
                    if (!sock) return;
                    let baseId = typeof sock === "string" ? sock : sock.baseId;
                    let level = (typeof sock === "object" && sock.level) ? sock.level : 1;
                    if (baseId && ITEM_DB[baseId] && ITEM_DB[baseId].enchantEffect) {
                        let enchData = ITEM_DB[baseId].enchantEffect;
                        if (enchData.stat && Number.isFinite(enchData.value)) {
                            totalStats[enchData.stat] = (totalStats[enchData.stat] || 0) + (enchData.value * level);
                        }
                    }
                });
            }
        }
    }

    player.stats = totalStats;

    // TODO: 기획 확정 필요 — 갑옷 외 체력 스탯의 최대 체력 환산은 기존 배율을 임시 유지.
    player.maxHp = Math.max(1, player.baseMaxHp + (player.stats.hp - player.baseStats.hp) * 3);
    player.currentHp = Math.min(player.currentHp, player.maxHp);
    player.maxStamina = player.stats.stamina * 3;
    player.currentStamina = Math.min(player.currentStamina, player.maxStamina);
    player.maxMana = player.stats.mana * 3;
    player.currentMana = Math.min(player.currentMana, player.maxMana);

    drawRadarChart("infoRadarCanvas");
    if (typeof renderPreparationHealth === "function") renderPreparationHealth();
}


