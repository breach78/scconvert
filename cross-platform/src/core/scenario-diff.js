const MINIMUM_SCENE_SIMILARITY = 0.3;

function renderElements(oldElements, newElements) {
  const newCoverElements = newElements.filter((element) => isCoverElement(element.type));
  const oldScenes = sceneGroups(oldElements.filter((element) => !isCoverElement(element.type)));
  const newScenes = sceneGroups(newElements.filter((element) => !isCoverElement(element.type)));
  return newCoverElements.concat(diffScenes(oldScenes, newScenes));
}

function renderChangedScenesOnly(oldElements, newElements) {
  const oldScenes = sceneGroups(oldElements.filter((element) => !isCoverElement(element.type)));
  const newScenes = sceneGroups(newElements.filter((element) => !isCoverElement(element.type)));
  return changedSceneElements(oldScenes, newScenes);
}

function diffScenes(oldScenes, newScenes) {
  return alignedSceneEdits(oldScenes, newScenes).flatMap((edit) => {
    if (edit.type === "unchanged") {
      return elementsWithChangeType(edit.scene, "unchanged");
    }
    if (edit.type === "modified") {
      return diffMatchedScene(edit.oldScene, edit.newScene);
    }
    if (edit.type === "deleted") {
      return elementsWithChangeType(edit.scene, "deleted");
    }
    return elementsWithChangeType(edit.scene, "added");
  });
}

function changedSceneElements(oldScenes, newScenes) {
  return alignedSceneEdits(oldScenes, newScenes).flatMap((edit) => {
    if (edit.type === "unchanged") {
      return [];
    }
    if (edit.type === "modified") {
      return elementsWithChangeType(edit.newScene, "sceneChanged");
    }
    return elementsWithChangeType(edit.scene, "sceneChanged");
  });
}

function diffMatchedScene(oldScene, newScene) {
  return diffBody(oldScene.elements, newScene.elements).map((element) =>
    withChangeType(element, element.changeType, {
      textRuns: element.textRuns,
      sceneNumberOverride: element.type === "sceneHeading" ? newScene.number : null,
    })
  );
}

function alignedSceneEdits(oldScenes, newScenes) {
  const oldCount = oldScenes.length;
  const newCount = newScenes.length;
  const table = Array.from({ length: oldCount + 1 }, () =>
    Array.from({ length: newCount + 1 }, () => ({ score: 0, choice: "none" }))
  );

  for (let oldIndex = oldCount - 1; oldIndex >= 0; oldIndex -= 1) {
    table[oldIndex][newCount] = { score: 0, choice: "delete" };
  }
  for (let newIndex = newCount - 1; newIndex >= 0; newIndex -= 1) {
    table[oldCount][newIndex] = { score: 0, choice: "insert" };
  }

  for (let oldIndex = oldCount - 1; oldIndex >= 0; oldIndex -= 1) {
    for (let newIndex = newCount - 1; newIndex >= 0; newIndex -= 1) {
      const similarity = sceneSimilarity(oldScenes[oldIndex], newScenes[newIndex]);
      const matchScore = similarity >= MINIMUM_SCENE_SIMILARITY
        ? table[oldIndex + 1][newIndex + 1].score + similarity
        : Number.NEGATIVE_INFINITY;
      const deleteScore = table[oldIndex + 1][newIndex].score;
      const insertScore = table[oldIndex][newIndex + 1].score;

      if (matchScore >= deleteScore && matchScore >= insertScore) {
        table[oldIndex][newIndex] = { score: matchScore, choice: "match" };
      } else if (deleteScore >= insertScore) {
        table[oldIndex][newIndex] = { score: deleteScore, choice: "delete" };
      } else {
        table[oldIndex][newIndex] = { score: insertScore, choice: "insert" };
      }
    }
  }

  const edits = [];
  let oldIndex = 0;
  let newIndex = 0;
  while (oldIndex < oldCount || newIndex < newCount) {
    const choice = table[oldIndex][newIndex].choice;
    if (choice === "match") {
      if (sceneSignature(oldScenes[oldIndex]) === sceneSignature(newScenes[newIndex])) {
        edits.push({ type: "unchanged", scene: newScenes[newIndex] });
      } else {
        edits.push({ type: "modified", oldScene: oldScenes[oldIndex], newScene: newScenes[newIndex] });
      }
      oldIndex += 1;
      newIndex += 1;
    } else if (choice === "delete") {
      edits.push({ type: "deleted", scene: oldScenes[oldIndex] });
      oldIndex += 1;
    } else if (choice === "insert") {
      edits.push({ type: "added", scene: newScenes[newIndex] });
      newIndex += 1;
    } else if (oldIndex < oldCount) {
      edits.push({ type: "deleted", scene: oldScenes[oldIndex] });
      oldIndex += 1;
    } else {
      edits.push({ type: "added", scene: newScenes[newIndex] });
      newIndex += 1;
    }
  }
  return edits;
}

