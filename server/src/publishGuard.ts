// Publishing overwrites a whole src/data/*.ts file with what the database
// holds, so an entry the database lacks would silently disappear from the
// site. This compares the slugs on both sides before anything is written.

const TOKEN_RE =
  /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)|([A-Za-z_$][\w$]*|\d+(?:\.\d+)?)|([^\s"'`])/gy;

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", 0: "\0", "\n": "" };

function unquote(literal: string): string {
  return literal
    .slice(1, -1)
    .replace(/\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|([\s\S]))/g, (_match, point, unit, byte, char) =>
      char === undefined ? String.fromCodePoint(parseInt(point ?? unit ?? byte, 16)) : (ESCAPES[char] ?? char)
    );
}

interface Token {
  text: string;
  isString: boolean;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  TOKEN_RE.lastIndex = 0;
  while (TOKEN_RE.lastIndex < source.length) {
    const match = TOKEN_RE.exec(source);
    if (!match) throw new Error("Data file could not be parsed");
    const text = match[1] ?? match[2] ?? match[3];
    if (text !== undefined) tokens.push({ text, isString: match[1] !== undefined });
  }
  return tokens;
}

/** Index of the "[" that opens the exported array. */
function findArrayStart(tokens: Token[]): number {
  const equals = tokens.findIndex((t, i) => !t.isString && t.text === "=" && tokens[i + 1]?.text === "[");
  if (equals === -1) throw new Error("Data file has no exported array");
  return equals + 1;
}

/**
 * Slugs of the top-level entries in a src/data/*.ts file, read without
 * executing it. Text inside strings and comments is skipped, so a "slug:" in
 * an article body is not mistaken for an entry. Throws whenever the file can't
 * be read with certainty: a missed slug would defeat the guard.
 */
export function extractSlugs(source: string): string[] {
  const tokens = tokenize(source);
  const slugs: string[] = [];
  let entries = 0;
  let depth = 0;
  for (let i = findArrayStart(tokens); i < tokens.length; i++) {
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

/**
 * The entries of a src/data/*.ts file with all their fields, read without
 * executing it. Only literal values are understood; anything computed throws,
 * because its value can't be known here.
 */
export function parseEntries(source: string): ({ slug: string } & Record<string, unknown>)[] {
  const tokens = tokenize(source);
  let i = findArrayStart(tokens);

  const isNext = (text: string) => !tokens[i]?.isString && tokens[i]?.text === text;
  const expectNext = (text: string) => {
    if (!isNext(text)) throw new Error(`Data file has something other than "${text}" where it is required`);
    i++;
  };
  /** Comma-separated items up to the closing bracket; a trailing comma is fine. */
  const readList = <T>(open: string, close: string, readItem: () => T): T[] => {
    const items: T[] = [];
    expectNext(open);
    while (!isNext(close)) {
      items.push(readItem());
      if (!isNext(close)) expectNext(",");
    }
    i++;
    return items;
  };
  const readString = (literal: string): string => {
    if (literal.startsWith("`") && literal.includes("${")) throw new Error("Data file has a computed string");
    return unquote(literal);
  };
  const readField = (): [string, unknown] => {
    const key = tokens[i++];
    if (!key || !(key.isString || /^[\w$]/.test(key.text))) throw new Error("Data file has an unreadable field name");
    expectNext(":");
    return [key.isString ? readString(key.text) : key.text, readValue()];
  };
  const readValue = (): unknown => {
    if (isNext("[")) return readList("[", "]", readValue);
    if (isNext("{")) return Object.fromEntries(readList("{", "}", readField));
    const token = tokens[i++];
    if (token?.isString) return readString(token.text);
    if (token && /^(?:\d.*|null|true|false)$/.test(token.text)) return JSON.parse(token.text);
    throw new Error("Data file has a value that is not a literal");
  };

  return readList("[", "]", () => {
    const entry = Object.fromEntries(readList("{", "}", readField));
    const { slug } = entry;
    if (typeof slug !== "string") throw new Error("Data file has an entry without a readable slug");
    return { ...entry, slug };
  });
}
