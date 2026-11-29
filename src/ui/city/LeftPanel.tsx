import { place, textFace } from "./box.ts"
import { MOCK_GENERAL, MOCK_LORD, MOCK_RESOURCES, MOCK_TROOPS } from "./mock.ts"
import { FaceButton, Panel } from "./parts.tsx"
import { STYLE, controlNode, uiNode, type UiProfile } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"

/** WP-16：資源小圖標用 `public/art/ui/hud_res_*.png`，未登記就退回單字底托。 */
function ResIcon({ id, name }: { id: string; name: string }) {
  const src = HUD.res[id]
  if (src) {
    return <img src={src} alt={name} draggable={false} style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }} />
  }
  return (
    <span style={{ display: "grid", placeItems: "center", width: "100%", height: "100%", background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, fontSize: 10 }}>
      {name.slice(0, 1)}
    </span>
  )
}

export function LeftPanel({
  profile,
  log,
  onAction,
  resources,
  prestige,
  morale,
  taxLabel,
  general,
  troops,
}: {
  profile: UiProfile
  log: string
  onAction: (message: string) => void
  resources?: Record<string, { value: string; yieldText: string }>
  /** WP-18：聲望底座實值；未接線時退回 MOCK 1280。 */
  prestige?: number
  morale?: number
  taxLabel?: string
  general?: { name: string; level: number; expPct: number; stat: string; status: string; troopLine?: string } | null
  troops?: readonly { id?: string; name: string; count: number | string; cap?: number }[]
}) {
  const generalView = general ?? MOCK_GENERAL
  const troopRows = troops?.length ? troops : MOCK_TROOPS
  const panel = uiNode(profile, "area_left")
  const avatar = uiNode(profile, "avatar")
  const name = uiNode(profile, "monarch_name")
  const prestigeNode = uiNode(profile, "prestige")
  const peerage = uiNode(profile, "peerage")
  const alliance = uiNode(profile, "alliance")
  const city = uiNode(profile, "city_name")
  const cityArrow = uiNode(profile, "city_name_arrow")
  const card = uiNode(profile, "general_card")
  const generalName = uiNode(profile, "general_name")
  const generalStat = uiNode(profile, "general_stat")
  const generalLevel = uiNode(profile, "general_level")
  const generalExp = uiNode(profile, "general_exp")
  const generalStatus = uiNode(profile, "general_status")
  const generalSkill = uiNode(profile, "general_skill")
  const generalEquip = uiNode(profile, "general_equip")

  return (
    <Panel node={panel} profile={profile} bg={HUD.leftPanelBg}>
      <div
        style={{
          ...place(avatar, panel),
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
          background: STYLE.panel,
          backgroundImage: `url(${HUD.avatarFrame})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span
          style={{
            ...textFace(name, "title"),
            display: "grid",
            placeItems: "center",
            width: "100%",
            height: "100%",
            fontSize: Math.min(name.fontSize ?? 22, avatar.h * 0.4),
          }}
        >
          {MOCK_LORD.name.slice(0, 1)}
        </span>
      </div>
      <p style={{ ...place(name, panel), ...textFace(name, "title"), display: "flex", alignItems: "center" }}>{MOCK_LORD.name}</p>
      <p style={{ ...place(prestigeNode, panel), ...textFace(prestigeNode, "value"), display: "flex", alignItems: "center" }}>
        {(prestige ?? Number(MOCK_LORD.prestige)).toLocaleString()}
      </p>
      <p style={{ ...place(peerage, panel), ...textFace(peerage, "title"), display: "flex", alignItems: "center" }}>{MOCK_LORD.peerage}</p>
      <p
        style={{
          ...place(alliance, panel),
          ...textFace(alliance, "title"),
          display: "flex",
          alignItems: "center",
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        {MOCK_LORD.alliance}
      </p>
      <FaceButton
        origin={panel}
        face={uiNode(profile, "treasury")}
        hit={controlNode(profile, "treasury")}
        title="寶庫"
        onClick={() => onAction("MOCK_寶庫")}
      >
        寶庫
      </FaceButton>
      <FaceButton
        origin={panel}
        face={uiNode(profile, "mail")}
        hit={controlNode(profile, "mail")}
        title="信件"
        onClick={() => onAction("MOCK_信件")}
      >
        信
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "salary")} title="領俸祿" onClick={() => onAction("MOCK_領俸祿")}>
        領俸祿
      </FaceButton>
      <FaceButton origin={panel} face={uiNode(profile, "ranking")} title="排行" onClick={() => onAction("MOCK_排行")}>
        排行
      </FaceButton>
      <div
        title={log}
        aria-label={`${MOCK_LORD.city} ${log}`}
        style={{
          ...place(city, panel),
          ...textFace(city, "title"),
          display: "flex",
          alignItems: "center",
          paddingLeft: 12,
          background: STYLE.panel,
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        <span>{MOCK_LORD.city}</span>
        <span style={{ ...place(cityArrow, city), display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg viewBox="0 0 12 20" width="100%" height="100%" aria-hidden>
            <polygon points="2,8 10,8 6,14" fill={STYLE.gold} />
          </svg>
        </span>
      </div>
      {MOCK_RESOURCES.map((resource, index) => {
        const row = uiNode(profile, resource.id)
        const icon = uiNode(profile, `${resource.id}_icon`)
        const value = uiNode(profile, `${resource.id}_value`)
        const yieldNode = uiNode(profile, `${resource.id}_yield`)
        return (
          <div key={resource.id}>
            <div
              data-ui-id={resource.id}
              title={`${resource.name}${taxLabel && resource.id === "res_coin" ? ` 稅${taxLabel}` : ""}`}
              style={{ ...place(row, panel), background: index % 2 === 0 ? STYLE.panel : STYLE.panelRaise }}
            />
            <div style={place(icon, panel)}>
              <ResIcon id={resource.id} name={resource.name} />
            </div>
            <p style={{ ...place(value, panel), ...textFace(value, "value"), display: "flex", alignItems: "center" }}>
              {resources?.[resource.id]?.value ?? resource.value}
            </p>
            <p
              style={{
                ...place(yieldNode, panel),
                ...textFace(yieldNode, "title", STYLE.textMuted),
                display: "flex",
                alignItems: "center",
                overflow: "hidden",
                whiteSpace: "nowrap",
              }}
            >
              {resources?.[resource.id]?.yieldText ?? resource.yieldText}
            </p>
            <FaceButton
              origin={panel}
              face={uiNode(profile, `${resource.id}_plus`)}
              hit={controlNode(profile, `${resource.id}_plus`)}
              title={resource.id === "res_coin" ? `${resource.name} 加／切稅率` : `${resource.name} 加`}
              onClick={() => onAction(`MOCK_加${resource.name}`)}
            >
              +
            </FaceButton>
          </div>
        )
      })}
      <div
        style={{
          ...place(card, panel),
          background: STYLE.panel,
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
        }}
      >
        <p style={{ ...place(generalName, card), ...textFace(generalName, "title") }}>{generalView.name}</p>
        <p style={{ ...place(generalLevel, card), ...textFace(generalLevel, "title") }}>Lv.{generalView.level}</p>
        <p style={{ ...place(generalStat, card), ...textFace(generalStat, "value"), display: "flex", alignItems: "center" }}>
          {generalView.stat}
        </p>
        <div style={{ ...place(generalExp, card), background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.gold}` }}>
          <div style={{ width: `${generalView.expPct}%`, height: "100%", background: STYLE.building }} />
        </div>
        <p style={{ ...place(generalStatus, card), ...textFace(generalStatus, "title"), display: "flex", alignItems: "center" }}>
          狀態：{generalView.status}
          {"troopLine" in generalView && generalView.troopLine ? (
            <span style={{ display: "block", color: STYLE.textMuted, fontSize: 10 }}>{generalView.troopLine}</span>
          ) : null}
          {morale !== undefined ? `　民心 ${morale}` : ""}
        </p>
        <FaceButton
          origin={card}
          face={generalSkill}
          hit={controlNode(profile, "general_skill")}
          title="技能"
          onClick={() => onAction("MOCK_技能")}
        >
          技能
        </FaceButton>
        <FaceButton
          origin={card}
          face={generalEquip}
          hit={controlNode(profile, "general_equip")}
          title="裝備"
          onClick={() => onAction("MOCK_裝備")}
        >
          裝備
        </FaceButton>
      </div>
      {troopRows.map((troop, index) => {
        const row = uiNode(profile, `troop_${index}`)
        const icon = uiNode(profile, `troop_${index}_icon`)
        const count = uiNode(profile, `troop_${index}_count`)
        return (
          <div
            key={troop.name}
            data-ui-id={row.id}
            data-troop-id={troop.id}
            role="button"
            tabIndex={0}
            title={`${troop.name} 徵兵`}
            onClick={() => onAction(`MOCK_徵兵:${troop.id ?? ""}`)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") onAction(`MOCK_徵兵:${troop.id ?? ""}`)
            }}
            style={{
              ...place(row, panel),
              background: STYLE.panel,
              boxShadow: `inset 0 -1px 0 ${STYLE.border}`,
              cursor: "pointer",
            }}
          >
            <span
              data-ui-id={icon.id}
              style={{
                ...place(icon, row),
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
              }}
            >
              {HUD.unit[troop.id ?? ""] ? (
                <img
                  src={HUD.unit[troop.id ?? ""]}
                  alt={troop.name}
                  draggable={false}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              ) : (
                <span style={{ ...textFace(icon, "title"), display: "grid", placeItems: "center" }}>{troop.name.slice(0, 1)}</span>
              )}
            </span>
            <span style={{ ...textFace(row, "title"), display: "flex", alignItems: "center", height: "100%", paddingLeft: 44 }}>
              {troop.name}
            </span>
            <span
              style={{
                ...place(count, row),
                ...textFace(count, "value"),
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                paddingRight: 8,
              }}
            >
              {troop.count}
            </span>
          </div>
        )
      })}
    </Panel>
  )
}
