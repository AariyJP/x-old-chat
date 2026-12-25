import {
  isReadReceipt,
  isReadReceiptEndpoint,
  isTypingFrame
} from "./privacy.ts"
import { installReadStateGuard } from "./read-state.ts"

if (typeof document !== "undefined") installReadStateGuard()

const send = WebSocket.prototype.send

WebSocket.prototype.send = function (data) {
  const url = new URL(this.url)
  if (
    this.readyState === WebSocket.OPEN &&
    url.protocol === "wss:" &&
    url.hostname === "chat-ws.x.com" &&
    url.pathname === "/ws" &&
    isTypingFrame(data)
  ) {
    return
  }
  return send.call(this, data)
}

const fetchOriginal = window.fetch

window.fetch = async function (input, init) {
  const request = input instanceof Request ? input : undefined
  let url: URL
  try {
    url = new URL(request?.url ?? String(input), location.href)
  } catch {
    return fetchOriginal.call(window, input, init)
  }

  if (
    (init?.method ?? request?.method ?? "GET").toUpperCase() === "POST" &&
    isReadReceiptEndpoint(url)
  ) {
    if (init?.body instanceof ReadableStream) {
      return fetchOriginal.call(window, input, init)
    }
    let body = ""
    try {
      body =
        init?.body != null
          ? await new Response(init.body).text()
          : request
            ? await request.clone().text()
            : ""
    } catch {
      return fetchOriginal.call(window, input, init)
    }
    if (isReadReceipt(body)) {
      const signal = init?.signal ?? request?.signal
      signal?.throwIfAborted()
      return new Response(
        JSON.stringify({
          data: {
            xchat_send_message_event: {
              __typename: "XChatSendMessageEventResponse",
              encoded_message_event: null,
              error_code: null
            }
          }
        }),
        { headers: { "Content-Type": "application/json" } }
      )
    }
  }
  return fetchOriginal.call(window, input, init)
}
