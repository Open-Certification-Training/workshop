import type { Question } from "./questions";
export type Part = { text: string; kind: "same" | "add" | "del" };
export type ChoiceRow = {
  kind: "same" | "changed" | "added" | "removed";
  parts: Part[];
  right: boolean;
  was: boolean | null;
};
export function diffWords(a: string, b: string): Part[] {
  if (a === b) return a ? [{ text: a, kind: "same" }] : [];
  const x = a.match(/\s+|\S+/g) ?? [],
    y = b.match(/\s+|\S+/g) ?? [];
  const out: Part[] = [];
  const push = (text: string, kind: Part["kind"]) => {
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else out.push({ text, kind });
  };
  if (x.length * y.length > 250000) {
    if (a) push(a, "del");
    if (b) push(b, "add");
    return out;
  }
  const w = y.length + 1,
    t = new Uint16Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      t[i * w + j] =
        x[i] === y[j]
          ? t[(i + 1) * w + j + 1] + 1
          : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  let i = 0,
    j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) {
      push(x[i], "same");
      i++;
      j++;
    } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) push(x[i++], "del");
    else push(y[j++], "add");
  }
  while (i < x.length) push(x[i++], "del");
  while (j < y.length) push(y[j++], "add");
  return out;
}
export function diffChoices(base: Question | null, next: Question) {
  const right = new Set([next.correctAnswers].flat());
  const whole = (text: string, kind: Part["kind"]): Part[] =>
    text ? [{ text, kind }] : [];
  if (!base)
    return next.answerOptions.map((text, i): ChoiceRow => ({
      kind: "same",
      parts: whole(text, "same"),
      right: right.has(i),
      was: null,
    }));
  const old = new Set([base.correctAnswers].flat()),
    used = new Set<number>(),
    match = next.answerOptions.map((text) => {
      const j = base.answerOptions.findIndex(
        (o, k) => o === text && !used.has(k),
      );
      if (j >= 0) used.add(j);
      return j;
    });
  const list = next.answerOptions.map((text, i): ChoiceRow => {
    if (match[i] >= 0)
      return {
        kind: "same",
        parts: whole(text, "same"),
        right: right.has(i),
        was: old.has(match[i]),
      };
    if (i < base.answerOptions.length && !used.has(i)) {
      used.add(i);
      return {
        kind: "changed",
        parts: diffWords(base.answerOptions[i], text),
        right: right.has(i),
        was: old.has(i),
      };
    }
    return {
      kind: "added",
      parts: whole(text, "add"),
      right: right.has(i),
      was: null,
    };
  });
  base.answerOptions.forEach((text, k) => {
    if (!used.has(k))
      list.push({
        kind: "removed",
        parts: whole(text, "del"),
        right: false,
        was: old.has(k),
      });
  });
  return list;
}
