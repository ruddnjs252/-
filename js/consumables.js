// 소모품 슬롯은 인벤토리와 개인 창고의 아이템을 참조합니다.
let consumableDragState = { active: false };
let selectedConsumable = null;

function isUsableConsumable(base) {
    return !!base && (base.type === "potion" || base.type === "consumable");
}

function ownedConsumableItems() {
    return [
        ...myInventoryItems.map(item => ({ item, source: "inventory" })),
        ...personalStorage.map(item => ({ item, source: "storage" }))
    ].filter(({ item }) => isUsableConsumable(ITEM_DB[item.baseId]));
}

function ownedConsumables() {
    const groups = new Map();
    for (const { item } of ownedConsumableItems()) {
        groups.set(item.baseId, (groups.get(item.baseId) || 0) + (item.count || 1));
    }
    return groups;
}

function updateQuickSlotUI() {
    const owned = ownedConsumables();
    for (let i = 0; i < 5; i++) {
        const id = player.consumableSlots[i];
        const base = id && ITEM_DB[id];
        const count = owned.get(id) || 0;
        const hud = document.getElementById(`q-slot-${i}`);
        if (hud) {
            hud.replaceChildren();
            const number = document.createElement("span");
            number.className = "consumable-number";
            number.textContent = i + 1;
            const label = document.createElement("span");
            label.className = "consumable-name";
            label.textContent = base ? `${base.name} ×${count}` : "빈 슬롯";
            hud.append(number, label);
            hud.classList.toggle("empty", !count);
            hud.title = base ? `${i + 1}: ${base.name} (${count}개)` : `${i + 1}: 빈 슬롯`;
        }
        const slot = document.getElementById(`consumable-slot-${i}`);
        if (slot) {
            slot.querySelector(".consumable-name").textContent = base ? `${base.name} ×${count}` : "빈 슬롯";
            slot.querySelector(".consumable-clear").hidden = !base;
            slot.classList.toggle("empty", !count);
        }
    }
}

function renderConsumableUI() {
    const list = document.getElementById("consumableList");
    if (!list) return;
    const items = ownedConsumableItems();
    const owned = ownedConsumables();
    if (selectedConsumable && !owned.has(selectedConsumable)) selectedConsumable = null;
    list.replaceChildren();
    if (!items.length) {
        const message = document.createElement("span");
        message.className = "consumable-empty-message";
        message.textContent = "보유한 소모품이 없습니다.";
        list.appendChild(message);
    }
    for (const { item, source } of items) {
        const base = ITEM_DB[item.baseId];
        const button = document.createElement("button");
        button.type = "button";
        button.className = "consumable-item";
        button.style.backgroundColor = base.color || "#704234";
        button.classList.toggle("selected", selectedConsumable === item.baseId);
        button.title = `${base.name} · ${source === "storage" ? "개인 창고" : "인벤토리"} — 끌어서 슬롯에 등록`;
        if (base.icon) {
            const icon = document.createElement("img");
            icon.src = base.icon;
            icon.alt = base.name;
            icon.draggable = false;
            button.appendChild(icon);
        } else {
            const label = document.createElement("span");
            label.className = "consumable-item-label";
            label.textContent = base.name;
            button.appendChild(label);
        }
        if (item.count > 1) {
            const badge = document.createElement("span");
            badge.className = "item-count-badge";
            badge.textContent = item.count;
            button.appendChild(badge);
        }
        button.addEventListener("pointerdown", event => startConsumableDrag(event, item.baseId, button));
        button.addEventListener("click", event => {
            if (event.detail !== 0) return;
            selectedConsumable = selectedConsumable === item.baseId ? null : item.baseId;
            renderConsumableUI();
        });
        list.appendChild(button);
    }
    updateQuickSlotUI();
}

function assignConsumable(index, id) {
    if (!ownedConsumables().has(id)) return;
    player.consumableSlots[index] = id;
    selectedConsumable = null;
    renderConsumableUI();
}

function startConsumableDrag(event, id, sourceElement) {
    if (consumableDragState.active || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    const startX = event.clientX, startY = event.clientY, pointerId = event.pointerId;
    const rect = sourceElement.getBoundingClientRect();
    const offsetX = startX - rect.left, offsetY = startY - rect.top;
    consumableDragState.active = true;
    let moved = false;
    let ghost = null;
    function move(e) {
        if (e.pointerId !== pointerId) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) moved = true;
        if (!moved) return;
        if (!ghost) {
            ghost = sourceElement.cloneNode(true);
            ghost.classList.remove("selected");
            ghost.classList.add("consumable-drag-ghost");
            ghost.style.width = `${rect.width}px`;
            ghost.style.height = `${rect.height}px`;
            document.body.appendChild(ghost);
            sourceElement.classList.add("drag-source");
        }
        e.preventDefault();
        ghost.style.left = `${e.clientX - offsetX}px`;
        ghost.style.top = `${e.clientY - offsetY}px`;
    }
    function finish(e) {
        if (e.type !== "blur" && e.pointerId !== pointerId) return;
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", finish);
        document.removeEventListener("pointercancel", finish);
        window.removeEventListener("blur", finish);
        if (ghost) ghost.remove();
        sourceElement.classList.remove("drag-source");
        consumableDragState.active = false;
        if (e.type !== "pointerup") return;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest(".consumable-slot");
        if (target) assignConsumable(Number(target.dataset.index), id);
        else if (!moved) {
            selectedConsumable = selectedConsumable === id ? null : id;
            renderConsumableUI();
        }
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", finish);
    document.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
}

function useConsumableSlot(index) {
    if (gameState !== "playing" || (typeof isMenuOpen !== "undefined" && isMenuOpen)) return;
    const id = player.consumableSlots[index];
    const owned = ownedConsumableItems().find(({ item }) => item.baseId === id);
    if (owned) useItem(owned.item, owned.source);
}

for (let i = 0; i < 5; i++) {
    const slot = document.getElementById(`consumable-slot-${i}`);
    slot.addEventListener("click", () => {
        if (selectedConsumable) assignConsumable(i, selectedConsumable);
    });
    slot.querySelector(".consumable-clear").addEventListener("click", event => {
        event.stopPropagation();
        player.consumableSlots[i] = null;
        renderConsumableUI();
    });
    document.getElementById(`q-slot-${i}`).addEventListener("click", () => useConsumableSlot(i));
}
renderConsumableUI();
