// [UI: 인트로, 로비, HUD/툴팁, 탭 전환 및 시스템 메뉴]

// [MOD-013: 인트로, 로그인 및 임시 로비 파이프라인 (기존 캐릭터 생성 완벽 대체)]

// 1. 기존의 쓸모없어진 캐릭터 생성 UI는 DOM에서 영구 삭제합니다 (HTML 건드릴 필요 없음)
const oldCharUI = document.getElementById("charCreationUI");
if (oldCharUI) oldCharUI.remove();

// 2. 파이프라인 첫 단계 상태 설정
gameState = "title";

// 3. 폰트 및 공통 스타일 주입
const introStyle = document.createElement("style");
introStyle.innerHTML = `
            .intro-screen { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: black; color: white; display: flex; flex-direction: column; justify-content: center; align-items: center; z-index: 5000; transition: opacity 0.5s ease; user-select: none; }
            .hidden-screen { opacity: 0; pointer-events: none; }
            .title-screen { overflow: hidden; cursor: pointer; touch-action: manipulation; background: #000 url("assets/intro/title-poster.jpg") center / cover no-repeat; }
            .title-screen.title-login-background { cursor: default; pointer-events: none; }
            .title-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; z-index: 0; pointer-events: none; }
            .title-video.is-unavailable { display: none; }
            .title-shade { position: absolute; inset: 0; z-index: 2; pointer-events: none; background: linear-gradient(to bottom, rgba(0, 0, 0, 0.16) 0%, transparent 48%, rgba(0, 0, 0, 0.58) 100%); }
            .title-version { position: absolute; top: 20px; right: 24px; z-index: 3; font-size: 14px; color: #d7c6aa; font-family: 'Consolas', 'Courier New', monospace; letter-spacing: 1px; background: rgba(0, 0, 0, 0.42); padding: 5px 12px; border-radius: 6px; border: 1px solid rgba(255, 220, 165, 0.28); transition: opacity 0.35s ease; pointer-events: none; }
            .title-prompt { position: absolute; left: 50%; bottom: clamp(24px, 6vh, 64px); z-index: 3; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 40px); color: #f2dfbd; font-size: clamp(13px, 1.3vw, 17px); letter-spacing: 0.08em; text-align: center; text-shadow: 0 2px 8px #000, 0 0 18px rgba(255, 174, 75, 0.75); animation: pulse-noti 1.5s infinite; transition: opacity 0.2s ease; pointer-events: none; }
            .title-screen.title-transitioning .title-prompt { animation: none; opacity: 0; }
            .title-screen.title-login-background .title-version { opacity: 0; }
            .title-ring { position: absolute; z-index: 4; box-sizing: border-box; border: 2px solid rgba(255, 206, 125, 0.85); border-radius: 50%; background: transparent; box-shadow: 0 0 14px rgba(234, 165, 65, 0.35); transform: translate(-50%, -50%) scale(0.015); opacity: 0; animation: title-ring-expand 1.2s linear forwards; pointer-events: none; }
            .title-ring::after { content: ""; position: absolute; inset: 9%; border: 1px solid rgba(255, 226, 170, 0.5); border-radius: 50%; }
            @keyframes title-ring-expand { 0% { opacity: 0; transform: translate(-50%, -50%) scale(0.015); } 12% { opacity: 0.85; } 80% { opacity: 0.6; } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1); } }
            .login-screen { background: rgba(3, 4, 7, 0.55); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); transition: opacity 1.2s ease; }
            .lobby-btn { background: #333; color: white; border: 2px solid #555; padding: 10px 20px; font-weight: bold; cursor: pointer; border-radius: 6px; transition: 0.2s; }
            .lobby-btn:hover { background: #555; border-color: gold; }
            .lobby-btn.selected { background: #555; border-color: gold; color: gold; box-shadow: 0 0 10px rgba(255, 215, 0, 0.5); }
            .lobby-btn:disabled { opacity: 0.5; cursor: not-allowed; }
            .login-input { padding: 12px; font-size: 16px; border-radius: 6px; border: 2px solid #555; background: #222; color: white; outline: none; text-align: center; font-weight: bold; transition: 0.3s; }
            .login-input:focus { border-color: gold; }
            .intro-music-toggle { position: fixed; left: 20px; bottom: 20px; z-index: 6000; padding: 9px 14px; border: 1px solid rgba(255, 220, 165, 0.4); border-radius: 6px; background: rgba(12, 10, 7, 0.78); color: #f2dfbd; font-size: 13px; cursor: pointer; touch-action: manipulation; }
            .intro-music-toggle:hover, .intro-music-toggle:focus-visible { border-color: #f2dfbd; background: rgba(55, 39, 19, 0.9); }
        `;
