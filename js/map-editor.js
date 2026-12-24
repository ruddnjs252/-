// 로비 맵제작툴. 블록은 편집 중 메모리에만 보관하고 JSON으로 내보냅니다.
(function () {
    "use strict";
    const M = window.UTUMapEditorModel;
    const screen = document.querySelector(".map-tool-screen");
    if (!M || !screen) return;
    const shell = screen.querySelector(".map-tool-shell");
    const labels = { floor: "바닥", wall: "벽", entrance: "출입구", stairs: "계단", chest: "파밍 상자",
        mobSpawn: "몹 스폰", revivalSpawn: "부활 스폰", npcSpawn: "NPC 스폰", select: "선택", erase: "지우기" };
    const glyphs = { stairs: "계", chest: "상", mobSpawn: "몹", revivalSpawn: "부", npcSpawn: "N" };
    const state = { entries: new Map(), world: 1, currentKey: null, tool: "floor", x: null, y: null,
        selectedObject: null, options: { direction: "undecided", grade: "undecided", mob: "goblin" }, stroke: null, counters: {}, storageAvailable: true };

    shell.innerHTML = `
      <header class="me-topbar">
        <div class="me-brand"><span class="me-eyebrow">UTU · DEVELOPER</span><h2>맵제작툴 <small>1차</small></h2></div>
        <div class="me-top-actions"><button type="button" id="meImportButton" class="me-button">JSON 불러오기</button><input id="meFile" type="file" accept=".json,application/json" hidden>
        <button type="button" id="meExportTop" class="me-button primary">JSON 저장</button><button type="button" id="mapToolBackButton" class="me-button" onclick="closeMapTool()">로비로 돌아가기</button></div>
      </header>
      <div class="me-toolbar" aria-label="편집 툴바"><button type="button" id="meNew" class="me-button">＋ 새 블록</button><span class="me-divider"></span>
        <button type="button" id="meUndo" class="me-button">↶ 되돌리기</button><button type="button" id="meRedo" class="me-button">↷ 다시하기</button><span class="me-divider"></span>
        <button type="button" id="meValidate" class="me-button">✓ 검증 실행</button><span class="me-toolbar-note">JSON 임시 형식 · 기존 던전과 별도</span></div>
      <div class="me-layout">
        <aside class="me-panel me-left" aria-label="블록 정보">
          <div class="me-panel-heading"><span>월드 / 블록</span><span class="me-panel-index">01</span></div>
          <label class="me-label">월드 번호</label>
          <details id="meWorldDetails" class="me-world-picker"><summary id="meWorldSummary">월드 1</summary><div class="me-world-dropdown"><div id="meWorldList" class="me-world-list"></div><div class="me-world-custom"><input id="meWorldNumber" type="number" min="1" step="1" aria-label="직접 입력할 월드 번호" placeholder="번호 입력"><button type="button" id="meWorldGo" class="me-button small">선택</button></div></div></details>
          <p class="me-hint">번호는 이 브라우저 기준입니다. 다른 기기나 GitHub의 파일과 중복될 수 있습니다.</p>
          <div class="me-section-title">블록 목록 <span id="meBlockCount">0</span></div><div id="meBlockList" class="me-block-list"></div>
          <div class="me-section-title">블록 정보</div>
          <div class="me-info-row"><span>블록 번호</span><strong id="meBlockId">—</strong></div>
          <div class="me-size-row"><label>가로<input id="meWidth" type="number" min="1" max="64" step="1"></label><label>세로<input id="meHeight" type="number" min="1" max="64" step="1"></label><button type="button" id="meResize" class="me-button small">적용</button></div>
          <p class="me-hint">초기 16×16은 예시입니다. 크기를 직접 바꿀 수 있습니다.</p>
          <label class="me-label" for="meMemo">의도 메모</label><textarea id="meMemo" rows="4" placeholder="이 블록의 의도를 적어주세요"></textarea>
        </aside>
        <main class="me-center" aria-label="블록 편집">
          <div class="me-board-header"><div><span class="me-eyebrow">BLOCK EDITOR</span><h3 id="meBoardTitle">블록을 선택하세요</h3></div><span id="meBoardSize" class="me-badge">—</span></div>
          <div class="me-board-scroll"><div id="meEmptyBoard" class="me-empty-board">이 월드에 블록이 없습니다. 새 블록을 만들어 주세요.</div><div id="meBoard" class="me-board" role="grid" aria-label="타일 편집 보드"></div></div>
          <div class="me-board-footer"><span>좌클릭·드래그로 배치 · 좌표는 0부터 시작</span><span id="meSelection">선택된 칸 없음</span></div>
        </main>
        <aside class="me-panel me-right" aria-label="타일 도구와 검증">
          <div class="me-panel-heading"><span>타일 도구</span><span class="me-panel-index">02</span></div><div id="meTools" class="me-tools"></div>
          <div class="me-section-title">타일 / 배치물 옵션</div><div id="meOptions" class="me-options"></div>
          <div class="me-section-title">선택한 칸 <span id="meCellLabel">—</span></div><div id="meCellObjects" class="me-cell-objects"></div>
          <div class="me-section-title">검증 결과</div><div id="meValidation" class="me-validation" role="status">검증을 실행하면 결과가 표시됩니다.</div>
          <button type="button" id="meExportSide" class="me-button primary me-save">JSON 저장</button>
        </aside>
      </div>
      <footer class="me-status"><span id="meStatus" role="status">맵제작툴을 여는 중입니다.</span><span id="meCursor">좌표 —</span></footer>
    `;
    const el = id => document.getElementById(id);
    const board = el("meBoard");
    const keyOf = (world, id) => `${world}:${id}`;
    const entry = () => state.entries.get(state.currentKey) || null;
    const text = block => JSON.stringify(block);
    const isDirty = e => !!e && text(e.block) !== e.saved;
    const hasUnsaved = () => Array.from(state.entries.values()).some(isDirty);
    const status = (message, error = false) => { el("meStatus").textContent = message; el("meStatus").classList.toggle("is-error", error); };
    const invalidateValidation = () => { el("meValidation").textContent = "변경 사항이 있어 다시 검증해 주세요."; };

    try {
        const data = JSON.parse(localStorage.getItem("utu-map-editor-counters-v1") || "{}");
        if (data && typeof data === "object" && !Array.isArray(data)) {
            for (const [world, count] of Object.entries(data)) if (/^[1-9]\d*$/.test(world) && Number.isSafeInteger(count) && count >= 0) state.counters[world] = count;
        }
    } catch { state.storageAvailable = false; }
    function persistCounters() {
        try { localStorage.setItem("utu-map-editor-counters-v1", JSON.stringify(state.counters)); }
        catch { state.storageAvailable = false; }
    }
    function observeNumber(world, id) {
        state.counters[world] = Math.max(state.counters[world] || 0, id);
        persistCounters();
    }
    function addNewBlock(initial = false) {
        const id = (state.counters[state.world] || 0) + 1;
        if (!Number.isSafeInteger(id) || id > 999) { status("이 월드의 3자리 블록 번호를 모두 사용했습니다.", true); return; }
        const block = M.createBlock(state.world, id);
        observeNumber(state.world, id);
        state.currentKey = keyOf(block.world, block.blockId);
        state.entries.set(state.currentKey, { block, past: [], future: [], saved: initial ? text(block) : null });
        state.x = state.y = state.selectedObject = null;
        invalidateValidation();
        render();
        status(state.storageAvailable ? `${M.filename(block)} 블록을 만들었습니다.` : "번호 기록을 저장할 수 없어 이번 창에서만 번호가 유지됩니다.", !state.storageAvailable);
    }
    function change(mutator, group = false) {
        const current = entry();
        if (!current) return false;
        const before = M.copy(current.block), next = M.copy(current.block);
        mutator(next);
        if (text(before) === text(next)) return false;
        if (!group || !state.stroke?.recorded) {
            current.past.push(before);
            if (current.past.length > M.CONFIG.historyLimit) current.past.shift();
            if (state.stroke) state.stroke.recorded = true;
        }
        current.block = next;
        current.future = [];
        invalidateValidation();
        return true;
    }
    function history(direction) {
        const current = entry();
        if (!current) return;
        const source = direction === "undo" ? current.past : current.future;
        const target = direction === "undo" ? current.future : current.past;
        if (!source.length) return;
        target.push(M.copy(current.block));
        current.block = source.pop();
        state.selectedObject = null;
        invalidateValidation();
        if (state.x >= current.block.size.width || state.y >= current.block.size.height) state.x = state.y = null;
        if (state.x !== null && state.y !== null) {
            for (let i = current.block.objects.length - 1; i >= 0; i--) {
                const object = current.block.objects[i];
                if (object.x === state.x && object.y === state.y) { state.selectedObject = i; break; }
            }
        }
        render(); status(direction === "undo" ? "마지막 작업을 되돌렸습니다." : "되돌린 작업을 다시 적용했습니다.");
    }
    function switchWorld(world) {
        if (!Number.isSafeInteger(world) || world < 1) { status("월드 번호는 1 이상의 정수여야 합니다.", true); return; }
        state.world = world;
        const first = Array.from(state.entries.values()).find(e => e.block.world === world);
        state.currentKey = first ? keyOf(first.block.world, first.block.blockId) : null;
        state.x = state.y = state.selectedObject = null;
        el("meWorldDetails").open = false;
        invalidateValidation();
        render(); status(`월드 ${world}을 선택했습니다.`);
    }
    function renderWorlds() {
        const worlds = new Set([state.world, ...Object.keys(state.counters).map(Number), ...Array.from(state.entries.values(), e => e.block.world)]);
        el("meWorldSummary").textContent = `월드 ${state.world}`;
        const list = el("meWorldList"); list.replaceChildren();
        for (const world of [...worlds].sort((a, b) => a - b)) {
            const button = document.createElement("button"); button.type = "button";
            button.className = "me-world-option"; button.textContent = `월드 ${world}`;
            button.setAttribute("aria-current", String(world === state.world));
            button.addEventListener("click", () => switchWorld(world)); list.appendChild(button);
        }
    }
    function renderBlocks() {
        const list = el("meBlockList"); list.replaceChildren();
        const blocks = Array.from(state.entries.values()).filter(e => e.block.world === state.world).sort((a, b) => a.block.blockId - b.block.blockId);
        el("meBlockCount").textContent = blocks.length;
        if (!blocks.length) { const empty = document.createElement("p"); empty.className = "me-hint"; empty.textContent = "이 월드에 열린 블록이 없습니다."; list.appendChild(empty); }
        for (const item of blocks) {
            const button = document.createElement("button"); button.type = "button"; button.className = "me-block-option";
            const key = keyOf(item.block.world, item.block.blockId); button.classList.toggle("active", key === state.currentKey);
            const name = document.createElement("strong"); name.textContent = `블록 ${String(item.block.blockId).padStart(3, "0")}`;
            const mark = document.createElement("span"); mark.textContent = isDirty(item) ? "수정됨" : "열림";
            button.append(name, mark);
            button.addEventListener("click", () => { state.currentKey = key; state.x = state.y = state.selectedObject = null; invalidateValidation(); render(); status(`${M.filename(item.block)} 선택`); });
            list.appendChild(button);
        }
    }
    function renderTools() {
        const tools = el("meTools"); tools.replaceChildren();
        for (const type of ["floor", "wall", "entrance", "stairs", "chest", "mobSpawn", "revivalSpawn", "npcSpawn", "select", "erase"]) {
            const button = document.createElement("button"); button.type = "button"; button.className = "me-tool";
            button.dataset.tool = type;
            button.classList.toggle("active", state.tool === type); button.setAttribute("aria-pressed", String(state.tool === type));
            const swatch = document.createElement("span"); swatch.className = `me-swatch tool-${type}`;
            swatch.textContent = glyphs[type] || (type === "select" ? "↖" : type === "erase" ? "×" : "");
            const label = document.createElement("span"); label.textContent = labels[type]; button.append(swatch, label);
            button.addEventListener("click", () => { state.tool = type; state.selectedObject = null; renderTools(); renderOptions(); status(`${labels[type]} 도구를 선택했습니다.`); });
            tools.appendChild(button);
        }
    }
    function makeField(labelText, id, value, suggestions, onChange) {
        const label = document.createElement("label"); label.className = "me-option-field"; label.textContent = labelText;
        const input = document.createElement("input"); input.type = "text"; input.value = value; input.maxLength = 120;
        input.setAttribute("list", id); input.placeholder = "직접 입력 또는 미정";
        const list = document.createElement("datalist"); list.id = id;
        for (const option of suggestions) { const opt = document.createElement("option"); opt.value = option; list.appendChild(opt); }
        input.addEventListener("input", () => onChange(input.value.trim() || "undecided", false));
        input.addEventListener("change", () => {
            input.value = input.value.trim() || "undecided";
            onChange(input.value, false);
        });
        label.append(input, list); return label;
    }
    function renderOptions() {
        const root = el("meOptions"); root.replaceChildren();
        const current = entry();
        const object = current && state.selectedObject !== null ? current.block.objects[state.selectedObject] : null;
        const type = object?.type || state.tool;
        const hint = document.createElement("p"); hint.className = "me-hint";
        hint.textContent = object ? `선택한 ${labels[type]}의 옵션` : `${labels[type]} 도구의 배치 옵션`;
        root.appendChild(hint);
        const update = (field, value, refresh = true) => {
            state.options[field] = value;
            if (object) change(block => { block.objects[state.selectedObject][field] = value; });
            if (refresh) render();
            else { renderBlocks(); const current=entry(); el("meUndo").disabled=!current?.past.length; el("meRedo").disabled=!current?.future.length; }
            status("옵션을 변경했습니다.");
        };
        if (type === "stairs") root.appendChild(makeField("계단 방향", "meDirectionList", object?.direction ?? state.options.direction, M.OPTIONS.stairDirections, (value, refresh) => update("direction", value, refresh)));
        else if (type === "chest") root.appendChild(makeField("상자 등급", "meGradeList", object?.grade ?? state.options.grade, M.OPTIONS.chestGrades, (value, refresh) => update("grade", value, refresh)));
        else if (type === "mobSpawn") {
            const label = document.createElement("label"); label.className = "me-option-field"; label.textContent = "몹 종류";
            const select = document.createElement("select");
            const value = object?.mob ?? state.options.mob;
            const available = [...new Set([...M.OPTIONS.mobs, value])];
            for (const id of available) { const option = document.createElement("option"); option.value = id; option.textContent = id === "goblin" ? "고블린" : id; select.appendChild(option); }
            select.value = value; select.addEventListener("change", () => update("mob", select.value)); label.appendChild(select); root.appendChild(label);
        } else if (type === "npcSpawn") {
            const value = document.createElement("p"); value.className = "me-option-note"; value.textContent = "NPC 종류: 미정 (undecided)"; root.appendChild(value);
        } else {
            const value = document.createElement("p"); value.className = "me-hint"; value.textContent = "이 도구에는 별도 옵션이 없습니다."; root.appendChild(value);
        }
    }
    function renderCellObjects() {
        const root = el("meCellObjects"); root.replaceChildren();
        const current = entry();
        if (!current || state.x === null || state.y === null) { el("meCellLabel").textContent = "—"; root.textContent = "보드에서 칸을 선택하세요."; return; }
        el("meCellLabel").textContent = `${state.x}, ${state.y}`;
        const found = current.block.objects.map((object, index) => ({ object, index })).filter(({ object }) => object.x === state.x && object.y === state.y);
        if (!found.length) { root.textContent = "이 칸에는 배치물이 없습니다."; return; }
        for (const { object, index } of found) {
            const row = document.createElement("div"); row.className = "me-object-row"; row.classList.toggle("selected", state.selectedObject === index);
            const button = document.createElement("button"); button.type = "button"; button.textContent = labels[object.type];
            button.addEventListener("click", () => { state.selectedObject = index; renderCellObjects(); renderOptions(); });
            const remove = document.createElement("button"); remove.type = "button"; remove.className = "me-object-remove"; remove.textContent = "삭제";
            remove.setAttribute("aria-label", `${labels[object.type]} 삭제`);
            remove.addEventListener("click", () => { change(block => block.objects.splice(index, 1)); state.selectedObject = null; render(); status("배치물을 삭제했습니다."); });
            row.append(button, remove); root.appendChild(row);
        }
    }
    function renderBoard() {
        const current = entry(); board.replaceChildren();
        el("meEmptyBoard").hidden = !!current; board.hidden = !current;
        if (!current) return;
        const { width, height } = current.block.size;
        board.style.gridTemplateColumns = `repeat(${width}, var(--me-cell))`;
        const objectsByCell = new Map();
        current.block.objects.forEach((object, index) => {
            const key = `${object.x},${object.y}`; if (!objectsByCell.has(key)) objectsByCell.set(key, []); objectsByCell.get(key).push({ object, index });
        });
        const fragment = document.createDocumentFragment();
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const tile = current.block.tiles[y][x], objects = objectsByCell.get(`${x},${y}`) || [];
            const cell = document.createElement("button"); cell.type = "button"; cell.className = `me-cell tile-${tile}`;
            cell.dataset.x = x; cell.dataset.y = y; cell.setAttribute("role", "gridcell");
            cell.setAttribute("aria-label", `좌표 ${x}, ${y}: ${labels[tile]}${objects.length ? ", " + objects.map(({object}) => labels[object.type]).join(", ") : ""}`);
            cell.classList.toggle("selected", state.x === x && state.y === y);
            if (tile === "entrance") { const marker=document.createElement("span"); marker.className="me-entrance-mark"; marker.textContent="출"; cell.appendChild(marker); }
            if (objects.length) {
                const mark=document.createElement("span"); const object=objects[objects.length - 1].object;
                mark.className=`me-object-mark object-${object.type}`; mark.textContent=glyphs[object.type]; cell.appendChild(mark);
                if (objects.length > 1) { const count=document.createElement("span"); count.className="me-object-count"; count.textContent=objects.length; cell.appendChild(count); }
            }
            fragment.appendChild(cell);
        }
        board.appendChild(fragment);
    }
    function render() {
        const current = entry(), block = current?.block;
        renderWorlds(); renderBlocks(); renderTools(); renderBoard(); renderCellObjects(); renderOptions();
        el("meBlockId").textContent = block ? String(block.blockId).padStart(3, "0") : "—";
        el("meWidth").value = block?.size.width ?? ""; el("meHeight").value = block?.size.height ?? "";
        el("meMemo").value = block?.memo ?? "";
        el("meBoardTitle").textContent = block ? `W${block.world} · 블록 ${String(block.blockId).padStart(3, "0")}` : "블록을 선택하세요";
        el("meBoardSize").textContent = block ? `${block.size.width} × ${block.size.height}` : "—";
        el("meSelection").textContent = state.x === null ? "선택된 칸 없음" : `선택 ${state.x}, ${state.y}`;
        for (const id of ["meWidth", "meHeight", "meResize", "meMemo", "meValidate", "meExportTop", "meExportSide"]) el(id).disabled = !block;
        el("meUndo").disabled = !current || !current.past.length; el("meRedo").disabled = !current || !current.future.length;
    }
    function positionCell(cell) {
        if (!cell || !board.contains(cell)) return;
        const current = entry(); if (!current) return;
        const x=Number(cell.dataset.x), y=Number(cell.dataset.y), tool=state.tool;
        state.x=x; state.y=y; state.selectedObject=null;
        if (tool === "select") {
            const matches = current.block.objects.map((o,i)=>({o,i})).filter(({o})=>o.x===x && o.y===y);
            if (matches.length) state.selectedObject=matches[matches.length-1].i;
        } else if (M.TILE_TYPES.includes(tool)) {
            change(block => { block.tiles[y][x] = tool; }, true);
        } else if (tool === "erase") {
            change(block => { block.tiles[y][x]="floor"; block.objects=block.objects.filter(o=>o.x!==x || o.y!==y); }, true);
        } else if (M.OBJECT_TYPES.includes(tool)) {
            change(block => {
                const object=M.makeObject(tool,x,y,state.options);
                const index=block.objects.findIndex(o=>o.type===tool && o.x===x && o.y===y);
                if (index < 0) { block.objects.push(object); state.selectedObject=block.objects.length-1; }
                else { block.objects[index]=object; state.selectedObject=index; }
            }, true);
            if (state.selectedObject===null) state.selectedObject=entry().block.objects.findIndex(o=>o.type===tool && o.x===x && o.y===y);
        }
        render(); status(`좌표 ${x}, ${y} · ${labels[tool]}`);
    }
    board.addEventListener("pointerdown", event => {
        if (event.button !== 0) return;
        const cell=event.target.closest(".me-cell"); if (!cell) return;
        event.preventDefault(); state.stroke={pointerId:event.pointerId,recorded:false,last:""};
        state.stroke.last=`${cell.dataset.x},${cell.dataset.y}`; positionCell(cell);
    });
    document.addEventListener("pointermove", event => {
        if (!state.stroke || event.pointerId !== state.stroke.pointerId || state.tool === "select") return;
        const cell=document.elementFromPoint(event.clientX,event.clientY)?.closest(".me-cell");
        if (!cell || !board.contains(cell)) return;
        const key=`${cell.dataset.x},${cell.dataset.y}`;
        if (key !== state.stroke.last) { state.stroke.last=key; positionCell(cell); }
    });
    for (const eventName of ["pointerup", "pointercancel"]) document.addEventListener(eventName, event => { if (state.stroke?.pointerId === event.pointerId) state.stroke=null; });
    board.addEventListener("click", event => { if (event.detail===0) positionCell(event.target.closest(".me-cell")); });
    board.addEventListener("pointerover", event => { const cell=event.target.closest(".me-cell"); if (cell && board.contains(cell)) el("meCursor").textContent=`좌표 ${cell.dataset.x}, ${cell.dataset.y}`; });
    board.addEventListener("pointerleave", () => { el("meCursor").textContent="좌표 —"; });

    el("meNew").addEventListener("click", () => addNewBlock());
    el("meUndo").addEventListener("click", () => history("undo"));
    el("meRedo").addEventListener("click", () => history("redo"));
    el("meWorldGo").addEventListener("click", () => switchWorld(Number(el("meWorldNumber").value)));
    el("meWorldNumber").addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); switchWorld(Number(event.currentTarget.value)); } });
    el("meMemo").addEventListener("input", event => {
        const value=event.currentTarget.value;
        if (change(block => { block.memo=value; })) { renderBlocks(); el("meUndo").disabled=false; el("meRedo").disabled=true; status("메모를 수정했습니다."); }
    });
    el("meResize").addEventListener("click", () => {
        const current=entry(); if (!current) return;
        try {
            const width=Number(el("meWidth").value), height=Number(el("meHeight").value);
            const result=M.resize(current.block,width,height);
            if (result.clipped && !window.confirm("크기를 줄이면 범위 밖 타일과 배치물이 삭제됩니다. 계속할까요?")) {
                el("meWidth").value=current.block.size.width; el("meHeight").value=current.block.size.height;
                status("크기 변경을 취소했습니다."); return;
            }
            change(block => { block.size=result.block.size; block.tiles=result.block.tiles; block.objects=result.block.objects; });
            state.selectedObject=null;
            if (state.x >= width || state.y >= height) state.x=state.y=null;
            render(); status(`블록 크기를 ${width} × ${height}로 변경했습니다.`);
        } catch (error) { status(error.message,true); }
    });
    function showValidation(result) {
        const root=el("meValidation"); root.replaceChildren();
        const messages=[...result.errors.map(message=>({message,kind:"error"})),...result.warnings.map(message=>({message,kind:"warning"}))];
        if (!messages.length) { root.textContent="형식 검사 통과. 출입구 연결 규칙은 아직 검사하지 않습니다."; return; }
        for (const item of messages) { const line=document.createElement("p"); line.className=`me-validation-${item.kind}`; line.textContent=item.message; root.appendChild(line); }
    }
    el("meValidate").addEventListener("click", () => {
        const current=entry(); if (!current) return;
        const result=M.validate(current.block); showValidation(result);
        status(result.errors.length ? `오류 ${result.errors.length}개를 확인해 주세요.` : result.warnings.length ? `형식은 올바릅니다. 미정 옵션 ${result.warnings.length}개가 있습니다.` : "검증을 완료했습니다.", !!result.errors.length);
    });
    function exportJson() {
        const current=entry(); if (!current) return;
        const result=M.validate(current.block); showValidation(result);
        if (result.errors.length) { status("JSON 오류를 수정한 뒤 저장해 주세요.",true); return; }
        const blob=new Blob([JSON.stringify(current.block,null,2)+"\n"],{type:"application/json;charset=utf-8"});
        const url=URL.createObjectURL(blob), a=document.createElement("a"); a.href=url; a.download=M.filename(current.block); document.body.appendChild(a); a.click(); a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        current.saved=text(current.block); renderBlocks(); status(`${M.filename(current.block)} 다운로드를 요청했습니다.`);
    }
    el("meExportTop").addEventListener("click",exportJson); el("meExportSide").addEventListener("click",exportJson);
    el("meImportButton").addEventListener("click",()=>el("meFile").click());
    el("meFile").addEventListener("change",async event=>{
        const input=event.currentTarget, file=input.files?.[0]; if (!file) return;
        try {
            if (file.size > 5 * 1024 * 1024) throw new Error("JSON 파일은 5MB 이하여야 합니다.");
            const imported=M.parse(await file.text());
            const key=keyOf(imported.world,imported.blockId), existing=state.entries.get(key);
            if (existing && isDirty(existing) && !window.confirm("같은 번호의 블록에 저장하지 않은 변경이 있습니다. 불러온 파일로 교체할까요?")) return;
            state.entries.set(key,{block:imported,past:[],future:[],saved:text(imported)});
            observeNumber(imported.world,imported.blockId);
            state.world=imported.world; state.currentKey=key; state.x=state.y=state.selectedObject=null;
            render(); showValidation(M.validate(imported)); status(`${file.name}을 불러왔습니다.`);
        } catch(error) { status(error.message,true); }
        finally { input.value=""; }
    });
    window.addEventListener("beforeunload", event=>{ if(hasUnsaved()){event.preventDefault();event.returnValue="";} });
    window.UTUMapEditor = Object.freeze({
        open() { if (!state.entries.size) addNewBlock(true); else render(); },
        requestLeave() { return !hasUnsaved() || window.confirm("다운로드하지 않은 변경이 있습니다. 로비로 돌아갈까요?"); },
        getCurrentBlock() { return entry() ? M.copy(entry().block) : null; }
    });
})();
