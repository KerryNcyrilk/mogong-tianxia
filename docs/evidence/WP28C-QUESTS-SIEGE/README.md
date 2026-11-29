# WP-28C · 墨門卷宗 18 步＋北門烽火

## 交付
- `src/config/questsAndSiege.ts`：Q01–Q18 主線（目標五類：官府／設施等級／指定通關／累計通關／兵力／武將／科技／強化），獎勵含綠裝 E09（Q06）、紅裝 E19（Q18）、碎片與聲望。
- 北門烽火：通關 2 場開啟，5 波 W1–W5（強度 260/520/900/1500/2400），`siegeCountdown` 90 分鐘線上計時；緩兵費 `官府Lv×400`；守敗扣在倉資源各 8%、單項上限 2,000（不拆建築不刪裝備）。
- 存檔：`roster.claimedQuests`（已領步驟）、`roster.siege`（`clearedWaves`／`lastAt`）；舊檔缺欄自動補。
- UI：`src/ui/city/SectPanel.tsx` 主城左上可收合「墨門卷宗」（`localStorage mogong.sect.v1` 記住收起）；「前往」直開對應面板／建築升級；面板下半為北門烽火（倒數、戰力、親自守城／自動迎擊／緩兵）。
- 測試：`tests/wp28c-quests-siege.test.ts` 10 條。

## 閘結果
tsc／vitest 52 檔 490 條／city-check／ui-check／v3-check／build 1.10s／no-syslog 全 PASS。

## 備註
- 「親自守城」暫接到北門塔出征選關（打退當面秦軍），未做專用城防戰場景，留待 Stage D。
- 自動迎擊戰力＝兵力×1.6＋城牆Lv×60，再乘（1＋城牆減傷）。
- 卷宗面板固定左上 (12,96)，可收合為一條 148px 窄條，不擋 HUD 熱區。
