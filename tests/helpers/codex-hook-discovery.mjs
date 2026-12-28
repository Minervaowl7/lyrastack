import { hostQuery } from "../../scripts/host-query.mjs";

export function discoverHooks(binary, options) {
  return hostQuery(binary, options, "hooks/list", { cwds: [options.cwd] });
}
