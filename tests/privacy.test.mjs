import assert from "node:assert/strict"
import { test } from "node:test"

import {
  isReadReceipt,
  isReadReceiptEndpoint,
  isTypingFrame
} from "../lib/privacy.ts"

const field = (id, value) => [12, 0, id, ...value]
const string = (id, text) => [
  11,
  0,
  id,
  0,
  0,
  0,
  text.length,
  ...Buffer.from(text)
]
const detail = (id) => [...field(id, [0]), 0]
const event = (id) => [...string(2, "test"), ...field(7, detail(id)), 0]
const frame = (id) => Uint8Array.from([...field(1, event(id)), 0])
const body = (id) =>
  JSON.stringify({
    variables: {
      encoded_message_event: Buffer.from(event(id)).toString("base64")
    }
  })

test("blocks only typing frames on the XChat socket", () => {
  assert.equal(isTypingFrame(frame(6)), true)
  assert.equal(isTypingFrame(frame(6).buffer), true)
  assert.equal(
    isTypingFrame(new Uint8Array([99, ...frame(6), 99]).subarray(1, -1)),
    true
  )
  for (const id of [1, 3, 4, 5, 7, 9, 12, 13, 17, 18]) {
    assert.equal(isTypingFrame(frame(id)), false)
  }
  assert.equal(
    isTypingFrame(Uint8Array.from([12, 0, 2, 12, 0, 2, 0, 0, 0])),
    false
  )
})

test("blocks only read receipt mutations", () => {
  assert.equal(isReadReceipt(body(12)), true)
  for (const id of [1, 6, 7, 13, 17, 18]) {
    assert.equal(isReadReceipt(body(id)), false)
  }
  assert.equal(isReadReceipt("{}"), false)
  assert.equal(isReadReceipt("not JSON"), false)
  assert.equal(
    isReadReceipt('{"variables":{"encoded_message_event":"!"}}'),
    false
  )
})

test("unknown, mixed, and truncated frames pass through", () => {
  assert.equal(isTypingFrame(frame(6).subarray(0, -1)), false)
  assert.equal(isTypingFrame(Uint8Array.from([...frame(6), 0])), false)
  assert.equal(isTypingFrame("typing"), false)
  assert.equal(
    isTypingFrame(
      Uint8Array.from([
        ...field(1, [...field(7, [...field(6, [0]), ...field(1, [0]), 0]), 0]),
        0
      ])
    ),
    false
  )
})

test("only matches the relevant X GraphQL operation", () => {
  for (const url of [
    "https://api.x.com/graphql/id/SendMessageEventMutation",
    "https://x.com/i/api/graphql/id/SendMessageEventMutation"
  ]) {
    assert.equal(isReadReceiptEndpoint(new URL(url)), true)
  }
  for (const url of [
    "https://api.x.com/graphql/id/SendMessageCreateMutation",
    "https://api.x.com/graphql/id/SendMessageEventMutationExtra",
    "https://api.x.com.example.com/graphql/id/SendMessageEventMutation",
    "http://api.x.com/graphql/id/SendMessageEventMutation"
  ]) {
    assert.equal(isReadReceiptEndpoint(new URL(url)), false)
  }
})

test("installed hooks preserve other WebSocket and fetch traffic", async () => {
  const sent = []
  const requests = []
  class Socket {
    static OPEN = 1
    readyState = 1
    constructor(url) {
      this.url = url
    }
    send(data) {
      sent.push(data)
    }
  }
  globalThis.WebSocket = Socket
  globalThis.location = { href: "https://x.com/i/chat" }
  globalThis.window = {
    fetch: async (...args) => {
      requests.push(args)
      return new Response("forwarded")
    }
  }

  await import("../lib/install.ts")
  const socket = new Socket("wss://chat-ws.x.com/ws?token=test")
  socket.send(frame(6))
  socket.send(frame(1))
  new Socket("wss://example.com/ws").send(frame(6))
  assert.equal(sent.length, 2)

  const url = "https://api.x.com/graphql/id/SendMessageEventMutation"
  const receipt = await window.fetch(url, { method: "POST", body: body(12) })
  assert.equal(receipt.ok, true)
  assert.equal(
    (await receipt.json()).data.xchat_send_message_event.error_code,
    null
  )
  const requestReceipt = await window.fetch(
    new Request(url, {
      method: "POST",
      body: body(12)
    })
  )
  assert.equal(requestReceipt.ok, true)
  assert.equal(requests.length, 0)

  await window.fetch(url, { method: "POST", body: body(13) })
  await window.fetch("https://api.x.com/graphql/id/SendMessageCreateMutation", {
    method: "POST",
    body: body(12)
  })
  assert.equal(requests.length, 2)
})
