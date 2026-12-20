# UTU 개발 환경 및 실행 가이드 (ENVIRONMENT.md)

> **문서 목적**: 노트북(Windows)과 Android 태블릿(Termux + Debian 12 ARM64 + XFCE + Antigravity) 환경에서 프로젝트를 설정, 실행, 테스트할 때 필요한 정보와 환경별 주의사항을 제공합니다.

---

## 1. 프로젝트 기술 스택 및 구조

- **코어 기술**: 순수 웹 표준 기술 (HTML5 Canvas 2D API, Vanilla JavaScript, CSS3)
- **외부 의존성 (Dependencies)**: **없음 (0개)**
  - `npm`, `yarn`, `pnpm` 등 패키지 매니저 불필요
  - Webpack, Vite 등의 번들러나 트랜스파일러 빌드 과정 불필요
  - 브라우저만 있으면 즉시 실행 가능
- **데이터 영속성**: 브라우저 `localStorage` (첫 방문 안내창 체크 등에 사용)

---

## 2. 노트북 개발 환경 (Windows)

### 연습장 실행·검증 (v0.2.7.1105.3)

- 새로고침 후 로비의 `연습장`을 선택. 오른쪽 AI·몬스터·무기 메뉴를 사용하며 무기 선택 아래 소켓을 누르면 소지품 없이 두루마리를 시험할 수 있음. 활 화살은 연습 중 무제한. `나가기` 또는 연습장 시스템 메뉴의 로비 복귀로 입장 전 상태를 복원.
- 연습장은 밝은 화면과 방 전체 고정 카메라를 사용. 작은 세로 화면에서는 전체 방이 축소되므로 실제 태블릿에서 축소율과 조작 감각 검수 필요. 메뉴를 접으면 사용 가능한 화면 폭이 늘어남.
- `v0.2.7.1107.3`부터 연습장 몬스터는 공중인 플레이어에게 근접 피해를 주지 않으며 착지한 프레임부터 다시 피해 가능. 걷기 바운스·지상 대시는 보호되지 않음. 본게임 피해 규칙은 변경하지 않음.
- 공중 상태는 `getPlayerAirState()`/`isPlayerAirborne()` 사용, 정상 착지는 `consumePlayerLandingEvent()`로 1회 소비. 메뉴 정지 시간 제외, 사망/맵 이동/퇴장은 착지 발동 아님. 무거운 착지·에어워크 효과와 실제 추가 점프는 아직 구현하지 않았음. `node tests/player-motion-unit.mjs`, `--practice`, `--player-motion` 검사 통과. 실제 Android 실기 확인은 필요.
- `v0.2.7.1107.2`부터 연습장 무기 대기 방향은 캐릭터의 8방향 기준. 마우스만 움직이면 대기 중 무기는 돌지 않지만 공격/조준 시 캐릭터가 마우스를 향하는 동작은 유지. 본게임은 기존 무기 마우스 추적 유지. `--practice`는 두 모드의 실제 무기 그리기 각도·점프 변환과 실제 마우스 입력을 비교하며 Android 실기 검증은 별도 필요.
- `v0.2.7.1107.1`부터 강타를 장착한 같은 소켓을 다시 누르면 강화·교체 선택 표시. 같은 강타를 선택할 때마다 1단계 상승하며 현재/다음 레벨·힘 증가량을 확인할 수 있음. 실제 재료 미소모·퇴장 시 원본 복원 유지. `--practice --screenshot` 검사에 반복 강화와 강화 안내 캡처 포함. 실제 Android 터치 감각은 검증 필요.
- 연습 중 장비·인챈트·소모품·스킬 변경은 임시 상태이며 나가면 사라짐. 코드 작업 시 원본 참조를 연습 중에 수정하지 말고 `practiceState.snapshot`의 보존 규칙을 지킬 것. 예약 공격도 플레이어 참조/맵 확인을 제거하면 안 됨.
- 직접 실행한 Windows Chrome 검사: `node tests/title-ripple-smoke.mjs --practice --screenshot`. 메뉴·전투·AI·원본 복원·모바일 입력과 데스크톱/세로 화면 캡처를 확인하며 OS 임시 폴더에 이미지 저장. 기존 `--lobby`, `--player-motion` 회귀 검사도 통과.
- [검증 필요] Android ARM64 자동 검사 실행/성능·실제 터치와 음악 청음은 확인하지 않음. 타이틀~로비 음악은 연습에서도 기존 상태로 유지하고, 기존 온라인 입장에서 종료함.

