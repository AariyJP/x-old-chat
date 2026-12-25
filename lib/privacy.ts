type Field = { type: number; children?: Map<number, Field> }

function parseStruct(bytes: Uint8Array): Map<number, Field> | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0

  function skip(length: number) {
    if (length < 0 || length > bytes.length - offset) throw new Error()
    offset += length
  }

  function byte() {
    const value = view.getUint8(offset)
    skip(1)
    return value
  }

  function int(size: 2 | 4) {
    const value = size === 2 ? view.getInt16(offset) : view.getInt32(offset)
    skip(size)
    return value
  }

  function value(type: number, depth: number): Field {
    if (depth > 32) throw new Error()
    switch (type) {
      case 2:
      case 3:
        skip(1)
        break
      case 6:
        skip(2)
        break
      case 8:
        skip(4)
        break
      case 4:
      case 10:
        skip(8)
        break
      case 11:
        skip(int(4))
        break
      case 12:
        return { type, children: struct(depth + 1) }
      case 13:
      case 14:
      case 15: {
        const element = byte()
        const item = type === 13 ? byte() : undefined
        const count = int(4)
        if (count < 0 || count > bytes.length - offset) throw new Error()
        for (let i = 0; i < count; i++) {
          value(element, depth + 1)
          if (item !== undefined) value(item, depth + 1)
        }
        break
      }
      default:
        throw new Error()
    }
    return { type }
  }

  function struct(depth: number): Map<number, Field> {
    const fields = new Map<number, Field>()
    for (;;) {
      const type = byte()
      if (type === 0) return fields
      const id = int(2)
      if (fields.has(id)) throw new Error()
      fields.set(id, value(type, depth))
    }
  }

  try {
    const fields = struct(0)
    return offset === bytes.length ? fields : undefined
  } catch {
    return undefined
  }
}

function isEvent(
  fields: Map<number, Field> | undefined,
  eventId: 6 | 12
): boolean {
  const detail = fields?.get(7)?.children
  return detail?.size === 1 && detail.get(eventId)?.type === 12
}

export function isTypingFrame(data: unknown): boolean {
  const bytes =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : undefined
  if (!bytes) return false
  const message = parseStruct(bytes)
  return message?.size === 1 && isEvent(message.get(1)?.children, 6)
}

export function isReadReceipt(body: string): boolean {
  try {
    const encoded: unknown = JSON.parse(body)?.variables?.encoded_message_event
    if (typeof encoded !== "string") return false
    const bytes = Uint8Array.from(atob(encoded), (character) =>
      character.charCodeAt(0)
    )
    return isEvent(parseStruct(bytes), 12)
  } catch {
    return false
  }
}

export function isReadReceiptEndpoint(url: URL): boolean {
  return (
    url.protocol === "https:" &&
    ((url.hostname === "api.x.com" &&
      /^\/graphql\/[^/]+\/SendMessageEventMutation$/.test(url.pathname)) ||
      (url.hostname === "x.com" &&
        /^\/i\/api\/graphql\/[^/]+\/SendMessageEventMutation$/.test(
          url.pathname
        )))
  )
}
