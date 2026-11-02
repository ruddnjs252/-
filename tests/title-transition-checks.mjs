// 화면 구도와 영상 프레임을 유지하면서 로그인 화면만 나타나는지 확인합니다.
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
        if (mode === 'mouse') {
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 80, y: 100, button: 'left', clickCount: 1 });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 80, y: 100, button: 'left', clickCount: 1 });
        } else {
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 100 }] });
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        const immediate = await read();
        assert.equal(immediate.state, 'login', '입력 직후 로그인 전환이 시작돼야 합니다.');
        assert.equal(immediate.paused, true);
        assert.deepEqual(immediate.geometry, before.geometry);
        assert.equal(immediate.transform, 'none');
        assert.equal(immediate.animation, 'none');
        assert.equal(immediate.distortionCount, 0);
        assert.equal(immediate.transition, '0.65s');
        assert.equal(immediate.blur, 'blur(8px)');
        assert.equal(immediate.loginHidden, false);
        assert.equal(immediate.backgroundHidden, false);

        // 전환을 두 번 실행하지 않는지 확인하고 실제 전환 완료까지 기다립니다.
        await evaluate(`titleScreen.dispatchEvent(new PointerEvent('pointerdown', {clientX: 100, clientY: 120, bubbles: true}))`);
        await new Promise(resolve => setTimeout(resolve, 750));
        const after = await read();
        assert.deepEqual(after.geometry, before.geometry);
        assert.equal(after.transform, 'none');
        assert.equal(after.animation, 'none');
        assert.equal(after.distortionCount, 0);
        assert.equal(after.time, immediate.time, '클릭 이후 영상 프레임이 계속 진행됐습니다.');
        assert.equal(after.state, 'login');
        if (capture) await capture('title-login-' + mode);
        results.push({input: mode, geometryFixed: true, videoPaused: true, transition: after.transition});
        console.log((mode === 'mouse' ? '마우스' : '터치') + ' 입력: 구도 고정·영상 정지·흐림 전환 통과');
    }
    await evaluate(`localStorage.setItem('utu_visited','true'); document.getElementById('loginNameInput').value='전환검사'; submitLogin(); skipIntroToLobby()`);
    assert.equal(await evaluate('gameState'), 'lobby');
    return results;
}
