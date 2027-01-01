// Headless offscreen Qt frame-by-frame clip recorder for `horizon-inspect.mjs record`.
// Supports standard QA mode and `--preset marketing` (studio backdrop, rounded masked
// floating window frame, eased camera pan/zoom, spring-eased vector cursor + click ripple,
// configurable resolution/DPR/fps/pace/zoomMs/cursorMs, and `CLIP_EVENTS_JSON:` sidecar).
import QtQuick
import QtTest

Item {
    id: root
    width: 1280
    height: 800

    property bool marketing: false
    property real captureDpr: 1.0
    property real framePad: marketing ? 28 : 0
    property real frameRadius: marketing ? 16 : 0
    property real camScale: 1.0
    property real camFocusX: width / 2
    property real camFocusY: height / 2
    property real cursorX: width * 0.52
    property real cursorY: height * 0.52
    property real cursorScale: 1.0
    property bool cursorVisible: false
    property real rippleX: 0
    property real rippleY: 0
    property real rippleProgress: 1.0

    // Fallback studio base color behind cameraRoot (Canvas frameMatte paints the full rounded cutout + gradient + shadow)
    Rectangle {
        anchors.fill: parent
        visible: root.marketing
        color: "#0b0f13"
    }

    // Camera rig wrapping the stage (or floating rounded window frame in marketing mode)
    Item {
        id: cameraRoot
        anchors.fill: parent

        property real clampedPanX: {
            const s = root.camScale
            if (s <= 1.001) return 0
            const desired = root.width / 2 - root.camFocusX * s
            const minX = root.width - root.width * s
            return Math.max(minX, Math.min(0, desired))
        }
        property real clampedPanY: {
            const s = root.camScale
            if (s <= 1.001) return 0
            const desired = root.height / 2 - root.camFocusY * s
            const minY = root.height - root.height * s
            return Math.max(minY, Math.min(0, desired))
        }

        transform: [
            Scale {
                origin.x: 0
                origin.y: 0
                xScale: root.camScale
                yScale: root.camScale
            },
            Translate {
                x: cameraRoot.clampedPanX
                y: cameraRoot.clampedPanY
            }
        ]

        // Stage container (rendered directly at full native sharpness — no extra FBO tax)
        Rectangle {
            id: stageFrame
            x: root.framePad
            y: root.framePad
            width: root.width - root.framePad * 2
            height: root.height - root.framePad * 2
            color: "#000000"
            clip: true

            Item { id: stage; anchors.fill: parent }
            Item { id: parking; visible: false; property var _sqClock: null }
            Loader { id: host }
        }

        // Crisp studio matte + true antialiased rounded-corner cutout + soft drop shadow + hairline border
        // Uses Canvas evenodd cutout so it works identically in offscreen/Metal/Vulkan with zero FBO blur.
        Canvas {
            id: frameMatte
            visible: root.marketing
            anchors.fill: parent
            z: 2
            renderStrategy: Canvas.Immediate
            onWidthChanged: if (root.marketing) requestPaint()
            onHeightChanged: if (root.marketing) requestPaint()

            function roundedRectPath(ctx, x, y, w, h, r) {
                const rad = Math.max(0, Math.min(r, w / 2, h / 2))
                ctx.moveTo(x + rad, y)
                ctx.lineTo(x + w - rad, y)
                ctx.arcTo(x + w, y, x + w, y + rad, rad)
                ctx.lineTo(x + w, y + h - rad)
                ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad)
                ctx.lineTo(x + rad, y + h)
                ctx.arcTo(x, y + h, x, y + h - rad, rad)
                ctx.lineTo(x, y + rad)
                ctx.arcTo(x, y, x + rad, y, rad)
                ctx.closePath()
            }

            onPaint: {
                const ctx = getContext("2d")
                ctx.reset()
                const W = width
                const H = height
                const px = root.framePad
                const py = root.framePad
                const sw = Math.max(1, W - px * 2)
                const sh = Math.max(1, H - py * 2)
                const r = root.frameRadius

                // 1. Clip to the exterior of the rounded stage frame (evenodd cutout)
                ctx.save()
                ctx.beginPath()
                ctx.rect(0, 0, W, H)
                roundedRectPath(ctx, px, py, sw, sh, r)
                ctx.clip("evenodd")

                // 2. Paint studio vertical gradient + ambient teal glow strictly outside the rounded frame
                const grad = ctx.createLinearGradient(0, 0, 0, H)
                grad.addColorStop(0.0, "#0b0f13")
                grad.addColorStop(0.55, "#0e151a")
                grad.addColorStop(1.0, "#080b0e")
                ctx.fillStyle = grad
                ctx.fillRect(0, 0, W, H)

                const glowR = Math.max(W, H) * 0.48
                const glow = ctx.createRadialGradient(W * 0.14, H * 0.08, 0, W * 0.14, H * 0.08, glowR)
                glow.addColorStop(0.0, "rgba(26, 74, 62, 0.30)")
                glow.addColorStop(0.55, "rgba(26, 74, 62, 0.10)")
                glow.addColorStop(1.0, "rgba(26, 74, 62, 0.0)")
                ctx.fillStyle = glow
                ctx.fillRect(0, 0, W, H)

                // 3. Soft layered drop shadow around the rounded window
                ctx.save()
                ctx.shadowColor = "rgba(0, 0, 0, 0.68)"
                ctx.shadowBlur = 24
                ctx.shadowOffsetX = 0
                ctx.shadowOffsetY = 8
                ctx.fillStyle = "#000000"
                ctx.beginPath()
                roundedRectPath(ctx, px, py, sw, sh, r)
                ctx.fill()
                ctx.restore()

                ctx.restore()

                // 4. Crisp antialiased hairline border around the rounded window
                ctx.save()
                ctx.beginPath()
                roundedRectPath(ctx, px + 0.5, py + 0.5, sw - 1, sh - 1, r)
                ctx.strokeStyle = "rgba(255, 255, 255, 0.18)"
                ctx.lineWidth = 1.0
                ctx.stroke()
                ctx.restore()
            }
        }

        // Click ripple ring (in stage-root coordinates, scales with camera)
        Rectangle {
            visible: root.marketing && root.rippleProgress < 0.999
            x: root.framePad + root.rippleX - width / 2
            y: root.framePad + root.rippleY - height / 2
            width: 14 + root.rippleProgress * 34
            height: width
            radius: width / 2
            color: "transparent"
            border.width: Math.max(1, 2.5 * (1 - root.rippleProgress))
            border.color: "#6ee7b7"
            opacity: Math.max(0, 0.85 * (1 - root.rippleProgress))
            z: 9998
        }

        // Crisp vector macOS-style cursor
        Canvas {
            id: cursorCanvas
            visible: root.marketing && root.cursorVisible
            x: root.framePad + root.cursorX - 4
            y: root.framePad + root.cursorY - 3
            width: 34
            height: 38
            z: 9999
            scale: root.cursorScale
            transformOrigin: Item.TopLeft

            onPaint: {
                const ctx = getContext("2d")
                ctx.reset()
                ctx.save()
                ctx.translate(4, 3)
                ctx.fillStyle = "rgba(0,0,0,0.42)"
                ctx.beginPath()
                ctx.moveTo(1.5, 2.5)
                ctx.lineTo(1.5, 25.5)
                ctx.lineTo(7.5, 19.8)
                ctx.lineTo(12.2, 29.2)
                ctx.lineTo(15.6, 27.6)
                ctx.lineTo(11.0, 18.2)
                ctx.lineTo(18.8, 18.2)
                ctx.closePath()
                ctx.fill()

                ctx.fillStyle = "#111317"
                ctx.strokeStyle = "#ffffff"
                ctx.lineWidth = 1.9
                ctx.lineJoin = "round"
                ctx.beginPath()
                ctx.moveTo(0, 0)
                ctx.lineTo(0, 23)
                ctx.lineTo(6.0, 17.3)
                ctx.lineTo(10.6, 26.6)
                ctx.lineTo(13.9, 25.0)
                ctx.lineTo(9.4, 15.8)
                ctx.lineTo(17.2, 15.8)
                ctx.closePath()
                ctx.fill()
                ctx.stroke()
                ctx.restore()
            }
        }
    }

    TestCase {
        name: "HorizonClipRecorder"
        when: windowShown

        function pad4(n) {
            let s = String(n)
            while (s.length < 4) s = "0" + s
            return s
        }

        function easeOutCubic(t) {
            const u = 1 - Math.max(0, Math.min(1, t))
            return 1 - u * u * u
        }

        function easeOutExpo(t) {
            const c = Math.max(0, Math.min(1, t))
            return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c)
        }

        function readJob() {
            const url = Qt.resolvedUrl("../dist/horizon-clip/job.json")
            const xhr = new XMLHttpRequest()
            xhr.open("GET", url, false)
            xhr.send()
            verify(xhr.status === 200 || xhr.status === 0, "failed to load job.json: status=" + xhr.status)
            return JSON.parse(xhr.responseText)
        }

        function find(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(name, item.children[i])
                if (hit) return hit
            }
            return null
        }

        function rectInStage(el) {
            const pt = el.mapToItem(stage, 0, 0)
            return {
                x: Math.round(pt.x * 10) / 10,
                y: Math.round(pt.y * 10) / 10,
                w: Math.round(el.width * 10) / 10,
                h: Math.round(el.height * 10) / 10
            }
        }

        function keyCodeFor(k) {
            if (k === "Escape") return Qt.Key_Escape
            if (k === "Return" || k === "Enter") return Qt.Key_Return
            if (k === "Tab") return Qt.Key_Tab
            if (k === "Space" || k === " ") return Qt.Key_Space
            if (k === "ArrowUp") return Qt.Key_Up
            if (k === "ArrowDown") return Qt.Key_Down
            if (k === "ArrowLeft") return Qt.Key_Left
            if (k === "ArrowRight") return Qt.Key_Right
            return k
        }

        function captureFrame(frameDir, idx, pxW, pxH) {
            let ok = false
            const outPath = frameDir + "/frame_" + pad4(idx) + ".bmp"
            root.grabToImage(function(result) {
                ok = result.saveToFile(outPath)
            }, Qt.size(pxW, pxH))
            tryVerify(function() { return ok }, 4000, "saved frame " + idx)
        }

        function evalQtEasing(type, raw) {
            const t = Math.max(0, Math.min(1, raw))
            if (type === 0) return t
            if (type === 1) return t * t
            if (type === 2) return 1 - (1 - t) * (1 - t)
            if (type === 3) return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
            if (type === 5) return t * t * t
            if (type === 7) return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
            const u = 1 - t
            return 1 - u * u * u
        }

        function createVirtualClock() {
            let vNow = 1700000000000
            let nextId = 1
            const timers = new Map()
            const rafs = new Map()
            const tweens = new Map()

            function clearTimer(id) {
                timers.delete(id)
                rafs.delete(id)
            }

            function schedule(fn, ms, repeat) {
                const id = nextId++
                const delay = Math.max(0, Number(ms) || 0)
                timers.set(id, { id, fn, due: vNow + delay, interval: delay, repeat: !!repeat })
                return id
            }

            function animate(element, key, target, prop, value, duration, easing, delay, isColor) {
                if (!target) return
                const tweenKey = element
                let byProp = tweens.get(tweenKey)
                if (!byProp) {
                    byProp = new Map()
                    tweens.set(tweenKey, byProp)
                }
                const prev = byProp.get(key)
                if (prev && prev.goal === value) return

                const dur = Math.max(0, Number(duration) || 0)
                const del = Math.max(0, Number(delay) || 0)
                if (dur <= 0 && del <= 0) {
                    byProp.delete(key)
                    try { target[prop] = value } catch (e) {}
                    return
                }

                let fromVal = null
                let toVal = value
                try {
                    fromVal = target[prop]
                    if (isColor) {
                        fromVal = Qt.color(fromVal)
                        toVal = Qt.color(value)
                    } else {
                        fromVal = Number(fromVal)
                        toVal = Number(value)
                        if (!isFinite(fromVal)) fromVal = toVal
                    }
                } catch (e) {
                    try { target[prop] = value } catch (e2) {}
                    return
                }

                byProp.set(key, {
                    target,
                    prop,
                    goal: value,
                    fromVal,
                    toVal,
                    isColor: !!isColor,
                    easing: Number(easing ?? 6),
                    startMs: vNow + del,
                    durMs: dur
                })
            }

            function stepTweens() {
                const deadElements = []
                tweens.forEach(function(byProp, el) {
                    const doneKeys = []
                    byProp.forEach(function(tw, k) {
                        if (vNow < tw.startMs) return
                        const raw = tw.durMs <= 0 ? 1 : Math.min(1, (vNow - tw.startMs) / tw.durMs)
                        const e = evalQtEasing(tw.easing, raw)
                        try {
                            if (tw.isColor) {
                                const c0 = tw.fromVal
                                const c1 = tw.toVal
                                tw.target[tw.prop] = Qt.rgba(
                                    c0.r + (c1.r - c0.r) * e,
                                    c0.g + (c1.g - c0.g) * e,
                                    c0.b + (c1.b - c0.b) * e,
                                    c0.a + (c1.a - c0.a) * e
                                )
                            } else {
                                tw.target[tw.prop] = tw.fromVal + (tw.toVal - tw.fromVal) * e
                            }
                        } catch (err) {
                            doneKeys.push(k)
                            return
                        }
                        if (raw >= 1) doneKeys.push(k)
                    })
                    for (let i = 0; i < doneKeys.length; i++) byProp.delete(doneKeys[i])
                    if (byProp.size === 0) deadElements.push(el)
                })
                for (let i = 0; i < deadElements.length; i++) tweens.delete(deadElements[i])
            }

            function advance(dtMs) {
                vNow += Math.max(0, Number(dtMs) || 0)

                // Fire due timers (up to 64 passes to prevent runaway intervals)
                for (let pass = 0; pass < 64; pass++) {
                    const due = []
                    timers.forEach(function(t) {
                        if (t.due <= vNow) due.push(t)
                    })
                    if (due.length === 0) break
                    due.sort(function(a, b) { return a.due - b.due || a.id - b.id })
                    for (let i = 0; i < due.length; i++) {
                        const t = due[i]
                        if (!timers.has(t.id)) continue
                        if (t.repeat) {
                            t.due = vNow + Math.max(1, t.interval)
                        } else {
                            timers.delete(t.id)
                        }
                        try { t.fn() } catch (err) { console.error("vclock timer:", err) }
                    }
                }

                // Fire queued animation frames once per virtual frame
                if (rafs.size > 0) {
                    const batch = []
                    rafs.forEach(function(fn, id) { batch.push({ id, fn }) })
                    rafs.clear()
                    for (let i = 0; i < batch.length; i++) {
                        try { batch[i].fn(vNow) } catch (err) { console.error("vclock raf:", err) }
                    }
                }

                // Step Tailwind CSS transitions deterministically on the virtual clock
                stepTweens()
            }

            return {
                now: function() { return vNow },
                setTimeout: function(fn, ms) { return schedule(fn, ms, false) },
                setInterval: function(fn, ms) { return schedule(fn, ms, true) },
                clearTimer: clearTimer,
                clearTimeout: clearTimer,
                clearInterval: clearTimer,
                requestAnimationFrame: function(fn) {
                    const id = nextId++
                    rafs.set(id, fn)
                    return id
                },
                cancelAnimationFrame: clearTimer,
                clearAll: function() { timers.clear(); rafs.clear(); tweens.clear() },
                animate: animate,
                advance: advance
            }
        }

        function test_recordClip() {
            const job = readJob()
            const w = job.width || 1280
            const h = job.height || 800
            const dpr = Math.max(1, Math.min(3, Number(job.dpr) || 1))
            const pxW = Math.round((w * dpr) / 2) * 2
            const pxH = Math.round((h * dpr) / 2) * 2
            const fps = Math.max(2, Math.min(120, job.fps || 30))
            const frameMs = 1000.0 / fps
            const pace = Math.max(0.25, Math.min(4.0, Number(job.pace) || 1.0))
            const uiSpeed = Math.max(0.25, Math.min(3.0, Number(job.uiSpeed) || 1.0))
            const defaultZoomMs = Math.max(80, Math.round((Number(job.zoomMs) || 420) * pace))
            const explicitCursorMs = Number(job.cursorMs) > 0 ? Math.round(Number(job.cursorMs) * pace) : 0
            const minDuration = Math.max(300, Math.round((job.duration || 2200) * pace))
            const steps = Array.isArray(job.steps) ? job.steps : []

            const virtualClock = createVirtualClock()
            parking._sqClock = virtualClock

            root.marketing = job.preset === "marketing"
            root.captureDpr = dpr
            root.width = w
            root.height = h
            root.camScale = 1.0
            root.camFocusX = w / 2
            root.camFocusY = h / 2
            root.cursorX = (w - root.framePad * 2) * 0.55
            root.cursorY = (h - root.framePad * 2) * 0.52
            root.cursorVisible = root.marketing
            root.rippleProgress = 1.0
            if (root.marketing) {
                frameMatte.requestPaint()
                cursorCanvas.requestPaint()
            }

            host.setSource(Qt.resolvedUrl("../dist/horizon-check/Host.qml"), { stage: stage, parking: parking })
            tryVerify(function() {
                virtualClock.advance(16)
                return find("pane-p-main") !== null
            }, 8000, "pane-p-main mounted")
            for (let s = 0; s < 16; s++) {
                virtualClock.advance(16)
                wait(1)
            }

            let frameIdx = 0
            let elapsedMs = 0
            const events = []

            let camAnim = null
            let rippleAnim = null

            function tickAnimations() {
                if (camAnim) {
                    const t = Math.min(1, (elapsedMs - camAnim.startMs) / camAnim.durMs)
                    const e = easeOutExpo(t)
                    root.camScale = camAnim.fromScale + (camAnim.toScale - camAnim.fromScale) * e
                    root.camFocusX = camAnim.fromX + (camAnim.toX - camAnim.fromX) * e
                    root.camFocusY = camAnim.fromY + (camAnim.toY - camAnim.fromY) * e
                    if (t >= 1) camAnim = null
                }
                if (rippleAnim) {
                    const t = Math.min(1, (elapsedMs - rippleAnim.startMs) / rippleAnim.durMs)
                    root.rippleProgress = easeOutCubic(t)
                    if (t >= 1) {
                        root.rippleProgress = 1.0
                        rippleAnim = null
                    }
                }
            }

            function stepOneFrame() {
                tickAnimations()
                virtualClock.advance(frameMs * uiSpeed)
                wait(1)
                captureFrame(job.frameDir, frameIdx++, pxW, pxH)
                elapsedMs += frameMs
            }

            function captureSpan(ms) {
                const count = Math.max(1, Math.round(ms / frameMs))
                for (let i = 0; i < count; i++) stepOneFrame()
            }

            function startCameraTo(toScale, toX, toY, durMs) {
                camAnim = {
                    startMs: elapsedMs,
                    durMs: Math.max(frameMs, durMs || defaultZoomMs),
                    fromScale: root.camScale,
                    fromX: root.camFocusX,
                    fromY: root.camFocusY,
                    toScale: toScale,
                    toX: toX,
                    toY: toY
                }
            }

            function glideCursorTo(tx, ty, durMs) {
                if (!root.marketing) return
                const fx = root.cursorX
                const fy = root.cursorY
                const dist = Math.hypot(tx - fx, ty - fy)
                if (dist < 2) {
                    root.cursorX = tx
                    root.cursorY = ty
                    return
                }
                const autoMs = Math.round(Math.max(180, Math.min(380, dist * 0.45)) * pace)
                const totalMs = durMs || explicitCursorMs || autoMs
                const frames = Math.max(2, Math.round(totalMs / frameMs))
                for (let i = 1; i <= frames; i++) {
                    const e = easeOutCubic(i / frames)
                    root.cursorX = fx + (tx - fx) * e
                    root.cursorY = fy + (ty - fy) * e
                    stepOneFrame()
                }
            }

            function triggerClickFeedback(cx, cy) {
                if (!root.marketing) return
                root.rippleX = cx
                root.rippleY = cy
                root.rippleProgress = 0.0
                rippleAnim = { startMs: elapsedMs, durMs: Math.round(320 * pace) }
                root.cursorScale = 0.84
                const pressFrames = Math.max(1, Math.round(55 / frameMs))
                for (let p = 0; p < pressFrames; p++) stepOneFrame()
                root.cursorScale = 1.0
            }

            captureSpan(Math.round(220 * pace))

            for (let i = 0; i < steps.length; i++) {
                const step = steps[i]
                if (step.op === "wait") {
                    captureSpan(Math.max(frameMs, Math.round((Number(step.arg) || 0) * pace)))
                } else if (step.op === "zoom") {
                    // Syntax: zoom:reset[:ms] | zoom:<scale>[:ms] | zoom:<id>@<scale>[:ms]
                    const raw = String(step.arg || "reset")
                    const durParts = raw.split(":")
                    const mainArg = durParts[0]
                    const customMs = durParts[1] ? Math.round(Number(durParts[1]) * pace) : defaultZoomMs
                    if (mainArg === "reset" || mainArg === "1") {
                        startCameraTo(1.0, w / 2, h / 2, customMs)
                        events.push({ t_ms: Math.round(elapsedMs), op: "zoom", target: "reset", scale: 1.0, dur_ms: customMs })
                    } else if (mainArg.indexOf("@") !== -1) {
                        const parts = mainArg.split("@")
                        const targetId = parts[0]
                        const scale = Math.max(1.0, Math.min(2.6, Number(parts[1]) || 1.4))
                        const el = find(targetId)
                        verify(el !== null, "zoom target not found: " + targetId)
                        const r = rectInStage(el)
                        const fx = root.framePad + r.x + r.w / 2
                        const fy = root.framePad + r.y + r.h / 2
                        startCameraTo(scale, fx, fy, customMs)
                        events.push({ t_ms: Math.round(elapsedMs), op: "zoom", target: targetId, scale: scale, dur_ms: customMs, rect: r })
                    } else {
                        const scale = Math.max(1.0, Math.min(2.6, Number(mainArg) || 1.3))
                        startCameraTo(scale, w / 2, h / 2, customMs)
                        events.push({ t_ms: Math.round(elapsedMs), op: "zoom", target: "center", scale: scale, dur_ms: customMs })
                    }
                    stepOneFrame()
                } else if (step.op === "hover") {
                    const el = find(step.arg)
                    verify(el !== null, "hover target not found: " + step.arg)
                    const r = rectInStage(el)
                    glideCursorTo(r.x + r.w / 2, r.y + r.h / 2)
                    mouseMove(el, el.width / 2, el.height / 2)
                    events.push({ t_ms: Math.round(elapsedMs), op: "hover", target: step.arg, rect: r })
                    stepOneFrame()
                } else if (step.op === "drag") {
                    const parts = String(step.arg).split("->")
                    verify(parts.length === 2, "drag requires fromId->toId: " + step.arg)
                    const fromEl = find(parts[0].trim())
                    const toEl = find(parts[1].trim())
                    verify(fromEl !== null, "drag source not found: " + parts[0])
                    verify(toEl !== null, "drag target not found: " + parts[1])
                    const fr = rectInStage(fromEl)
                    const tr = rectInStage(toEl)
                    const sx = fr.x + fr.w / 2
                    const sy = fr.y + fr.h / 2
                    const ex = tr.x + tr.w / 2
                    const ey = tr.y + tr.h / 2
                    glideCursorTo(sx, sy)
                    mousePress(stage, sx, sy, Qt.LeftButton)
                    root.cursorScale = 0.88
                    events.push({ t_ms: Math.round(elapsedMs), op: "drag", target: parts[0].trim(), to: parts[1].trim(), rect: fr, toRect: tr })
                    const dragFrames = Math.max(4, Math.round((340 * pace) / frameMs))
                    for (let d = 1; d <= dragFrames; d++) {
                        const e = easeOutCubic(d / dragFrames)
                        const nx = sx + (ex - sx) * e
                        const ny = sy + (ey - sy) * e
                        root.cursorX = nx
                        root.cursorY = ny
                        mouseMove(stage, nx, ny)
                        stepOneFrame()
                    }
                    mouseRelease(stage, ex, ey, Qt.LeftButton)
                    root.cursorScale = 1.0
                    stepOneFrame()
                } else if (step.op === "click" || step.op === "dblclick" || step.op === "rclick") {
                    const el = find(step.arg)
                    verify(el !== null, "element not found: " + step.arg)
                    const r = rectInStage(el)
                    const tx = r.x + r.w / 2
                    const ty = r.y + r.h / 2
                    glideCursorTo(tx, ty)
                    events.push({ t_ms: Math.round(elapsedMs), op: step.op, target: step.arg, rect: r })
                    if (step.op === "rclick") {
                        mouseClick(el, el.width / 2, el.height / 2, Qt.RightButton)
                        triggerClickFeedback(tx, ty)
                    } else if (step.op === "dblclick") {
                        mouseClick(el, el.width / 2, el.height / 2)
                        triggerClickFeedback(tx, ty)
                        const gapFrames = Math.max(1, Math.round(35 / frameMs))
                        for (let g = 0; g < gapFrames; g++) stepOneFrame()
                        mouseClick(el, el.width / 2, el.height / 2)
                        triggerClickFeedback(tx, ty)
                    } else {
                        mouseClick(el, el.width / 2, el.height / 2)
                        triggerClickFeedback(tx, ty)
                    }
                    stepOneFrame()
                } else if (step.op === "key") {
                    events.push({ t_ms: Math.round(elapsedMs), op: "key", target: step.arg })
                    keyClick(keyCodeFor(step.arg))
                    stepOneFrame()
                } else if (step.op === "viewport") {
                    const parts = String(step.arg).split("x")
                    if (parts.length === 2) {
                        const nw = Number(parts[0])
                        const nh = Number(parts[1])
                        if (nw > 0 && nh > 0) {
                            root.width = nw
                            root.height = nh
                        }
                    }
                    stepOneFrame()
                }
            }

            const padMs = Math.max(Math.round(420 * pace), minDuration - elapsedMs)
            captureSpan(padMs)
            console.log("CLIP_EVENTS_JSON:" + JSON.stringify(events))
        }
    }
}