function diffBody(oldElements, newElements) {
  const table = lcsTable(oldElements, newElements, isSameElement);
  const result = [];
  let oldIndex = 0;
  let newIndex = 0;

  while (oldIndex < oldElements.length || newIndex < newElements.length) {
    if (
      oldIndex < oldElements.length &&
      newIndex < newElements.length &&
      isSameElement(oldElements[oldIndex], newElements[newIndex])
    ) {
      result.push(withChangeType(newElements[newIndex], "unchanged"));
      oldIndex += 1;
      newIndex += 1;
      continue;
    }

    const deletedElements = [];
    const addedElements = [];
    while (oldIndex < oldElements.length || newIndex < newElements.length) {
      if (
        oldIndex < oldElements.length &&
        newIndex < newElements.length &&
        isSameElement(oldElements[oldIndex], newElements[newIndex])
      ) {
        break;
      }

      if (
        oldIndex < oldElements.length &&
        (newIndex === newElements.length || table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1])
      ) {
        deletedElements.push(oldElements[oldIndex]);
        oldIndex += 1;
      } else if (newIndex < newElements.length) {
        addedElements.push(newElements[newIndex]);
        newIndex += 1;
      }
    }

    result.push(...interleavedChanges(deletedElements, addedElements));
  }

  return result;
}

function sceneGroups(elements) {
  const groups = [];
  let currentElements = [];
  let currentNumber = 0;

  for (const element of elements) {
    if (element.type === "sceneHeading") {
      if (currentElements.length > 0) {
        groups.push(createSceneGroup(currentNumber, currentElements));
      }
      currentNumber += 1;
      currentElements = [element];
    } else {
      currentElements.push(element);
    }
  }

  if (currentElements.length > 0) {
    groups.push(createSceneGroup(currentNumber, currentElements));
  }

  return groups;
}

function interleavedChanges(deletedElements, addedElements) {
  const result = [];
  let deletedIndex = 0;
  let addedIndex = 0;

  while (deletedIndex < deletedElements.length || addedIndex < addedElements.length) {
    if (
      deletedIndex < deletedElements.length &&
      addedIndex < addedElements.length &&
      deletedElements[deletedIndex].type === addedElements[addedIndex].type
    ) {
      result.push(...inlineChangedElements(deletedElements[deletedIndex], addedElements[addedIndex]));
      deletedIndex += 1;
      addedIndex += 1;
      continue;
    }

    if (deletedIndex < deletedElements.length) {
      result.push(withChangeType(deletedElements[deletedIndex], "deleted"));
      deletedIndex += 1;
    }
    if (addedIndex < addedElements.length) {
      result.push(withChangeType(addedElements[addedIndex], "added", {
        textRuns: addedWordRuns(addedElements[addedIndex].text),
      }));
      addedIndex += 1;
    }
  }

  return result;
}

function inlineChangedElements(oldElement, newElement) {
  const diff = inlineRuns(oldElement.text, newElement.text);
  const oldTextRuns = mergeRuns(diff.old);
  const newTextRuns = mergeRuns(highlightedNewRuns(diff.new, diff.deletionOffsets));
  const hasDeletedText = oldTextRuns.some((run) => run.changeType === "deleted");
  const hasAddedText = newTextRuns.some((run) => run.changeType === "added");

  if (!hasDeletedText && hasAddedText) {
    return [withChangeType(newElement, "added", { textRuns: newTextRuns })];
  }

  return [
    withChangeType(oldElement, "deleted", { textRuns: oldTextRuns }),
    withChangeType(newElement, "added", { textRuns: newTextRuns }),
  ];
}

function inlineRuns(oldText, newText) {
  const oldCharacters = Array.from(oldText);
  const newCharacters = Array.from(newText);
  const table = lcsTable(oldCharacters, newCharacters, (left, right) => left === right);
  const oldRuns = [];
  const newRuns = [];
  const deletionOffsets = [];
  let oldIndex = 0;
  let newIndex = 0;

  while (oldIndex < oldCharacters.length || newIndex < newCharacters.length) {
    if (
      oldIndex < oldCharacters.length &&
      newIndex < newCharacters.length &&
      oldCharacters[oldIndex] === newCharacters[newIndex]
    ) {
      oldRuns.push({ text: oldCharacters[oldIndex], changeType: "unchanged" });
      newRuns.push({ text: newCharacters[newIndex], changeType: "unchanged" });
      oldIndex += 1;
      newIndex += 1;
    } else if (
      oldIndex < oldCharacters.length &&
      (newIndex === newCharacters.length || table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1])
    ) {
      oldRuns.push({ text: oldCharacters[oldIndex], changeType: "deleted" });
      deletionOffsets.push(newIndex);
      oldIndex += 1;
    } else if (newIndex < newCharacters.length) {
      newRuns.push({ text: newCharacters[newIndex], changeType: "added" });
      newIndex += 1;
    }
  }

  return { old: oldRuns, new: newRuns, deletionOffsets };
}

