import type { FormEvent } from "react"
import { VISIBLE_CHAT_TABS, formatHMS, queueTitle, type MockQueueSlot, type RecruitCard } from "./mock.ts"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { jadeRushCost } from "../../config/jadeSink.ts"

function barColor(slot: MockQueueSlot): string {
  if (slot.status === "building" && slot.seconds === 0) return STYLE.complete
  if (slot.status === "building") return STYLE.building
  return STYLE.queued
}

/**
 * 底欄：左起聊天（固定 391）、功能格（彈性填滿剩餘寬）、建造隊列（固定 158）。
 * 內部幾何沿用 tokens 的 1280 座標，整塊以 scale 等比縮放，所以拉闊視窗時唔會有黑邊。
 */
export function BottomBar({
  scale,
  chatTab,
  messages,
  draft,
  queueSlots,
  jobs = [],
  recruits = [],
  onCancelRecruit,
  onChatTab,
  onDraft,
  onSend,
  onAction,
  onCollectAll,
  onRush,
  rushCount = 0,
  jade = 0,
  onJadeRush,
  onJadeRushRecruit,
  queueCap = 1,
  onUnlockQueue,
}: {
  scale: number
  chatTab: string
  messages: readonly string[]
  draft: string
  queueSlots: readonly MockQueueSlot[]
  /** 工部隊列：進行中的建築升級（帶進度）。 */
  jobs?: readonly MockQueueSlot[]
  /** 工部隊列：進行中的徵兵批次。 */
  recruits?: readonly RecruitCard[]
  onCancelRecruit?: (id: string) => void
  onChatTab: (id: string) => void
  onDraft: (value: string) => void
  onSend: () => void
  onAction: (message: string) => void
  /** WP-35A-C：一鍵收取（稅／俸祿／駐守／修煉）。 */
  onCollectAll?: () => void
  /** WP-35A-C：對首個營造工程施用急築令。 */
  onRush?: () => void
  /** 寶庫現存急築令數量。 */
  rushCount?: number
  /** WP-39C：現有玉石（速成是否可按）。 */
  jade?: number
  /** WP-39C：玉石速成——營造槽 id 與剩餘秒。 */
  onJadeRush?: (slotId: string, seconds: number) => void
  /** WP-39C：玉石速成——徵兵批次 id 與剩餘秒。 */
  onJadeRushRecruit?: (jobId: string, seconds: number) => void
  /** WP-39C：現時建造佇列上限（1 或 2）。 */
  queueCap?: number
  /** WP-39C：100 玉永久增開第 2 條佇列。 */
  onUnlockQueue?: () => void
}) {
  /** 玉石速成小鈕（沿用底欄既有字級，唔搶版面）。 */
  const jadeBtn = (enabled: boolean, size: number) => ({
    background: "transparent" as const,
    border: 0,
    padding: 0,
    color: enabled ? STYLE.gold : STYLE.textMuted,
    fontFamily: STYLE.fontTitle,
    fontSize: Math.max(10, Math.round(10 * size)),
    cursor: enabled ? "pointer" as const : "not-allowed" as const,
    textDecoration: "underline" as const,
    whiteSpace: "nowrap" as const,
  })
  const activeLabel = VISIBLE_CHAT_TABS.find((tab) => tab.id === chatTab)?.label ?? ""

  function submit(event: FormEvent) {
    event.preventDefault()
    onSend()
  }

  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: STYLE.panel,
        backgroundImage: `url(${HUD.bottomBarBg})`,
        backgroundSize: "100% 100%",
        backgroundRepeat: "no-repeat",
        boxShadow: `inset 0 1px 0 ${STYLE.gold}`,
      }}
    >
      <div
        data-ui-id="bottom_chat"
        style={{
          width: 391 * scale,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          gap: Math.max(2, Math.round(4 * scale)),
          padding: Math.max(3, Math.round(5 * scale)),
          boxSizing: "border-box",
          overflow: "hidden",
          boxShadow: `inset -1px 0 0 ${STYLE.border}`,
        }}
      >
        <div
          data-ui-id="chat_tabs"
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${VISIBLE_CHAT_TABS.length}, minmax(0, 1fr))`,
            gap: Math.max(2, Math.round(4 * scale)),
            flex: "0 0 auto",
          }}
        >
          {VISIBLE_CHAT_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-ui-id={tab.id}
              onClick={() => onChatTab(tab.id)}
              style={{
                height: Math.max(20, Math.round(24 * scale)),
                background: chatTab === tab.id ? STYLE.gold : STYLE.panelRaise,
                color: chatTab === tab.id ? STYLE.border : STYLE.text,
                border: 0,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(10, Math.round(11 * scale)),
                cursor: "pointer",
                padding: 0,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div
          data-ui-id="chat_log"
          aria-label={`${activeLabel}頻道訊息`}
          style={{
            flex: 1,
            minHeight: 0,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            gap: Math.max(1, Math.round(1 * scale)),
            padding: `${Math.max(2, Math.round(3 * scale))}px ${Math.max(4, Math.round(6 * scale))}px`,
            background: STYLE.panelRaise,
            boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          }}
        >
          {(messages.length > 0 ? messages.slice(-8) : ["（暫無訊息）"]).map((line, index) => (
            <div
              key={`${index}_${line.slice(0, 6)}`}
              style={{
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(10, Math.round(11 * scale)),
                lineHeight: 1.35,
                color: index === messages.length - 1 && messages.length > 0 ? STYLE.gold : STYLE.text,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                flex: "0 0 auto",
              }}
            >
              {line}
            </div>
          ))}
        </div>
        <form onSubmit={submit} style={{ display: "flex", gap: Math.max(3, Math.round(4 * scale)), flex: "0 0 auto" }}>
          <input
            aria-label={`${activeLabel}輸入`}
            value={draft}
            placeholder="輸入訊息…"
            onChange={(event) => onDraft(event.target.value)}
            style={{
              flex: 1,
              minWidth: 0,
              height: Math.max(22, Math.round(26 * scale)),
              boxSizing: "border-box",
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(12 * scale)),
              color: STYLE.text,
              background: STYLE.panel,
              border: 0,
              outline: "none",
              boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
              padding: "0 8px",
            }}
          />
          <button
            type="submit"
            data-ui-id="chat_send"
            onClick={onSend}
            style={{
              flex: "0 0 auto",
              minWidth: Math.max(44, Math.round(52 * scale)),
              height: Math.max(22, Math.round(26 * scale)),
              background: STYLE.gold,
              color: STYLE.border,
              border: 0,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(12 * scale)),
              cursor: "pointer",
            }}
          >
            發送
          </button>
        </form>
      </div>
      <div
        data-ui-id="works_queue"
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
          display: "flex",
          alignItems: "stretch",
          gap: Math.max(4, Math.round(6 * scale)),
          padding: `${Math.max(4, Math.round(6 * scale))}px ${Math.max(6, Math.round(10 * scale))}px`,
          boxSizing: "border-box",
          overflow: "hidden",
          background: STYLE.panelRaise,
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
        }}
      >
        <span
          style={{
            fontFamily: STYLE.fontTitle,
            fontSize: Math.max(10, Math.round(11 * scale)),
            color: STYLE.border,
            writingMode: "vertical-rl",
            letterSpacing: 2,
            alignSelf: "center",
            flex: "0 0 auto",
          }}
        >
          工部營造
        </span>
        {onCollectAll ? (
          <button
            type="button"
            data-ui-id="works_collect_all"
            onClick={onCollectAll}
            title="一次領取城稅、俸祿、駐守產出與已滿修煉經驗"
            style={{
              alignSelf: "center",
              flex: "0 0 auto",
              background: STYLE.panelRaise,
              color: STYLE.text,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(10 * scale)),
              lineHeight: 1.2,
              padding: `${Math.max(3, Math.round(4 * scale))}px ${Math.max(4, Math.round(6 * scale))}px`,
              cursor: "pointer",
            }}
          >
            一鍵全收
          </button>
        ) : null}
        {onUnlockQueue && queueCap < 2 ? (
          <button
            type="button"
            data-ui-id="works_queue_unlock"
            onClick={onUnlockQueue}
            title="以 100 玉永久增開第 2 條營造佇列，可同時升級兩座建築"
            style={{
              alignSelf: "center",
              flex: "0 0 auto",
              background: STYLE.panelRaise,
              color: STYLE.gold,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(10 * scale)),
              lineHeight: 1.2,
              padding: `${Math.max(3, Math.round(4 * scale))}px ${Math.max(4, Math.round(6 * scale))}px`,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            增開佇列 100玉
          </button>
        ) : null}
        {onRush ? (
          <button
            type="button"
            data-ui-id="works_rush"
            onClick={onRush}
            title="對進行中的營造工程施用一枚急築令（-15 分鐘）"
            style={{
              alignSelf: "center",
              flex: "0 0 auto",
              background: STYLE.panelRaise,
              color: rushCount > 0 ? STYLE.complete : STYLE.textMuted,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(10 * scale)),
              lineHeight: 1.2,
              padding: `${Math.max(3, Math.round(4 * scale))}px ${Math.max(4, Math.round(6 * scale))}px`,
              cursor: "pointer",
            }}
          >
            急築 ×{rushCount}
          </button>
        ) : null}
        {jobs.length === 0 && recruits.length === 0 ? (
          <span style={{ alignSelf: "center", fontFamily: STYLE.fontValue, fontSize: Math.max(10, Math.round(11 * scale)), color: STYLE.text, lineHeight: 1.5 }}>
            營造與徵兵隊列空閒　·　設施升級／徵兵一經下單即在此倒數
          </span>
        ) : null}
        {jobs.map((job) => (
          <div
            key={job.id}
            data-ui-id={`works_${job.kind ?? job.id}`}
            style={{
              flex: "1 1 0",
              minWidth: 0,
              maxWidth: 200 * scale,
              background: STYLE.panelRaise,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              padding: `${Math.max(3, Math.round(4 * scale))}px ${Math.max(5, Math.round(7 * scale))}px`,
              display: "grid",
              gridTemplateRows: "auto 1fr auto",
              gap: Math.max(2, Math.round(3 * scale)),
              overflow: "hidden",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: Math.max(3, Math.round(4 * scale)), minWidth: 0 }}>
              <img
                src={HUD.buildingBadge}
                alt=""
                style={{ width: Math.round(16 * scale), height: Math.round(16 * scale), objectFit: "contain", flex: "0 0 auto" }}
              />
              <span
                style={{
                  fontFamily: STYLE.fontTitle,
                  fontSize: Math.max(10, Math.round(11 * scale)),
                  color: STYLE.text,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  minWidth: 0,
                }}
              >
                {job.name} {job.from ?? job.level - 1} → {job.level}
              </span>
            </span>
            <span style={{ alignSelf: "center", height: Math.max(5, Math.round(7 * scale)), background: STYLE.queued, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}>
              <span style={{ display: "block", width: `${Math.round((job.fraction ?? 0) * 100)}%`, height: "100%", background: STYLE.building }} />
            </span>
            <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: Math.max(2, Math.round(4 * scale)), fontFamily: STYLE.fontValue, fontSize: Math.max(10, Math.round(10 * scale)), color: STYLE.textMuted, fontVariantNumeric: "tabular-nums" }}>
              <span>{formatHMS(job.seconds)}</span>
              {onJadeRush && job.seconds > 0 ? (
                <button
                  type="button"
                  data-ui-id={`works_jade_${job.id}`}
                  title={`玉石速成：按剩餘 ${formatHMS(job.seconds)} 計 ${jadeRushCost(job.seconds)} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                  disabled={jade < jadeRushCost(job.seconds)}
                  onClick={() => onJadeRush(job.slotId ?? job.id, job.seconds)}
                  style={jadeBtn(jade >= jadeRushCost(job.seconds), scale)}
                >
                  玉速成 {jadeRushCost(job.seconds)}
                </button>
              ) : null}
              <span>{Math.round((job.fraction ?? 0) * 100)}%</span>
            </span>
          </div>
        ))}
        {recruits.map((card) => (
          <div
            key={card.id}
            data-ui-id={`recruit_${card.unit}`}
            style={{
              flex: "1 1 0",
              minWidth: 0,
              maxWidth: 200 * scale,
              background: STYLE.panelRaise,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              padding: `${Math.max(3, Math.round(4 * scale))}px ${Math.max(5, Math.round(7 * scale))}px`,
              display: "grid",
              gridTemplateRows: "auto 1fr auto",
              gap: Math.max(2, Math.round(3 * scale)),
              overflow: "hidden",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: Math.max(3, Math.round(4 * scale)), minWidth: 0 }}>
              <img
                src={HUD.unit[card.unit]}
                alt=""
                style={{ width: Math.round(16 * scale), height: Math.round(16 * scale), objectFit: "contain", flex: "0 0 auto" }}
              />
              <span style={{ fontFamily: STYLE.fontTitle, fontSize: Math.max(10, Math.round(11 * scale)), color: STYLE.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
                徵兵 · {card.label} ×{card.men}
              </span>
            </span>
            <span style={{ alignSelf: "center", height: Math.max(5, Math.round(7 * scale)), background: STYLE.queued, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}>
              <span style={{ display: "block", width: `${Math.round(card.fraction * 100)}%`, height: "100%", background: STYLE.cinnabar }} />
            </span>
            <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: STYLE.fontValue, fontSize: Math.max(10, Math.round(10 * scale)), color: STYLE.textMuted, fontVariantNumeric: "tabular-nums" }}>
              <span style={{ display: "flex", alignItems: "center", gap: Math.max(2, Math.round(4 * scale)) }}>
                <span>{formatHMS(card.seconds)}</span>
                {onJadeRushRecruit && card.seconds > 0 ? (
                  <button
                    type="button"
                    data-ui-id={`recruit_jade_${card.id}`}
                    title={`玉石速成：按剩餘 ${formatHMS(card.seconds)} 計 ${jadeRushCost(card.seconds)} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                    disabled={jade < jadeRushCost(card.seconds)}
                    onClick={() => onJadeRushRecruit(card.id, card.seconds)}
                    style={jadeBtn(jade >= jadeRushCost(card.seconds), scale)}
                  >
                    玉速成 {jadeRushCost(card.seconds)}
                  </button>
                ) : null}
              </span>
              <button
                type="button"
                data-ui-id={`recruit_cancel_${card.id}`}
                title="按已徵時間比例：已得兵力即時入列，未徵部分退還刀幣／糧／鐵"
                onClick={() => onCancelRecruit?.(card.id)}
                style={{ background: "transparent", border: 0, color: STYLE.border, fontFamily: STYLE.fontTitle, fontSize: Math.max(10, Math.round(10 * scale)), cursor: "pointer", padding: 0, textDecoration: "underline", whiteSpace: "nowrap" }}
              >
                取消·按比例退
              </button>
            </span>
          </div>
        ))}
      </div>
      <div
        data-ui-id="queue_live"
        style={{
          width: 158 * scale,
          height: "100%",
          display: "grid",
          gridTemplateRows: "repeat(3, minmax(0, 1fr))",
          background: STYLE.panel,
          boxShadow: `inset 1px 0 0 ${STYLE.border}`,
        }}
      >
        {queueSlots.slice(0, 3).map((slot) => {
          const status = slot.seconds === 0 && slot.status === "building" ? "complete" : slot.status
          const fraction =
            typeof slot.fraction === "number"
              ? Math.max(0, Math.min(1, slot.fraction))
              : slot.total && slot.total > 0
                ? Math.max(0, Math.min(1, 1 - slot.seconds / slot.total))
                : slot.status === "queued"
                  ? 0
                  : null
          return (
            <div
              key={slot.id}
              data-ui-id={slot.id}
              data-queue-status={status}
              role={slot.status === "queued" ? "button" : undefined}
              aria-label={slot.status === "queued" ? `${slot.name} 待建隊列` : undefined}
              title={queueTitle(slot)}
              onClick={() => {
                if (slot.status === "queued") onAction("MOCK_待建")
              }}
              style={{
                display: "flex",
                alignItems: "center",
                cursor: slot.status === "queued" ? "pointer" : "default",
                gap: Math.max(3, Math.round(4 * scale)),
                margin: `${Math.max(1, Math.round(1.5 * scale))}px ${Math.max(2, Math.round(3 * scale))}px`,
                paddingLeft: Math.max(3, Math.round(4 * scale)),
                paddingRight: Math.max(4, Math.round(6 * scale)),
                borderRadius: Math.max(2, Math.round(3 * scale)),
                background: slot.status === "queued" ? STYLE.panel : STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                overflow: "hidden",
                minHeight: 0,
              }}
            >
              <span
                style={{
                  width: Math.max(3, Math.round(4 * scale)),
                  alignSelf: "stretch",
                  margin: `${Math.max(2, Math.round(3 * scale))}px 0`,
                  borderRadius: Math.max(1, Math.round(2 * scale)),
                  background: barColor(slot),
                  flex: "0 0 auto",
                }}
              />
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: Math.max(1, Math.round(2 * scale)), justifyContent: "center" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: Math.max(2, Math.round(3 * scale)), minWidth: 0 }}>
                  <span
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontFamily: STYLE.fontTitle,
                      fontSize: Math.max(10, Math.round(11 * scale)),
                      lineHeight: 1.1,
                      color: slot.status === "queued" ? STYLE.textMuted : STYLE.text,
                    }}
                  >
                    {slot.name}
                  </span>
                  <span
                    style={{
                      flex: "0 0 auto",
                      fontFamily: STYLE.fontValue,
                      fontSize: Math.max(9, Math.round(9 * scale)),
                      lineHeight: 1.1,
                      color: slot.status === "queued" ? STYLE.textMuted : STYLE.complete,
                    }}
                  >
                    {slot.level}級
                  </span>
                </div>
                <span style={{ display: "block", height: Math.max(2, Math.round(3 * scale)), background: STYLE.border, borderRadius: 1 }}>
                  {fraction !== null ? (
                    <span style={{ display: "block", height: "100%", width: `${Math.round(fraction * 100)}%`, background: barColor(slot), borderRadius: 1 }} />
                  ) : null}
                </span>
              </div>
              <span
                style={{
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.max(9, Math.round(10 * scale)),
                  fontVariantNumeric: "tabular-nums",
                  color: slot.status === "queued" ? STYLE.textMuted : STYLE.building,
                  flex: "0 0 auto",
                  whiteSpace: "nowrap",
                }}
              >
                {slot.status === "queued" ? "排隊中" : formatHMS(slot.seconds)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
