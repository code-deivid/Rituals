// DIAGNOSTIC TOOL (not part of the app bundle): injected by Playwright with
// addInitScript before the page runs. It wraps the WebGL context to count
// what the GPU is asked to do, and records frame timings and long tasks.
// Read the results with `window.__perf.snapshot()` / reset with `.reset()`.
;(() => {
  const state = {
    frames: [], // rAF intervals (ms) while recording
    glFrames: 0, // frames with at least one draw call
    draws: 0,
    triangles: 0,
    perFrame: [], // { draws, triangles } per GL frame
    texUploads: 0,
    texBytes: 0,
    texTime: 0,
    shaders: 0,
    programs: 0,
    linkTime: 0,
    longTasks: [],
    renderer: '',
    canvas: null,
  }
  let current = { draws: 0, triangles: 0 }
  let recording = true
  let lastRaf = 0

  function countTriangles(mode, count) {
    // 4 = TRIANGLES, 5 = STRIP, 6 = FAN
    if (mode === 4) return count / 3
    if (mode === 5 || mode === 6) return Math.max(count - 2, 0)
    return 0
  }

  function wrap(proto) {
    if (!proto || proto.__perfWrapped) return
    proto.__perfWrapped = true
    const drawElements = proto.drawElements
    proto.drawElements = function (mode, count, ...rest) {
      current.draws++
      current.triangles += countTriangles(mode, count)
      return drawElements.call(this, mode, count, ...rest)
    }
    const drawArrays = proto.drawArrays
    proto.drawArrays = function (mode, first, count) {
      current.draws++
      current.triangles += countTriangles(mode, count)
      return drawArrays.call(this, mode, first, count)
    }
    for (const name of ['drawElementsInstanced', 'drawArraysInstanced']) {
      const original = proto[name]
      if (!original) continue
      proto[name] = function (...args) {
        current.draws++
        return original.apply(this, args)
      }
    }
    for (const name of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'texStorage2D']) {
      const original = proto[name]
      if (!original) continue
      proto[name] = function (...args) {
        const start = performance.now()
        const result = original.apply(this, args)
        state.texTime += performance.now() - start
        state.texUploads++
        // texImage2D(target, level, internal, width, height, …) or (…, source)
        let w = 0
        let h = 0
        const source = args.find((a) => a && typeof a === 'object' && 'width' in a && 'height' in a)
        if (source) {
          w = source.naturalWidth || source.videoWidth || source.width
          h = source.naturalHeight || source.videoHeight || source.height
        } else if (typeof args[3] === 'number' && typeof args[4] === 'number') {
          w = args[3]
          h = args[4]
        }
        if (name === 'texStorage2D') {
          w = args[3]
          h = args[4]
        }
        state.texBytes += w * h * 4
        return result
      }
    }
    const compileShader = proto.compileShader
    proto.compileShader = function (shader) {
      state.shaders++
      return compileShader.call(this, shader)
    }
    const linkProgram = proto.linkProgram
    proto.linkProgram = function (program) {
      const start = performance.now()
      state.programs++
      const result = linkProgram.call(this, program)
      // Force the driver to finish linking to see its real cost.
      this.getProgramParameter(program, this.LINK_STATUS)
      state.linkTime += performance.now() - start
      return result
    }
  }
  wrap(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype)
  wrap(window.WebGLRenderingContext && WebGLRenderingContext.prototype)

  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = getContext.call(this, type, ...args)
    if (context && String(type).startsWith('webgl') && !state.renderer) {
      state.canvas = this
      const info = context.getExtension('WEBGL_debug_renderer_info')
      state.renderer = info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
    }
    return context
  }

  function frame(now) {
    if (lastRaf && recording) state.frames.push(now - lastRaf)
    lastRaf = now
    if (current.draws > 0) {
      state.glFrames++
      state.draws += current.draws
      state.triangles += current.triangles
      state.perFrame.push({ draws: current.draws, triangles: current.triangles })
    }
    current = { draws: 0, triangles: 0 }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        state.longTasks.push({
          start: Math.round(entry.startTime),
          duration: Math.round(entry.duration),
        })
      }
    }).observe({ type: 'longtask', buffered: true })
  } catch {
    // not supported
  }

  const percentile = (values, p) => {
    if (!values.length) return 0
    const sorted = [...values].sort((a, b) => a - b)
    return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))]
  }

  window.__perf = {
    reset() {
      state.frames = []
      state.glFrames = 0
      state.draws = 0
      state.triangles = 0
      state.perFrame = []
      state.longTasks = []
      lastRaf = 0
    },
    snapshot() {
      const frames = state.frames
      const mean = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0
      const maxDraws = state.perFrame.reduce((m, f) => Math.max(m, f.draws), 0)
      const maxTris = state.perFrame.reduce((m, f) => Math.max(m, f.triangles), 0)
      const canvas = state.canvas
      return {
        renderer: state.renderer,
        canvas: canvas
          ? {
              css: [canvas.clientWidth, canvas.clientHeight],
              buffer: [canvas.width, canvas.height],
            }
          : null,
        dpr: devicePixelRatio,
        rafFrames: frames.length,
        fps: mean ? Math.round((1000 / mean) * 10) / 10 : 0,
        meanMs: Math.round(mean * 100) / 100,
        p95Ms: Math.round(percentile(frames, 95) * 100) / 100,
        over16: frames.filter((f) => f > 16.7 * 1.05).length,
        over33: frames.filter((f) => f > 33.3).length,
        glFrames: state.glFrames,
        drawsPerGlFrame: state.glFrames ? Math.round(state.draws / state.glFrames) : 0,
        maxDraws,
        trianglesPerGlFrame: state.glFrames ? Math.round(state.triangles / state.glFrames) : 0,
        maxTriangles: maxTris,
        texUploads: state.texUploads,
        texMB: Math.round((state.texBytes / 1048576) * 10) / 10,
        texUploadMs: Math.round(state.texTime),
        shaders: state.shaders,
        programs: state.programs,
        linkMs: Math.round(state.linkTime),
        longTasks: state.longTasks.length,
        longTaskMs: state.longTasks.reduce((s, t) => s + t.duration, 0),
        longestTask: state.longTasks.reduce((m, t) => Math.max(m, t.duration), 0),
        heapMB: performance.memory
          ? Math.round((performance.memory.usedJSHeapSize / 1048576) * 10) / 10
          : null,
      }
    },
  }
})()
