import type { SkillRef, UnitType } from "../../combat/types.ts"

/**
 * 戰鬥底部技能欄（方案 A · 玄檀雕銅戰鼓臺）專屬古風 inline SVG 圖示。
 * 全向量繪製，不觸碰任何 `public/art/**` 紅線檔，高 DPI 銳利且零破圖。
 */

export function BattleSkillIcon({
  skill,
  locked,
  aiming,
  muted,
}: {
  skill: SkillRef
  locked?: boolean
  aiming?: boolean
  muted?: boolean
}) {
  if (locked) {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="5" y="11" width="14" height="9" rx="2" stroke="#968978" strokeWidth="2" />
        <path d="M8 11V8C8 5.8 9.8 4 12 4C14.2 4 16 5.8 16 8V11" stroke="#968978" strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }

  const stroke = aiming ? "#ffe199" : muted ? "#c9ae85" : "#f0c874"
  const fillSoft = aiming ? "rgba(255, 214, 128, 0.24)" : muted ? "rgba(180, 148, 102, 0.12)" : "rgba(240, 192, 94, 0.16)"
  const effect = skill.effect ?? ""
  const isDarkGold = skill.id.startsWith("dg_")

  // 堅盾／防禦類（鐵壁固守、堅壁清野、負荊鐵壁）
  if (effect === "tiebi") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3L19 6V12C19 16.5 15.8 19.8 12 21C8.2 19.8 5 16.5 5 12V6L12 3Z" stroke={stroke} strokeWidth="2" fill={fillSoft} />
        <path d="M12 7.5V16.5M8.5 11.5H15.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    )
  }

  // 兼愛治癒護佑類（墨翟・兼愛非攻）
  if (effect === "jianai") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" stroke={stroke} strokeWidth="1.8" fill={fillSoft} />
        <path d="M12 7.5V16.5M7.5 12H16.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    )
  }

  // 衝鋒／突陣類（陷陣衝鋒、魏武卒陣、無鹽鐵壁）
  if (effect === "xianzhen") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4 17.5L12 4.5L20 17.5H4Z" stroke={stroke} strokeWidth="1.9" fill={fillSoft} strokeLinejoin="round" />
        <path d="M12 10V17.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    )
  }

  // 火計／火牛焚營類（火攻焚營、火牛破陣）
  if (effect === "huogong") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12.5 3C14.8 6.4 18 8.8 18 13.2C18 16.6 15.3 19.5 12 20.5C8.7 19.5 6 16.6 6 13.2C6 10.2 7.8 8 9.2 6.6C9.5 8.6 10.7 9.6 11.2 10C11.2 7.5 11.8 5.2 12.5 3Z"
          stroke={stroke}
          strokeWidth="1.8"
          fill={fillSoft}
          strokeLinejoin="round"
        />
      </svg>
    )
  }

  // 疑兵／謀略惑敵類（疑兵惑敵、圍魏救趙）
  if (effect === "yibing") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3 12C5.5 7.8 8.5 6 12 6C15.5 6 18.5 7.8 21 12C18.5 16.2 15.5 18 12 18C8.5 18 5.5 16.2 3 12Z" stroke={stroke} strokeWidth="1.8" fill={fillSoft} />
        <circle cx="12" cy="12" r="2.6" fill={stroke} />
      </svg>
    )
  }

  // 連環／合縱連橫類（連環妙計、五國連橫）
  if (effect === "lianhuan") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="4" y="8.5" width="9" height="7" rx="3.5" stroke={stroke} strokeWidth="1.8" fill={fillSoft} />
        <rect x="11" y="8.5" width="9" height="7" rx="3.5" stroke={stroke} strokeWidth="1.8" />
      </svg>
    )
  }

  // 必暴殺伐類（殺神降臨、越女劍訣）
  if (effect === "shashen") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 19L18.5 5.5M14 4.5H19.5V10" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M12 12L17.5 17.5M6.5 6.5L10 10" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    )
  }

  // 暗金專屬星印後備
  if (isDarkGold && effect !== "fenxun") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3L14.6 9.4L21 12L14.6 14.6L12 21L9.4 14.6L3 12L9.4 9.4L12 3Z" stroke={stroke} strokeWidth="1.8" fill={fillSoft} strokeLinejoin="round" />
      </svg>
    )
  }

  // 刀斬／猛擊類（奮迅強擊、傾國重壓、孤注突襲、玄銅破陣及預設）
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 20L19 5M14 4H20V10M7 13L11 17" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function RageFlameIcon({ ready }: { ready: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2C14.2 6 17 8.4 17 12.6C17 15.8 14.8 18.2 12 19.6C9.2 18.2 7 15.8 7 12.6C7 9.8 8.6 7.8 9.8 6.4C10 8.2 11 9.2 11.4 9.6C11.4 7.2 11.7 4.6 12 2Z"
        fill={ready ? "#f7c862" : "#7e6847"}
        stroke={ready ? "#fff3cf" : "#b89968"}
        strokeWidth="1.2"
      />
    </svg>
  )
}

export function AttackBladeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 19L18 6M13 5H19V11M8 16L5 13" stroke="#ffdf9b" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function WaitShieldIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 4L18 7V12.5C18 16.2 15.4 19 12 20.2C8.6 19 6 16.2 6 12.5V7L12 4Z" stroke="#cbe0b4" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  )
}

export function TroopFallbackEmblem({ type }: { type: UnitType }) {
  switch (type) {
    case "bow":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M6 18C12 16 16 12 18 6M6 6L18 18M15 6H18V9" stroke="#e5c174" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case "shield":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3L19 6V12.5C19 16.8 15.8 19.9 12 21C8.2 19.9 5 16.8 5 12.5V6L12 3Z" stroke="#e5c174" strokeWidth="1.8" fill="rgba(229,193,116,0.16)" />
        </svg>
      )
    case "cavalry":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 18L12 5L20 18H4Z" stroke="#e5c174" strokeWidth="1.8" fill="rgba(229,193,116,0.16)" />
        </svg>
      )
    case "scholar":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="6" y="4" width="12" height="16" rx="2" stroke="#e5c174" strokeWidth="1.8" fill="rgba(229,193,116,0.14)" />
          <path d="M9 9H15M9 13H15" stroke="#e5c174" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case "halberd":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3V21M12 6C15.5 6 18 8 18 11C15.5 11 13.5 10 12 9M12 7L8 4" stroke="#e5c174" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case "beast":
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 17L9 7L12 11L15 7L19 17L12 20L5 17Z" stroke="#e5c174" strokeWidth="1.8" fill="rgba(229,193,116,0.16)" strokeLinejoin="round" />
        </svg>
      )
    default:
      return (
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 19L19 5M14 4H20V10M8 13L11 16" stroke="#e5c174" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      )
  }
}
