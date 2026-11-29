import { it } from "vitest"
import { attachOverrideStorage, resetOverrides, updateOverrides, generalOverride } from "../src/dev/devOverrides.ts"
it("dbg2", () => {
  const map = new Map<string,string>()
  attachOverrideStorage({ setItem:(k,v)=>void map.set(k,v), getItem:(k)=>map.get(k)??null, removeItem:(k)=>void map.delete(k) })
  resetOverrides(); console.log("after reset", generalOverride())
  updateOverrides({ general: { tier: "darkgold", atk: 99 } })
  console.log("after update", generalOverride(), map.get("mg_dev_overrides_v1"))
})
