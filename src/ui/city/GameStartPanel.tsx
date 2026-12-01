import { useState } from "react"
import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { Portrait } from "./Portrait.tsx"
import {
  DEFAULT_MONARCH,
  MONARCH_AVATARS,
  MONARCH_NAME_MAX,
  clampMonarchName,
  rollMonarchName,
  type Monarch,
} from "../../config/monarch.ts"

/**
 * WP-39C：首次開局「開局立號」——自訂君主名號（1–8 字）＋ 4–6 款寫實古風頭像。
 * 只在真·新檔（roster 與 internal 皆無存檔）時彈出；`?dev=1` 可一鍵略過。
 */
export function GameStartPanel({
  onConfirm,
  dev = false,
}: {
  onConfirm: (monarch: Monarch) => void
  dev?: boolean
}) {
  const [name, setName] = useState(DEFAULT_MONARCH.name)
  const [avatarId, setAvatarId] = useState(MONARCH_AVATARS[0]!.avatarId)
  const ready = clampMonarchName(name).length >= 1
  const picked = MONARCH_AVATARS.find((item) => item.avatarId === avatarId) ?? MONARCH_AVATARS[0]!

  return (
    <div
      data-ui-id="game_start_panel"
      style={{
        width: 560,
        maxWidth: "100%",
        background: STYLE.panel,
        boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
      }}
    >
      <div
        data-ui-id="game_start_header"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: 46,
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
          padding: "2px 12px",
        }}
      >
        <span
          data-ui-id="game_start_plaque"
          style={{
            background: "rgb(18,13,9)",
            color: STYLE.gold,
            border: "1px solid rgb(122,98,52)",
            boxShadow: "inset 0 0 0 1px #3A2A1C",
            padding: "3px 14px",
            fontSize: 16,
            letterSpacing: "0.22em",
          }}
        >
          開局立號
        </span>
        <span style={{ color: "#3A2A1C", fontSize: 12, letterSpacing: "0.06em" }}>
          名號既定，城中軍民皆以此稱君
        </span>
      </div>

      <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, color: STYLE.textMuted, flex: "0 0 56px" }}>名號</span>
          <input
            data-ui-id="game_start_name_input"
            value={name}
            maxLength={MONARCH_NAME_MAX}
            onChange={(event) => setName(clampMonarchName(event.target.value))}
            placeholder="1–8 字"
            style={{
              flex: 1,
              height: 30,
              boxSizing: "border-box",
              background: STYLE.panelRaise,
              color: STYLE.gold,
              border: 0,
              outline: "none",
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 15,
              letterSpacing: "0.12em",
              padding: "0 10px",
            }}
          />
          <button
            type="button"
            data-ui-id="game_start_name_random"
            onClick={() => setName(rollMonarchName())}
            style={{
              flex: "0 0 auto",
              minWidth: 74,
              height: 30,
              background: STYLE.panelRaise,
              color: STYLE.text,
              border: 0,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            隨機古名
          </button>
          <span data-ui-id="game_start_name_count" style={{ flex: "0 0 auto", fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
            {Array.from(clampMonarchName(name)).length}/{MONARCH_NAME_MAX}
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: STYLE.textMuted }}>君主形貌</span>
          <div
            data-ui-id="game_start_avatars"
            style={{ display: "grid", gridTemplateColumns: `repeat(${MONARCH_AVATARS.length}, minmax(0, 1fr))`, gap: 6 }}
          >
            {MONARCH_AVATARS.map((row) => {
              const active = row.avatarId === avatarId
              return (
                <button
                  key={row.avatarId}
                  type="button"
                  data-ui-id={`game_start_avatar_${row.avatarId}`}
                  data-picked={active ? "1" : "0"}
                  onClick={() => setAvatarId(row.avatarId)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 4,
                    padding: 5,
                    background: active ? STYLE.panel : STYLE.panelRaise,
                    border: 0,
                    boxShadow: active
                      ? `inset 0 0 0 1px ${STYLE.gold}, inset 0 0 0 2px ${STYLE.complete}`
                      : `inset 0 0 0 1px ${STYLE.border}`,
                    cursor: "pointer",
                  }}
                >
                  <Portrait id={row.avatarId} system={row.system} size={58} />
                  <span style={{ fontSize: 10, color: active ? STYLE.gold : STYLE.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>
                    {row.name}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            data-ui-id="game_start_confirm"
            disabled={!ready}
            onClick={() => onConfirm({ name: clampMonarchName(name), avatarId: picked.avatarId, system: picked.system })}
            style={{
              minWidth: 132,
              height: 34,
              background: ready ? STYLE.gold : STYLE.queued,
              color: ready ? STYLE.border : STYLE.textMuted,
              border: 0,
              backgroundImage: `url(${ready ? HUD.btnPrimary : HUD.btnDisabled})`,
              backgroundSize: "100% 100%",
              fontFamily: STYLE.fontTitle,
              fontSize: 14,
              letterSpacing: "0.14em",
              cursor: ready ? "pointer" : "not-allowed",
            }}
          >
            立號開局
          </button>
          {dev ? (
            <button
              type="button"
              data-ui-id="game_start_skip"
              onClick={() => onConfirm({ ...DEFAULT_MONARCH })}
              style={{
                minWidth: 96,
                height: 34,
                background: STYLE.panelRaise,
                color: STYLE.text,
                border: 0,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              略過（測試）
            </button>
          ) : null}
          <span style={{ marginLeft: "auto", fontSize: 10, color: STYLE.textMuted }}>
            立號後可在左上方君主區看到自訂名號
          </span>
        </div>
      </div>
    </div>
  )
}
