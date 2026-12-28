// [ITEM-001-START] 아이템 기본 정적 데이터베이스 (ITEM_DB)
const ITEM_DB = {
    // 테스트 플레이에서만 지급하는 임시 머리 장비입니다. 이름·등급·획득 방법은 미정입니다.
    "dev_test_sight_goggles": {
        name: "투시 고글 (시험용)", type: "equip", equipSlot: "head", shape: [[1]],
        color: "#477a8d", devOnly: true, visionEffect: "revealHiddenEnemies", maxSockets: 0,
        desc: "테스트용: 가려진 적의 소멸범위와 모습을 확인합니다."
    },
    // [기본 검]: 주무기(mainWeapon) 전용, 힘 +5, 소켓 3칸
    "sword_basic":  { 
        name: "기본 검", 
        type: "equip", 
        equipSlot: "mainWeapon", 
        shape: [[1],[1],[1]], 
        color: "rgba(120, 120, 150, 0.9)", 
        icon: "assets/items/sword_basic.png",
        stats: { str: 5 }, 
        grade: "rare", attack: 0.5,
        maxSockets: 3,
        desc: "모험가들이 널리 사용하는 기본 검이다."
    }, 
    // 철갑옷은 방어막만 제공합니다. 개수와 등급은 개발용 임시값입니다.
    "armor_iron":   { 
        name: "철갑옷", 
        type: "equip", 
        equipSlot: "chest", 
        shape: [[1, 1], [1, 1]], 
        color: "rgba(80, 80, 80, 0.9)", 
        grade: "uncommon", devShieldCount: 3, // TODO: 기획 확정 필요 — 등급과 소켓은 기존 2칸 유지.
        maxSockets: 2,
        desc: "단단한 철판을 덧대어 만든 묵직한 갑옷이다."
    },    
    // [소비 아이템]: 포션
    "potion_hp":    { 
        name: "포션", 
        type: "potion", 
        shape: [[1]], 
        color: "rgba(200, 50, 50, 0.9)",
        healAmount: 50,
        desc: "체력을 50 회복시켜 주는 붉은 물약이다."
    }, 
    "heart_pickup": {
        name: "하트", type: "consumable", effect: "heart", shape: [[1]],
        color: "#d82740", desc: "빨간 하트를 회복하고 남은 양은 노란 하트로 얻습니다."
    },
    // [ㄱ자 도끼]: 주무기(mainWeapon) 전용
    "axe_battle":   { 
        name: "ㄱ자 도끼", 
        type: "equip", 
        equipSlot: "mainWeapon", 
        grade: "common", maxSockets: 1,
        shape: [[1, 1], [1, 0], [1, 0]], 
        color: "rgba(180, 100, 50, 0.9)",
        desc: "독특한 모양으로 제작된 강력한 전투 도끼다."
    },
    // [초보자 지팡이]: 주무기(mainWeapon) 전용, 마나 +8, 소켓 2칸
    "wand_basic":   {
        name: "초보자 지팡이", 
        type: "equip", 
        equipSlot: "mainWeapon", 
        color: "#8B4513", 
        shape: [[1],[1],[1]], 
        stats: { str: 0, mana: 8 }, 
        grade: "uncommon",
        maxSockets: 2, 
        desc: "마력을 집중하기 좋은 튼튼한 나무 지팡이."
    },
    // [기본 활]: 원거리 주무기(mainWeapon) 전용, 화살 소모, 소켓 3칸
    "bow_basic":    {
        name: "활",
        type: "equip",
        equipSlot: "mainWeapon",
        weaponType: "bow",
        grade: "rare",
        color: "#8B5A2B",
        shape: [[1], [1], [1]],
        stats: { str: 2 },
        maxSockets: 3,
        desc: "화살을 소모하여 먼 거리의 적을 저격하는 활이다."
    },
    // [화살]: 활 전용 소모품 (최대 64개 한 묶음)
    "arrow":        {
        name: "화살",
        type: "ammo",
        maxStack: 64,
        color: "#A0522D",
        shape: [[1]],
        desc: "활로 사격할 때 소모되는 화살이다. (최대 64개 중첩)"
    },
    // [인챈트 두루마리]: 장비 소켓 강화용
    "scroll_smite": { 
        name: "강타 두루마리", 
        type: "enchant", 
        shape: [[1]], 
        color: "#ff4444", 
        enchantEffect: { stat: "str", value: 5, name: "강타(+5)" },
        desc: "무기에 바르면 힘을 대폭 올려주는 주문서다."
    },
    "scroll_protection": {
        name: "보호 두루마리", type: "enchant", shape: [[1]], color: "#aeb3bf",
        enchantEffect: { type: "protection", name: "보호" },
        desc: "갑옷 방어막의 경도를 올립니다. 최대 5단계."
    },
    // ★ 활 전용 인챈트 두루마리: 추격
    "scroll_homing": {
        name: "추격 두루마리",
        type: "enchant",
        shape: [[1]],
        color: "#9c27b0",
        enchantEffect: { type: "homing", name: "추격" },
        desc: "활에 바르면 화살이 적을 자동으로 유도 추적한다."
    },
    // ★ 활 전용 인챈트 두루마리: 분열
    "scroll_split": {
        name: "분열 두루마리",
        type: "enchant",
        shape: [[1]],
        color: "#00bcd4",
        enchantEffect: { type: "split", name: "분열" },
        desc: "활에 바르면 발사 순간 1개의 화살이 3개로 분열되어 부채꼴로 발사된다."
    },
    // ★ 가방 아이템 3종
    "bag_small": {
        name: "소형 가방",
        type: "bag",
        equipSlot: "bag",
        bagRows: 3,
        bagCols: 8,
        shape: [[1, 1], [1, 1]],
        color: "#a0522d",
        desc: "상단 가방 슬롯에 착용 시 8×3 (24칸) 크기의 추가 가방 공간이 열립니다."
    },
    "bag_medium": {
        name: "중형 가방",
        type: "bag",
        equipSlot: "bag",
        bagRows: 5,
        bagCols: 8,
        shape: [[1, 1], [1, 1]],
        color: "#6b4226",
        desc: "상단 가방 슬롯에 착용 시 8×5 (40칸) 크기의 추가 가방 공간이 열립니다."
    },
    "bag_large": {
        name: "대형 가방",
        type: "bag",
        equipSlot: "bag",
        bagRows: 8,
        bagCols: 8,
        shape: [[1, 1], [1, 1]],
        color: "#3e2723",
        desc: "상단 가방 슬롯에 착용 시 8×8 (64칸) 크기의 대용량 추가 가방 공간이 열립니다."
    }
};
// [ITEM-001-END]
