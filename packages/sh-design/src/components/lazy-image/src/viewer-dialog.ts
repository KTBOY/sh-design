interface Viewer {
  root: HTMLElement
  returnTo: HTMLElement | null
  onShortcut: (event: KeyboardEvent) => void
}

interface ViewerStack {
  viewers: Viewer[]
  restoreScroll: () => void
}

// Viewers can be opened by separate apps in the same document and unmounted
// out of order. Only the first one locks scrolling, and the last one restores it.
const stacks = new WeakMap<Document, ViewerStack>()

function lockScroll(style: CSSStyleDeclaration) {
  // An app may have set just one axis, or used different priorities.
  const original = ['overflow-x', 'overflow-y'].map((name) => ({
    name,
    value: style.getPropertyValue(name),
    priority: style.getPropertyPriority(name)
  }))
  style.setProperty('overflow', 'hidden')
  return () => {
    for (const { name, value, priority } of original) {
      if (style.getPropertyValue(name) === 'hidden') style.setProperty(name, value, priority)
    }
  }
}

function onKeydown(event: KeyboardEvent) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  ) {
    return
  }
  const doc = event.currentTarget as Document
  const viewers = stacks.get(doc)?.viewers
  const viewer = viewers?.[viewers.length - 1]
  if (!viewer) return

  // Dragging the image can put focus on body. Leave keys alone if a different
  // dialog or an input outside the viewer has taken focus.
  const target = event.target === doc ? doc.activeElement : (event.target as Node | null)
  if (target !== doc.body && !viewer.root.contains(target)) return
  if (event.key !== 'Tab') {
    viewer.onShortcut(event)
    return
  }

  event.preventDefault()
  const buttons = Array.from(viewer.root.querySelectorAll<HTMLButtonElement>('button:enabled'))
  const index = buttons.findIndex((button) => button === doc.activeElement)
  const next = event.shiftKey
    ? (buttons[index - 1] ?? buttons[buttons.length - 1])
    : (buttons[index + 1] ?? buttons[0])
  ;(next ?? viewer.root).focus({ preventScroll: true })
}

export function openViewerDialog(root: HTMLElement, onShortcut: Viewer['onShortcut']) {
  const doc = root.ownerDocument
  let stack = stacks.get(doc)
  if (!stack) {
    stack = { viewers: [], restoreScroll: lockScroll(doc.body.style) }
    stacks.set(doc, stack)
    doc.addEventListener('keydown', onKeydown)
  }

  const viewer = { root, onShortcut, returnTo: doc.activeElement as HTMLElement | null }
  const { viewers } = stack
  viewers.push(viewer)
  root.focus({ preventScroll: true })

  return () => {
    const index = viewers.indexOf(viewer)
    if (index === -1) return
    const above = viewers[index + 1]
    viewers.splice(index, 1)
    if (above) {
      if (root.contains(above.returnTo)) above.returnTo = viewer.returnTo
      return
    }
    if (!viewers.length) {
      doc.removeEventListener('keydown', onKeydown)
      stacks.delete(doc)
      stack.restoreScroll()
    }

    if (doc.activeElement !== doc.body && !root.contains(doc.activeElement)) return
    const previous = viewers[viewers.length - 1]?.root
    const trigger = viewer.returnTo
    if (trigger?.isConnected && (!previous || previous.contains(trigger))) {
      trigger.focus({ preventScroll: true })
    } else {
      previous?.focus({ preventScroll: true })
    }
  }
}
