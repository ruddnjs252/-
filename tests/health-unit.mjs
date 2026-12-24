import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = vm.createContext({ performance: { now: () => 1000 }, updatePlayerTotalStats() {} });
const run = code => vm.runInContext(code, sandbox);
run(fs.readFileSync(new URL('../data/items.js', import.meta.url), 'utf8'));
run(`let player = { baseMaxHp: 10, maxHp: 10, currentHp: 10, bonusHp: 0,
    equipment: { mainWeapon: null, chest: null }, maxStamina: 9, currentStamina: 9, level: 1, name: '테스트', exp: 0, maxExp: 100 };`);
run(fs.readFileSync(new URL('../js/health.js', import.meta.url), 'utf8'));

assert.equal(run('getPlayerAttack()'), 0.5);
assert.equal(run('attackToHealthDamage(getPlayerAttack())'), 1);
run('player.equipment.mainWeapon = { baseId: "sword_basic", sockets: [] }');
assert.equal(run('getPlayerAttack()'), 1);
assert.equal(run('attackToHealthDamage(getPlayerAttack())'), 2);
assert.equal(run('HEALTH_RULES.goblinHearts * 2'), 6);

run('player.currentHp = 8');
assert.equal(run('consumeHeartPickup()'), true);
assert.equal(run('player.currentHp'), 10);
assert.equal(run('player.bonusHp'), 0);
assert.equal(run('consumeHeartPickup()'), true);
assert.equal(run('player.bonusHp'), 2);
run('player.equipment.chest = { baseId: "armor_iron", sockets: [] }');
assert.equal(run('getArmorShields(player.equipment.chest).length'), 3);
for (const expectedHp of [9, 8, 7, 6]) {
    assert.equal(run('applyPlayerDamage(1).absorbed'), false);
    assert.equal(run('player.currentHp'), expectedHp);
    assert.equal(run('getArmorShields(player.equipment.chest).filter(s=>s.remaining>0).length'), 3);
}
assert.equal(run('player.bonusHp'), 2);
assert.equal(run('applyPlayerDamage(1).absorbed'), true);
assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), 0);
assert.equal(run('applyPlayerDamage(2).damage'), 2);
assert.equal(run('player.currentHp'), 4);
assert.equal(run('applyPlayerDamage(1).absorbed'), true);
assert.equal(run('applyPlayerDamage(2).damage'), 2);
assert.equal(run('player.currentHp'), 2);
assert.equal(run('applyPlayerDamage(1).absorbed'), true);
assert.equal(run('hasWorkingArmor(player.equipment.chest)'), false);
assert.equal(run('applyPlayerDamage(1).damage'), 1);
assert.equal(run('player.bonusHp'), 1);
assert.equal(run('player.currentHp'), 2);
assert.equal(run('applyPlayerDamage(2).damage'), 2);
assert.equal(run('player.bonusHp'), 0);
assert.equal(run('player.currentHp'), 1);

run('player.currentHp=6;player.bonusHp=2;player.heartLayout=null');
run('player.equipment.chest = { baseId: "armor_iron", sockets: [{ baseId: "scroll_protection", level: 3 }] }');
assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), 3);
run('applyPlayerDamage(2)');
assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), 2);
run('applyPlayerDamage(2); applyPlayerDamage(2)');
assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), 0);
run('applyPlayerDamage(2)');
assert.equal(run('player.currentHp'), 4);
run('applyPlayerDamage(2)');
assert.equal(run('getArmorShields(player.equipment.chest)[1].remaining'), 2);
run('player.equipment.chest.sockets[0].level = 5');
assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), 0);
assert.equal(run('getArmorShields(player.equipment.chest)[1].remaining'), 4);
for (let level = 1; level <= 5; level++) {
    run(`player.currentHp=6;player.bonusHp=0;player.heartLayout=null;player.equipment.chest = {baseId:'armor_iron',sockets:[{baseId:'scroll_protection',level:${level}}]}`);
    for (let hit = 1; hit <= level; hit++) {
        assert.equal(run('applyPlayerDamage(2).absorbed'), true);
        assert.equal(run('getArmorShields(player.equipment.chest)[2].remaining'), level - hit);
    }
}

// 방어막이 중간에 떨어져 있어도 비어 있는 위치의 하트만 닳아야 합니다.
run(`player.currentHp=6;player.bonusHp=0;player.heartLayout=null;
    player.equipment.chest={baseId:'armor_iron',sockets:[],shields:[{remaining:0,maxHits:1},{remaining:1,maxHits:1},{remaining:1,maxHits:1}]};
    applyPlayerDamage(1)`);
assert.deepEqual(JSON.parse(run('JSON.stringify(getPlayerHeartLayout().red)')), [1,2,2,0,0]);
assert.equal(run('player.currentHp'), 5);
run('consumeHeartPickup(2)');
assert.deepEqual(JSON.parse(run('JSON.stringify(getPlayerHeartLayout().red)')), [2,2,2,1,0], '획득한 하트는 빈 빨간 하트를 채움');
run(`player.currentHp=10;player.bonusHp=2;player.heartLayout=null;
    player.equipment.chest={baseId:'armor_iron',sockets:[]};
    applyPlayerDamage(99)`);
assert.equal(run('player.currentHp'), 6, '강한 타격은 방어되지 않은 빨간 하트만 소모');
assert.equal(run('player.bonusHp'), 2, '방어막 아래 노란 하트는 보호');
assert.equal(run('getArmorShields(player.equipment.chest).filter(s=>s.remaining>0).length'), 3, '남은 피해가 방어막으로 넘치지 않는 임시 규칙');

run('var target = { hp: 6, maxHp: 6, x: 0, y: 0, size: 30 }; markEnemyHealthVisible(target, 2500)');
assert.equal(run('target.healthVisibleUntil'), 4500);
run('markEnemyHealthVisible(target, 4000)');
assert.equal(run('target.healthVisibleUntil'), 6000);

const operations = [];
const context = new Proxy({}, { get(_target, key) { if (key === 'then') return undefined; return (...args) => operations.push([key, ...args]); }, set() { return true; } });
sandbox.canvasContext = context;
run('drawHealthHud(canvasContext, 10, 10); drawEnemyHearts(canvasContext, target, 5999)');
assert.ok(operations.some(op => op[0] === 'bezierCurveTo'));
operations.length = 0;
run('drawEnemyHearts(canvasContext, target, 6000)');
assert.equal(operations.length, 0);
operations.length = 0;
run('drawHeart(canvasContext, 0, 0, 20, 1, "red")');
assert.ok(operations.some(op => op[0] === 'rect' && op[3] === 10), '반쪽 하트는 절반만 채움');
console.log('체력·공격·방어막·하트 회복·표시 시간 검사 통과');
