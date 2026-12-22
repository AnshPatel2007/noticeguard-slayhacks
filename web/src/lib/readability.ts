// Flesch–Kincaid grade level, for checking that NoticeGuard's own English text stays plain.
// Syllables are estimated with the usual vowel-group heuristic; good enough to catch drift.

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function fleschKincaidGrade(text: string): number {
  const clean = text.replace(/\{\w+\}/g, "it").replace(/https?:\/\/\S+/g, "link");
  const sentences = Math.max(1, (clean.match(/[.!?]+(\s|$)/g) ?? []).length);
  const words = clean.split(/\s+/).filter((w) => /[A-Za-z]/.test(w));
  if (!words.length) return 0;
  const syl = words.reduce((sum, w) => sum + syllables(w), 0);
  return 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59;
}
