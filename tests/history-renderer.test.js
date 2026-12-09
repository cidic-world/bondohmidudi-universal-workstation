"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.className = "";
    this.style = {};
    this.textContent = "";
  }
  append(...nodes) { nodes.forEach(node => this.appendChild(node)); }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = [...nodes]; }
}

global.document = {
  createElement: tagName => new FakeElement(tagName)
};
require("../history-renderer.js");

const render = global.ZerashHistoryRenderer.renderHistoryEntries;

test("renders history values as literal text, not HTML", () => {
  const container = new FakeElement("div");
  const payload = '<img src=x onerror="globalThis.compromised=true">';
  render(container, [{ text: payload, when: "<b>time</b>" }], "", 30);

  assert.equal(container.children.length, 1);
  const [item] = container.children;
  assert.equal(item.className, "history-item");
  assert.equal(item.children[0].tagName, "span");
  assert.equal(item.children[0].textContent, payload);
  assert.equal(item.children[1].textContent, "<b>time</b>");
  assert.equal(globalThis.compromised, undefined);
});

test("filters entries and limits the rendered count", () => {
  const container = new FakeElement("div");
  render(container, [
    { text: "Addition: 2 + 2", when: "10:00" },
    { text: "Subtraction: 5 - 1", when: "10:01" },
    { text: "Addition: 3 + 4", when: "10:02" }
  ], "addition", 1);

  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].children[0].textContent, "Addition: 2 + 2");
});

test("shows the existing empty-state message when no entries match", () => {
  const container = new FakeElement("div");
  render(container, [{ text: "Multiply", when: "10:00" }], "divide", 30);

  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].textContent, "No entries");
  assert.equal(container.children[0].className, "history-item");
});
