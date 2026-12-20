/*
  Reading the listing's field (src/lib/listingField.ts) in a test.

  The field is drawn with WebGL2 where the browser has hardware graphics, and
  on a 2D canvas where it does not. The engine tells the two apart by the
  WebGL renderer's name: a software renderer (SwiftShader, llvmpipe, the
  Basic Render Driver) sends it to the 2D path.

  `watchGraphics(context)` counts, on every page of the context, the WebGL
  contexts made, those of them not yet lost (live), the draw calls made with
  them, and the paints (2D draw calls) made on the field's own canvas. It
  holds every context it counts, so one is let go only when the engine loses
  it. The renderer reports SwiftShader's name, so the engine takes its 2D
  path whatever graphics the machine has; with `{ hardware: true }` it
  reports a hardware name instead, so the engine takes its WebGL path, which
  the browser then draws on whatever it has. A test of either path reads the
  counts with `graphics(page)` to show which path drew, and whether the field
  is drawing. Each WebGL context keeps its last frame
  (preserveDrawingBuffer), so `drawn(page)` can copy what the field's canvas
  shows, on either path, and read it.
*/
function watch(hardware) {
  const counts = { contexts: 0, draws: 0, paints: 0 }
  const made = []
  Object.defineProperty(window, '__graphics', {
    value: () => ({ ...counts, live: made.filter((context) => !context.isContextLost()).length }),
  })
  for (const Canvas of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas].filter(Boolean)) {
    const getContext = Canvas.prototype.getContext
    Canvas.prototype.getContext = function (kind, attributes, ...rest) {
      const webgl = String(kind).startsWith('webgl')
      const context = getContext.call(this, kind, webgl ? { ...attributes, preserveDrawingBuffer: true } : attributes, ...rest)
      if (context && webgl && !made.includes(context)) {
        made.push(context)
        counts.contexts += 1
      }
      return context
    }
  }
  for (const Context of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext].filter(Boolean)) {
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = Context.prototype[name]
      if (!draw) continue
      Context.prototype[name] = function (...rest) {
        counts.draws += 1
        return draw.apply(this, rest)
      }
    }
    const getParameter = Context.prototype.getParameter
    const renderer = hardware
      ? 'ANGLE (Hardware GPU)'
      : 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'
    Context.prototype.getParameter = function (name) {
      // UNMASKED_RENDERER_WEBGL and RENDERER
      if (name === 0x9246 || name === 0x1f01) return renderer
      return getParameter.call(this, name)
    }
  }
  const Context2D = globalThis.CanvasRenderingContext2D
  for (const name of ['drawImage', 'putImageData', 'fillRect', 'fillText']) {
    const paint = Context2D.prototype[name]
    Context2D.prototype[name] = function (...rest) {
      if (this.canvas.closest('.listing-field')) counts.paints += 1
      return paint.apply(this, rest)
    }
  }
}

export async function watchGraphics(context, { hardware = false } = {}) {
  await context.addInitScript(watch, hardware)
}

/* Preserve the WebGL drawing buffer so `drawn(page)` can read back canvases
   when Chrome runs on hardware WebGL2, without altering renderer selection. */
export async function preserveFieldBuffer(context) {
  await context.addInitScript(() => {
    for (const Canvas of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas].filter(Boolean)) {
      const getContext = Canvas.prototype.getContext
      Canvas.prototype.getContext = function (kind, attributes, ...rest) {
        const webgl = String(kind).startsWith('webgl')
        return getContext.call(this, kind, webgl ? { ...attributes, preserveDrawingBuffer: true } : attributes, ...rest)
      }
    }
  })
}

export function graphics(page) {
  return page.evaluate(() => window.__graphics())
}

/* What the field has drawn, copied from its canvas: how many pixels carry
   ink, the commonest ink of those at least half covered, and a fingerprint
   of the whole frame, which changes as the field moves. A WebGL canvas reads
   back only under watchGraphics. `band` names the element the field is
   drawn in: the listing's, unless another is given. With `under`, an
   element on the page, only the part of the frame under its box is read,
   and `share` is the part of that area in ink. */
export function drawn(page, band = '.listing-field', under) {
  return page.evaluate(([band, under]) => {
    const canvas = document.querySelector(`${band} canvas`)
    if (!canvas?.width || !canvas.height) return { lit: 0, ink: [], print: 0, share: 0 }
    const copy = document.createElement('canvas')
    copy.width = canvas.width
    copy.height = canvas.height
    const context = copy.getContext('2d')
    context.drawImage(canvas, 0, 0)
    const frame = canvas.getBoundingClientRect()
    const box = under ? document.querySelector(under).getBoundingClientRect() : frame
    const scaleX = canvas.width / frame.width
    const scaleY = canvas.height / frame.height
    const x0 = Math.max(0, Math.floor((box.left - frame.left) * scaleX))
    const y0 = Math.max(0, Math.floor((box.top - frame.top) * scaleY))
    const x1 = Math.min(canvas.width, Math.ceil((box.right - frame.left) * scaleX))
    const y1 = Math.min(canvas.height, Math.ceil((box.bottom - frame.top) * scaleY))
    const data = context.getImageData(x0, y0, x1 - x0, y1 - y0).data
    const inks = new Map()
    let lit = 0
    let print = 0
    for (let index = 0; index < data.length; index += 4) {
      print = (Math.imul(print, 31) + data[index] + data[index + 1] * 257 + data[index + 2] * 65_537 + data[index + 3] * 16_777_259) | 0
      if (data[index + 3] === 0) continue
      lit += 1
      if (data[index + 3] < 128) continue
      const key = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2]
      inks.set(key, (inks.get(key) ?? 0) + 1)
    }
    const [key] = [...inks].reduce((most, next) => (next[1] > most[1] ? next : most), [0, 0])
    return { lit, ink: [key >> 16, (key >> 8) & 255, key & 255], print, share: lit / (data.length / 4) }
  }, [band, under])
}

/* Resolves once the field has drawn ink; throws if it has not within
   `timeout` ms. */
export async function waitForField(page, timeout = 5000, band = '.listing-field') {
  const start = Date.now()
  for (;;) {
    if ((await drawn(page, band)).lit > 0) return
    if (Date.now() - start > timeout) throw new Error(`the field in ${band} drew nothing`)
    await page.waitForTimeout(100)
  }
}

/* The home page opens with its landing, which covers the field: what is read
   there is read at its listing, where the page's own link to it lands. */
export async function toListing(page) {
  await page.locator('#field-notes').evaluate((listing) => listing.scrollIntoView())
}
