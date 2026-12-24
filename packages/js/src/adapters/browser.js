export function installBrowser(client, target = globalThis.window) {
  if (!target) return () => {}
  const listeners = {
    error: event => client.captureException(event.error ?? event.message),
    unhandledrejection: event => client.captureException(event.reason),
    pagehide: () => client.flushBeacon()
  }
  for (const [name, fn] of Object.entries(listeners)) target.addEventListener(name, fn)
  return () => {
    for (const [name, fn] of Object.entries(listeners)) target.removeEventListener(name, fn)
  }
}

// Supply a local renderer for DOM roots. No pixels are sent by this helper.
export async function captureScreenshot(root, { enabled = false, render, maskSelectors = [] } = {}) {
  if (!enabled || !root) return null
  try {
    const selector = ['input', 'textarea', 'select', '[contenteditable]', '[data-private]',
      '[data-blasto-mask]', ...maskSelectors].join(',')
    const bounds = root.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return null
    const masks = () => [root, ...root.querySelectorAll(selector)]
      .filter(node => node !== root || node.matches(selector))
      .map(node => node.getBoundingClientRect())
    const before = masks()
    const source = render ? await render(root) : root
    const output = root.ownerDocument.createElement('canvas')
    output.width = source.width
    output.height = source.height
    if (!output.width || !output.height) return null
    const ctx = output.getContext('2d')
    ctx.drawImage(source, 0, 0)
    ctx.fillStyle = '#000'
    const sx = output.width / bounds.width
    const sy = output.height / bounds.height
    for (const box of [...before, ...masks()]) {
      ctx.fillRect((box.left - bounds.left) * sx - 2, (box.top - bounds.top) * sy - 2,
        box.width * sx + 4, box.height * sy + 4)
    }
    return output.toDataURL('image/png')
  } catch { return null }
}