function highlightedNewRuns(runs, deletionOffsets) {
  const characters = runs.flatMap((run) =>
    Array.from(run.text).map((character) => ({ character, changeType: run.changeType }))
  );
  const newCharacters = characters.map((item) => item.character);
  const highlighted = Array.from({ length: characters.length }, () => false);

  characters.forEach((item, index) => {
    if (item.changeType === "added") {
      markRange(highlighted, wordRange(index, newCharacters));
    }
  });
  deletionOffsets.forEach((offset) => {
    markRange(highlighted, contextWordRange(offset, newCharacters));
  });

  return characters.map((item, index) => ({
    text: item.character,
    changeType: highlighted[index] ? "added" : "unchanged",
  }));
}

function addedWordRuns(text) {
  return mergeRuns(highlightedNewRuns(
    Array.from(text).map((character) => ({ text: character, changeType: "added" })),
    []
  ));
}

function createSceneGroup(number, elements) {
  return { number, elements };
}

function elementsWithChangeType(scene, changeType) {
  return scene.elements.map((element) => withChangeType(element, changeType, {
    sceneNumberOverride: element.type === "sceneHeading" && scene.number > 0 ? scene.number : null,
  }));
}

function withChangeType(element, changeType, options = {}) {
  return {
    ...element,
    changeType,
    textRuns: options.textRuns ?? element.textRuns ?? [],
    sceneNumberOverride: options.sceneNumberOverride ?? element.sceneNumberOverride,
  };
}

function sceneSignature(scene) {
  return scene.elements.map((element) => `${element.type}|${normalizedText(element.text)}`).join("\n");
}

function headingText(scene) {
  return scene.elements.find((element) => element.type === "sceneHeading")?.text ?? "";
}

function bodyText(scene) {
  return scene.elements
    .filter((element) => element.type !== "sceneHeading")
    .map((element) => element.text)
    .join("\n");
}

function characterNames(scene) {
  return new Set(scene.elements
    .filter((element) => element.type === "character")
    .map((element) => normalizedText(element.text))
    .filter(Boolean));
}

function sceneSimilarity(lhs, rhs) {
  if (sceneSignature(lhs) === sceneSignature(rhs)) {
    return 1;
  }

  const scores = [
    [textSimilarity(headingText(lhs), headingText(rhs)), 0.34, headingText(lhs) || headingText(rhs)],
    [textSimilarity(bodyText(lhs), bodyText(rhs)), 0.44, bodyText(lhs) || bodyText(rhs)],
    [setSimilarity(characterNames(lhs), characterNames(rhs)), 0.12, characterNames(lhs).size || characterNames(rhs).size],
    [
      elementTypeSimilarity(lhs.elements.map((element) => element.type), rhs.elements.map((element) => element.type)),
      0.10,
      lhs.elements.length || rhs.elements.length,
    ],
  ];
  let weightedScore = 0;
  let totalWeight = 0;

  for (const [score, weight, available] of scores) {
    if (available) {
      weightedScore += score * weight;
      totalWeight += weight;
    }
  }

  return totalWeight > 0 ? weightedScore / totalWeight : 0;
}

function textSimilarity(lhs, rhs) {
  const leftText = comparableText(lhs);
  const rightText = comparableText(rhs);
  if (leftText.length === 0 && rightText.length === 0) return 1;
  if (leftText.length === 0 || rightText.length === 0) return 0;
  if (leftText === rightText) return 1;
  return countedDiceSimilarity(ngramCounts(leftText), ngramCounts(rightText));
}

function comparableText(text) {
  return Array.from(String(text).normalize("NFKC").toLocaleLowerCase("ko-KR"))
    .filter((character) => /[\p{Letter}\p{Number}]/u.test(character))
    .join("");
}

