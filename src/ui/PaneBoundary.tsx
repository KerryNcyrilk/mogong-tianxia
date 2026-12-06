import { Component, type ReactNode } from "react"
import {
  isPreloadChunkError,
  markPreloadReloaded,
  shouldAutoReloadForPreload,
} from "../lib/preloadGuard.ts"

/**
 * 全屏級錯誤護欄：子樹任何 render／unmount 期的拋錯都只會跌落呢個深色面板，
 * 唔會拖到整頁白屏（React 未接的錯誤會 unmount 全棵樹，body 底色即白）。
 * `src/ui/city`／`expedition` 有禁 rgba／opacity 掃描，故此處只用實色十六進位。
 */
export class PaneBoundary extends Component<
  { title: string; hint: string; actionText: string; onAction: () => void; children: ReactNode },
  { failed: boolean; detail: string }
> {
  state = { failed: false, detail: "" }

  static getDerivedStateFromError(error: unknown): { failed: boolean; detail: string } {
    return { failed: true, detail: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
  }

  componentDidCatch(error: unknown) {
    // 只留最後一次錯誤在記憶體與 localStorage，方便玩家回報時複製。
    try {
      window.localStorage.setItem("mogong.lastError.v1", JSON.stringify({ at: new Date().toISOString(), detail: String(error) }))
    } catch {
      // 私隱模式寫唔入就放棄，不影響畫面。
    }
    // WP-52：動態模組 chunk 404（新版部署）→ 提示並單次自動重整，30 秒內唔重複。
    if (isPreloadChunkError(error) && shouldAutoReloadForPreload(window.localStorage, Date.now())) {
      markPreloadReloaded(window.localStorage, Date.now())
      window.setTimeout(() => window.location.reload(), 800)
    }
  }

  render() {
    if (this.state.failed) {
      const preload = isPreloadChunkError(this.state.detail)
      const hint = preload ? "遊戲已更新至最新版本，正在重新載入…" : this.props.hint
      return (
        <div
          data-ui-id="pane_boundary"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 160,
            background: "#1A120C",
            color: "#E8DCC0",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            padding: 24,
            boxSizing: "border-box",
            textAlign: "center",
            fontFamily: '"Noto Serif CJK SC", serif',
          }}
        >
          <p style={{ margin: 0, color: "#C9A227", fontSize: 20, letterSpacing: "0.12em" }}>{this.props.title}</p>
          <p style={{ margin: 0, color: "#9C8F78", fontSize: 13, lineHeight: 1.8 }}>{hint}</p>
          {'detail' in this.state && this.state.detail ? (
            <p style={{ margin: 0, color: "#6B625A", fontSize: 11, wordBreak: "break-all", maxWidth: 640 }}>{this.state.detail}</p>
          ) : null}
          <button
            type="button"
            data-ui-id="pane_boundary_action"
            onClick={this.props.onAction}
            style={{
              minWidth: 148,
              minHeight: 38,
              marginTop: 6,
              background: "#C9A227",
              color: "#1A120C",
              border: 0,
              fontFamily: '"Noto Serif CJK SC", serif',
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            {this.props.actionText}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