document.head.appendChild(introStyle);

// [1단계: 타이틀 화면]
const titleScreen = document.createElement("div");
titleScreen.className = "intro-screen title-screen";
titleScreen.setAttribute("aria-label", "화면을 클릭하여 시작");
titleScreen.innerHTML = `
            <video id="titleBackgroundVideo" class="title-video" autoplay muted loop playsinline preload="auto" poster="assets/intro/title-poster.jpg" aria-hidden="true" disablepictureinpicture>
                <source src="assets/intro/title.mp4" type="video/mp4">
            </video>
            <div class="title-shade"></div>
            <div class="title-version">v0.2.4.1224.1</div>
            <div class="title-prompt">CLICK OR TOUCH</div>
        `;
document.body.appendChild(titleScreen);

// 자동 재생이 차단되거나 영상 파일을 읽지 못하면 배경 사진을 그대로 보여줍니다.
const titleBackgroundVideo = document.getElementById("titleBackgroundVideo");
if (titleBackgroundVideo) {
    titleBackgroundVideo.addEventListener("error", () => {
        titleBackgroundVideo.classList.add("is-unavailable");
    });
    const titlePlayPromise = titleBackgroundVideo.play();
    if (titlePlayPromise && typeof titlePlayPromise.catch === "function") {
        titlePlayPromise.catch(() => {
            titleBackgroundVideo.classList.add("is-unavailable");
        });
    }
}

// [2단계: 로그인 및 닉네임 화면]
const loginScreen = document.createElement("div");
loginScreen.className = "intro-screen login-screen hidden-screen";
loginScreen.innerHTML = `
            <div style="font-size: 24px; font-weight: bold; margin-bottom: 20px; color: gold;">접속자 정보 설정</div>
            <input type="text" id="loginNameInput" class="login-input" placeholder="사용할 닉네임 입력" maxlength="10">
            <button class="lobby-btn" style="margin-top: 20px; font-size: 16px;" onclick="submitLogin()">접속하기</button>
            <div id="loginErrorMsg" style="color: #ff4444; font-size: 12px; margin-top: 10px; opacity: 0; transition: 0.3s;">이름을 입력해주세요.</div>
        `;
document.body.appendChild(loginScreen);

// [3단계: 인트로 시네마틱 (개발중)]
const animScreen = document.createElement("div");
animScreen.className = "intro-screen hidden-screen";
animScreen.innerHTML = `
            <div style="font-size: 32px; font-weight: bold; color: #aaa; letter-spacing: 10px;">개발중</div>
            <div id="animSkipMsg" style="margin-top: 40px; font-size: 12px; color: #666;">(클릭하여 스킵)</div>
        `;
document.body.appendChild(animScreen);

// [4단계: 로비와 던전 준비 화면]
const lobbyScreen = document.createElement("div");
lobbyScreen.className = "intro-screen lobby-screen hidden-screen";
lobbyScreen.innerHTML = `
            <div class="lobby-version">v0.2.4.1224.1</div>
            <div class="lobby-shell">
                <header class="lobby-heading">
                    <h2>로비</h2>
                    <p id="lobbyWelcomeMsg">환영합니다, 플레이어님</p>
                </header>
                <div class="lobby-layout">
                    <nav class="lobby-navigation" aria-label="로비 메뉴">
                        <button type="button" id="lobbyOnlineButton" class="lobby-menu lobby-play" onclick="setDeveloperMenuOpen(false);openPreparationLobby()">플레이</button>
                        <button type="button" id="lobbyStorageButton" class="lobby-menu" onclick="setDeveloperMenuOpen(false);openStorage()">창고</button>
                        <button type="button" id="lobbyPracticeButton" class="lobby-menu" onclick="setDeveloperMenuOpen(false);enterPracticeRoom()">연습장</button>
                        <button type="button" class="lobby-menu" disabled>설정</button>
                        <div class="lobby-developer-row">
                            <button type="button" id="lobbyDeveloperButton" class="lobby-menu" aria-expanded="false" aria-controls="lobbyMapToolButton" onclick="toggleDeveloperMenu()">개발자</button>
                            <button type="button" id="lobbyMapToolButton" class="lobby-menu lobby-map-tool-button" onclick="openMapTool()" hidden>맵제작툴</button>
                        </div>
                    </nav>
                    <section class="lobby-weapons" aria-label="무기 표시">
                        <div class="lobby-weapon-card lobby-weapon-side"><span>무기 3</span></div>
                        <div class="lobby-weapon-card lobby-weapon-main"><span>무기 1</span></div>
                        <div class="lobby-weapon-card lobby-weapon-side"><span>무기 2</span></div>
                    </section>
                </div>
            </div>
        `;
