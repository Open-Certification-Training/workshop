import { resolve } from "node:path";
import { migrateBank } from "../lib/bank/ids";
if (!process.argv[2]) throw Error("Pass the path of a question bank checkout.");
console.log(
  "Updated question files:",
  await migrateBank(resolve(process.argv[2])),
);
