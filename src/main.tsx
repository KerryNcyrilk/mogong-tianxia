import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { captureErrors, sysLog } from "@syslog"
import App from "./App.tsx"
import { PaneBoundary } from "./ui/PaneBoundary.tsx"
import "./index.css"

const root = document.getElementById("root")
if (!root) throw new Error("找不到根節點")

if (__SYSLOG__) {
  captureErrors(() => ({ route: location.pathname }))
  sysLog.info("boot", "app.start", { width: window.innerWidth, height: window.innerHeight })
}

createRoot(root).render(
  <StrictMode>
    <PaneBoundary
      title="墨攻天下 · 遊戲遇到錯誤"
      hint="進度已保存在本機；重新載入即可繼續。若反覆出現，請把下面那行訊息回報給 Kerry。"
      actionText="重 新 載 入"
      onAction={() => window.location.reload()}
    >
      <App />
    </PaneBoundary>
  </StrictMode>,
)