### 플레이어 이동·점프 확인 (v0.2.7.1105.1)

- WASD/방향키 이동, Shift 달리기, Space 덤블링 점프. 모바일은 조이스틱과 `점프` 버튼 사용.
- 점프는 700ms·150px·최대 높이 42px이며 기존 도약 스킬과 별개. 공중 방향 변경·추가 점프·공격/스킬·벽 넘기는 지원하지 않음. 연습장 한정 공중 몬스터 피해 차단을 지원하며 본게임은 기존 피해 규칙 유지. 가방과 시스템 메뉴에서는 점프 진행을 일시정지.
- 파일 직접 열기에서는 브라우저 보안상 투명 여백 측정이 제한될 수 있어 로컬 HTTP 실행 권장.
- Windows에서 직접 통과한 검사:

  ```powershell
  node tests/player-motion-unit.mjs
  node tests/title-ripple-smoke.mjs --player-motion --screenshot
  node tests/title-ripple-smoke.mjs --lobby
  node tests/title-ripple-smoke.mjs --title-transition
  ```

- 브라우저 검사기는 기본 Windows Chrome 경로를 사용하며 `UTU_CHROME_PATH`로 경로 지정 가능. 제한된 실행 환경에서는 Chrome 제어 연결이 시간 초과되어 허용된 로컬 브라우저 실행이 필요했음. 다른 사용자 브라우저를 종료하거나 개인 프로필을 사용하지 말 것.
- 점프 검사는 가상 시계로 중간 자세를 확인한 뒤 실제 화면 프레임으로 약 0.7초 점프·착지를 별도로 확인. `--screenshot`의 확대 검토 캡처는 OS 임시 폴더에 저장.
- `v0.2.7.1105.2`부터 `--player-motion`에 던전 시야 픽셀 검사가 포함됨. 8방향×4자세에서 조명 겹침·60도 경계·420px 거리·외부 어둠 농도를 확인하며 `--screenshot`은 수정된 던전 화면도 캡처. 검사 화면 크기 변경 후 `resizeCanvas()`로 동기화하며 실제 Android 검증을 대신하지 않음.
- [검증 필요] Android ARM64에서 이 Node/Chrome 자동 검사 명령의 실행, 실제 점프 성능·버튼 배치·멀티 터치 감각은 확인하지 않음. 모바일 화면 모의 검사를 실제 태블릿 검증으로 간주하지 말 것.

- **OS**: Windows 11
- **에디터**: Antigravity IDE / VS Code
- **브라우저**: Google Chrome, Microsoft Edge 권장

### 실행 방법
1. **VS Code Live Server (가장 권장)**:
   - 에디터에서 `index.html` 우클릭 &rarr; `Open with Live Server` 클릭.
   - 코드 수정 시 브라우저가 자동으로 새로고침되어 가장 쾌적합니다.
2. **Python 내장 웹 서버**:
   ```powershell
   python -m http.server 8080
   ```
   - 브라우저에서 `http://localhost:8080` 접속.
3. **직접 파일 열기**:
   - 파일 탐색기에서 `index.html`을 더블 클릭하여 브라우저로 열기.
   - (주의: 일부 브라우저 보안 정책에 따라 이미지 에셋 로딩에 제한이 있을 수 있으므로 로컬 서버 실행을 권장합니다.)

---

## 3. Android 태블릿 개발 환경 (Android + Termux + Debian 12 ARM64)

