import { THEMES } from "./seekarte.mjs";

export default function symbol(id) {
  return makeIcon(id, "day:", THEMES.day);
}
