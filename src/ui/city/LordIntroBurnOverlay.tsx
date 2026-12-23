import { useEffect, useRef, useState } from "react"
import { asset } from "../../lib/asset.ts"
import { SKIN, STYLE } from "./tokens.ts"
import { LORD_INTRO, burnProgress, shadowCrushAt, shouldFallback } from "./lordIntro.ts"

/** 燃燒音效檔案尚未放入 public/assets/audio/，改以 WebAudio 合成短促火風聲，避免 404 console error。 */
function playBurnWhooshFallback(): () => void {
  try {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return () => {}
    const ctx = new AudioCtx()
    const durationSec = 0.85
    const length = Math.floor(ctx.sampleRate * durationSec)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 1.35)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.setValueAtTime(220, ctx.currentTime)
    filter.frequency.exponentialRampToValueAtTime(1100, ctx.currentTime + durationSec * 0.45)
    filter.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + durationSec)
    filter.Q.value = 1.2
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.24, ctx.currentTime + 0.14)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec)
    source.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    source.start()
    return () => {
      try {
        source.stop()
      } catch {
        // 已停止
      }
      void ctx.close().catch(() => {})
    }
  } catch {
    return () => {}
  }
}

/**
 * WP-67 開場燃燒轉場（零依賴：原生 WebGL1）。
 *
 * 底層永遠是真實「開局立號」畫面——本元件只是一片蓋在上面的 canvas：
 * 影片當貼圖鋪滿、剪影壓黑，再以 4-octave fbm 噪聲做宣紙焦邊，由右下燒向東南……實為右下燒向左上。
 * 燒穿的像素直接 discard → 露出底層可點選角，做到「零誤差接位」。
 *
 * 素材缺失／WebGL 不可用／影片載入超時：一律卸載自己、直接進選角，絕不黑屏卡死。
 */
