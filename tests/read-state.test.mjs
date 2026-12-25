import assert from "node:assert/strict"
import { test } from "node:test"

import { blockAutomaticRead } from "../lib/read-state.ts"

class Handler {
  static $metadata$ = { simpleName: "LastSeenSendHandlerImpl" }
  automatic = 0
  manual = 0
  unread = 0
  yba(conversation, visible, bottom, sequence) {
    this.automatic++
  }
  *sva() {}
  dbb() {
    this.manual++
  }
  cbb() {
    this.unread++
  }
}

class Component {
  static $metadata$ = { simpleName: "DefaultConversationListComponent" }
  constructor(handler) {
    this.handler = handler
  }
}

test("blocks only automatic reads on the known XChat class", () => {
  const handler = new Handler()
  assert.equal(blockAutomaticRead({ handler }), false)
  handler.yba()
  assert.equal(handler.automatic, 1)
  const component = new Component(handler)
  assert.equal(blockAutomaticRead(component), true)
  assert.equal(blockAutomaticRead(component), true)
  handler.yba()
  handler.dbb()
  handler.cbb()
  assert.equal(handler.automatic, 1)
  assert.equal(handler.manual, 1)
  assert.equal(handler.unread, 1)
  const nextHandler = new Handler()
  nextHandler.yba()
  assert.equal(nextHandler.automatic, 0)
})

test("leaves changed classes untouched", () => {
  class ChangedHandler {
    static $metadata$ = { simpleName: "LastSeenSendHandlerImpl" }
    yba() {
      return "original"
    }
    *sva() {}
  }
  const handler = new ChangedHandler()
  assert.equal(blockAutomaticRead(new Component(handler)), false)
  assert.equal(handler.yba(), "original")
  assert.equal(blockAutomaticRead(null), false)
})
