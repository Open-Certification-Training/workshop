import { format } from "prettier";
export function bankJson(value: unknown) {
  return format(JSON.stringify(value, null, 2), {
    parser: "json",
    printWidth: 80,
    tabWidth: 2,
    useTabs: false,
    endOfLine: "lf",
  });
}
