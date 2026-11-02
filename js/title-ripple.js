// [타이틀 전용 WebGL 굴절 파동]
// 클릭·터치 순간에만 영상 프레임을 GPU로 왜곡하고, 평소에는 렌더링하지 않습니다.
(function () {
    "use strict";

    const VERTEX_SHADER_SOURCE = `
        attribute vec2 aPosition;
        varying vec2 vUv;

        void main() {
            vUv = aPosition * 0.5 + 0.5;
            gl_Position = vec4(aPosition, 0.0, 1.0);
        }
    `;

    const FRAGMENT_SHADER_SOURCE = `
        precision mediump float;

        varying vec2 vUv;
        uniform sampler2D uTexture;
        uniform vec2 uCenter;
        uniform vec2 uCoverScale;
        uniform float uAspect;
        uniform float uProgress;
        uniform float uMaxRadius;

        void main() {
            vec2 delta = vUv - uCenter;
            vec2 metricDelta = vec2(delta.x * uAspect, delta.y);
            float distanceFromCenter = length(metricDelta);
            float waveRadius = uProgress * uMaxRadius;
            float distanceFromWave = distanceFromCenter - waveRadius;

            float waveWidth = mix(0.095, 0.045, uProgress);
            float normalizedDistance = distanceFromWave / waveWidth;
            float envelope = exp(-normalizedDistance * normalizedDistance);
            float oscillation = sin(distanceFromWave * 105.0);
            float strength = 0.024 * (1.0 - uProgress * 0.55);
            float displacement = oscillation * envelope * strength;

            vec2 direction = distanceFromCenter > 0.0001
                ? metricDelta / distanceFromCenter
                : vec2(0.0);
            vec2 distortedUv = vUv + vec2(direction.x / uAspect, direction.y) * displacement;
            vec2 textureUv = (distortedUv - 0.5) * uCoverScale + 0.5;

            vec4 color = texture2D(uTexture, textureUv);
            color.rgb += envelope * 0.045 * (1.0 - uProgress);
            gl_FragColor = color;
        }
    `;

    function compileShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const message = gl.getShaderInfoLog(shader) || "알 수 없는 셰이더 오류";
            gl.deleteShader(shader);
            throw new Error(message);
        }
        return shader;
    }

    function createProgram(gl) {
        const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
        const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
        const program = gl.createProgram();
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);
        gl.deleteShader(vertexShader);
        gl.deleteShader(fragmentShader);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const message = gl.getProgramInfoLog(program) || "알 수 없는 프로그램 연결 오류";
            gl.deleteProgram(program);
            throw new Error(message);
        }
        return program;
    }

    function createTitleRippleEffect(options) {
        const container = options && options.container;
        const video = options && options.video;
        const fallbackSrc = options && options.fallbackSrc;
        const onUnavailable = options && options.onUnavailable;
        if (!container || !video) return null;

        const canvas = document.createElement("canvas");
        canvas.className = "title-distortion-canvas";
        canvas.setAttribute("aria-hidden", "true");
        canvas.dataset.renderer = "unavailable";
        container.appendChild(canvas);

        const fallbackImage = new Image();
        if (fallbackSrc) fallbackImage.src = fallbackSrc;

        let gl = null;
        let program = null;
        let texture = null;
        let animationFrameId = 0;
        let rendererAvailable = false;

        try {
            gl = canvas.getContext("webgl", {
                alpha: true,
                antialias: false,
                depth: false,
                stencil: false,
                premultipliedAlpha: false,
                preserveDrawingBuffer: false
            });
            if (!gl) throw new Error("WebGL을 사용할 수 없습니다.");

            program = createProgram(gl);
            gl.useProgram(program);

            const positionBuffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
                -1, -1, 1, -1, -1, 1,
                -1, 1, 1, -1, 1, 1
            ]), gl.STATIC_DRAW);

            const positionLocation = gl.getAttribLocation(program, "aPosition");
            gl.enableVertexAttribArray(positionLocation);
            gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

            texture = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.uniform1i(gl.getUniformLocation(program, "uTexture"), 0);

            rendererAvailable = true;
            canvas.dataset.renderer = "webgl";
        } catch (error) {
            console.warn("타이틀 굴절 파동을 시작하지 못해 대체 효과를 사용합니다.", error);
            canvas.remove();
        }

        function stop() {
            if (animationFrameId) cancelAnimationFrame(animationFrameId);
            animationFrameId = 0;
            canvas.style.display = "none";
            canvas.dataset.active = "false";
        }

        function useFallback() {
            rendererAvailable = false;
            canvas.dataset.renderer = "unavailable";
            const wasActive = canvas.dataset.active === "true";
            stop();
            if (wasActive && typeof onUnavailable === "function") onUnavailable();
        }

        if (gl) {
            canvas.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
                useFallback();
            });
        }

        function resizeCanvas(rect) {
            const maxScale = Math.min(
                window.devicePixelRatio || 1,
                1.25,
                1280 / Math.max(1, rect.width),
                720 / Math.max(1, rect.height)
            );
            canvas.width = Math.max(1, Math.round(rect.width * maxScale));
            canvas.height = Math.max(1, Math.round(rect.height * maxScale));
            gl.viewport(0, 0, canvas.width, canvas.height);
        }

        function getTextureSource() {
            if (!video.classList.contains("is-unavailable") && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
                return {
                    element: video,
                    width: video.videoWidth,
                    height: video.videoHeight
                };
            }
            if (fallbackImage.complete && fallbackImage.naturalWidth > 0) {
                return {
                    element: fallbackImage,
                    width: fallbackImage.naturalWidth,
                    height: fallbackImage.naturalHeight
                };
            }
            return null;
        }

        function play(clientX, clientY, durationMs) {
            if (!rendererAvailable || !gl || !program) return false;
            const source = getTextureSource();
            if (!source) return false;

            const rect = container.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return false;

            stop();
            resizeCanvas(rect);
            canvas.style.display = "block";
            canvas.dataset.active = "true";

            const centerX = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
            const centerY = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
            const screenAspect = rect.width / rect.height;
            const sourceAspect = source.width / source.height;
            const coverScaleX = screenAspect < sourceAspect ? screenAspect / sourceAspect : 1;
            const coverScaleY = screenAspect > sourceAspect ? sourceAspect / screenAspect : 1;
            const farthestX = Math.max(centerX, 1 - centerX) * screenAspect;
            const farthestY = Math.max(centerY, 1 - centerY);
            const maxRadius = Math.hypot(farthestX, farthestY);
            const duration = Math.max(600, durationMs || 1200);
            const startTime = performance.now();

            gl.useProgram(program);
            gl.uniform2f(gl.getUniformLocation(program, "uCenter"), centerX, centerY);
            gl.uniform2f(gl.getUniformLocation(program, "uCoverScale"), coverScaleX, coverScaleY);
            gl.uniform1f(gl.getUniformLocation(program, "uAspect"), screenAspect);
            gl.uniform1f(gl.getUniformLocation(program, "uMaxRadius"), maxRadius);

            function render(now) {
                const progress = Math.min(1, (now - startTime) / duration);
                const currentSource = getTextureSource() || source;

                try {
                    gl.activeTexture(gl.TEXTURE0);
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                    gl.texImage2D(
                        gl.TEXTURE_2D,
                        0,
                        gl.RGBA,
                        gl.RGBA,
                        gl.UNSIGNED_BYTE,
                        currentSource.element
                    );
                } catch (error) {
                    console.warn("타이틀 영상 프레임을 읽지 못해 대체 효과로 전환합니다.", error);
                    useFallback();
                    return;
                }

                gl.uniform1f(gl.getUniformLocation(program, "uProgress"), progress);
                gl.drawArrays(gl.TRIANGLES, 0, 6);

                if (progress < 1 && rendererAvailable) {
                    animationFrameId = requestAnimationFrame(render);
                } else {
                    stop();
                }
            }

            animationFrameId = requestAnimationFrame(render);
            return true;
        }

        return {
            canvas,
            play,
            stop,
            isAvailable: () => rendererAvailable
        };
    }

    window.createTitleRippleEffect = createTitleRippleEffect;
})();
