const assert = require("node:assert/strict");
const test = require("node:test");
const { topicParticleFor } = require("../src/core/korean-particle");

test("selects Korean topic particles from the final pronounced character", () => {
  assert.equal(topicParticleFor("길동"), "은");
  assert.equal(topicParticleFor("나비"), "는");
  assert.equal(topicParticleFor("제목!"), "은");
  assert.equal(topicParticleFor("시즌2"), "는");
  assert.equal(topicParticleFor("시즌3"), "은");
});
