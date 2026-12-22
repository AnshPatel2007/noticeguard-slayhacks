// Turns vercel.json "headers" rules into matchers, for the local static server.
// vercel.json sources use path-to-regexp syntax; this app only uses "(.*)" wildcards, so each
// "(.*)" becomes ".*" and every other character is matched literally.

/** @param {string} source e.g. "/(.*)" or "/vendor/(.*)" */
export function sourceToRegExp(source) {
  const literal = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${source.split("(.*)").map(literal).join(".*")}$`);
}

/** @param {{source: string, headers: {key: string, value: string}[]}[]} rules */
export function compileRules(rules) {
  return rules.map((rule) => ({ pattern: sourceToRegExp(rule.source), headers: rule.headers }));
}

/** Later rules win, as on Vercel. */
export function headersFor(compiled, pathname) {
  const out = {};
  for (const rule of compiled) {
    if (rule.pattern.test(pathname)) for (const h of rule.headers) out[h.key] = h.value;
  }
  return out;
}