document.body.appendChild(lobbyScreen);

// 맵 제작 화면의 상세 UI는 아직 정해지지 않아 빈 작업 영역만 둡니다.
const mapToolScreen = document.createElement("div");
mapToolScreen.className = "intro-screen map-tool-screen hidden-screen";
mapToolScreen.setAttribute("aria-label", "맵제작툴");
mapToolScreen.setAttribute("aria-hidden", "true");
mapToolScreen.inert = true;
mapToolScreen.innerHTML = `
    <div class="map-tool-shell">
        <header class="map-tool-heading"><h2>맵제작툴</h2><button type="button" id="mapToolBackButton" class="lobby-menu" onclick="closeMapTool()">돌아가기</button></header>
        <main class="map-tool-workspace" aria-label="맵 제작 작업 영역"></main>
    </div>
`;
document.body.appendChild(mapToolScreen);

// 임시 동작: 개발자 재선택이나 다른 메뉴 선택 시 하위 메뉴를 닫습니다.
function setDeveloperMenuOpen(open) {
    const button = document.getElementById("lobbyDeveloperButton");
    const mapButton = document.getElementById("lobbyMapToolButton");
    button.setAttribute("aria-expanded", String(open));
    mapButton.hidden = !open;
    lobbyScreen.querySelector(".lobby-weapons").classList.toggle("developer-open", open);
}

function toggleDeveloperMenu() {
    if (gameState !== "lobby") return;
    setDeveloperMenuOpen(document.getElementById("lobbyDeveloperButton").getAttribute("aria-expanded") !== "true");
}

function openMapTool() {
    if (gameState !== "lobby" || document.getElementById("lobbyMapToolButton").hidden) return;
    setDeveloperMenuOpen(false);
    keys = {};
    gameState = "mapEditor";
    lobbyScreen.classList.add("hidden-screen");
    lobbyScreen.inert = true;
    mapToolScreen.inert = false;
    mapToolScreen.setAttribute("aria-hidden", "false");
    mapToolScreen.classList.remove("hidden-screen");
    introMusicButton.style.display = "none";
    if (window.UTUMapEditor) window.UTUMapEditor.open();
    document.getElementById("mapToolBackButton").focus();
}

function closeMapTool() {
    if (gameState !== "mapEditor") return;
    if (window.UTUMapEditor && !window.UTUMapEditor.requestLeave()) return;
    keys = {};
    gameState = "lobby";
    mapToolScreen.classList.add("hidden-screen");
    lobbyScreen.classList.remove("hidden-screen");
    lobbyScreen.inert = false;
    setDeveloperMenuOpen(false);
    document.getElementById("lobbyDeveloperButton").focus();
    mapToolScreen.inert = true;
    mapToolScreen.setAttribute("aria-hidden", "true");
    introMusicButton.style.display = "";
}

// 음악 버튼은 타이틀 바깥에 두어 음악만 켜도 로그인으로 넘어가지 않게 합니다.
const introMusicButton = document.createElement("button");
introMusicButton.type = "button";
introMusicButton.className = "intro-music-toggle";
introMusicButton.dataset.introMusicControl = "true";
document.body.appendChild(introMusicButton);
const introMusic = window.createIntroMusic({
    tracks: ["assets/audio/intro-01.mp3", "assets/audio/intro-02.mp3"],
    volume: 0.3,
    onStateChange(state) {
        const labels = {
            loading: "음악 준비 중…",
            playing: "음악 끄기",
            muted: "음악 켜기",
            blocked: "음악 켜기",
            unavailable: "음악 다시 시도"
        };
        introMusicButton.dataset.state = state;
        introMusicButton.textContent = labels[state] || "";
        introMusicButton.setAttribute("aria-pressed", String(state === "playing"));
        introMusicButton.hidden = state === "fading" || state === "stopped";
        introMusicButton.title = state === "blocked"
            ? "브라우저가 음악 자동 재생을 차단했습니다. 눌러서 음악을 켜세요."
            : "배경 음악 켜기·끄기";
    }
});
introMusicButton.addEventListener("click", () => introMusic.toggle());
function resumeIntroMusicAfterGesture(event) {
    if (event.target instanceof Element && event.target.closest("[data-intro-music-control]")) return;
    introMusic.resumeAfterGesture();
}
// 터치는 손을 떼는 순간의 재생 권한을 사용합니다.
document.addEventListener("pointerup", resumeIntroMusicAfterGesture, true);
document.addEventListener("click", resumeIntroMusicAfterGesture, true);

