function balanceTrailingSingleWordLine(lines, options = {}) {
  if (lines.length < 2) {
    return lines;
  }

  const balanced = [...lines];
  const lastWords = wordsIn(balanced[balanced.length - 1]);
  const previousWords = wordsIn(balanced[balanced.length - 2]);

  const movedWord = previousWords[previousWords.length - 1];
  if (lastWords.length !== 1 || previousWords.length < 2 || [...movedWord].length < 2) {
    return balanced;
  }

  if (options.shouldBalance && !options.shouldBalance(balanced[balanced.length - 2], movedWord, balanced[balanced.length - 1])) {
    return balanced;
  }

  previousWords.pop();
  balanced[balanced.length - 2] = previousWords.join(" ");
  balanced[balanced.length - 1] = [movedWord, ...lastWords].join(" ");
  return balanced;
}

function wordsIn(line) {
  return String(line).split(/\s+/).filter(Boolean);
}

module.exports = {
  balanceTrailingSingleWordLine,
};
