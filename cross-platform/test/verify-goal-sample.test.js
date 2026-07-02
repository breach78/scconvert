const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { verifyGoalSample } = require("../scripts/verify-goal-sample");

test("accepts samples with identical parsed output and different trailing spaces", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-goal-sample-"));
  const fixture = path.join(tmpDir, "fixture.md");
  const sample = path.join(tmpDir, "sample.md");

  await fs.writeFile(
    fixture,
    ["# 제목", "## 1고", "^^^^", "노트", "^^^^", "INT. 방 - 낮", "@길", "간다."].join("\n")
  );
  await fs.writeFile(
    sample,
    ["# 제목 ", "## 1고", "^^^^", "노트 ", "^^^^", "INT. 방 - 낮 ", "@길", "간다. "].join("\n")
  );

  try {
    const result = await verifyGoalSample({ fixture, sample });

    assert.equal(result.rawMatches, false);
    assert.equal(result.formats.length, 2);
    assert.deepEqual(
      result.formats.map((format) => format.name),
      ["centered", "korean"]
    );
    assert.ok(result.formats.every((format) => format.elementCount > 0));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("rejects samples with different parsed output", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-goal-sample-"));
  const fixture = path.join(tmpDir, "fixture.md");
  const sample = path.join(tmpDir, "sample.md");

  await fs.writeFile(fixture, ["# 제목", "INT. 방 - 낮"].join("\n"));
  await fs.writeFile(sample, ["# 제목", "EXT. 거리 - 밤"].join("\n"));

  try {
    await assert.rejects(
      () => verifyGoalSample({ fixture, sample }),
      /Goal sample parsed output differs/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
