const assert = require("node:assert/strict");
const test = require("node:test");
const {
  renderChangedScenesOnly,
  renderElements,
} = require("../src/core/scenario-diff");

test("keeps the new scene number when a heading is modified", () => {
  const oldElements = [
    { type: "sceneHeading", text: "EXT. 시장 - 낮" },
    { type: "action", text: "사람들이 지나간다." },
  ];
  const newElements = [
    { type: "sceneHeading", text: "EXT. 장터 - 밤" },
    { type: "action", text: "사람들이 지나간다." },
  ];

  const result = renderElements(oldElements, newElements);
  const headings = result.filter((element) => element.type === "sceneHeading");

  assert.equal(headings.length, 2);
  assert.equal(headings[0].changeType, "deleted");
  assert.equal(headings[1].changeType, "added");
  assert.equal(headings[0].sceneNumberOverride, 1);
  assert.equal(headings[1].sceneNumberOverride, 1);
});

test("renders pure additions as one added element with highlighted runs", () => {
  const oldElements = [
    { type: "sceneHeading", text: "INT. 방 - 밤" },
    { type: "character", text: "길" },
    { type: "dialogue", text: "난 안 간다." },
  ];
  const newElements = [
    { type: "sceneHeading", text: "INT. 방 - 밤" },
    { type: "character", text: "길" },
    { type: "dialogue", text: "난 지금은 안 간다." },
  ];

  const result = renderElements(oldElements, newElements);
  const changedDialogue = result.find((element) => element.type === "dialogue" && element.changeType === "added");

  assert.ok(changedDialogue);
  assert.equal(result.filter((element) => element.type === "dialogue").length, 1);
  assert.deepEqual(changedDialogue.textRuns, [
    { text: "난 ", changeType: "unchanged" },
    { text: "지금은", changeType: "added" },
    { text: " 안 간다.", changeType: "unchanged" },
  ]);
});

test("changed-scenes-only returns only changed scenes with sceneChanged markers", () => {
  const oldElements = [
    { type: "sceneHeading", text: "INT. 방 - 밤" },
    { type: "action", text: "가만히 있다." },
    { type: "sceneHeading", text: "EXT. 길 - 낮" },
    { type: "action", text: "걷는다." },
  ];
  const newElements = [
    { type: "sceneHeading", text: "INT. 방 - 밤" },
    { type: "action", text: "가만히 있다." },
    { type: "sceneHeading", text: "EXT. 길 - 낮" },
    { type: "action", text: "뛰어간다." },
  ];

  const result = renderChangedScenesOnly(oldElements, newElements);

  assert.deepEqual(
    result.map((element) => [element.type, element.text, element.changeType]),
    [
      ["sceneHeading", "EXT. 길 - 낮", "sceneChanged"],
      ["action", "뛰어간다.", "sceneChanged"],
    ]
  );
});