function ngramCounts(text) {
  const characters = Array.from(text);
  if (characters.length === 0) return new Map();
  if (characters.length === 1) return new Map([[text, 1]]);
  const counts = new Map();
  for (let index = 0; index < characters.length - 1; index += 1) {
    const ngram = characters[index] + characters[index + 1];
    counts.set(ngram, (counts.get(ngram) ?? 0) + 1);
  }
  return counts;
}

function countedDiceSimilarity(left, right) {
  const leftTotal = sumMapValues(left);
  const rightTotal = sumMapValues(right);
  if (leftTotal === 0 && rightTotal === 0) return 1;
  if (leftTotal === 0 || rightTotal === 0) return 0;
  let sharedCount = 0;
  for (const [key, value] of left) {
    sharedCount += Math.min(value, right.get(key) ?? 0);
  }
  return (sharedCount * 2) / (leftTotal + rightTotal);
}

function setSimilarity(lhs, rhs) {
  if (lhs.size === 0 && rhs.size === 0) return 1;
  if (lhs.size === 0 || rhs.size === 0) return 0;
  let sharedCount = 0;
  for (const value of lhs) {
    if (rhs.has(value)) sharedCount += 1;
  }
  return (sharedCount * 2) / (lhs.size + rhs.size);
}

function elementTypeSimilarity(lhs, rhs) {
  if (lhs.length === 0 && rhs.length === 0) return 1;
  if (lhs.length === 0 || rhs.length === 0) return 0;
  return lcsLength(lhs, rhs, (left, right) => left === right) / Math.max(lhs.length, rhs.length);
}

function lcsTable(lhs, rhs, isEqual) {
  const table = Array.from({ length: lhs.length + 1 }, () => Array.from({ length: rhs.length + 1 }, () => 0));
  for (let leftIndex = lhs.length - 1; leftIndex >= 0; leftIndex -= 1) {
    for (let rightIndex = rhs.length - 1; rightIndex >= 0; rightIndex -= 1) {
      table[leftIndex][rightIndex] = isEqual(lhs[leftIndex], rhs[rightIndex])
        ? table[leftIndex + 1][rightIndex + 1] + 1
        : Math.max(table[leftIndex + 1][rightIndex], table[leftIndex][rightIndex + 1]);
    }
  }
  return table;
}

function lcsLength(lhs, rhs, isEqual) {
  return lcsTable(lhs, rhs, isEqual)[0][0];
}

function isSameElement(lhs, rhs) {
  return lhs.type === rhs.type && normalizedText(lhs.text) === normalizedText(rhs.text);
}

function normalizedText(text) {
  return String(text).trim();
}

function isCoverElement(type) {
  return [
    "title",
    "revision",
    "date",
    "author",
    "company",
    "contact",
    "coverTitle",
    "coverVersion",
    "coverDate",
    "coverAuthor",
    "coverProduction",
    "coverContact",
  ].includes(type);
}

function wordRange(index, characters) {
  if (!characters[index] || isWhitespace(characters[index])) {
    return [index, index];
  }
  let start = index;
  while (start > 0 && !isWhitespace(characters[start - 1])) {
    start -= 1;
  }
  let end = index + 1;
  while (end < characters.length && !isWhitespace(characters[end])) {
    end += 1;
  }
  return [start, end];
}

function contextWordRange(offset, characters) {
  if (characters.length === 0) {
    return [0, 0];
  }
  const clampedOffset = Math.min(Math.max(offset, 0), characters.length);
  const previousRange = wordRangeBefore(clampedOffset, characters);
  const nextRange = wordRangeAfter(clampedOffset, characters);
  const start = previousRange?.[0] ?? nextRange?.[0] ?? 0;
  const end = nextRange?.[1] ?? previousRange?.[1] ?? 0;
  return [start, end];
}

function wordRangeBefore(offset, characters) {
  if (offset <= 0) return null;
  let index = offset - 1;
  while (index >= 0 && isWhitespace(characters[index])) {
    if (index === 0) return null;
    index -= 1;
  }
  return wordRange(index, characters);
}

function wordRangeAfter(offset, characters) {
  let index = offset;
  while (index < characters.length && isWhitespace(characters[index])) {
    index += 1;
  }
  return index < characters.length ? wordRange(index, characters) : null;
}

function markRange(highlighted, [start, end]) {
  for (let index = start; index < end; index += 1) {
    highlighted[index] = true;
  }
}

function mergeRuns(runs) {
  const merged = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = merged[merged.length - 1];
    if (last?.changeType === run.changeType) {
      last.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

function sumMapValues(map) {
  let sum = 0;
  for (const value of map.values()) {
    sum += value;
  }
  return sum;
}

function isWhitespace(character) {
  return /\s/u.test(character);
}

module.exports = {
  renderChangedScenesOnly,
  renderElements,
};