### 3.1 환경 사양
- **기반 OS**: Android
- **터미널 계층**: Termux
- **리눅스 컨테이너**: Debian 12 (ARM64 아키텍처)
- **데스크톱 환경**: XFCE
- **개발 도구**: Antigravity IDE

---

### 3.2 태블릿에서 프로젝트 가져오기 (Git Clone)

Termux 또는 Debian 12 터미널 환경에서 아래 명령어를 실행합니다:

```bash
# 원하는 작업 디렉터리로 이동
cd ~/workspace

# GitHub 저장소 복제 (기존 URL 연결)
git clone https://github.com/ruddnjs252/-.git UTU

# 프로젝트 디렉터리 이동
cd UTU

# 상태 확인
git status
```

---

### 3.3 태블릿에서의 실행 방법

#### 방법 1: Python 로컬 HTTP 서버 실행 (가장 권장)
브라우저의 `file://` 보안 정책(로컬 이미지 로딩 CORS 제한)을 회피하고 실제 웹 환경과 동일하게 구동하는 가장 안정적인 방법입니다.

```bash
# UTU 디렉터리 내부에서 실행
python3 -m http.server 8080
```
- **접속 방법**:
  - Debian XFCE 내부 브라우저(Firefox-ESR 또는 Chromium)에서 `http://localhost:8080` 접속
  - 또는 안드로이드 외부 네이티브 브라우저(Chrome/Samsung Internet)에서 `http://localhost:8080` 접속

#### 방법 2: Antigravity 내장 웹 브라우저/프리뷰 도구
- [검증 필요] 태블릿용 Antigravity IDE 내부에서 `index.html`의 실시간 프리뷰 기능 지원 여부 및 포트 포워딩 상태는 실기 환경에서 확인이 필요합니다.

#### 방법 3: XFCE 파일 관리자(Thunar)에서 직접 열기
- [검증 필요] Thunar에서 `index.html`을 브라우저로 직접 열었을 때, `new Image()`로 로드되는 로컬 스프라이트 파일들이 브라우저 보안 제약 없이 캔버스에 정상 출력되는지 검증이 필요합니다.

---

### 3.4 태블릿 환경 개발 시 주의사항

1. **터치 입력 및 가상패드(VPad) 동작**:
   - 물리 마우스/키보드가 연결되지 않은 터치 전용 환경에서는 화면 좌측 하단의 가상 조이스틱과 우측 퀵슬롯이 즉시 활성화되어야 합니다.
   - 캔버스 터치 좌표 계산 시 CSS 크기와 캔버스 내부 해상도(`canvas.width`, `canvas.height`) 간의 비율 보정(`getBoundingClientRect()`)이 태블릿 해상도에서도 어긋나지 않는지 확인해야 합니다.
2. **뷰포트 제스처 방지**:
   - 게임 도중 두 손가락 핀치 줌(확대)이나 더블 탭 확대가 일어나지 않도록 메타 태그(`maximum-scale=1.0, user-scalable=no`)가 적용되어 있습니다.
3. **성능 및 발열**:
   - ARM64 에뮬레이션 또는 chroot 환경 특성상 캔버스 렌더링 프레임(FPS)이 저하될 수 있으므로, 불필요한 루프 내 객체 생성이나 과도한 이펙트 연산은 피해야 합니다.

---

## 4. 환경 간 작업 전환(인수인계) 워크플로우

노트북과 태블릿을 번갈아 사용할 때 작업 순서:

```
[노트북에서 작업 마칠 때]
1. docs/DEVELOPMENT_LOG.md 및 docs/PROJECT_STATUS.md 최신 상태 갱신
2. git add .
3. git commit -m "작업 내용 요약"
4. git push origin main

               ▼ (GitHub 원격 저장소 동기화)

[태블릿에서 작업 시작할 때]
1. cd UTU && git pull origin main
2. docs/PROJECT_STATUS.md 와 docs/DEVELOPMENT_LOG.md 읽기
3. 작업 계획 수립 후 대화 우선 규칙에 따라 진행
```
