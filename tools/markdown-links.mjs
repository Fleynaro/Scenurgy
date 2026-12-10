/**
 * Remove fenced examples before scanning live documentation references.
 * @param {string} markdown - Markdown source.
 * @returns {string} Markdown with fenced code replaced by blank lines.
 */
export function withoutFences(markdown) {
  let fence;
  return markdown.split(/\r?\n/).map((line) => {
    const opening = /^ {0,3}(\x60{3,}|~{3,})(.*)$/.exec(line);
    if (fence !== undefined) {
      if (opening && opening[1][0] === fence[0] && opening[1].length >= fence.length &&
          opening[2].trim() === "") fence = undefined;
      return "";
    }
    if (opening) { fence = opening[1]; return ""; }
    return line;
  }).join("\n");
}

/**
 * GitHub-style heading slugs for ordinary ATX headings, including duplicate
 * headings and explicit HTML anchors. Inline links contribute their label, not URL.
 * @param {string} markdown - Source Markdown.
 * @returns {Set<string>} Resolvable local fragments.
 */
export function markdownAnchors(markdown) {
  const content = withoutFences(markdown);
  const anchors = new Set();
  for (const match of content.matchAll(/^ {0,3}#{1,6}\s+(.+)$/gm)) {
    const slug = match[1].replace(/\s+#+\s*$/, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/<[^>]+>/g, "").trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, "").replace(/\s/g, "-");
    let candidate = slug;
    for (let suffix = 1; anchors.has(candidate); suffix++) candidate = slug + "-" + suffix;
    anchors.add(candidate);
  }
  for (const match of content.matchAll(/<a\s+[^>]*(?:id|name)=["']([^"']+)["']/gi)) anchors.add(match[1]);
  return anchors;
}

/**
 * Enumerate static inline links and reference definitions, excluding fenced code
 * and inline code examples. URLs with Markdown angle brackets may contain spaces.
 * @param {string} markdown - Source Markdown.
 * @returns {string[]} Targets in document order.
 */
export function markdownTargets(markdown) {
  const content = withoutFences(markdown).replace(/\x60+[^\x60\n]*\x60+/g, "");
  const targets = [];
  for (const match of content.matchAll(/\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+["'][^"'\n]*["'])?\s*\)/g)) {
    targets.push(match[1] ?? match[2]);
  }
  for (const match of content.matchAll(/^ {0,3}\[[^\]\n]+\]:\s*(?:<([^>\n]+)>|([^\s]+))/gm)) targets.push(match[1] ?? match[2]);
  return targets;
}
