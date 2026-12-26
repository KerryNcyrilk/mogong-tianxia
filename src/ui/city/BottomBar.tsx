import { useRef, type FormEvent } from "react"
import { VISIBLE_CHAT_TABS, formatHMS, queueTitle, type MockQueueSlot, type RecruitCard } from "./mock.ts"
import { SKIN, STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { jadeRushCost } from "../../config/jadeSink.ts"
import { useSanguoHudActive } from "../../config/uiSkinFlags.ts"
import { SANGUO_HUD_VARS } from "./skins/hud/hudSkinAssets.ts"

function formatPeekTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  if (safe >= 3600) return formatHMS(safe)
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
}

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
  onRush,
  rushCount = 0,
  jade = 0,
  onJadeRush,
  onJadeRushRecruit,
  queueCap = 1,
  onUnlockQueue,
  sanguoHud,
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
  /** 可選覆寫：是否啟用三國水墨雙分卷 HUD；關閉或 `?skin=classic` 回退經典原版。 */
  sanguoHud?: boolean
}) {
  const skinActive = useSanguoHudActive()
  const isSanguo = sanguoHud ?? skinActive
  const buildListRef = useRef<HTMLDivElement | null>(null)
  const recruitListRef = useRef<HTMLDivElement | null>(null)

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

  if (isSanguo) {
    const activeJobs = jobs.filter((job) => job.status !== "queued").sort((a, b) => a.seconds - b.seconds)
    const queuedJobs = jobs.filter((job) => job.status === "queued")
    const orderedJobs = [...activeJobs, ...queuedJobs]
    const queuedOrderById = new Map<string, number>()
    queuedJobs.forEach((job, idx) => queuedOrderById.set(job.id, idx + 1))
    const sortedRecruits = [...recruits].sort((a, b) => a.seconds - b.seconds)
    const buildFull = activeJobs.length >= queueCap && activeJobs.length > 0
    const buildBadge =
      queuedJobs.length > 0
        ? `${activeJobs.length}/${queueCap} · 排隊 ${queuedJobs.length}`
        : buildFull
          ? `${activeJobs.length}/${queueCap} 滿`
          : `${activeJobs.length}/${queueCap}`
    const recruitBadge =
      sortedRecruits.length === 0 ? "空閒" : sortedRecruits.length === 1 ? "1 批" : `${sortedRecruits.length} 批並行`

    const scrollPane = (ref: { current: HTMLDivElement | null }) => {
      const el = ref.current
      if (!el) return
      const nextTop = el.scrollTop + el.clientHeight * 0.5 >= el.scrollHeight - el.clientHeight ? 0 : el.scrollTop + Math.max(40, Math.round(el.clientHeight / 2))
      el.scrollTo({ top: nextTop, behavior: "smooth" })
    }

    const renderBuildFooter = () => (
      <div className="sg-wt-idle-slot" data-ui-id="works_build_footer">
        <span>{queueCap < 2 ? "佇列 2：尚未開啟" : "佇列 2：空閒待命"}</span>
        {onUnlockQueue && queueCap < 2 ? (
          <button
            type="button"
            data-ui-id="works_queue_unlock"
            className="sg-wt-idle-cta"
            onClick={onUnlockQueue}
            title="以 100 玉永久增開第 2 條營造佇列，可同時升級兩座建築"
          >
            + 100玉 擴列
          </button>
        ) : (
          <span>雙工並行已開啟</span>
        )}
      </div>
    )

    const renderBuildCompactRow = (job: MockQueueSlot) => {
      if (job.status === "queued") {
        const qNum = queuedOrderById.get(job.id) ?? 1
        return (
          <div
            key={job.id}
            data-ui-id={`works_queued_${job.kind ?? job.id}`}
            className="sg-wt-row-compact is-queued"
            title="前項完工後自動開工"
          >
            <div className="sg-wt-row-top">
              <span className="sg-wt-queued-chip">排隊中 #{qNum}</span>
              <span className="sg-wt-row-title">
                {job.name} {job.from ?? job.level - 1} → {job.level}
              </span>
              <span className="sg-wt-row-time">工期 {formatHMS(job.seconds)}</span>
            </div>
            <div className="sg-w-bar-track">
              <div className="sg-w-bar-fill" style={{ width: "0%" }} />
            </div>
          </div>
        )
      }
      const pct = Math.round((job.fraction ?? 0) * 100)
      const cost = jadeRushCost(job.seconds)
      return (
        <div key={job.id} data-ui-id={`works_${job.kind ?? job.id}`} className="sg-wt-row-compact">
          <div className="sg-wt-row-top">
            <img src={HUD.buildingBadge} alt="" className="sg-w-ico is-sm" />
            <span className="sg-wt-row-title">
              {job.name} {job.from ?? job.level - 1} → {job.level}
            </span>
            <span className="sg-wt-row-time">{formatHMS(job.seconds)}</span>
            <span className="sg-wt-row-pct">{pct}%</span>
            {onJadeRush && job.seconds > 0 ? (
              <button
                type="button"
                data-ui-id={`works_jade_${job.id}`}
                className="sg-jade-rush-chip"
                title={`玉石速成：按剩餘 ${formatHMS(job.seconds)} 計 ${cost} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                disabled={jade < cost}
                onClick={() => onJadeRush(job.slotId ?? job.id, job.seconds)}
              >
                玉 {cost}
              </button>
            ) : null}
          </div>
          <div className="sg-w-bar-track">
            <div className="sg-w-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )
    }

    const renderRecruitCompactRow = (card: RecruitCard) => {
      const pct = Math.round(card.fraction * 100)
      const cost = jadeRushCost(card.seconds)
      return (
        <div key={card.id} data-ui-id={`recruit_${card.unit}`} className="sg-wt-row-compact is-recruit">
          <div className="sg-wt-row-top">
            <img src={HUD.unit[card.unit]} alt="" className="sg-w-ico is-sm" />
            <span className="sg-wt-row-title">
              {card.label} ×{card.men}
            </span>
            <span className="sg-wt-row-time">{formatHMS(card.seconds)}</span>
            <span className="sg-wt-row-pct">{pct}%</span>
            {onJadeRushRecruit && card.seconds > 0 ? (
              <button
                type="button"
                data-ui-id={`recruit_jade_${card.id}`}
                className="sg-jade-rush-chip"
                title={`玉石速成：按剩餘 ${formatHMS(card.seconds)} 計 ${cost} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                disabled={jade < cost}
                onClick={() => onJadeRushRecruit(card.id, card.seconds)}
              >
                玉 {cost}
              </button>
            ) : null}
            <button
              type="button"
              data-ui-id={`recruit_cancel_${card.id}`}
              className="sg-cancel-txt-chip"
              title="取消·按比例退：已得兵力即時入列，未徵部分退還刀幣／糧／鐵"
              onClick={() => onCancelRecruit?.(card.id)}
            >
              取消
            </button>
          </div>
          <div className="sg-w-bar-track">
            <div className="sg-w-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )
    }

    return (
      <div className="sg-hud-bottom" data-skin="sanguo-ink" style={SANGUO_HUD_VARS}>
        {/* 左側聊天區（37%） */}
        <div data-ui-id="bottom_chat" className="sg-bottom-chat">
          <div
            data-ui-id="chat_tabs"
            className="sg-chat-tabs"
            style={{ gridTemplateColumns: `repeat(${VISIBLE_CHAT_TABS.length}, minmax(0, 1fr))` }}
          >
            {VISIBLE_CHAT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-ui-id={tab.id}
                className={chatTab === tab.id ? "sg-chat-tab is-active" : "sg-chat-tab"}
                onClick={() => onChatTab(tab.id)}
                style={{
                  height: Math.max(20, Math.round(22 * scale)),
                  fontSize: Math.max(10, Math.round(10.5 * scale)),
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div data-ui-id="chat_log" aria-label={`${activeLabel}頻道訊息`} className="sg-chat-log">
            {(() => {
              const visible = messages.length > 0 ? messages.slice(-8) : ["（暫無訊息）"]
              return visible.map((line, index) => (
                <div
                  key={`${index}_${line.slice(0, 6)}`}
                  className={index === visible.length - 1 && messages.length > 0 ? "sg-chat-line is-hl" : "sg-chat-line"}
                  style={{ fontSize: Math.max(10, Math.round(10.5 * scale)) }}
                >
                  {line}
                </div>
              ))
            })()}
          </div>
          <form onSubmit={submit} className="sg-chat-form">
            <input
              aria-label={`${activeLabel}輸入`}
              className="sg-chat-input"
              value={draft}
              placeholder="輸入訊息…"
              onChange={(event) => onDraft(event.target.value)}
              style={{
                height: Math.max(22, Math.round(24 * scale)),
                fontSize: Math.max(10, Math.round(11 * scale)),
              }}
            />
            <button
              type="submit"
              data-ui-id="chat_send"
              className="sg-chat-send"
              style={{
                minWidth: Math.max(52, Math.round(58 * scale)),
                height: Math.max(22, Math.round(24 * scale)),
                fontSize: Math.max(10, Math.round(11 * scale)),
              }}
            >
              發送
            </button>
          </form>
        </div>

        {/* 右側工部雙分卷（63%・方案 2 去令台・去一鍵全收・50%/50%） */}
        <div data-ui-id="works_queue" className="sg-works-twin">
          {/* 左卷：營造工程 */}
          <div data-ui-id="works_pane_build" className="sg-wt-pane">
            <div className="sg-wt-head">
              <div className="sg-wt-head-l">
                <span className="sg-mini-chop" aria-hidden="true">工</span>
                <span className="sg-wt-title">營造工程</span>
                <span data-ui-id="works_build_badge" className={buildFull ? "sg-wt-badge is-full" : "sg-wt-badge"}>
                  {buildBadge}
                </span>
              </div>
              <div className="sg-wt-head-r">
                {onRush ? (
                  <button
                    type="button"
                    data-ui-id="works_rush"
                    className={rushCount > 0 ? "sg-wt-chip is-ready" : "sg-wt-chip is-empty"}
                    onClick={onRush}
                    title="對進行中的營造工程施用一枚急築令（-15 分鐘）"
                  >
                    急築 ×{rushCount}
                  </button>
                ) : null}
              </div>
            </div>

            {orderedJobs.length === 0 ? (
              <>
                <div data-ui-id="works_build_empty" className="sg-wt-empty">
                  <span className="sg-wt-empty-main">營造隊列空閒待命</span>
                  <span className="sg-wt-empty-sub">點擊主城設施升級後即在此倒數</span>
                </div>
                {renderBuildFooter()}
              </>
            ) : orderedJobs.length === 1 ? (
              (() => {
                const job = orderedJobs[0]!
                if (job.status === "queued") {
                  return (
                    <>
                      <div data-ui-id="works_build_list" className="sg-wt-compact-list">
                        {renderBuildCompactRow(job)}
                      </div>
                      {renderBuildFooter()}
                    </>
                  )
                }
                const pct = Math.round((job.fraction ?? 0) * 100)
                const cost = jadeRushCost(job.seconds)
                return (
                  <>
                    <div data-ui-id={`works_${job.kind ?? job.id}`} className="sg-w-card">
                      <div className="sg-w-card-head">
                        <img src={HUD.buildingBadge} alt="" className="sg-w-ico" />
                        <span className="sg-w-card-title">
                          {job.name} {job.from ?? job.level - 1} → {job.level}
                        </span>
                        <span className="sg-w-card-pct">{pct}%</span>
                      </div>
                      <div className="sg-w-bar-track">
                        <div className="sg-w-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="sg-w-card-foot">
                        <span className="sg-w-foot-time">剩餘 {formatHMS(job.seconds)}</span>
                        <div className="sg-w-foot-btns">
                          {onJadeRush && job.seconds > 0 ? (
                            <button
                              type="button"
                              data-ui-id={`works_jade_${job.id}`}
                              className="sg-jade-rush-chip"
                              title={`玉石速成：按剩餘 ${formatHMS(job.seconds)} 計 ${cost} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                              disabled={jade < cost}
                              onClick={() => onJadeRush(job.slotId ?? job.id, job.seconds)}
                            >
                              玉 {cost} 速成
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    {renderBuildFooter()}
                  </>
                )
              })()
            ) : orderedJobs.length === 2 ? (
              <>
                <div data-ui-id="works_build_list" className="sg-wt-compact-list">
                  {orderedJobs.map(renderBuildCompactRow)}
                </div>
                {activeJobs.length === 1 && queuedJobs.length >= 1 ? (
                  <div data-ui-id="works_build_status" className="sg-wt-peek-bar">
                    <span className="sg-wt-peek-left">1 項施工中 · {queuedJobs.length} 項排隊中</span>
                    {onUnlockQueue && queueCap < 2 ? (
                      <button
                        type="button"
                        data-ui-id="works_queue_unlock"
                        className="sg-wt-idle-cta is-compact"
                        onClick={onUnlockQueue}
                        title="以 100 玉永久增開第 2 條營造佇列，可同時升級兩座建築"
                      >
                        + 100玉 擴列
                      </button>
                    ) : (
                      <span className="sg-wt-peek-cue">
                        {activeJobs.length}/{queueCap} 列
                      </span>
                    )}
                  </div>
                ) : (
                  <div data-ui-id="works_build_status" className="sg-wt-peek-bar">
                    <span className="sg-wt-peek-left">雙佇列同步營造中</span>
                    <span className="sg-wt-peek-cue">
                      {activeJobs.length}/{queueCap} 列
                    </span>
                  </div>
                )}
              </>
            ) : (
              (() => {
                const third = orderedJobs[2]!
                const thirdQNum = third.status === "queued" ? (queuedOrderById.get(third.id) ?? 1) : 0
                return (
                  <>
                    <div ref={buildListRef} data-ui-id="works_build_list" className="sg-wt-compact-list is-scrollable">
                      {orderedJobs.map(renderBuildCompactRow)}
                    </div>
                    <button
                      type="button"
                      data-ui-id="works_build_scroll_peek"
                      className="sg-wt-peek-bar is-scroll"
                      onClick={() => scrollPane(buildListRef)}
                      title="捲動檢視其餘營造工程"
                    >
                      <span className="sg-wt-peek-left">
                        <img src={HUD.buildingBadge} alt="" className="sg-w-ico is-sm" />
                        <span>
                          {third.status === "queued"
                            ? `排隊 #${thirdQNum} · ${third.name} ${third.from ?? third.level - 1} → ${third.level} · 工期 ${formatPeekTime(third.seconds)}`
                            : `${third.name} ${third.from ?? third.level - 1} → ${third.level} · 餘 ${formatPeekTime(third.seconds)}`}
                        </span>
                      </span>
                      <span className="sg-wt-peek-cue">↕ 共 {orderedJobs.length} 列可捲動</span>
                    </button>
                  </>
                )
              })()
            )}
          </div>

          {/* 右卷：軍營徵兵（右側留空，不放一鍵全收鈕） */}
          <div data-ui-id="works_pane_recruit" className="sg-wt-pane">
            <div className="sg-wt-head">
              <div className="sg-wt-head-l">
                <span className="sg-mini-chop" aria-hidden="true">兵</span>
                <span className="sg-wt-title">軍營徵兵</span>
                <span
                  data-ui-id="works_recruit_badge"
                  className={sortedRecruits.length >= 2 ? "sg-wt-badge is-multi" : "sg-wt-badge"}
                >
                  {recruitBadge}
                </span>
              </div>
            </div>

            {sortedRecruits.length === 0 ? (
              <>
                <div data-ui-id="works_recruit_empty" className="sg-wt-empty">
                  <span className="sg-wt-empty-main">軍營徵兵空閒待命</span>
                  <span className="sg-wt-empty-sub">前往徵兵營即可下單多兵種練兵</span>
                </div>
                <div className="sg-wt-idle-slot">
                  <span>多兵種並行倒數</span>
                  <span>可隨時按比例退還</span>
                </div>
              </>
            ) : sortedRecruits.length === 1 ? (
              (() => {
                const card = sortedRecruits[0]!
                const pct = Math.round(card.fraction * 100)
                const cost = jadeRushCost(card.seconds)
                return (
                  <>
                    <div data-ui-id={`recruit_${card.unit}`} className="sg-w-card is-recruit">
                      <div className="sg-w-card-head">
                        <img src={HUD.unit[card.unit]} alt="" className="sg-w-ico" />
                        <span className="sg-w-card-title">
                          {card.label} ×{card.men}
                        </span>
                        <span className="sg-w-card-pct">{pct}%</span>
                      </div>
                      <div className="sg-w-bar-track">
                        <div className="sg-w-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="sg-w-card-foot">
                        <span className="sg-w-foot-time">剩餘 {formatHMS(card.seconds)}</span>
                        <div className="sg-w-foot-btns">
                          {onJadeRushRecruit && card.seconds > 0 ? (
                            <button
                              type="button"
                              data-ui-id={`recruit_jade_${card.id}`}
                              className="sg-jade-rush-chip"
                              title={`玉石速成：按剩餘 ${formatHMS(card.seconds)} 計 ${cost} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                              disabled={jade < cost}
                              onClick={() => onJadeRushRecruit(card.id, card.seconds)}
                            >
                              玉 {cost} 速成
                            </button>
                          ) : null}
                          <button
                            type="button"
                            data-ui-id={`recruit_cancel_${card.id}`}
                            className="sg-cancel-txt-chip"
                            title="取消·按比例退：已得兵力即時入列，未徵部分退還刀幣／糧／鐵"
                            onClick={() => onCancelRecruit?.(card.id)}
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="sg-wt-idle-slot">
                      <span>多兵種並行倒數</span>
                      <span>可隨時按比例退還</span>
                    </div>
                  </>
                )
              })()
            ) : sortedRecruits.length === 2 ? (
              <>
                <div data-ui-id="works_recruit_list" className="sg-wt-compact-list">
                  {sortedRecruits.map(renderRecruitCompactRow)}
                </div>
                <div data-ui-id="works_recruit_status" className="sg-wt-peek-bar">
                  <span className="sg-wt-peek-left">雙線並行徵兵中 · 可按比例退還</span>
                  <span className="sg-wt-peek-cue">2 批並行</span>
                </div>
              </>
            ) : (
              (() => {
                const third = sortedRecruits[2]!
                return (
                  <>
                    <div ref={recruitListRef} data-ui-id="works_recruit_list" className="sg-wt-compact-list is-scrollable">
                      {sortedRecruits.map(renderRecruitCompactRow)}
                    </div>
                    <button
                      type="button"
                      data-ui-id="works_recruit_scroll_peek"
                      className="sg-wt-peek-bar is-scroll"
                      onClick={() => scrollPane(recruitListRef)}
                      title="捲動檢視其餘徵兵批次"
                    >
                      <span className="sg-wt-peek-left">
                        <img src={HUD.unit[third.unit]} alt="" className="sg-w-ico is-sm" />
                        <span>
                          {third.label} ×{third.men} · 餘 {formatPeekTime(third.seconds)}
                        </span>
                      </span>
                      <span className="sg-wt-peek-cue">↕ 共 {sortedRecruits.length} 批可捲動</span>
                    </button>
                  </>
                )
              })()
            )}
          </div>
        </div>
      </div>
    )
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
          {(() => {
            const visible = messages.length > 0 ? messages.slice(-8) : ["（暫無訊息）"]
            return visible.map((line, index) => (
              <div
                key={`${index}_${line.slice(0, 6)}`}
                style={{
                  fontFamily: STYLE.fontTitle,
                  fontSize: Math.max(10, Math.round(11 * scale)),
                  lineHeight: 1.35,
                  color: index === visible.length - 1 && messages.length > 0 ? STYLE.gold : STYLE.text,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  flex: "0 0 auto",
                }}
              >
                {line}
              </div>
            ))
          })()}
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
        {/* 左端部名：兩行金字＋佇列位，右緣一條細線收邊 */}
        <div
          style={{
            flex: "0 0 auto",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: Math.max(1, Math.round(2 * scale)),
            paddingRight: Math.max(5, Math.round(9 * scale)),
            boxShadow: `inset -1px 0 0 ${STYLE.border}`,
          }}
        >
          <span
            style={{
              fontFamily: STYLE.fontTitle,
              fontSize: Math.max(10, Math.round(12 * scale)),
              color: STYLE.gold,
              letterSpacing: Math.max(1, Math.round(3 * scale)),
              whiteSpace: "nowrap",
            }}
          >
            工部營造
          </span>
          <span
            style={{
              fontFamily: STYLE.fontValue,
              fontSize: Math.max(10, Math.round(10 * scale)),
              color: STYLE.textMuted,
              whiteSpace: "nowrap",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {jobs.length + recruits.length > 0 ? `${jobs.length + recruits.length} 項進行` : "隊列空閒"} · {queueCap} 位
          </span>
        </div>

        {/* 快捷鍵：字細鍵短，唔搶隊列視線（依 Owner 規則移除全部一鍵全收） */}
        <div style={{ flex: "0 0 auto", display: "flex", flexDirection: "column", justifyContent: "center", gap: Math.max(2, Math.round(3 * scale)) }}>
          {onUnlockQueue && queueCap < 2 ? (
            <button
              type="button"
              data-ui-id="works_queue_unlock"
              onClick={onUnlockQueue}
              title="以 100 玉永久增開第 2 條營造佇列，可同時升級兩座建築"
              style={{
                background: STYLE.panelRaise,
                color: STYLE.gold,
                border: `1px solid ${SKIN.skinGold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(10, Math.round(10 * scale)),
                lineHeight: 1.1,
                padding: `${Math.max(2, Math.round(3 * scale))}px ${Math.max(5, Math.round(8 * scale))}px`,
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
                background: STYLE.panelRaise,
                color: rushCount > 0 ? STYLE.complete : STYLE.textMuted,
                border: `1px solid ${rushCount > 0 ? SKIN.skinGold : SKIN.woodHighlight}`,
                fontFamily: STYLE.fontTitle,
                fontSize: Math.max(10, Math.round(10 * scale)),
                lineHeight: 1.1,
                padding: `${Math.max(2, Math.round(3 * scale))}px ${Math.max(5, Math.round(8 * scale))}px`,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              急築 ×{rushCount}
            </button>
          ) : null}
        </div>

        {/* 隊列條：一條一項，色條在左、進度在下、時間在右 */}
        <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", alignItems: "stretch", gap: Math.max(4, Math.round(6 * scale)), overflow: "hidden" }}>
          {jobs.length === 0 && recruits.length === 0 ? (
            <span
              style={{
                alignSelf: "center",
                fontFamily: STYLE.fontValue,
                fontSize: Math.max(10, Math.round(11 * scale)),
                color: STYLE.textMuted,
                lineHeight: 1.6,
              }}
            >
              營造與徵兵隊列空閒　·　設施升級／徵兵一經下單即在此倒數
            </span>
          ) : null}
          {jobs.map((job) => {
            const isQueued = job.status === "queued"
            return (
            <div
              key={job.id}
              data-ui-id={isQueued ? `works_queued_${job.kind ?? job.id}` : `works_${job.kind ?? job.id}`}
              title={isQueued ? "前項完工後自動開工" : undefined}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                maxWidth: Math.round(214 * scale),
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: Math.max(2, Math.round(3 * scale)),
                padding: `0 ${Math.max(5, Math.round(8 * scale))}px`,
                boxSizing: "border-box",
                background: STYLE.panel,
                borderLeft: `3px solid ${isQueued ? STYLE.gold : STYLE.building}`,
                boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}`,
                overflow: "hidden",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: Math.max(3, Math.round(4 * scale)), minWidth: 0 }}>
                <img
                  src={HUD.buildingBadge}
                  alt=""
                  style={{ width: Math.max(12, Math.round(15 * scale)), height: Math.max(12, Math.round(15 * scale)), objectFit: "contain", flex: "0 0 auto" }}
                />
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: STYLE.fontTitle,
                    fontSize: Math.max(10, Math.round(11 * scale)),
                    color: isQueued ? STYLE.textMuted : STYLE.text,
                  }}
                >
                  {job.name} {job.from ?? job.level - 1} → {job.level}
                </span>
                <span
                  style={{
                    flex: "0 0 auto",
                    fontFamily: STYLE.fontValue,
                    fontSize: Math.max(9, Math.round(10 * scale)),
                    color: isQueued ? STYLE.gold : STYLE.complete,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {isQueued ? "排隊中" : `${Math.round((job.fraction ?? 0) * 100)}%`}
                </span>
              </span>
              <span
                style={{
                  display: "block",
                  height: Math.max(3, Math.round(4 * scale)),
                  background: STYLE.queued,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                  flex: "0 0 auto",
                }}
              >
                <span
                  style={{
                    display: "block",
                    width: `${isQueued ? 0 : Math.round((job.fraction ?? 0) * 100)}%`,
                    height: "100%",
                    background: isQueued ? STYLE.queued : STYLE.building,
                    borderRight: isQueued ? undefined : `1px solid ${STYLE.complete}`,
                  }}
                />
              </span>
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: Math.max(2, Math.round(4 * scale)),
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.max(10, Math.round(10 * scale)),
                  color: STYLE.textMuted,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>{isQueued ? `工期 ${formatHMS(job.seconds)}` : formatHMS(job.seconds)}</span>
                <span style={{ flex: 1 }} />
                {!isQueued && onJadeRush && job.seconds > 0 ? (
                  <button
                    type="button"
                    data-ui-id={`works_jade_${job.id}`}
                    title={`玉石速成：按剩餘 ${formatHMS(job.seconds)} 計 ${jadeRushCost(job.seconds)} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                    disabled={jade < jadeRushCost(job.seconds)}
                    onClick={() => onJadeRush(job.slotId ?? job.id, job.seconds)}
                    style={jadeBtn(jade >= jadeRushCost(job.seconds), scale)}
                  >
                    玉 {jadeRushCost(job.seconds)}
                  </button>
                ) : null}
              </span>
            </div>
            )
          })}
          {recruits.map((card) => (
            <div
              key={card.id}
              data-ui-id={`recruit_${card.unit}`}
              style={{
                flex: "1 1 0",
                minWidth: 0,
                maxWidth: Math.round(214 * scale),
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                gap: Math.max(2, Math.round(3 * scale)),
                padding: `0 ${Math.max(5, Math.round(8 * scale))}px`,
                boxSizing: "border-box",
                background: STYLE.panel,
                borderLeft: `3px solid ${STYLE.cinnabar}`,
                boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}`,
                overflow: "hidden",
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: Math.max(3, Math.round(4 * scale)), minWidth: 0 }}>
                <img
                  src={HUD.unit[card.unit]}
                  alt=""
                  style={{ width: Math.max(12, Math.round(15 * scale)), height: Math.max(12, Math.round(15 * scale)), objectFit: "contain", flex: "0 0 auto" }}
                />
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: STYLE.fontTitle,
                    fontSize: Math.max(10, Math.round(11 * scale)),
                    color: STYLE.text,
                  }}
                >
                  {card.label} ×{card.men}
                </span>
                <span
                  style={{
                    flex: "0 0 auto",
                    fontFamily: STYLE.fontValue,
                    fontSize: Math.max(9, Math.round(10 * scale)),
                    color: STYLE.cinnabar,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {Math.round(card.fraction * 100)}%
                </span>
              </span>
              <span
                style={{
                  display: "block",
                  height: Math.max(3, Math.round(4 * scale)),
                  background: STYLE.queued,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                  flex: "0 0 auto",
                }}
              >
                <span
                  style={{
                    display: "block",
                    width: `${Math.round(card.fraction * 100)}%`,
                    height: "100%",
                    background: STYLE.cinnabar,
                    borderRight: `1px solid ${STYLE.gold}`,
                  }}
                />
              </span>
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: Math.max(2, Math.round(4 * scale)),
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.max(10, Math.round(10 * scale)),
                  color: STYLE.textMuted,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span>{formatHMS(card.seconds)}</span>
                <span style={{ flex: 1 }} />
                {onJadeRushRecruit && card.seconds > 0 ? (
                  <button
                    type="button"
                    data-ui-id={`recruit_jade_${card.id}`}
                    title={`玉石速成：按剩餘 ${formatHMS(card.seconds)} 計 ${jadeRushCost(card.seconds)} 玉（每 10 分鐘 2 玉，未滿 10 分鐘仍計 2 玉）`}
                    disabled={jade < jadeRushCost(card.seconds)}
                    onClick={() => onJadeRushRecruit(card.id, card.seconds)}
                    style={jadeBtn(jade >= jadeRushCost(card.seconds), scale)}
                  >
                    玉 {jadeRushCost(card.seconds)}
                  </button>
                ) : null}
                <button
                  type="button"
                  data-ui-id={`recruit_cancel_${card.id}`}
                  title="取消·按比例退：已得兵力即時入列，未徵部分退還刀幣／糧／鐵"
                  onClick={() => onCancelRecruit?.(card.id)}
                  style={{
                    background: "transparent",
                    border: 0,
                    color: STYLE.textMuted,
                    fontFamily: STYLE.fontTitle,
                    fontSize: Math.max(10, Math.round(10 * scale)),
                    cursor: "pointer",
                    padding: 0,
                    textDecoration: "underline",
                    whiteSpace: "nowrap",
                  }}
                >
                  取消
                </button>
              </span>
            </div>
          ))}
        </div>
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
                background: slot.status === "queued" ? STYLE.panel : STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${SKIN.woodHighlight}`,
                overflow: "hidden",
                minHeight: 0,
              }}
            >
              <span
                style={{
                  width: 3,
                  alignSelf: "stretch",
                  margin: `${Math.max(2, Math.round(3 * scale))}px 0`,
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
