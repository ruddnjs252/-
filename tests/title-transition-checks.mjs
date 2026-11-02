// 배경 구도는 유지하고 원형 파동 후 로그인 화면이 천천히 나타나는지 확인합니다.
import assert from 'node:assert/strict';

export async function checkTitleTransition({ send, evaluate, until, navigate, url, capture }) {
    const read = () => evaluate(`(() => {
        const video = document.getElementById('titleBackgroundVideo');
        const rect = video.getBoundingClientRect();
        const style = getComputedStyle(video);
        const login = document.querySelector('.login-screen');
        return {
            state: gameState,
            geometry: {x: rect.x, y: rect.y, width: rect.width, height: rect.height},
            transform: style.transform, animation: style.animationName,
            paused: video.paused, time: video.currentTime,
            blur: getComputedStyle(login).backdropFilter,
            transition: getComputedStyle(login).transitionDuration,
            loginHidden: login.classList.contains('hidden-screen'),
            backgroundHidden: titleScreen.classList.contains('hidden-screen'),
            ringCount: document.querySelectorAll('.title-ring').length,
            distortionCount: document.querySelectorAll('.title-distortion-canvas,.title-touch-glow,.title-ripple,.title-fallback-distortion').length,
            rippleLoaded: typeof window.createTitleRippleEffect !== 'undefined'
        };
    })()`);
    const results = [];

    for (const mode of ['mouse', 'touch']) {
        if (mode === 'touch') {
            await navigate(url + '?touch');
            await until(`typeof gameState !== 'undefined' && document.getElementById('titleBackgroundVideo').readyState >= 2`);
        }
        const before = await read();
        assert.equal(before.state, 'title');
        assert.equal(before.rippleLoaded, false, '불필요한 굴절 모듈이 로드됐습니다.');
        // 실제 입력 처리 직후 상태를 기록해 검사 명령의 왕복 지연과 분리합니다.
        await evaluate(`(() => {
            titleScreen.addEventListener('pointerdown', () => {
                const ring = titleScreen.querySelector('.title-ring');
                window.__titleRingProbe = {
                    state: gameState,
                    paused: titleBackgroundVideo.paused,
                    time: titleBackgroundVideo.currentTime,
                    left: ring?.style.left, top: ring?.style.top,
                    duration: ring ? getComputedStyle(ring).animationDuration : null,
                    loginHidden: loginScreen.classList.contains('hidden-screen'),
                    startedAt: performance.now()
                };
                titleScreen.dispatchEvent(new PointerEvent('pointerdown', {clientX:100,clientY:120,bubbles:true}));
                __titleRingProbe.countAfterDuplicate = document.querySelectorAll('.title-ring').length;
            }, {once:true});
            const observer = new MutationObserver(() => {
                if (!loginScreen.classList.contains('hidden-screen')) {
                    window.__titleLoginStartElapsed = performance.now() - __titleRingProbe.startedAt;
                    observer.disconnect();
                }
            });
            observer.observe(loginScreen, {attributes:true, attributeFilter:['class']});
        })()`);
        if (mode === 'mouse') {
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 80, y: 100, button: 'left', clickCount: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 80, y: 100, button: 'left', clickCount: 1 });
        } else {
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 100 }] });
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        const probe = await evaluate('window.__titleRingProbe');
        assert.equal(probe.state, 'title', '파동 중에는 로그인 화면을 가려야 합니다.');
        assert.equal(probe.paused, true);
        assert.equal(probe.left, '80px');
        assert.equal(probe.top, '100px');
        assert.equal(probe.duration, '1.2s');
        assert.equal(probe.loginHidden, true);
        assert.equal(probe.countAfterDuplicate, 1, '중복 입력으로 파동이 여러 개 생성됐습니다.');
        await until(`gameState === 'login'`);
        const immediate = await read();
        assert.equal(immediate.paused, true);
        assert.deepEqual(immediate.geometry, before.geometry);
        assert.equal(immediate.transform, 'none');
        assert.equal(immediate.animation, 'none');
        assert.equal(immediate.distortionCount, 0);
        assert.equal(immediate.transition, '1.2s');
        assert.equal(immediate.ringCount, 0, '파동이 끝난 뒤 요소가 정리되지 않았습니다.');
        assert.equal(await evaluate('__titleLoginStartElapsed >= 1150'), true, '파동이 끝나기 전에 로그인이 나타났습니다.');
        assert.equal(immediate.blur, 'blur(8px)');
        assert.equal(immediate.loginHidden, false);
        assert.equal(immediate.backgroundHidden, false);

        // 전환을 두 번 실행하지 않는지 확인하고 실제 전환 완료까지 기다립니다.
        await evaluate(`titleScreen.dispatchEvent(new PointerEvent('pointerdown', {clientX: 100, clientY: 120, bubbles: true}))`);
        await new Promise(resolve => setTimeout(resolve, 1250));
        const after = await read();
        assert.deepEqual(after.geometry, before.geometry);
        assert.equal(after.transform, 'none');
        assert.equal(after.animation, 'none');
        assert.equal(after.distortionCount, 0);
        assert.equal(after.time, probe.time, '클릭 이후 영상 프레임이 계속 진행됐습니다.');
        assert.equal(after.state, 'login');
        if (capture) await capture('title-login-' + mode);
        results.push({input: mode, geometryFixed: true, videoPaused: true, wave: probe.duration, transition: after.transition});
        console.log((mode === 'mouse' ? '마우스' : '터치') + ' 입력: 고정 배경·원형 파동·느린 로그인 전환 통과');
    }
    await evaluate(`localStorage.setItem('utu_visited','true'); document.getElementById('loginNameInput').value='전환검사'; submitLogin(); skipIntroToLobby()`);
    assert.equal(await evaluate('gameState'), 'lobby');
    return results;
}
