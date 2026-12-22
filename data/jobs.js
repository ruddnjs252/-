// [JOB-001-START] 직업 목록 및 기본 공격 판정 데이터
const JOB_DATA = [
    { 
        name: "견습 기사", req: [], type: "basic", desc: "기본 기사 계열 시작 직업", usesMana: false,
        normal: { name: "베기", bonusDmg: 5, spread: Math.PI / 2, range: 60, desc: "부채꼴 공격 (힘×3 + 5)" },
    },
    { 
        name: "기사", req: ["hp", "str"], reqVal: 6, type: "basic", desc: "요구: 체력 6, 힘 6", usesMana: false,
        normal: { name: "강화 베기", bonusDmg: 10, spread: (Math.PI * 2) / 3, range: 75, desc: "넓은 부채꼴 공격 (힘×3 + 10)" },
    },
    { 
        name: "광전사", req: ["str"], reqVal: 15, type: "special", desc: "요구: 힘 15 (성장 후 전직)", usesMana: false,
        normal: { name: "광범위 휘두르기", bonusDmg: 15, spread: Math.PI, range: 90, desc: "반원 휘두르기 (힘×3 + 15)" },
    },
    { 
        name: "성기사", req: ["hp"], reqVal: 10, type: "special", desc: "요구: 체력 10 (신앙무기 소지)", usesMana: false,
        normal: { name: "집중 베기", bonusDmg: 10, spread: Math.PI / 3, range: 80, desc: "집중된 부채꼴 공격 (힘×3 + 10)" },
    }
];
// [JOB-001-END]
