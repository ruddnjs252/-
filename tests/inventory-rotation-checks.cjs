const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../js/inventory.js'), 'utf8');
const shapeCode = source.slice(source.indexOf('        function getRotatedShape'), source.indexOf('        let dragItemState'));
const rotateCode = source.slice(source.indexOf('        function attemptRotate('), source.indexOf('        // [MOD-020-6-END]'));
let map;
let renders = 0;
const context = {
    ITEM_DB: { line: { shape: [[1], [1], [1]] }, axe: { shape: [[1, 1], [1, 0], [1, 0]] }, square: { shape: [[1, 1], [1, 1]] } },
    getContainerMap: () => map,
    renderGridInventory: () => renders++,
    setTimeout: () => {}
};
vm.createContext(context);
vm.runInContext(shapeCode + rotateCode, context);
const element = { querySelectorAll: () => [] };
function check(baseId, x, y, rot, nextRot, expected, occupied = []) {
    map = Array.from({ length: 8 }, () => Array(8).fill(null));
    const item = { id: 'item', baseId, gridX: x, gridY: y, rot };
    const shape = context.getRotatedShape(context.ITEM_DB[baseId].shape, rot);
    shape.forEach((row, dy) => row.forEach((cell, dx) => { if (cell) map[y + dy][x + dx] = item.id; }));
    for (const [cx, cy] of occupied) map[cy][cx] = 'other';
    const result = context.attemptRotate(item, element, 'inventory', 'main', nextRot);
    assert.equal(result, expected.ok);
    assert.deepEqual([item.gridX, item.gridY, item.rot], expected.item);
}
check('line', 3, 2, 0, 1, { ok: true, item: [2, 3, 1] });
check('line', 2, 3, 1, 0, { ok: true, item: [3, 2, 0] });
check('square', 3, 2, 0, 1, { ok: true, item: [3, 2, 1] });
check('axe', 3, 2, 0, 1, { ok: true, item: [3, 3, 1] });
check('line', 3, 2, 0, 1, { ok: false, item: [3, 2, 0] }, [[2, 3]]);
check('line', 0, 2, 0, 1, { ok: true, item: [0, 3, 1] });
check('line', 7, 2, 0, 1, { ok: true, item: [5, 3, 1] });
check('line', 2, 0, 1, 0, { ok: true, item: [3, 0, 0] });
check('line', 2, 7, 1, 0, { ok: true, item: [3, 5, 0] });
check('line', 0, 2, 0, 1, { ok: true, item: [0, 2, 1] }, [[1, 3]]);
const filled = [];
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (!(x === 0 && y >= 2 && y <= 4)) filled.push([x, y]);
check('line', 0, 2, 0, 1, { ok: false, item: [0, 2, 0] }, filled);
assert.equal(renders, 9);
console.log('인벤토리 중심 회전과 충돌 복원 검사 통과');