export function LordIntroBurnOverlay({
  onComplete,
  videoSrc = LORD_INTRO.videoSrc,
}: {
  onComplete: () => void
  videoSrc?: string
}) {
  // QA 定格鉤子：`?burnat=0.45&t=5.0` 固定燒穿進度與影片時間，方便截圖審查（正式遊玩不會帶這兩個參數）。
  const debugBurn = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("burnat") : null
  const debugTime = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("t") : null
  // WP-75：父層每次重渲都會傳新的 onComplete；若直接寫入依賴，effect 會不停重掛、
  // 看門狗每次在 250ms 內被清掉、超時永不成立，於是永遠卡在透明一片。
  const onDoneRef = useRef(onComplete)
  onDoneRef.current = onComplete
  const hintRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const doneRef = useRef(false)
  const failedRef = useRef(false)
  const [skipLabel] = useState("跳過動畫")

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
        if (!canvas || !video) return
    const startedAt = performance.now()
    const finish = () => {
      if (doneRef.current) return
      doneRef.current = true
      onDoneRef.current()
    }

    let everPlayed = false
    // WP-75：影片慢／未就緒時不再乾等透明一片（以前連超時都唔檢查，玩家只見到選角畫面）。
    // 必須在 fallbackCheck 之前宣告，否則初始檢查會撞 TDZ。
    let degraded = false
    let degradedStart = 0
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false })
    const fallbackCheck = () => {
      if (shouldFallback({
        webglOk: Boolean(gl),
        videoReady: video.readyState >= 2 && video.currentTime > 0,
        failed: failedRef.current,
        // 播過一次就唔再因「等唔到首幀」降級：StrictMode 重掛會把 currentTime 歸零。
        // WP-75：已轉替身時間軸後亦不再計等待，否則每幀都會被 5 秒超時立即判死。
        waitedMs: degraded || everPlayed ? 0 : performance.now() - startedAt,
      })) {
        finish()
        return true
      }
      return false
    }
    if (fallbackCheck()) return

    const vs = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }`
    const fs = `
      precision mediump float;
      varying vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uCover;
      uniform float uShadowCrush;
      uniform float uBurn;
      uniform float uSeed;
      uniform float uNoTex;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
        return v;
      }

      void main() {
        vec2 texUv = (vec2(vUv.x, 1.0 - vUv.y) - 0.5) * uCover + 0.5;
        vec3 col;
        if (uNoTex > 0.5) {
          // WP-75：影片未就緒時的替身——宣紙褐底加炭煙紋，燒穿一樣透出底層選角。
          float b1 = fbm(vUv * 3.4 + uSeed * 1.7);
          float b2 = fbm(vUv * 9.0 - uSeed);
          col = vec3(0.13, 0.09, 0.06) + vec3(0.46, 0.29, 0.13) * b1 * 0.9
              + vec3(0.30, 0.17, 0.07) * b2 * 0.32;
        } else {
          col = texture2D(uTex, texUv).rgb;
        }
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        float shadowMask = smoothstep(0.18, 0.42, luma);
        col *= mix(1.0, shadowMask, uShadowCrush);
        float rim = smoothstep(0.34, 0.48, luma) * (1.0 - smoothstep(0.48, 0.60, luma));
        col += vec3(0.52, 0.40, 0.17) * rim * 0.30 * uShadowCrush;

        float diag = ((1.0 - vUv.x) + vUv.y) * 0.5;
        float n = fbm(vUv * 5.5 + uSeed) - 0.5;
        float edge = diag + n * 0.17;
        float front = uBurn * 1.30 - 0.10;
        if (edge < front - 0.055) { discard; }

        float band = smoothstep(0.060, 0.0, abs(edge - front));
        float charred = smoothstep(0.24, 0.02, edge - front);
        col = mix(col, vec3(0.06, 0.04, 0.02), charred * 0.86);
        col = mix(col, vec3(1.0, 0.46, 0.12), band * 0.92);
        col = mix(col, vec3(1.0, 0.88, 0.55), smoothstep(0.018, 0.0, abs(edge - front)) * 0.6);
        gl_FragColor = vec4(col, 1.0);
      }`

    const compile = (type: number, source: string) => {
      const shader = gl!.createShader(type)
      if (!shader) return null
      gl!.shaderSource(shader, source)
      gl!.compileShader(shader)
      if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
        gl!.deleteShader(shader)
        return null
      }
      return shader
    }
    const vShader = compile(gl!.VERTEX_SHADER, vs)
    const fShader = compile(gl!.FRAGMENT_SHADER, fs)
    const program = gl!.createProgram()
    if (!vShader || !fShader || !program) {
      finish()
      return
    }
    gl!.attachShader(program, vShader)
    gl!.attachShader(program, fShader)
    gl!.linkProgram(program)
    if (!gl!.getProgramParameter(program, gl!.LINK_STATUS)) {
      finish()
      return
    }
    gl!.useProgram(program)

    const buffer = gl!.createBuffer()
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer)
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl!.STATIC_DRAW)
    const aPos = gl!.getAttribLocation(program, "aPos")
    gl!.enableVertexAttribArray(aPos)
    gl!.vertexAttribPointer(aPos, 2, gl!.FLOAT, false, 0, 0)

    const uCover = gl!.getUniformLocation(program, "uCover")
    const uTex = gl!.getUniformLocation(program, "uTex")
    const uShadow = gl!.getUniformLocation(program, "uShadowCrush")
    const uBurn = gl!.getUniformLocation(program, "uBurn")
    const uSeed = gl!.getUniformLocation(program, "uSeed")
    const uNoTex = gl!.getUniformLocation(program, "uNoTex")

    const texture = gl!.createTexture()
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR)

    gl!.clearColor(0, 0, 0, 0)

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.round((canvas.clientWidth || window.innerWidth) * dpr))
      const h = Math.max(1, Math.round((canvas.clientHeight || window.innerHeight) * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl!.viewport(0, 0, canvas.width, canvas.height)
    }
    resize()
    window.addEventListener("resize", resize)
    window.addEventListener("orientationchange", resize)

    let raf = 0
    let burnStartMs: number | null = null
    let stopWhoosh: (() => void) | null = null

    const draw = () => {
      if (doneRef.current) return
      if (fallbackCheck()) return
      resize()
      const now = performance.now()
      // WP-75：影片未就緒時改走替身時間軸（0.5 秒墨紙 → 1.15 秒燒穿）。
      const time = degraded ? (now - degradedStart) / 1000 : video.currentTime
      if (!degraded && time > 0.02) everPlayed = true
      const crush = degraded ? 1 : shadowCrushAt(time)

      if (!degraded && video.readyState >= 2) {
        gl!.bindTexture(gl!.TEXTURE_2D, texture)
        gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, video)
      }

      if (burnStartMs === null && time >= (degraded ? LORD_INTRO.burnStartSec / 9 : LORD_INTRO.burnStartSec)) {
        burnStartMs = now
        // 火焰加速音效：burn_whoosh.ogg 不存在，改走 WebAudio 合成火風聲，零 404。
        stopWhoosh = playBurnWhooshFallback()
      }
      const progress = debugBurn !== null
        ? Math.max(0, Math.min(0.99, Number(debugBurn) || 0))
        : burnStartMs === null ? 0 : burnProgress(now - burnStartMs)

      const canvasAspect = canvas.width / Math.max(1, canvas.height)
      const videoAspect = video.videoWidth > 0 ? video.videoWidth / video.videoHeight : 16 / 9
      if (canvasAspect > videoAspect) {
        gl!.uniform2f(uCover, 1, videoAspect / canvasAspect)
      } else {
        gl!.uniform2f(uCover, canvasAspect / videoAspect, 1)
      }
      gl!.uniform1i(uTex, 0)
      gl!.uniform1f(uShadow, crush)
      gl!.uniform1f(uBurn, progress)
      gl!.uniform1f(uSeed, 3.7)
      gl!.uniform1f(uNoTex, degraded ? 1 : 0)

      gl!.clear(gl!.COLOR_BUFFER_BIT)
      gl!.drawArrays(gl!.TRIANGLES, 0, 6)

      if (progress >= 1) {
        finish()
        return
      }
      raf = window.requestAnimationFrame(draw)
    }

    const onEnded = () => finish()
    const hideHint = () => {
      if (hintRef.current) hintRef.current.style.display = "none"
    }
    const playVideo = () => {
      hideHint()
      if (degraded) return
      if (debugTime !== null) {
        video.currentTime = Number(debugTime) || 0
        video.pause()
        if (!everPlayed) everPlayed = true
        raf = window.requestAnimationFrame(draw)
        return
      }
      void video.play().catch(() => {
        // 有聲被瀏覽器攔：靜音再試一次；仍失敗就降級。
        video.muted = true
        void video.play().catch(() => {
          failedRef.current = true
          finish()
        })
      })
      raf = window.requestAnimationFrame(draw)
    }
    video.addEventListener("loadeddata", playVideo, { once: true })
    video.addEventListener("error", () => {
      failedRef.current = true
      finish()
    })
    video.addEventListener("ended", onEnded)
    if (video.readyState >= 2) playVideo()
    const watchdog = window.setInterval(() => {
      if (doneRef.current) {
        window.clearInterval(watchdog)
        return
      }
      if (!everPlayed && !degraded && video.readyState < 2 && performance.now() - startedAt >= 5000) {
        // 5 秒仍無首幀：唔再等，改播替身燒穿（WebGL 不可用才直接跳過）。
        if (!gl) {
          window.clearInterval(watchdog)
          finish()
          return
        }
        degraded = true
        degradedStart = performance.now()
        burnStartMs = degradedStart + 500
        hideHint()
        if (!raf) raf = window.requestAnimationFrame(draw)
        return
      }
      if (fallbackCheck()) window.clearInterval(watchdog)
    }, 250)

    return () => {
      window.clearInterval(watchdog)
      window.removeEventListener("resize", resize)
      window.removeEventListener("orientationchange", resize)
      window.cancelAnimationFrame(raf)
      video.removeEventListener("ended", onEnded)
      video.pause()
      if (stopWhoosh) {
        stopWhoosh()
        stopWhoosh = null
      }
      gl!.deleteTexture(texture)
      gl!.deleteBuffer(buffer)
      gl!.deleteProgram(program)
      gl!.deleteShader(vShader)
      gl!.deleteShader(fShader)
    }
  }, [videoSrc])

  return (
    <div
      data-ui-id="lord_intro_burn"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100dvh",
        overflow: "hidden",
        zIndex: 9010,
        display: "block",
      }}
    >
      <canvas
        ref={canvasRef}
        data-ui-id="lord_intro_canvas"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
      />
      {/* 影片只作貼圖來源：移出視野但仍要解碼（不用半透明，避免紅線與合成差異）。 */}
      {/* 同源雙格式：mp4 給一般瀏覽器，webm 供不帶 h264 解碼器的 Chromium／CI。 */}
      <video
        ref={videoRef}
        data-ui-id="lord_intro_video"
        playsInline
        muted
        preload="auto"
        style={{ position: "absolute", left: -9999, top: 0, width: 320, height: 180 }}
      >
        <source src={asset(videoSrc.replace(/\.mp4$/, ".webm"))} type="video/webm" />
        <source src={asset(videoSrc)} type="video/mp4" />
      </video>
      <button
        type="button"
        data-ui-id="lord_intro_skip"
        onClick={() => {
          doneRef.current = true
          onComplete()
        }}
        style={{
          position: "absolute",
          right: "max(18px, env(safe-area-inset-right))",
          top: "max(16px, env(safe-area-inset-top))",
          padding: "6px 14px",
          background: SKIN.plaque,
          color: SKIN.skinGold,
          border: `1px solid ${SKIN.skinGold}`,
          fontFamily: STYLE.fontTitle,
          fontSize: 13,
          letterSpacing: 2,
          cursor: "pointer",
          zIndex: 2,
        }}
      >
        {skipLabel}
      </button>
      {/* WP-75：素材未到時給一句話，免得玩家對住透明畫面以為壞了。 */}
      <div
        ref={hintRef}
        data-ui-id="lord_intro_loading"
        style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 42,
            textAlign: "center",
            color: SKIN.skinGold,
            fontFamily: STYLE.fontTitle,
            fontSize: 13,
            letterSpacing: 3,
            textShadow: `0 2px 6px ${SKIN.ink}`,
        }}
      >
        正在點燃戰火……
      </div>
    </div>
  )
}
