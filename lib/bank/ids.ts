import { bankJson } from "./format";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { uuidPattern } from "../questions";
import { checkQuestion } from "../validate";
import { bankExams } from "./config";
export function legacyId(path: string, index: number) {
  const hash = createHash("sha256")
    .update(`network-plus\0${path}\0${index}`)
    .digest("hex");
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    "5" + hash.slice(13, 16),
    "a" + hash.slice(17, 20),
    hash.slice(20, 32),
  ].join("-");
}
export async function migrateBank(root: string) {
  const ids = new Set<string>(),
    changes = new Map<string, string>();
  async function walk(folder: string) {
    for (const entry of await readdir(join(root, folder), {
      withFileTypes: true,
    })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
        continue;
      }
      if (!entry.isFile() || !path.endsWith(".json")) continue;
      const body = JSON.parse(await readFile(join(root, path), "utf8"));
      if (!Array.isArray(body)) continue;
      let changed = false;
      for (const [i, q] of body.entries()) {
        if (!q.id) {
          q.id = legacyId(path, i);
          changed = true;
        }
        if (!uuidPattern.test(q.id) || ids.has(q.id))
          throw Error("Invalid or duplicate ID in " + path);
        const error = checkQuestion(q);
        if (error) throw Error(path + ": " + error);
        ids.add(q.id);
      }
      if (changed) changes.set(path, await bankJson(body));
    }
  }
  for (const exam of bankExams()) await walk(exam);
  for (const [p, s] of changes) await writeFile(join(root, p), s);
  const schema = JSON.parse(await readFile(join(root, "schema.json"), "utf8"));
  const contract = JSON.parse(await readFile("data/schema.json", "utf8"));
  schema.$defs.question.properties.id = contract.$defs.question.properties.id;
  if (!schema.$defs.question.required.includes("id"))
    schema.$defs.question.required.push("id");
  await writeFile(join(root, "schema.json"), await bankJson(schema));
  return changes.size;
}
