// 맵제작툴 CAD 작업대. 게임의 던전 데이터와 독립적으로 동작합니다.
(function () {
    "use strict";
    const M=window.UTUMapEditorModel, screen=document.querySelector(".map-tool-screen");
    if(!M || !screen) return;
    const shell=screen.querySelector(".map-tool-shell");
    shell.innerHTML=`
      <header class="cad-top">
        <span class="cad-title">UTU 맵제작툴</span>
        <button id="cadSave" class="cad-btn primary" type="button">저장</button>
        <button id="cadImport" class="cad-btn" type="button">불러오기</button><input id="cadFile" type="file" accept=".json,application/json" hidden>
        <button id="cadUndo" class="cad-btn" type="button">되돌리기</button><button id="cadRedo" class="cad-btn" type="button">다시하기</button>
        <button id="cadRotate" class="cad-btn" type="button">↻ 회전</button><button id="cadFlip" class="cad-btn" type="button">좌우 반전</button>
        <button id="cadValidate" class="cad-btn" type="button">검증</button><button id="cadFit" class="cad-btn" type="button">전체 보기</button>
        <button id="cadNew" class="cad-btn" type="button">새 블록</button><button id="cadTestPlay" class="cad-btn primary" type="button">테스트 플레이</button><span class="cad-spacer"></span>
        <button id="mapToolBackButton" class="cad-btn" type="button" onclick="closeMapTool()">로비로 돌아가기</button>
      </header>
      <main class="cad-workspace" id="cadWorkspace">
        <canvas id="cadCanvas" class="cad-canvas" tabindex="0" aria-label="맵 편집 작업대"></canvas>
        <div class="cad-floating cad-left"><details id="cadMiniPanel" open><summary class="cad-mini-head"><strong>미니맵</strong><span id="cadMiniSize">—</span></summary><canvas id="cadMini" class="cad-mini" aria-label="블록 미니맵"></canvas></details>
          <details class="cad-blocks"><summary>열린 블록 · 크기</summary><div id="cadBlockList" class="cad-block-list"></div>
            <div class="cad-size"><input id="cadWidth" type="number" min="1" max="64" aria-label="블록 가로"><span>×</span><input id="cadHeight" type="number" min="1" max="64" aria-label="블록 세로"><button id="cadResize" class="cad-btn" type="button">적용</button></div></details>
        </div>
        <details class="cad-floating cad-help" open><summary>명령어 예시</summary><p>b 벽 · p 기둥 · d 출입구 · t · 타일<br>m 몹 · c 상자 · s 계단<br>n NPC 스폰 · r 부활 스폰 · del 지우기</p><p>벽 예: b h100 f0 · b h50 f50 hh100<br>h: 이동 히트박스 높이 1~100%<br>f: 위쪽 가짜벽 높이 0~100%<br>hh: 그림 전체 기준 투사체 높이 1~100%, 기본 100%<br>외곽 기본 벽: h100 f0 hh100</p><p>명령 입력 후 Enter · 예: c n<br>휠 확대/축소 · 휠 누름 이동<br>Ctrl+C 영역 선택 · Ctrl+V 붙여넣기<br>Esc 선택 취소 · 칸 클릭으로 배치물 관리</p><p>자동 저장은 이 브라우저와 주소에만 유지됩니다. 브라우저 데이터를 지우면 사라지므로 JSON으로도 저장해 주세요.<br>새 0.5 형식 블록은 이전 편집기에서 열리지 않을 수 있습니다.</p></details>
        <div id="cadInspector" class="cad-floating cad-inspector" hidden aria-label="선택한 칸의 배치물"></div>
        <div id="cadValidation" class="cad-floating cad-validation" hidden aria-live="polite"></div>
        <button id="cadKeyboard" class="cad-btn cad-keyboard" type="button" aria-controls="cadCommandInput">⌨ 키보드</button>
        <div id="cadCommand" class="cad-floating cad-command" hidden><div id="cadSuggestions" class="cad-suggestions"></div><div class="cad-command-row"><span>›</span><input id="cadCommandInput" class="cad-input" inputmode="text" enterkeyhint="done" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="명령어 입력" placeholder="명령어 입력 · Enter 확정"><button id="cadCommandConfirm" class="cad-btn" type="button">확정</button></div></div>
      </main>
      <footer class="cad-footer"><span id="cadStatus" role="status">맵제작툴 준비</span><span id="cadAutoStatus">자동 저장 준비 중</span><span id="cadCoords">좌표 —</span></footer>
      <dialog id="cadSaveDialog" class="cad-dialog"><h2>블록 JSON 저장</h2>
        <label>월드<select id="cadWorld"></select></label><label>직접 입력할 월드 번호<input id="cadWorldCustom" type="number" min="1" step="1" placeholder="필요할 때 입력"></label>
        <label>블록 이름<input id="cadBlockName" maxlength="80" placeholder="001b"></label>
        <p class="cad-hint">영문·숫자·-·_ 사용. 예: 1w-001b.json. 다른 기기와 이름이 중복될 수 있습니다.</p>
        <label>의도 메모<textarea id="cadMemo"></textarea></label><p id="cadSaveError" class="cad-error" role="alert"></p>
        <div class="cad-dialog-actions"><button id="cadSaveCancel" class="cad-btn" type="button">취소</button><button id="cadSaveConfirm" class="cad-btn primary" type="button">JSON 다운로드</button></div>
      </dialog>`;
    const el=id=>document.getElementById(id), canvas=el("cadCanvas"), workspace=el("cadWorkspace"), mini=el("cadMini");
    const ctx=canvas.getContext("2d"), miniCtx=mini.getContext("2d"), key="utu-map-editor-cad-autosave-v1";
    const state={entries:[],index:0,tool:null,options:{},hover:null,inspected:null,stroke:null,copyMode:false,selection:null,clipboard:null,paste:false,
        view:{scale:30,x:0,y:0}, autosaveOK:true,autosaveDirty:false,storageReadable:true,clipboardSize:0};
    const entry=()=>state.entries[state.index], block=()=>entry()?.block;
    const status=(message,error=false)=>{el("cadStatus").textContent=message;el("cadStatus").classList.toggle("error",error);};
    const setValidationStale=()=>{el("cadValidation").hidden=true;};
    const cleanEntry=value=>({block:value,past:[],future:[]});
    function restore() {
        try {
            const raw=localStorage.getItem(key); if(!raw) return false;
            const data=JSON.parse(raw);
            if(data.version!==1 || !Array.isArray(data.blocks) || !data.blocks.length || !Number.isInteger(data.index) || data.index<0 || data.index>=data.blocks.length) throw new Error("자동 저장 형식 오류");
            const blocks=data.blocks.map(value=>M.parse(JSON.stringify(value)));
            state.entries=blocks.map(cleanEntry);state.index=data.index;return true;
        } catch(error) { state.storageReadable=false;state.autosaveOK=false;return false; }
    }
    function saveAuto() {
        if(!state.entries.length) return;
        if(!state.storageReadable){state.autosaveOK=false;state.autosaveDirty=true;el("cadAutoStatus").textContent="자동 저장 실패 · JSON 별도 저장 필요";el("cadAutoStatus").classList.add("error");status("이전 자동 저장을 읽지 못해 덮어쓰지 않습니다. JSON으로 따로 저장해 주세요.",true);return;}
        try { localStorage.setItem(key,JSON.stringify({version:1,index:state.index,blocks:state.entries.map(item=>item.block)}));state.autosaveOK=true;state.autosaveDirty=false;el("cadAutoStatus").textContent="이 브라우저에 자동 저장됨";el("cadAutoStatus").classList.remove("error"); }
        catch {state.autosaveOK=false;state.autosaveDirty=true;el("cadAutoStatus").textContent="자동 저장 실패 · JSON 별도 저장 필요";el("cadAutoStatus").classList.add("error");status("자동 저장에 실패했습니다. JSON으로 따로 저장해 주세요.",true);}
    }
    function change(mutator) {
        const item=entry(); if(!item)return false;
        const before=M.copy(item.block),next=M.copy(item.block);mutator(next);
        if(JSON.stringify(before)===JSON.stringify(next))return false;
        item.past.push(before);if(item.past.length>M.CONFIG.historyLimit)item.past.shift();item.future=[];item.block=next;
        state.autosaveDirty=true;setValidationStale();saveAuto();render();return true;
    }
    function history(which) {
        const item=entry();if(!item)return;
        const from=which==="undo"?item.past:item.future,to=which==="undo"?item.future:item.past;if(!from.length)return;
        to.push(M.copy(item.block));item.block=from.pop();state.selection=null;setValidationStale();saveAuto();render();status(which==="undo"?"되돌렸습니다.":"다시 적용했습니다.");
    }
    function newBlock() {
        state.entries.push(cleanEntry(M.createBlock()));state.index=state.entries.length-1;
        state.selection=null;state.inspected=null;state.stroke=null;state.tool=null;state.paste=false;setValidationStale();saveAuto();render();fit();status(state.autosaveOK?"새 18×18 블록을 만들었습니다.":"자동 저장 실패: JSON으로 저장해 주세요.",!state.autosaveOK);
    }
    function renderBlocks() {
        const root=el("cadBlockList");root.replaceChildren();
        state.entries.forEach((item,index)=>{const button=document.createElement("button");button.type="button";button.textContent=`${item.block.world}w · ${item.block.blockId} (${index+1})`;button.setAttribute("aria-current",String(index===state.index));button.addEventListener("click",()=>{state.index=index;state.selection=null;state.inspected=null;state.paste=false;setValidationStale();saveAuto();render();fit();});root.appendChild(button);});
        el("cadWidth").value=block().size.width;el("cadHeight").value=block().size.height;
        el("cadUndo").disabled=!entry().past.length;el("cadRedo").disabled=!entry().future.length;
    }
    const tileColors={floor:"#2a3a3d",wall:"#536263",pillar:"#79677e",entrance:"#d09a55"};
    const objectColors={stairs:"#9baac0",chest:"#d9a35d",mobSpawn:"#d96c5f",revivalSpawn:"#65c5a2",npcSpawn:"#b6a0dd"};
    const glyphs={stairs:"계",chest:"상",mobSpawn:"몹",revivalSpawn:"부",npcSpawn:"N"};
    function prepareCanvas(target,context) {
        const r=target.getBoundingClientRect(),dpr=window.devicePixelRatio||1,w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
        if(target.width!==w || target.height!==h){target.width=w;target.height=h;}
        context.setTransform(dpr,0,0,dpr,0,0);return {width:r.width,height:r.height,dpr};
    }
    function draw() {
        if(!block())return;
        const dim=prepareCanvas(canvas,ctx),v=state.view,b=block();ctx.clearRect(0,0,dim.width,dim.height);
        ctx.fillStyle="#111b20";ctx.fillRect(0,0,dim.width,dim.height);
        ctx.save();ctx.translate(v.x,v.y);ctx.scale(v.scale,v.scale);
        b.tiles.forEach((row,y)=>row.forEach((tile,x)=>{ctx.fillStyle=tileColors[tile]||tileColors.floor;ctx.fillRect(x,y,1,1);ctx.strokeStyle="#8ca79b55";ctx.lineWidth=1/v.scale;ctx.strokeRect(x,y,1,1);}));
        for(const wall of UTUWall.buildBlock(b,1)){const h=wall.hit;ctx.fillStyle="#e68a5860";ctx.fillRect(h.x,h.y,h.w,h.h);ctx.strokeStyle="#ffbd82";ctx.lineWidth=1/v.scale;ctx.strokeRect(h.x,h.y,h.w,h.h);}
        for(const o of b.objects){ctx.fillStyle=objectColors[o.type]||"#ddd";ctx.fillRect(o.x+.18,o.y+.18,.64,.64);ctx.fillStyle="#172225";ctx.font="bold .46px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(glyphs[o.type]||"?",o.x+.5,o.y+.52);}
        const rect=(a,z,color)=>{ctx.strokeStyle=color;ctx.lineWidth=2/v.scale;ctx.strokeRect(Math.min(a.x,z.x),Math.min(a.y,z.y),Math.abs(a.x-z.x)+1,Math.abs(a.y-z.y)+1);};
        if(state.selection)rect(state.selection.a,state.selection.b,"#80d5ff");
        if(state.stroke?.kind==="copy" && state.stroke.last)rect(state.stroke.start,state.stroke.last,"#87d8ff");
        if(state.stroke?.kind==="line" && state.stroke.last){ctx.fillStyle="#ffe7a280";for(const p of M.line(state.stroke.start.x,state.stroke.start.y,state.stroke.last.x,state.stroke.last.y))ctx.fillRect(p.x,p.y,1,1);}
        else if(state.hover && (state.tool || state.paste)){
            ctx.fillStyle="#f8e7a370";const w=state.paste?state.clipboard.width:1,h=state.paste?state.clipboard.height:1;ctx.fillRect(state.hover.x,state.hover.y,w,h);
            ctx.strokeStyle="#fff1b6";ctx.lineWidth=2/v.scale;ctx.strokeRect(state.hover.x,state.hover.y,w,h);
            if(state.paste){for(let y=0;y<state.clipboard.height;y++)for(let x=0;x<state.clipboard.width;x++){ctx.fillStyle=(tileColors[state.clipboard.tiles[y][x]]||tileColors.floor)+"aa";ctx.fillRect(state.hover.x+x,state.hover.y+y,1,1);}for(const o of state.clipboard.objects){ctx.fillStyle=objectColors[o.type]||"#ddd";ctx.fillRect(state.hover.x+o.x+.25,state.hover.y+o.y+.25,.5,.5);}}
            else {ctx.fillStyle="#fff";ctx.font="bold .42px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(({wall:"벽",pillar:"기",entrance:"출",floor:"타",erase:"×",...glyphs})[state.tool]||"",state.hover.x+.5,state.hover.y+.5);}
        }
        ctx.restore();drawMini();
    }
    function drawMini() {
        el("cadMiniSize").textContent=`${block().size.width}×${block().size.height}`;
        if(!el("cadMiniPanel").open)return;
        const d=prepareCanvas(mini,miniCtx),b=block();miniCtx.clearRect(0,0,d.width,d.height);miniCtx.fillStyle="#101b1e";miniCtx.fillRect(0,0,d.width,d.height);
        const scale=Math.min((d.width-8)/b.size.width,(d.height-8)/b.size.height),ox=(d.width-b.size.width*scale)/2,oy=(d.height-b.size.height*scale)/2;
        b.tiles.forEach((row,y)=>row.forEach((tile,x)=>{miniCtx.fillStyle=tileColors[tile];miniCtx.fillRect(ox+x*scale,oy+y*scale,Math.ceil(scale),Math.ceil(scale));}));
        b.objects.forEach(o=>{miniCtx.fillStyle=objectColors[o.type];miniCtx.fillRect(ox+(o.x+.25)*scale,oy+(o.y+.25)*scale,Math.max(2,scale*.5),Math.max(2,scale*.5));});
        const main=canvas.getBoundingClientRect(),v=state.view;miniCtx.strokeStyle="#dcf7ee";miniCtx.lineWidth=1;miniCtx.strokeRect(ox-v.x/v.scale*scale,oy-v.y/v.scale*scale,main.width/v.scale*scale,main.height/v.scale*scale);
    }
    function renderInspector(){
        const root=el("cadInspector"),point=state.inspected;root.replaceChildren();root.hidden=!point;
        if(!point)return;
        if(point.x>=block().size.width||point.y>=block().size.height){state.inspected=null;root.hidden=true;return;}
        const title=document.createElement("strong");title.textContent=`선택한 칸 ${point.x}, ${point.y}`;root.appendChild(title);
        const tile=block().tiles[point.y][point.x];
        if(UTUWall.isWall(tile)){
            const {box,fakeHeight}=UTUWall.blockWallSettings(block(),point.x,point.y);
            const row=document.createElement("div");row.className="cad-inspector-row";
            const label=document.createElement("strong");label.textContent=`${tile==="pillar"?"기둥":"벽"} 히트박스 (%)`;row.appendChild(label);
            const width=document.createElement("input"),height=document.createElement("input");
            for(const [input,name,value] of [[width,"히트박스 가로",box.width],[height,"히트박스 세로",box.height]]){input.type="number";input.min="1";input.max="100";input.step="1";input.value=String(Math.round(value*100));input.setAttribute("aria-label",name);row.appendChild(input);}
            const apply=document.createElement("button");apply.type="button";apply.className="cad-btn";apply.textContent="히트박스 적용";
            apply.addEventListener("click",()=>{const w=Number(width.value),h=Number(height.value);if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||w>100||h<1||h>100){status("히트박스 크기는 1~100%로 입력하세요.",true);return;}
                change(next=>{next.version=M.FORMAT_VERSION;next.wallHitboxes=(next.wallHitboxes||[]).filter(value=>value.x!==point.x||value.y!==point.y);next.wallHitboxes.push({x:point.x,y:point.y,left:(1-w/100)/2,top:1-h/100,width:w/100,height:h/100,...(box.fakeHeight!==undefined?{fakeHeight}: {}),...(box.physicsHeight!==undefined?{physicsHeight:box.physicsHeight}:{})});});status("이동 히트박스를 변경했습니다. 가로 중앙·아래쪽 기준입니다.");});row.appendChild(apply);root.appendChild(row);
        }
        const items=block().objects.map((value,index)=>({value,index})).filter(({value})=>value.x===point.x&&value.y===point.y);
        if(!items.length){if(!UTUWall.isWall(tile)){const note=document.createElement("p");note.className="cad-inspector-note";note.textContent="배치물이 없습니다.";root.appendChild(note);}return;}
        const names={stairs:"계단",chest:"파밍 상자",mobSpawn:"몹 스폰",revivalSpawn:"부활 스폰",npcSpawn:"NPC 스폰"};
        for(const {value,index} of items){
            const row=document.createElement("div");row.className="cad-inspector-row";const heading=document.createElement("strong");heading.textContent=names[value.type];row.appendChild(heading);
            const field={stairs:"direction",chest:"grade",mobSpawn:"mob"}[value.type];
            if(field){const input=document.createElement("input");input.value=value[field];input.setAttribute("aria-label",`${names[value.type]} 옵션`);row.appendChild(input);
                const apply=document.createElement("button");apply.type="button";apply.className="cad-btn";apply.textContent="옵션 적용";apply.addEventListener("click",()=>{const value=input.value.trim()||"undecided";change(next=>{next.objects[index][field]=value;});if(state.autosaveOK)status("배치물 옵션을 변경했습니다.");});row.appendChild(apply);}
            if(value.type==="npcSpawn"){const note=document.createElement("p");note.className="cad-inspector-note";note.textContent="NPC 종류: 미정";row.appendChild(note);}
            const remove=document.createElement("button");remove.type="button";remove.className="cad-btn";remove.textContent="이 배치물 삭제";remove.addEventListener("click",()=>{change(next=>next.objects.splice(index,1));if(state.autosaveOK)status("배치물 하나를 삭제했습니다.");});row.appendChild(remove);root.appendChild(row);
        }
    }
    function render(){if(!block())return;renderBlocks();renderInspector();draw();}
    function fit(){if(!block())return;const r=canvas.getBoundingClientRect(),b=block(),margin=70;state.view.scale=Math.max(4,Math.min(80,(r.width-margin*2)/b.size.width,(r.height-margin*2)/b.size.height));state.view.x=(r.width-b.size.width*state.view.scale)/2;state.view.y=(r.height-b.size.height*state.view.scale)/2;draw();}
    function cellAt(event,clamp=false){const r=canvas.getBoundingClientRect(),v=state.view,b=block();let x=Math.floor((event.clientX-r.left-v.x)/v.scale),y=Math.floor((event.clientY-r.top-v.y)/v.scale);if(clamp){x=Math.max(0,Math.min(b.size.width-1,x));y=Math.max(0,Math.min(b.size.height-1,y));}return x>=0&&y>=0&&x<b.size.width&&y<b.size.height?{x,y}:null;}
    const commands={b:["wall","벽"],p:["pillar","기둥"],m:["mobSpawn","몹 스폰"],c:["chest","파밍 상자"],s:["stairs","계단"],d:["entrance","출입구"],n:["npcSpawn","NPC 스폰"],r:["revivalSpawn","부활 스폰"],t:["floor","타일"],del:["erase","지우기"]};
    const prefixFor={wall:"b",pillar:"p",mobSpawn:"m",chest:"c",stairs:"s",entrance:"d",npcSpawn:"n",revivalSpawn:"r",floor:"t",erase:"del"};
    const suggestions={b:[["b h100 f0","전체 히트박스 · 가짜벽 없음"],["b h50 f50 hh100","이동 절반 · 가짜벽 절반 · 투사체 전체"]],c:[["c n","노멀 상자 (임시 예시)"],["c undecided","상자 등급 미정"]],m:[["m goblin","고블린"],["m undecided","몹 종류 미정"]],s:[["s up","위"],["s right","오른쪽"],["s down","아래"],["s left","왼쪽"],["s undecided","방향 미정"]]};
    function commandText(){return el("cadCommandInput").value.trim().toLowerCase().replace(/^\//,"").trim();}
    function updateSuggestions(){
        const root=el("cadSuggestions"),raw=commandText(),part=raw.split(/\s+/)[0];root.replaceChildren();
        let list=[];
        if(!raw) list=Object.entries(commands).map(([code,data])=>[code,data[1]]);
        else if(raw==="d") list=[["d","출입구"],["del","지우기 · 전부 입력"]];
        else if(suggestions[part]) list=suggestions[part].filter(([cmd])=>cmd.startsWith(raw));
        else list=Object.entries(commands).filter(([code])=>code.startsWith(raw)).map(([code,data])=>[code,data[1]]);
        for(const [command,label] of list){const button=document.createElement("button");button.type="button";button.textContent=`${command}  ·  ${label}`;button.addEventListener("click",()=>{el("cadCommandInput").value=command;confirmCommand();});root.appendChild(button);}
    }
    function openCommand(initial=""){
        el("cadCommand").hidden=false;const input=el("cadCommandInput");input.value=initial;updateSuggestions();input.focus();input.setSelectionRange(input.value.length,input.value.length);
    }
    function closeCommand(){el("cadCommand").hidden=true;el("cadCommandInput").value="";canvas.focus({preventScroll:true});}
    el("cadKeyboard").addEventListener("click",()=>{
        if(el("cadCommand").hidden)openCommand();
        else el("cadCommandInput").focus();
    });
    el("cadCommandConfirm").addEventListener("click",confirmCommand);
    el("cadMiniPanel").addEventListener("toggle",()=>{if(el("cadMiniPanel").open && block())drawMini();});
    function confirmCommand(){
        const raw=commandText(),parts=raw.split(/\s+/),cmd=parts[0],data=commands[cmd];
        if(!data){status("알 수 없는 명령입니다. 예시를 확인해 주세요.",true);updateSuggestions();return;}
        const wallOptions={};
        if(cmd==="b"){
            for(const part of parts.slice(1)){
                const match=/^(hh|h|f)(\d+)$/.exec(part),name=match?.[1],value=Number(match?.[2]);
                if(!match || Object.hasOwn(wallOptions,name) || value>100 || (name!=="f"&&value<1)){
                    status("벽 옵션은 h1~h100, f0~f100, hh1~hh100으로 각각 한 번씩 입력하세요. 예: b h50 f50 hh100",true);return;
                }
                wallOptions[name]=value/100;
            }
        }else if(parts.length>2 || (parts[1] && !["c","m","s"].includes(cmd))){status("명령 또는 옵션을 확인해 주세요.",true);return;}
        const value=parts[1]||"undecided";
        state.options={};if(cmd==="b")state.options=wallOptions;if(cmd==="c")state.options.grade=value==="n"?"normal":value;
        if(cmd==="m")state.options.mob=value==="undecided"?"undecided":value;
        if(cmd==="s")state.options.direction=value;
        state.tool=data[0];state.paste=false;state.copyMode=false;state.stroke=null;closeCommand();draw();status(`${data[1]} 선택 · 클릭 또는 드래그로 배치`);
    }
    function cancelSelection(){
        if(!el("cadSaveDialog").open && !el("cadCommand").hidden)closeCommand();
        state.tool=null;state.stroke=null;state.copyMode=false;state.paste=false;state.selection=null;state.inspected=null;renderInspector();draw();status("선택을 취소했습니다.");
    }
    function paint(cells){
        const tool=state.tool,options=M.copy(state.options);
        change(next=>{for(const p of cells){
            if(tool==="wall" || tool==="pillar" || tool==="entrance" || tool==="floor"){
                if(next.tiles[p.y][p.x]!==tool&&next.wallHitboxes)next.wallHitboxes=next.wallHitboxes.filter(o=>o.x!==p.x||o.y!==p.y);
                next.tiles[p.y][p.x]=tool;if(tool==="pillar")next.version=M.FORMAT_VERSION;
                if(tool==="wall"&&(options.h!==undefined||options.f!==undefined||options.hh!==undefined)){
                    const {box,fakeHeight}=UTUWall.blockWallSettings(next,p.x,p.y),height=options.h??box.height;
                    next.wallHitboxes=(next.wallHitboxes||[]).filter(o=>o.x!==p.x||o.y!==p.y);
                    next.wallHitboxes.push({x:p.x,y:p.y,left:options.h!==undefined?0:box.left,top:options.h!==undefined?1-height:box.top,width:options.h!==undefined?1:box.width,height,fakeHeight:options.f??fakeHeight,...(options.hh!==undefined?{physicsHeight:options.hh}:box.physicsHeight!==undefined?{physicsHeight:box.physicsHeight}:{})});
                    next.version=M.FORMAT_VERSION;
                }
            }
            else if(tool==="erase"){next.tiles[p.y][p.x]="floor";next.objects=next.objects.filter(o=>o.x!==p.x || o.y!==p.y);if(next.wallHitboxes)next.wallHitboxes=next.wallHitboxes.filter(o=>o.x!==p.x||o.y!==p.y);}
            else if(M.OBJECT_TYPES.includes(tool)){const object=M.makeObject(tool,p.x,p.y,options),index=next.objects.findIndex(o=>o.type===tool&&o.x===p.x&&o.y===p.y);if(index<0)next.objects.push(object);else next.objects[index]=object;}
        }});
        if(state.autosaveOK)status(`${cells.length}칸을 적용했습니다.`);
    }
    function pasteAt(p){
        const result=M.pasteRegion(block(),state.clipboard,p.x,p.y);
        if(result.clipped&&!window.confirm(`블록 밖 ${result.clipped}칸은 붙여넣지 않습니다. 계속할까요?`))return;
        change(next=>Object.assign(next,result.block));state.paste=false;draw();if(state.autosaveOK)status("영역을 붙여넣었습니다. 겹친 칸의 내용은 교체됩니다.");
    }
    canvas.addEventListener("wheel",event=>{
        event.preventDefault();const r=canvas.getBoundingClientRect(),v=state.view,x=event.clientX-r.left,y=event.clientY-r.top;
        const nx=(x-v.x)/v.scale,ny=(y-v.y)/v.scale,next=Math.max(4,Math.min(120,v.scale*Math.exp(-event.deltaY*.001)));
        v.x=x-nx*next;v.y=y-ny*next;v.scale=next;draw();
    },{passive:false});
    canvas.addEventListener("pointerdown",event=>{
        if(event.button===1){event.preventDefault();state.stroke={kind:"pan",id:event.pointerId,x:event.clientX,y:event.clientY,vx:state.view.x,vy:state.view.y};canvas.setPointerCapture(event.pointerId);return;}
        if(event.button!==0)return;
        const p=cellAt(event);if(!p)return;event.preventDefault();canvas.focus({preventScroll:true});state.hover=p;
        if(state.paste && state.clipboard){pasteAt(p);return;}
        if(state.copyMode)state.stroke={kind:"copy",id:event.pointerId,start:p,last:p};
        else if(state.tool)state.stroke={kind:"line",id:event.pointerId,start:p,last:p};
        else {state.inspected=p;renderInspector();status("선택한 칸의 배치물을 확인하세요.");draw();return;}
        canvas.setPointerCapture(event.pointerId);draw();
    });
    canvas.addEventListener("pointermove",event=>{
        const stroke=state.stroke;
        if(stroke?.kind==="pan" && stroke.id===event.pointerId){state.view.x=stroke.vx+event.clientX-stroke.x;state.view.y=stroke.vy+event.clientY-stroke.y;draw();return;}
        const p=cellAt(event,!!stroke);state.hover=p;el("cadCoords").textContent=p?`좌표 ${p.x}, ${p.y}`:"좌표 —";
        if(stroke && stroke.id===event.pointerId && p)stroke.last=p;draw();
    });
    function finishPointer(event,cancel=false){
        const stroke=state.stroke;if(!stroke || stroke.id!==event.pointerId)return;state.stroke=null;
        if(!cancel && stroke.kind==="line")paint(M.line(stroke.start.x,stroke.start.y,stroke.last.x,stroke.last.y));
        if(!cancel && stroke.kind==="copy"){state.clipboard=M.copyRegion(block(),stroke.start,stroke.last);state.selection={a:stroke.start,b:stroke.last};state.copyMode=false;status(`${state.clipboard.width}×${state.clipboard.height} 영역 복사 · Ctrl+V로 붙여넣기`);}
        draw();
    }
    canvas.addEventListener("pointerup",event=>finishPointer(event));canvas.addEventListener("pointercancel",event=>finishPointer(event,true));
    canvas.addEventListener("pointerleave",()=>{if(!state.stroke){state.hover=null;el("cadCoords").textContent="좌표 —";draw();}});
    canvas.addEventListener("contextmenu",event=>{
        event.preventDefault();const p=cellAt(event);if(!p)return;
        const objects=block().objects.filter(o=>o.x===p.x&&o.y===p.y),object=objects[objects.length-1],type=object?.type||state.tool;
        const prefix=prefixFor[type];if(prefix && suggestions[prefix]){state.hover=p;openCommand(prefix+" ");status("하위 항목을 선택하세요.");}
        else status("이 칸에는 하위 선택 항목이 없습니다.");
    });
    for(const type of ["mousedown","mouseup","auxclick"])screen.addEventListener(type,event=>{if(event.button===1||event.button===3||event.button===4)event.preventDefault();},true);
    screen.addEventListener("pointerdown",event=>{
        // pointerdown을 취소하면 브라우저가 mouseup을 생략할 수 있어, 뒤로/앞으로의 기본 동작은 mouseup에서 차단합니다.
        if(event.button!==3&&event.button!==4)return;event.stopPropagation();
        if(el("cadSaveDialog").open)return;if(el("cadCommand").hidden)openCommand();else confirmCommand();
    },true);
    mini.addEventListener("click",event=>{const r=mini.getBoundingClientRect(),b=block(),scale=Math.min((r.width-8)/b.size.width,(r.height-8)/b.size.height),ox=(r.width-b.size.width*scale)/2,oy=(r.height-b.size.height*scale)/2;
        const x=(event.clientX-r.left-ox)/scale,y=(event.clientY-r.top-oy)/scale,main=canvas.getBoundingClientRect();state.view.x=main.width/2-x*state.view.scale;state.view.y=main.height/2-y*state.view.scale;draw();});
    el("cadCommandInput").addEventListener("input",updateSuggestions);
    const editable=target=>target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.isContentEditable;
    function physicalKey(event){
        if(/^Key[A-Z]$/.test(event.code))return event.code.slice(3).toLowerCase();
        if(/^Digit[0-9]$/.test(event.code))return event.code.slice(5);
        if(event.code==="Space")return " ";if(event.code==="Slash")return "/";if(event.code==="Minus")return "-";return null;
    }
    document.addEventListener("keydown",event=>{
        if(gameState!=="mapEditor")return;
        const input=el("cadCommandInput"),insideCommand=event.target===input;
        if(event.key==="Escape" && !el("cadSaveDialog").open){event.preventDefault();event.stopPropagation();cancelSelection();return;}
        if(el("cadSaveDialog").open)return;
        if(insideCommand){
            if(event.key==="Enter"){event.preventDefault();event.stopPropagation();confirmCommand();return;}
            if(!event.ctrlKey&&!event.metaKey&&!event.altKey){const c=physicalKey(event);if(c!==null){event.preventDefault();event.stopPropagation();input.setRangeText(c,input.selectionStart,input.selectionEnd,"end");updateSuggestions();return;}}
            return;
        }
        if(editable(event.target))return;
        if((event.ctrlKey||event.metaKey)&&!event.altKey){
            const code=event.code;
            if(code==="KeyZ"){event.preventDefault();event.stopPropagation();history(event.shiftKey?"redo":"undo");return;}
            if(code==="KeyY"){event.preventDefault();event.stopPropagation();history("redo");return;}
            if(code==="KeyC"){event.preventDefault();event.stopPropagation();state.copyMode=true;state.paste=false;state.tool=null;state.selection=null;status("드래그해 복사할 영역을 선택하세요.");draw();return;}
            if(code==="KeyV"){event.preventDefault();event.stopPropagation();if(!state.clipboard){status("먼저 Ctrl+C로 복사할 영역을 선택하세요.",true);return;}state.copyMode=false;state.paste=true;state.tool=null;status("붙여넣을 위치를 클릭하세요. 겹친 칸은 교체됩니다.");draw();return;}
            return;
        }
        if(event.ctrlKey||event.metaKey||event.altKey)return;
        const c=physicalKey(event);
        if(c && c!==" "){event.preventDefault();event.stopPropagation();openCommand(c);}
    },true);
    el("cadUndo").addEventListener("click",()=>history("undo"));el("cadRedo").addEventListener("click",()=>history("redo"));
    el("cadTestPlay").addEventListener("click",()=>{const result=window.startMapTestPlay?.(M.copy(block()));if(result && !result.ok)status(result.message,true);});
    el("cadNew").addEventListener("click",newBlock);el("cadFit").addEventListener("click",fit);
    for(const [id,kind,label] of [["cadRotate","rotate","회전"],["cadFlip","flip","좌우 반전"]])el(id).addEventListener("click",()=>{
        const unknown=block().objects.some(o=>o.type==="stairs" && !["up","down","left","right","undecided"].includes(o.direction));
        const next=M.transform(block(),kind);change(value=>Object.assign(value,next));state.selection=null;fit();
        if(state.autosaveOK)status(`${label}을 적용했습니다.${unknown?" 직접 입력한 계단 방향은 그대로 유지했습니다.":""}`);
    });
    el("cadResize").addEventListener("click",()=>{
        try{const width=Number(el("cadWidth").value),height=Number(el("cadHeight").value),result=M.resize(block(),width,height);
            if(result.clipped&&!window.confirm("범위 밖 타일과 배치물이 삭제됩니다. 크기를 변경할까요?")){renderBlocks();return;}
            change(next=>Object.assign(next,result.block));state.selection=null;fit();if(state.autosaveOK)status(`크기를 ${width}×${height}로 변경했습니다.`);
        }catch(error){status(error.message,true);renderBlocks();}
    });
    el("cadValidate").addEventListener("click",()=>{
        const result=M.validate(block()),root=el("cadValidation");root.replaceChildren();root.hidden=false;
        const title=document.createElement("strong");title.textContent="검증 결과";root.appendChild(title);
        const add=(message,warning=false)=>{const p=document.createElement("p");p.textContent=message;if(warning)p.className="warning";root.appendChild(p);};
        add(`출입구 ${M.entrancePositions(block()).length}칸 · 연결 규칙 미정`);
        const npcs=block().objects.filter(o=>o.type==="npcSpawn" && (!o.npc||o.npc==="undecided"));
        npcs.forEach(o=>add(`NPC 종류 미정: (${o.x}, ${o.y})`,true));
        result.errors.forEach(message=>add(message,true));result.warnings.forEach(message=>add(message,true));
        if(!result.errors.length&&!result.warnings.length&&!npcs.length)add("문제 없음 · 형식 검사 통과");
        status(result.errors.length?"검증 오류가 있습니다.":"검증을 완료했습니다.",!!result.errors.length);
    });
    const worldSelect=el("cadWorld");for(let i=1;i<=100;i++){const option=document.createElement("option");option.value=String(i);option.textContent=`${i}w`;worldSelect.appendChild(option);}
    el("cadSave").addEventListener("click",()=>{
        const value=block();if(![...worldSelect.options].some(option=>Number(option.value)===value.world)){const option=document.createElement("option");option.value=String(value.world);option.textContent=`${value.world}w`;worldSelect.appendChild(option);}
        worldSelect.value=String(value.world);el("cadWorldCustom").value="";el("cadBlockName").value=value.blockId;el("cadMemo").value=value.memo;el("cadSaveError").textContent="";el("cadSaveDialog").showModal();
    });
    el("cadSaveCancel").addEventListener("click",()=>el("cadSaveDialog").close());
    el("cadSaveConfirm").addEventListener("click",()=>{
        const world=Number(el("cadWorldCustom").value||worldSelect.value),name=el("cadBlockName").value.trim(),memo=el("cadMemo").value;
        if(!Number.isSafeInteger(world)||world<1||!M.validName(name)){el("cadSaveError").textContent="월드는 1 이상의 정수, 이름은 영문·숫자·-·_로 입력해 주세요.";return;}
        const next=M.copy(block());next.world=world;next.blockId=name;next.memo=memo;const result=M.validate(next);
        if(result.errors.length){el("cadSaveError").textContent=result.errors.join(" / ");return;}
        change(value=>Object.assign(value,next));
        const url=URL.createObjectURL(new Blob([JSON.stringify(block(),null,2)+"\n"],{type:"application/json;charset=utf-8"})),a=document.createElement("a");
        a.href=url;a.download=M.filename(block());document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        el("cadSaveDialog").close();status(`${M.filename(block())} 다운로드를 요청했습니다.${state.autosaveOK?"":" 자동 저장은 실패했습니다."}`,!state.autosaveOK);
    });
    el("cadImport").addEventListener("click",()=>el("cadFile").click());
    el("cadFile").addEventListener("change",async event=>{
        const input=event.currentTarget,file=input.files?.[0];if(!file)return;
        try{if(file.size>5*1024*1024)throw new Error("JSON 파일은 5MB 이하여야 합니다.");const imported=M.parse(await file.text());
            state.entries.push(cleanEntry(imported));state.index=state.entries.length-1;state.selection=null;state.inspected=null;state.paste=false;setValidationStale();saveAuto();render();fit();
            if(state.autosaveOK)status(`${file.name}을 불러왔습니다.`);
        }catch(error){status(error.message,true);}finally{input.value="";}
    });
    window.addEventListener("resize",()=>{if(gameState==="mapEditor")draw();});
    window.addEventListener("beforeunload",event=>{if(state.autosaveDirty&&!state.autosaveOK){event.preventDefault();event.returnValue="";}});
    window.UTUMapEditor=Object.freeze({
        open(){if(!state.entries.length){if(restore()){render();fit();el("cadAutoStatus").textContent="이 브라우저에 자동 저장됨";status("자동 저장한 작업을 복원했습니다.");}else newBlock();}else{render();fit();}},
        requestLeave(){return state.autosaveOK||window.confirm("자동 저장하지 못한 작업이 있습니다. 로비로 돌아갈까요?");},
        cancelSelection,
        // 작업 중인 입력란과 패널을 다시 만들지 않아 미적용 입력도 유지합니다.
        resume(){draw();},
        getCurrentBlock(){return block()?M.copy(block()):null;},
        getView(){return {...state.view};}
    });
})();
