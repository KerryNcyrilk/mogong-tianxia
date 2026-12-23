import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = resolve(__dirname, "..")
const world = readFileSync(resolve(ROOT, "src/ui/city/V3WorldLayer.tsx"), "utf8")

describe("主城建築唔再壓暗成黑（Kerry 指示拆層）", () => {
  it("V3WorldLayer 唔再對未解鎖建築套 grayscale／brightness 壓暗", () => {
    expect(world).not.toContain("grayscale(0.85)")
    expect(world).not.toContain("brightness(0.65)")
    expect(world).not.toContain("只有未解鎖要壓暗")
  })

  it("建築 sprite 只保留 split hover 短影濾鏡，其餘一律 none", () => {
    expect(world).toContain('filter: lifted ? undefined : "none"')
  })
})
