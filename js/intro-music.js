// 타이틀부터 로비까지 두 곡을 순서대로 재생합니다.
(function () {
    "use strict";

    window.createIntroMusic = function ({ tracks, volume = 0.3, onStateChange }) {
        const audio = document.createElement("audio");
        audio.id = "introBackgroundMusic";
        audio.preload = "metadata";
        audio.hidden = true;
        audio.volume = Math.min(1, Math.max(0, volume));
        document.body.appendChild(audio);

        let trackIndex = 0;
        let enabled = true;
        let stopped = false;
        let state = "loading";
        let revision = 0;
        let pending = null;
        let fadeTimer = null;
        const failedTracks = new Set();

        function publish(nextState) {
            state = nextState;
            if (typeof onStateChange === "function") onStateChange(state);
        }

        function selectTrack(index) {
            trackIndex = index;
            revision += 1;
            pending = null;
            audio.src = tracks[trackIndex];
            audio.load();
        }

        function skipFailedTrack() {
            if (stopped || !enabled || failedTracks.has(trackIndex)) return;
            failedTracks.add(trackIndex);
            const next = tracks.findIndex((track, index) => !failedTracks.has(index));
            if (next < 0) {
                audio.pause();
                publish("unavailable");
                return;
            }
            selectTrack(next);
            requestPlay();
        }

        function requestPlay() {
            if (stopped || !enabled || pending) return;
            const operation = { revision };
            pending = operation;
            publish("loading");
            // 입력 이벤트에서 호출된 경우 사용자 재생 권한을 바로 사용합니다.
            Promise.resolve(audio.play()).then(() => {
                if (operation.revision !== revision) return;
                if (stopped || !enabled) {
                    audio.pause();
                    return;
                }
                publish("playing");
            }).catch(error => {
                if (operation.revision !== revision || stopped || !enabled) return;
                if (error.name === "NotAllowedError") {
                    publish("blocked");
                } else if (error.name !== "AbortError") {
                    skipFailedTrack();
                }
            }).finally(() => {
                if (pending === operation) pending = null;
            });
        }

        audio.addEventListener("ended", () => {
            if (stopped || !enabled) return;
            selectTrack((trackIndex + 1) % tracks.length);
            requestPlay();
        });
        audio.addEventListener("error", () => {
            if (audio.error) skipFailedTrack();
        });

        function resumeAfterGesture() {
            if (state === "blocked" && enabled && !stopped) requestPlay();
        }

        function toggle() {
            if (stopped) return;
            if (enabled && (state === "playing" || state === "loading")) {
                enabled = false;
                revision += 1;
                pending = null;
                audio.pause();
                publish("muted");
            } else {
                enabled = true;
                if (state === "unavailable") {
                    failedTracks.clear();
                    selectTrack(trackIndex);
                }
                requestPlay();
            }
        }

        function fadeOutAndStop(duration = 1000) {
            if (stopped) return;
            stopped = true;
            revision += 1;
            pending = null;
            publish("fading");
            const initialVolume = audio.volume;
            const startedAt = performance.now();

            function finish() {
                clearInterval(fadeTimer);
                fadeTimer = null;
                audio.pause();
                audio.removeAttribute("src");
                audio.load();
                audio.remove();
                publish("stopped");
            }

            if (audio.paused || duration <= 0) {
                finish();
                return;
            }
            fadeTimer = setInterval(() => {
                const progress = Math.min(1, (performance.now() - startedAt) / duration);
                audio.volume = initialVolume * (1 - progress);
                if (progress >= 1) finish();
            }, 40);
        }

        selectTrack(0);
        requestPlay();
        return { resumeAfterGesture, toggle, fadeOutAndStop };
    };
})();
