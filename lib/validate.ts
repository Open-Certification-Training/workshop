import Ajv2020, { type ValidateFunction } from "ajv/dist/2020.js";
import schema from "../data/schema.json";
import type { Question } from "./questions";
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(
  schema,
);
export function checkQuestion(body: Question) {
  if (!validate([body]))
    return (
      validate.errors
        ?.map(
          (e) =>
            `${e.instancePath.replace(/^\/0\/?/, "") || "Question"} ${e.message}`,
        )
        .join(". ") || "Invalid question."
    );
  if ([body.correctAnswers].flat().some((i) => i >= body.answerOptions.length))
    return "A selected answer is outside the available choices.";
  if (JSON.stringify(body).length > 60000)
    return "Please keep the question under 60,000 characters.";
  return "";
}

// Bank schemas are compiled once per distinct schema; the bank's schema.json
// rarely changes, so the cache stays small.
const bankValidators = new Map<string, ValidateFunction>();
function bankValidator(schema: object) {
  const key = JSON.stringify(schema);
  let check = bankValidators.get(key);
  if (!check) {
    if (bankValidators.size >= 16) bankValidators.clear();
    check = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
    bankValidators.set(key, check);
  }
  return check;
}
export function checkBankFile(schema: object, data: Question[]) {
  const check = bankValidator(schema);
  if (!check(data))
    throw Error(
      "Bank schema rejected the proposed file: " +
        JSON.stringify(check.errors).slice(0, 300),
    );
}
export function validDisplayName(name: string) {
  return name.length >= 2 && name.length <= 60 && !/[<>\r\n@]/.test(name);
}

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validEmail(email: string) {
  return emailPattern.test(email);
}
/** The sign-in and sign-up form check: an error message, or "" when valid. */
export function checkNameAndEmail(name: string, email: string) {
  if (!validDisplayName(name))
    return "Enter a public display name of 2–60 characters, without an email address.";
  if (!validEmail(email)) return "Enter a valid email address.";
  return "";
}

/**
 * A cheap structural check for a draft: the fields the editor and the diff
 * need have the right types. Full schema validation (`checkQuestion`) runs on
 * submit only, so incomplete drafts can still be saved.
 */
export function isQuestionShape(body: unknown, id?: string): body is Question {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const q = body as Partial<Question>;
  const options = q.answerOptions;
  return (
    (id === undefined || q.id === id) &&
    typeof q.questionText === "string" &&
    Array.isArray(options) &&
    options.every((c) => typeof c === "string") &&
    [q.correctAnswers]
      .flat()
      .every((n) => Number.isInteger(n) && n! >= 0 && n! < options.length) &&
    (q.explanation === undefined || typeof q.explanation === "string") &&
    JSON.stringify(body).length <= 60000
  );
}

/** Parses a submitted question body for the proposal `id`'s question `qid`. */
export function parseQuestionBody(
  raw: string,
  qid: string,
): { body: Question; error?: undefined } | { body?: undefined; error: string } {
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { error: "Invalid question data." };
  }
  return isQuestionShape(body, qid) ? { body } : { error: "Invalid question." };
}
