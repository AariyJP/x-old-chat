type Fiber = {
  memoizedProps?: { component?: unknown }
  return?: Fiber
}

const patched = new WeakSet<object>()
const hostSelector = '[data-testid^="xchatEmbed"]'
const componentSelector =
  '[data-testid="dm-inbox-header"], [data-testid="dm-conversation-header"], [data-testid="dm-message-list"]'

function kotlinName(value: object): unknown {
  return Object.getPrototypeOf(value)?.constructor?.$metadata$?.simpleName
}

export function blockAutomaticRead(component: unknown): boolean {
  if (!component || typeof component !== "object") return false
  const name = kotlinName(component)
  if (
    name !== "DefaultConversationListComponent" &&
    name !== "DefaultDmComponent"
  ) {
    return false
  }

  for (const { value } of Object.values(
    Object.getOwnPropertyDescriptors(component)
  )) {
    if (
      !value ||
      typeof value !== "object" ||
      kotlinName(value) !== "LastSeenSendHandlerImpl"
    ) {
      continue
    }
    const prototype = Object.getPrototypeOf(value)
    if (patched.has(prototype)) return true
    const method = Object.getOwnPropertyDescriptor(prototype, "yba")
    if (
      typeof method?.value !== "function" ||
      method.value.length !== 4 ||
      typeof prototype.sva !== "function" ||
      prototype.sva.constructor.name !== "GeneratorFunction"
    ) {
      continue
    }
    try {
      Object.defineProperty(prototype, "yba", { ...method, value() {} })
      patched.add(prototype)
      return true
    } catch {
      return false
    }
  }
  return false
}

function guardRoot(root: ShadowRoot): boolean {
  for (const element of Array.from(root.querySelectorAll(componentSelector))) {
    const key = Object.keys(element).find((key) =>
      key.startsWith("__reactFiber$")
    )
    if (!key) continue
    let fiber = (element as unknown as Record<string, Fiber | undefined>)[key]
    while (fiber) {
      if (blockAutomaticRead(fiber.memoizedProps?.component)) return true
      fiber = fiber.return
    }
  }
  return false
}

export function installReadStateGuard() {
  const observed = new WeakSet<ShadowRoot>()

  function observeRoot(root: ShadowRoot) {
    if (observed.has(root)) return
    observed.add(root)
    const observer = new MutationObserver(check)
    function check() {
      if (guardRoot(root)) observer.disconnect()
    }
    observer.observe(root, { childList: true, subtree: true })
    check()
  }

  function discover(element: Element) {
    if (element.matches(hostSelector) && element.shadowRoot) {
      observeRoot(element.shadowRoot)
    }
    element.querySelectorAll(hostSelector).forEach((host) => {
      if (host.shadowRoot) observeRoot(host.shadowRoot)
    })
  }

  const attachShadow = Element.prototype.attachShadow
  Element.prototype.attachShadow = function (init) {
    const root = attachShadow.call(this, init)
    if (this.matches(hostSelector)) observeRoot(root)
    return root
  }

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "attributes" && record.target instanceof Element) {
        discover(record.target)
      }
      for (const node of Array.from(record.addedNodes)) {
        if (node instanceof Element) discover(node)
      }
    }
  })
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-testid"]
  })
  if (document.documentElement) discover(document.documentElement)
}
