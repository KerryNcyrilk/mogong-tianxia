## Visual QA（Playwright · 1440×810 · Chromium headless）

- 截圖：**14 張**（artifact `visual-qa-screenshots`）
- 檢查項：**28／28 通過**
- pageerror：**0**；console.error：**0**

| 檢查 | 結果 | 備註 |
| --- | --- | --- |
| ① 天時節氣牌 | ✅ |  |
| ① 主城全景（左欄／兵力帶／底欄） | ✅ | 01_city_main.png |
| ② 徵兵營彈窗 | ✅ | 02_recruit_panel.png |
| ⑩ 官府升級彈窗收窄並置中 | ✅ | 08_upgrade_modal.png |
| ⑩ 升級彈窗寬度與居中對位 | ✅ | 官府 780px · 中心 875,315；農田 780px · 中心 875,315 |
| ③ 墨城寶庫（珍寶兌換） | ✅ | 03_treasury_panel.png |
| ④ 武將裝備面板 | ✅ | 04_general_equip_panel.png |
| ⑤ 出征選關情報 | ✅ | 05_stage_select.png |
| ⑥ 大勝同頁宣紙戰績冊＋朱砂蓋印 | ✅ | 06_settlement_seal.png |
| ⑦ 第 1 關戰場棋盤 | ✅ | 07_battle_board.png |
| ⑧ 技能無目標不誤移動、再按可取消 | ✅ |  |
| ⑨ 刷新後營造佇列與倒數保留 | ✅ | farm · building · 剩 600s |
| ⑪ 寶塔面板（1440×810） | ✅ | 09_pagoda_panel.png |
| ⑪ 墨家書院面板（1440×810） | ✅ | 10_academy_panel.png |
| ⑪ 寶塔／墨家書院版面零橫向溢出 | ✅ | 1440×810：寶塔 800px · 內容 780/780；書院 800px · 內容 780/780｜1512×982：寶塔 800px · 內容 780/780；書院 800px · 內容 780/780 |
| ⑫ 開新局初始資源與 Lv.1 倉容上限 | ✅ | 刀幣 10000／四項各 5000；左欄上限 12,000 |
| ⑬ 起神壇面板（Lv.5） | ✅ | 11_altar_panel.png |
| ⑬ 起神壇熱區對位與羊皮紙面板 | ✅ | 熱區 72×41 · 面板 780px · 香火 1000／1000 |
| ⑭ 測試全開＋官府 Lv.3 見起神壇 | ✅ | 12_altar_testunlock_gov3.png |
| ⑭-A 測試全開見起神壇（官府 Lv.3） | ✅ | 名牌「起神壇（可興建）」可點開興建確認 |
| ⑭ 池塘寬幅 hover 完整高亮 | ✅ | 13_pond_hover_wide.png |
| ⑭-B 寬幅 hover 零裁切 | ✅ | 提亮圖 4096×2000 @ (-800, -280) · 池塘框 157px |
| ⑭ 校準器手繪零殘點 | ✅ | 14_calibrator_draw_clean.png |
| ⑭-C 校準器手繪零殘點 | ✅ | 開手繪前 6 點 → 之後 0 點 |
| ⑭-D 控制台玉石快捷鍵 | ✅ | 玉石 0 → 100 |
| 零白屏（城市根節點存活） | ✅ | 1 個 gov 熱區 |
| 零未捕獲 JS 錯誤（pageerror） | ✅ |  |
| 零 console.error | ✅ |  |