// --- 파이프라인 제어 로직 ---
let introAnimTimer = null;
let canSkipIntro = false;
let titleTransitionStarted = false;

// [로직 1] 타이틀 -> 로그인
titleScreen.addEventListener("pointerdown", (event) => {
    if (gameState !== "title" || titleTransitionStarted) return;
    titleTransitionStarted = true;
    event.preventDefault();

    // 영상 구도를 고정한 뒤 원형 선만 퍼뜨려 배경은 흔들리지 않게 합니다.
    if (titleBackgroundVideo) titleBackgroundVideo.pause();
    const rect = titleScreen.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const diameter = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y)) * 2;
    const ring = document.createElement("div");
    ring.className = "title-ring";
    ring.setAttribute("aria-hidden", "true");
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.style.width = `${diameter}px`;
    ring.style.height = `${diameter}px`;
    titleScreen.classList.add("title-transitioning");
    titleScreen.appendChild(ring);

    setTimeout(() => {
        ring.remove();
        gameState = "login";
        titleScreen.classList.add("title-login-background");
        loginScreen.classList.remove("hidden-screen");
        setTimeout(() => {
            if (gameState === "login") document.getElementById("loginNameInput").focus();
        }, 1200);
    }, 1200);
});

// [로직 2] 로그인 -> 인트로
window.submitLogin = function () {
    const nameInput = document.getElementById("loginNameInput").value.trim();
    if (!nameInput) {
        document.getElementById("loginErrorMsg").style.opacity = "1";
        return;
    }
    // HTML 특수문자 이스케이프 (XSS 태그 삽입 완벽 방지)
    const sanitizedName = nameInput.replace(/[&<>"']/g, function (m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
    player.name = sanitizedName;
    const welcomeMsg = document.getElementById("lobbyWelcomeMsg");
    if (welcomeMsg) {
        welcomeMsg.innerHTML = `환영합니다, <span style="color:gold;">${sanitizedName}</span> 님`;
    }

    gameState = "intro";
    loginScreen.classList.add("hidden-screen");
    animScreen.classList.remove("hidden-screen");

    // 방문 기록(쿠키/스토리지) 확인
    const hasVisited = localStorage.getItem("utu_visited");
    const skipMsg = document.getElementById("animSkipMsg");

    if (hasVisited) {
        // 재방문: 터치 즉시 스킵 가능
        canSkipIntro = true;
        skipMsg.innerText = "(화면을 터치하여 즉시 스킵)";
    } else {
        // 첫 방문: 3초간 강제 대기
        canSkipIntro = false;
        skipMsg.innerText = "(첫 접속 - 애니메이션 재생 중...)";
        localStorage.setItem("utu_visited", "true"); // 방문 도장 쾅!

        setTimeout(() => {
            canSkipIntro = true;
            skipMsg.innerText = "(아무 곳이나 터치하여 스킵)";
            introAnimTimer = setTimeout(skipIntroToLobby, 3000); // 안 누르면 3초 뒤 자동 진행
        }, 3000);
    }
};

// [로직 3] 인트로 -> 로비 진입
animScreen.addEventListener("click", () => {
    if (gameState === "intro" && canSkipIntro) skipIntroToLobby();
});

function skipIntroToLobby() {
    clearTimeout(introAnimTimer);
    gameState = "lobby";
    animScreen.classList.add("hidden-screen");
    lobbyScreen.classList.remove("hidden-screen");
}

// 로비의 플레이는 기존 창고·장비 화면을 던전 준비 화면으로 엽니다.
function openPreparationLobby() {
    if (gameState !== "lobby" || storageOpenedFromLobby || dragItemState.active || consumableDragState.active) return;
    openStorage();
    const inventoryUI = document.getElementById("inventoryUI");
    inventoryUI.classList.add("preparation-lobby");
    lobbyScreen.classList.add("hidden-screen");
    autoScaleInventory();
    drawRadarChart("infoRadarCanvas");
    renderPreparationHealth();
}

function enterDungeonFromPreparation() {
    if (!document.getElementById("inventoryUI").classList.contains("preparation-lobby") ||
        dragItemState.active || consumableDragState.active || itemPressState) return;
    closeUI();
    enterWorld();
}

// [로직 4] 준비 화면에서 장비한 상태 그대로 던전에 입장합니다.
window.enterWorld = function () {
    if (gameState !== "lobby" || storageOpenedFromLobby) return;
    keys = {};
    updatePlayerTotalStats();
    player.currentHp = player.maxHp;
    player.currentMana = player.maxMana;
    player.currentStamina = player.maxStamina;
    enterDungeon();

    introMusic.fadeOutAndStop(1000);
    introMusicButton.remove();
    document.removeEventListener("pointerup", resumeIntroMusicAfterGesture, true);
    document.removeEventListener("click", resumeIntroMusicAfterGesture, true);
    lobbyScreen.classList.add("hidden-screen");

    // 화면 완전 삭제 (가려진 UI 메모리 해제)
    setTimeout(() => {
        titleScreen.remove(); loginScreen.remove(); animScreen.remove(); lobbyScreen.remove();
    }, 500);

    if (typeof updateQuickSlotUI === "function") updateQuickSlotUI();

    renderEquipSlotsUI();

    // 모바일일 경우 가상 패드 컨트롤러 노출
    const vpad = document.getElementById("vpad-container");
    if (vpad) vpad.style.display = "block";
};
// [MOD-013-END]

// [MOD-017: 알림 뱃지 및 인벤토리 뷰 전환]
function updateNotiBadges() {
    document.querySelectorAll('.noti-badge:not(.socket-badge)').forEach(e => e.remove());

    let allScrolls = (typeof getAvailableEnchantScrolls === "function")
        ? getAvailableEnchantScrolls()
        : [...myInventoryItems, ...(gameState === "storage" ? personalStorage : [])];

    let hasScroll = allScrolls.some(i => ITEM_DB[i.baseId] && ITEM_DB[i.baseId].type === "enchant");
    if (!hasScroll) return;

    let enchantableSlots = [];
    for (let slotKey in player.equipment) {
        let item = player.equipment[slotKey];
        if (!item || !item.sockets) continue;

        let equippedEnchants = item.sockets.filter(s => s !== null).map(s => typeof s === "string" ? s : s.baseId);
        let hasNewScroll = allScrolls.some(i => ITEM_DB[i.baseId] && ITEM_DB[i.baseId].type === "enchant" && !equippedEnchants.includes(i.baseId));
        let hasEmptySocket = item.sockets.some(s => s === null) && hasNewScroll;
        let hasUpgradableSocket = item.sockets.some(s => {
            if (!s) return false;
            let baseId = typeof s === "string" ? s : s.baseId;
            return allScrolls.some(sc => sc.baseId === baseId);
        });

        if (hasEmptySocket || hasUpgradableSocket) {
            enchantableSlots.push(slotKey);
        }
    }
    if (enchantableSlots.length === 0) return;

    if (currentRightView === 'inventory') {
        let btn = document.getElementById("modeSwitchBtn");
        if (btn) {
            let badge = document.createElement("div");
            badge.className = "noti-badge";
            badge.innerText = "!";
            btn.appendChild(badge);
        }
    } else if (currentRightView === 'enchant') {
        enchantableSlots.forEach(slotKey => {
            if (currentEnchantTargetSlot !== slotKey) {
                let slotEl = document.querySelector(`.slot-${slotKey}, [data-slot="${slotKey}"]`);
                if (slotEl) {
                    let badge = document.createElement("div");
                    badge.className = "noti-badge";
                    badge.innerText = "!";
                    slotEl.appendChild(badge);
                }
            }
        });
    }
}

// [renderEquipSlotsUI, updatePlayerTotalStats는 js/inventory.js 및 js/progression.js로 분리되었습니다.]
function toggleRightPanelView() {
    const btn = document.getElementById("modeSwitchBtn");
    const viewInv = document.getElementById("viewInventory");
    const viewEnc = document.getElementById("viewEnchant");

    if (currentRightView === 'inventory') {
        currentRightView = 'enchant';
        viewInv.style.display = 'none'; viewEnc.style.display = 'flex';
        btn.innerHTML = '&laquo;';
        if (typeof renderConsumableUI === 'function') renderConsumableUI();
    } else {
        currentRightView = 'inventory';
        viewInv.style.display = 'block'; viewEnc.style.display = 'none';
        btn.innerHTML = '&raquo;';
        document.getElementById('enchantPopupUI').style.display = 'none';

        clearEnchantRegistration();
        if (typeof renderGridInventory === "function") renderGridInventory();
    }
    updateNotiBadges();
    autoScaleInventory();
}

// [인챈트 팝업 및 처리 로직은 js/inventory.js로 분리되었습니다.]
function closeUI() {
    if ((typeof dragItemState !== "undefined" && dragItemState.active) ||
        (typeof consumableDragState !== "undefined" && consumableDragState.active)) return;
    if (typeof closeLootChest === "function") closeLootChest();
    const inventoryUI = document.getElementById("inventoryUI");
    const wasPreparation = inventoryUI.classList.contains("preparation-lobby");
    const returnToLobbyScreen = storageOpenedFromLobby;
    storageOpenedFromLobby = false;
    gameState = returnToLobbyScreen ? "lobby" : "playing";
    inventoryUI.style.display = "none";
    inventoryUI.classList.remove("lobby-storage", "preparation-lobby");

    let sp = document.getElementById("storagePanel");
    if (sp) sp.style.display = "none";

    clearEnchantRegistration();

    if (currentRightView === 'enchant') toggleRightPanelView();
    const vpad = document.getElementById("vpad-container");
    if (vpad) vpad.style.display = returnToLobbyScreen ? "none" : "block";
    updateNotiBadges();
    if (returnToLobbyScreen) {
        keys = {};
        if (wasPreparation) lobbyScreen.classList.remove("hidden-screen");
        document.getElementById(wasPreparation ? "lobbyOnlineButton" : "lobbyStorageButton").focus();
    }
}

// [인벤토리 외부 배경 클릭/터치 시 닫기 핸들러]
(function initInventoryBackdropClose() {
    function setupBackdropListener() {
        const invUI = document.getElementById("inventoryUI");
        if (!invUI) return;

        let isBackdropClick = false;
        invUI.addEventListener("mousedown", (e) => {
            isBackdropClick = (e.target === invUI);
        });

        invUI.addEventListener("mouseup", (e) => {
            if (isBackdropClick && e.target === invUI && !invUI.classList.contains("preparation-lobby")) {
                if (typeof dragItemState === "undefined" || !dragItemState.active) {
                    closeUI();
                }
            }
            isBackdropClick = false;
        });

        let isBackdropTouch = false;
        invUI.addEventListener("touchstart", (e) => {
            isBackdropTouch = (e.target === invUI);
        }, { passive: true });

        invUI.addEventListener("touchend", (e) => {
            if (isBackdropTouch && e.target === invUI && !invUI.classList.contains("preparation-lobby")) {
                if (typeof dragItemState === "undefined" || !dragItemState.active) {
                    closeUI();
                }
            }
            isBackdropTouch = false;
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupBackdropListener);
    } else {
        setupBackdropListener();
    }
})();

function autoScaleInventory() {
    const container = document.querySelector('.inv-container');
    if (!container) return;

    // [버그수정] 창고가 열려있을 때만 860, 일반 가방 및 [>>>] 인챈트 화면에서는 520으로 고정하여 창 크기 유지
    let baseW = gameState === 'storage' ? 860 : 520;
    const lootOpen = typeof activeLootChest !== 'undefined' && activeLootChest;
    const preparationOpen = document.getElementById("inventoryUI")?.classList.contains("preparation-lobby");
    if (lootOpen || preparationOpen) baseW = container.offsetWidth;
    const baseH = lootOpen || preparationOpen ? container.offsetHeight : 450;

    const scaleX = (window.innerWidth * 0.9) / baseW;
    const scaleY = (window.innerHeight * (preparationOpen ? 0.72 : 0.9)) / baseH;
    let scale = Math.min(scaleX, scaleY);
    scale = (storageOpenedFromLobby || (typeof activeLootChest !== 'undefined' && activeLootChest))
        ? Math.max(0.25, Math.min(scale, 1.8))
        : Math.max(0.5, Math.min(scale, 1.8));

    container.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', autoScaleInventory);

function switchTab(tabId) {
    try {
        if (typeof renderEquipSlotsUI === "function") renderEquipSlotsUI();
        if (typeof renderGridInventory === "function") renderGridInventory();
        if (typeof updatePlayerTotalStats === "function") updatePlayerTotalStats();
    } catch (err) {
        console.error("switchTab render error:", err);
    } finally {
        if (typeof autoScaleInventory === "function") autoScaleInventory();
    }
}
// [MOD-017-1-END]

// [MOD-017-2: AABB 2D 사각형 충돌 계산 유틸리티는 js/world.js로 분리되었습니다.]

// [MOD-018: 메인 게임 루프 (60프레임 반복 렌더링)]

// [MOD-020: 아이템 정보 툴팁 표시]
function showTooltip(e, itemObj) {
    if (dragItemState.active) return;
    const baseItem = ITEM_DB[itemObj.baseId];
    if (!baseItem) return;

    let titleHtml = baseItem.name;
    let typeKor = baseItem.type === "equip" ? `[장비 - ${baseItem.equipSlot}]` : (baseItem.type === "enchant" ? "[인챈트 두루마리]" : `[${baseItem.type}]`);

    let statHtml = "";
    if (baseItem.stats) {
        for (let k in baseItem.stats) statHtml += `<div>${k}: +${baseItem.stats[k]}</div>`;
    }

    let enchantHtml = "";
    if (itemObj.sockets) {
        let enchants = itemObj.sockets.filter(s => s !== null);
        if (enchants.length > 0) {
            enchantHtml = "<div class='item-tooltip-enchant-title'>[인챈트 목록]</div>";
            enchants.forEach(sock => {
                let baseId = typeof sock === "string" ? sock : sock.baseId;
                let level = (typeof sock === "object" && sock.level) ? sock.level : 1;
                if (ITEM_DB[baseId] && ITEM_DB[baseId].enchantEffect) {
                    let effect = ITEM_DB[baseId].enchantEffect;
                    let totalVal = effect.value * level;
                    enchantHtml += `<div class='item-tooltip-enchant-item'>- 강타+${level} (${effect.stat}+${totalVal})</div>`;
                }
            });
        }
    }

    let descHtml = baseItem.desc || "테스트용 아이템이다.";

    tooltipEl.innerHTML = `
                <div class="item-tooltip-title">${titleHtml}</div>
                <div class="item-tooltip-type">${typeKor}</div>
                <div class="item-tooltip-stat">${statHtml}</div>
                ${enchantHtml}
                <div class="item-tooltip-desc">${descHtml}</div>
            `;

    tooltipEl.style.display = "block";
    tooltipVisible = true;
    handleItemMouseMove(e);
}

// [canPlaceItem, findFreeSpace는 js/inventory.js로 분리되었습니다.]

// [MOD-022: 시스템 메뉴 및 설정 UI]
// [MOD-022: 모바일 톱니바퀴 버튼 및 시스템 메뉴 구현]
let isMenuOpen = false;

// 1. 공통 ESC / 뒤로가기 중앙 관제탑

const mobileMenuBtn = document.createElement("div");
mobileMenuBtn.id = "mobileMenuBtn";
mobileMenuBtn.innerHTML = "⚙️";
mobileMenuBtn.style.cssText = "position: fixed; top: 15px; right: 15px; width: 45px; height: 45px; background: rgba(0,0,0,0.7); border: 2px solid #666; border-radius: 8px; color: white; font-size: 24px; display: none; justify-content: center; align-items: center; z-index: 2500; cursor: pointer; user-select: none; box-shadow: 0 4px 10px rgba(0,0,0,0.5); transition: background 0.1s;";
document.body.appendChild(mobileMenuBtn);

// 버튼 터치 액션 (터치 시 살짝 밝아지는 피드백 추가)
mobileMenuBtn.addEventListener("touchstart", (e) => {
    e.preventDefault();
    mobileMenuBtn.style.background = "rgba(100,100,100,0.9)";
    setTimeout(() => { mobileMenuBtn.style.background = "rgba(0,0,0,0.7)"; }, 150);
    handleEscAction();
});

// 3. 모바일 터치 기기에서만 버튼이 보이게 만드는 마법의 CSS 주입
const sysStyle = document.createElement("style");
sysStyle.innerHTML = `
            @media (pointer: coarse) { 
                #mobileMenuBtn { display: flex !important; } /* 터치스크린 감지 시 톱니바퀴 노출 */
            }
            .sys-btn {
                background: #333; color: white; border: 1px solid #666; padding: 14px; border-radius: 6px;
                font-size: 15px; font-weight: bold; cursor: pointer; transition: all 0.2s;
            }
            .sys-btn:hover { background: #555; border-color: white; transform: translateY(-2px); }
            .sys-btn:active { transform: translateY(0px); }
        `;
document.head.appendChild(sysStyle);

// 4. 시스템 메뉴(반투명 배경 및 팝업) 동적 생성
const sysMenuOverlay = document.createElement("div");
sysMenuOverlay.id = "sysMenuOverlay";
sysMenuOverlay.style.cssText = "position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(0, 0, 0, 0.75); z-index: 15000; display: none; justify-content: center; align-items: center; backdrop-filter: blur(2px);";

sysMenuOverlay.innerHTML = `
            <div id="sysMenuMain" style="background: #1a1a1a; border: 2px solid #444; border-radius: 8px; padding: 30px; width: 280px; text-align: center; box-shadow: 0 10px 40px rgba(0,0,0,0.8); display: flex; flex-direction: column; gap: 15px;">
                <div style="color: #fff; font-weight: bold; font-size: 22px; margin-bottom: 15px; letter-spacing: 2px;">시스템 메뉴</div>
                <button class="sys-btn" onclick="toggleSystemMenu()">게임으로 돌아가기</button>
                <button class="sys-btn" onclick="openSysSettings()">설정</button>
                <button class="sys-btn" id="btnFullscreen" onclick="toggleFullScreen()">전체화면</button>
                <button class="sys-btn" style="background: #5a2222; border-color: #ff4444; color: #ffaaaa; margin-top: 10px;" onclick="returnToLobby()">로비로 돌아가기</button>
                <div id="lobbyNoti" style="color: #ff5555; font-size: 11px; height: 12px; margin-top: -5px; opacity: 0; transition: opacity 0.3s;">로비 시스템은 추후 업데이트 예정입니다.</div>
            </div>

            <div id="sysMenuSettings" style="display: none; background: #1a1a1a; border: 2px solid #444; border-radius: 8px; padding: 30px; width: 280px; text-align: center; box-shadow: 0 10px 40px rgba(0,0,0,0.8); flex-direction: column; gap: 15px;">
                <div style="color: gold; font-weight: bold; font-size: 20px; margin-bottom: 20px;">설정</div>
                <div style="color: #888; font-size: 14px; margin-bottom: 30px;">⚙️ 설정 기능 준비 중...</div>
                <button class="sys-btn" onclick="closeSysSettings()">뒤로 가기</button>
            </div>
        `;
document.body.appendChild(sysMenuOverlay);

// 5. 메뉴 로직 함수들
function toggleSystemMenu() {
    isMenuOpen = !isMenuOpen;

    const vpad = document.getElementById("vpad-container");
    if (isMenuOpen) {
        if (vpad) vpad.style.display = "none";
        sysMenuOverlay.style.display = "flex";
        document.getElementById("sysMenuMain").style.display = "flex";
        document.getElementById("sysMenuSettings").style.display = "none";
        document.getElementById("lobbyNoti").style.opacity = "0";

        keys = {}; // 조작 꼬임 방지 (미끄러짐 차단)

        const btnFs = document.getElementById("btnFullscreen");
        btnFs.innerText = document.fullscreenElement ? "창 모드" : "전체화면";
    } else {
        sysMenuOverlay.style.display = "none";
        closeSysSettings();
        if (gameState === "playing" && vpad) {
            vpad.style.display = "block";
        }
    }
}

function openSysSettings() {
    document.getElementById("sysMenuMain").style.display = "none";
    document.getElementById("sysMenuSettings").style.display = "flex";
}

function closeSysSettings() {
    document.getElementById("sysMenuMain").style.display = "flex";
    document.getElementById("sysMenuSettings").style.display = "none";
}

function toggleFullScreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => console.warn(err));
        document.getElementById("btnFullscreen").innerText = "창 모드";
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
            document.getElementById("btnFullscreen").innerText = "전체화면";
        }
    }
}

let notiTimer;
function returnToLobby() {
    if (isPracticeRoom()) { exitPracticeRoom(); return; }
    const noti = document.getElementById("lobbyNoti");
    noti.style.opacity = "1";
    clearTimeout(notiTimer);
    notiTimer = setTimeout(() => { noti.style.opacity = "0"; }, 2000);
}
// [MOD-022-END]

// [MOD-023: 버그 픽스 (인트로 퀵슬롯 깜빡임 방지 및 창고 오픈 기능 복구)]

// 1. [문제 1 완벽 해결] 새로고침(F5) 시 깜빡임(Flash) 방지를 위해 딜레이 없이 즉시 숨김 처리
(function hideVpadInstantly() {
    const vpad = document.getElementById("vpad-container");
    // 로딩 시점의 상태가 인트로/타이틀 관련 상태라면 자비 없이 바로 display: none 처리
    if (vpad && (gameState === "title" || gameState === "login" || gameState === "intro" || gameState === "lobby")) {
        vpad.style.display = "none";
    }
})();

// 2. [문제 2 해결] 누락되었던 창고 열기 함수 복구
// [openStorage는 js/inventory.js로 분리되었습니다.]
