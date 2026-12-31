// Publishing overwrites a whole src/data/*.ts file with what the database
// holds, so an entry the database lacks would silently disappear from the
// site. This compares the slugs on both sides before anything is written.

const TOKEN_RE =
  /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)|([A-Za-z_$][\w$]*)|([^\s"'`])/gy;

function unquote(literal: string): string {
  return literal.slice(1, -1).replace(/\\(.)/g, "$1");
}

/**
 * Slugs of the top-level entries in a src/data/*.ts file, read without
 * executing it. Text inside strings and comments is skipped, so a "slug:" in
 * an article body is not mistaken for an entry. Throws whenever the file can't
 * be read with certainty: a missed slug would defeat the guard.
 */
export function extractSlugs(source: string): string[] {
  const tokens: { text: string; isString: boolean }[] = [];
  TOKEN_RE.lastIndex = 0;
  while (TOKEN_RE.lastIndex < source.length) {
    const match = TOKEN_RE.exec(source);
    if (!match) throw new Error("Data file could not be parsed");
    const text = match[1] ?? match[2] ?? match[3];
    if (text !== undefined) tokens.push({ text, isString: match[1] !== undefined });
  }

  const start = tokens.findIndex((t, i) => !t.isString && t.text === "=" && tokens[i + 1]?.text === "[");
  if (start === -1) throw new Error("Data file has no exported array");

  const slugs: string[] = [];
  let entries = 0;
  let depth = 0;
  for (let i = start + 1; i < tokens.length; i++) {
    const { text, isString } = tokens[i];
    if (!isString && "[{(".includes(text)) {
      if (depth === 1) entries++;
      depth++;
    } else if (!isString && "]})".includes(text)) {
      depth--;
      if (depth === 0) break;
    } else if (depth === 1 && text !== ",") {
      // A spread or a variable: entries this parser can't see into.
      throw new Error("Data file has an entry that is not an object literal");
    } else if (depth === 2 && "{,".includes(tokens[i - 1].text)) {
      const key = isString ? unquote(text) : text;
      const value = tokens[i + 2];
      if (key === "slug" && tokens[i + 1]?.text === ":" && value?.isString) slugs.push(unquote(value.text));
    }
  }

  if (depth !== 0) throw new Error("Data file array is not closed");
  if (slugs.length !== entries) throw new Error("Data file has an entry without a readable slug");
  return slugs;
}

/** Slugs present in the current file that the generated file would drop. */
export function findRemovedSlugs(currentFile: string, generatedFile: string): string[] {
  const kept = new Set(extractSlugs(generatedFile));
  return extractSlugs(currentFile).filter((slug) => !kept.has(slug));
}
