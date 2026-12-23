/**
 * 三國寫實青銅木柄營造錘（內聯向量圖，色彩與閃光特效全收斂於 src/index.css，
 * 以符合專案靜態檢核：組件內無裸色碼與內聯透明色）。
 */
export function BronzeHammerIcon({ className = "mg-hammer-svg" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="mg-hb-bronze" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" className="mg-hb-bronze-hi" />
          <stop offset="48%" className="mg-hb-bronze-mid" />
          <stop offset="100%" className="mg-hb-bronze-lo" />
        </linearGradient>
        <linearGradient id="mg-hb-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="mg-hb-gold-hi" />
          <stop offset="100%" className="mg-hb-gold-lo" />
        </linearGradient>
        <linearGradient id="mg-hb-wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" className="mg-hb-wood-lo" />
          <stop offset="45%" className="mg-hb-wood-hi" />
          <stop offset="100%" className="mg-hb-wood-lo" />
        </linearGradient>
      </defs>

      {/* 胡桃木長柄＋末端銅箍 */}
      <g className="mg-hammer-body">
        <path
          d="M27 25 L34 25 L37 57 C37 59 35 60 32 60 L29 60 C26 60 24 59 24 57 Z"
          fill="url(#mg-hb-wood)"
          className="mg-hb-outline"
        />
        <line x1="29" y1="29" x2="28" y2="54" className="mg-hb-grain" />
        <line x1="32.5" y1="29" x2="33.5" y2="54" className="mg-hb-grain" />
        <rect x="24.5" y="53" width="12" height="4.5" rx="1.2" fill="url(#mg-hb-gold)" className="mg-hb-outline" />

        {/* 古銅重錘頭＋雲雷浮雕＋鎏金包箍 */}
        <path
          d="M11 14 C11 11 13 9 16 9 L45 9 C48 9 50 11 50 14 L50 26 C50 29 48 31 45 31 L16 31 C13 31 11 29 11 26 Z"
          fill="url(#mg-hb-bronze)"
          className="mg-hb-outline"
        />
        <rect x="9" y="12" width="6" height="16" rx="1.5" fill="url(#mg-hb-gold)" className="mg-hb-outline" />
        <rect x="46" y="12" width="6" height="16" rx="1.5" fill="url(#mg-hb-gold)" className="mg-hb-outline" />
        <rect x="25.5" y="8" width="10" height="24" rx="1.5" fill="url(#mg-hb-gold)" className="mg-hb-outline" />
        <path d="M18 16 L23 16 L23 20 L19.5 20 L19.5 24 L23 24" fill="none" className="mg-hb-relief" />
        <path d="M43 16 L38 16 L38 20 L41.5 20 L41.5 24 L38 24" fill="none" className="mg-hb-relief" />
        <circle cx="30.5" cy="14" r="1.5" className="mg-hb-rivet" />
        <circle cx="30.5" cy="26" r="1.5" className="mg-hb-rivet" />
        <line x1="15.5" y1="11.5" x2="45.5" y2="11.5" className="mg-hb-sheen" />
      </g>

      {/* 落錘金色鍛造火星（僅 CSS keyframes 驅動） */}
      <g className="mg-hammer-sparks">
        <path d="M51 30 L56 34" className="mg-hb-spark" />
        <path d="M49 33 L53 39" className="mg-hb-spark" />
        <path d="M53 26 L59 27" className="mg-hb-spark" />
        <circle cx="51" cy="31" r="2.2" className="mg-hb-spark-core" />
      </g>
    </svg>
  )
}
