import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export async function checkMapEditor({send,evaluate,until,downloadDir,capture}) {
    const click=async selector=>{
        const point=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('대상 없음: '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
        await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});
        await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});
    };
    const value=async(selector,text,event='input')=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(text)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
    const tool=type=>click(`[data-tool="${type}"]`);
    const cell=(x,y)=>click(`.me-cell[data-x="${x}"][data-y="${y}"]`);
    const current=()=>evaluate('UTUMapEditor.getCurrentBlock()');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
    await until('playerSprites.loaded');
    await evaluate(`resizeCanvas();gameState='lobby';titleScreen.style.display='none';loginScreen.style.display='none';animScreen.style.display='none';lobbyScreen.classList.remove('hidden-screen')`);
    const dungeonBefore=await evaluate('JSON.stringify(MAP_DATA.dungeon)');
    await click('#lobbyDeveloperButton');await click('#lobbyMapToolButton');
    assert.equal(await evaluate('gameState'),'mapEditor');
    let block=await current();
    assert.deepEqual({world:block.world,id:block.blockId,size:block.size},{world:1,id:1,size:{width:16,height:16}});
    assert.ok((await evaluate(`document.querySelector('.me-left .me-hint').textContent`)).includes('중복'));
    await value('#meWidth','6');await value('#meHeight','5');await click('#meResize');
    await value('#meMemo','입구와 스폰 확인');
    await tool('wall');await cell(0,0);
    await tool('entrance');await cell(1,1);
    await tool('stairs');await value('input[list="meDirectionList"]','custom-east');await cell(2,1);
    await tool('chest');await value('input[list="meGradeList"]','custom-grade');await cell(3,1);
    await tool('mobSpawn');await cell(4,1);
    await tool('revivalSpawn');await cell(1,2);
    await tool('npcSpawn');await cell(5,4);
    block=await current();
    assert.equal(block.tiles[0][0],'wall');assert.equal(block.tiles[1][1],'entrance');
    assert.deepEqual(block.objects,[
        {type:'stairs',x:2,y:1,direction:'custom-east'},
        {type:'chest',x:3,y:1,grade:'custom-grade'},
        {type:'mobSpawn',x:4,y:1,mob:'goblin'},
        {type:'revivalSpawn',x:1,y:2},
        {type:'npcSpawn',x:5,y:4,npc:'undecided'}
    ]);
    await click('#meUndo');assert.equal((await current()).objects.length,4);
    await click('#meRedo');assert.equal((await current()).objects.length,5);
    await tool('wall');
    const drag=await evaluate(`(()=>{const a=document.querySelector('.me-cell[data-x="0"][data-y="4"]').getBoundingClientRect(),b=document.querySelector('.me-cell[data-x="1"][data-y="4"]').getBoundingClientRect();return {from:{x:a.left+a.width/2,y:a.top+a.height/2},to:{x:b.left+b.width/2,y:b.top+b.height/2}};})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...drag.from,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',...drag.to,button:'left',buttons:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...drag.to,button:'left',clickCount:1});
    assert.deepEqual((await current()).tiles[4].slice(0,2),['wall','wall'],'드래그로 이어서 칠하기');
    await click('#meUndo');assert.deepEqual((await current()).tiles[4].slice(0,2),['floor','floor'],'드래그 한 번을 한 번에 되돌리기');
    await click('#meRedo');assert.deepEqual((await current()).tiles[4].slice(0,2),['wall','wall']);
    await click('#meUndo');
    await tool('select');await cell(2,1);
    assert.equal(await evaluate(`document.querySelector('input[list="meDirectionList"]').value`),'custom-east');
    await click('input[list="meDirectionList"]');
    await evaluate(`document.querySelector('input[list="meDirectionList"]').select()`);
    await send('Input.insertText',{text:'custom-west'});
    await tool('chest');
    assert.ok(await evaluate(`document.querySelector('[data-tool="chest"]').classList.contains('active')`),'옵션 입력 후 다른 도구를 바로 선택');
    assert.equal((await current()).objects[0].direction,'custom-west','선택한 계단 옵션 수정');
    await click('#meUndo');assert.equal((await current()).objects[0].direction,'custom-east');
    await click('#meRedo');assert.equal((await current()).objects[0].direction,'custom-west');
    block=await current();
    await click('#meValidate');
    assert.match(await evaluate(`document.getElementById('meValidation').textContent`),/형식 검사 통과/);
    if(capture) await capture('map-editor-filled');

    await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
    await click('#meExportTop');
    const downloaded=path.join(downloadDir,'W1-001.json');
    for(let i=0;i<100&&!fs.existsSync(downloaded);i++) await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(fs.existsSync(downloaded),true,'JSON 파일 실제 다운로드');
    const saved=JSON.parse(fs.readFileSync(downloaded,'utf8'));
    assert.deepEqual(saved,block,'다운로드한 JSON에 타일·옵션·NPC 스폰 좌표 저장');

    await tool('wall');await cell(5,0);
    const edited=await current();assert.equal(edited.tiles[0][5],'wall');
    const {root}=await send('DOM.getDocument',{depth:1});
    const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'#meFile'});
    await evaluate('window.__testConfirm=window.confirm;window.confirm=()=>false');
    await send('DOM.setFileInputFiles',{nodeId,files:[downloaded]});
    await new Promise(resolve=>setTimeout(resolve,200));
    assert.deepEqual(await current(),edited,'같은 번호의 미저장 블록 교체를 취소하면 유지');
    await evaluate('window.confirm=()=>true');
    await send('DOM.setFileInputFiles',{nodeId,files:[downloaded]});
    await until(`document.getElementById('meStatus').textContent.includes('불러왔습니다')`);
    assert.deepEqual(await current(),saved,'저장한 블록과 NPC 좌표를 정확히 복원');
    const invalid=path.join(downloadDir,'invalid.json');fs.writeFileSync(invalid,'{"version":"invalid"}');
    await send('DOM.setFileInputFiles',{nodeId,files:[invalid]});
    await until(`document.getElementById('meStatus').classList.contains('is-error')`);
    assert.deepEqual(await current(),saved,'잘못된 파일은 현재 블록을 덮어쓰지 않음');

    await click('#meNew');assert.equal((await current()).blockId,2);
    await click('#meWorldSummary');await value('#meWorldNumber','2');await click('#meWorldGo');
    assert.equal(await current(),null);
    await click('#meNew');block=await current();assert.equal(block.world,2);assert.equal(block.blockId,1);
    await click('#meWorldSummary');await click('.me-world-option');
    assert.equal((await current()).world,1);
    await click('#meNew');assert.equal((await current()).blockId,3,'월드별 제작 순서로 번호 증가');
    assert.deepEqual(await evaluate(`JSON.parse(localStorage.getItem('utu-map-editor-counters-v1'))`),{'1':3,'2':1},'월드별 번호 기록 유지');
    await evaluate('window.confirm=()=>false');await click('#mapToolBackButton');assert.equal(await evaluate('gameState'),'mapEditor','미저장 확인 취소');
    await evaluate('window.confirm=()=>true');await click('#mapToolBackButton');assert.equal(await evaluate('gameState'),'lobby');
    await click('#lobbyDeveloperButton');await click('#lobbyMapToolButton');
    assert.equal((await current()).blockId,3,'같은 실행 중 로비 복귀 후 편집 중인 블록 유지');
    await click('#mapToolBackButton');assert.equal(await evaluate('gameState'),'lobby');
    await evaluate('window.confirm=window.__testConfirm');
    assert.equal(await evaluate('JSON.stringify(MAP_DATA.dungeon)'),dungeonBefore,'기존 던전 데이터 보존');
    return {tiles:'확인',objects:'확인',npc:'좌표·undecided 복원',download:'W1-001.json',import:'동일 복원',numbers:'월드별 확인'};
}
