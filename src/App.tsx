import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { CityScreen } from "./ui/city/CityScreen.tsx"
import { consoleRequested, hotkeyAction } from "./dev/devOverrides.ts"
import { JuiceLayer } from "./vfx/JuiceLayer.tsx"

const BattleView = lazy(() =>
  import("./ui/BattleView.tsx").then((mod) => ({ default: mod.BattleView })),
)
const LazyDevConsoleGate = lazy(() =>
  import("./ui/dev/DevConsole.tsx").then((mod) => ({ default: mod.DevConsoleGate })),
)

/**
 * 路由：GitHub Pages 部署在 `/mogong-tianxia/` 子路徑，SPA 沒有 `/battle` 實體檔，
 * 故戰鬥切片改走 hash（`#battle`）；同時保留舊 `/battle` 尾段判斷作相容。
 */
export function readRoute(pathname = window.location.pathname, hash = window.location.hash): "city" | "battle" {
  const fromHash = hash.replace(/^#\/?/, "").replace(/\/+$/, "")
  if (fromHash === "battle") return "battle"
  if (fromHash === "city") return "city"
  const tail = pathname.replace(/\/+$/, "").split("/").pop() ?? ""
  return tail === "battle" ? "battle" : "city"
}

function DevConsoleAutoToggle({ pending, onDone }: { pending: boolean; onDone: () => void }) {
  const firedRef = useRef(false)
  useEffect(() => {
    if (!pending || firedRef.current) return
    firedRef.current = true
    window.dispatchEvent(new KeyboardEvent("keydown", { ctrlKey: true, shiftKey: true, key: "D", code: "KeyD" }))
    onDone()
  }, [pending, onDone])
  return null
}

function DevConsoleLoader() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return consoleRequested(window.location.search)
    } catch {
      return false
    }
  })
  const [pendingToggle, setPendingToggle] = useState(false)

  useEffect(() => {
    if (enabled) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      const tag = target instanceof HTMLElement ? target.tagName : ""
      if (
        hotkeyAction({
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          key: event.key,
          code: event.code,
          targetTag: tag,
        }) !== "toggle"
      ) {
        return
      }
      event.preventDefault()
      setPendingToggle(true)
      setEnabled(true)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [enabled])

  if (!enabled) return null
  return (
    <Suspense fallback={null}>
      <LazyDevConsoleGate />
      {pendingToggle ? (
        <DevConsoleAutoToggle pending={pendingToggle} onDone={() => setPendingToggle(false)} />
      ) : null}
    </Suspense>
  )
}

export default function App() {
  return (
    <>
      <AppBody />
      <JuiceLayer />
      <DevConsoleLoader />
    </>
  )
}

function AppBody() {
  const [route, setRoute] = useState(() => readRoute())
  useEffect(() => {
    const sync = () => setRoute(readRoute())
    window.addEventListener("hashchange", sync)
    window.addEventListener("popstate", sync)
    return () => {
      window.removeEventListener("hashchange", sync)
      window.removeEventListener("popstate", sync)
    }
  }, [])
  if (route === "city") return <CityScreen />
  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8">
      <header className="mb-8 flex flex-col gap-3 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs tracking-[0.35em] text-[#5c5348]">單人試作 · 戰鬥切片</p>
          <h1 className="mt-2 font-serif text-4xl tracking-wide">墨攻天下</h1>
          <a className="mt-3 inline-block text-sm text-[#243e66] underline" href="#city">
            返回主城
          </a>
        </div>
        <p className="max-w-md text-sm leading-6 text-[#3d3832]">
          武將不佔編制、不佔格子，只把攻防光環掛在一支部隊上。此戰沒有士氣、陣型、地形，也沒有暴擊或閃避。
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-[#5c5348]">載入戰場中…</p>}>
        <BattleView />
      </Suspense>
    </main>
  )
}
