# WP-63B 實機體檢六項修復 — 截圖證據

- 產生時間：2026-12-27T08:20:46.535Z
- 腳本：`node scripts/wp63b-evidence.mjs`（vite preview + Playwright，1440×810，宣紙皮膚）
- 結果：11/11 通過

| 檢查項 | 結果 | 備註 |
| --- | --- | --- |
| ① 醫館未解鎖時熱區與名牌完全隱藏 | ✅ | 徵兵營 Lv.2 無 v3_infirmary_hotspot |
| ② 醫館達標後為「待興建」名牌 | ✅ | 醫館 · 待興建 |
| ③ 醫館建成 Lv.1 後正式顯示 | ✅ | 醫館 Lv.1 |
| ④ 酒館 Lv.0 只開營建卷宗、不開功能面板 | ✅ | upgrade=true tavern=false |
| ⑤ 酒館建成後開啟功能面板 | ✅ | tavern_panel 可見 |
| ⑥ 醫館未建時守禦陣鎖定並顯示「需先興建醫館（Lv.1）解鎖」 | ✅ | 卡片顯示鎖定提示 |
| ⑦ 陣法選定態：已啟用朱砂印 + 暗金亮框 | ✅ | drill_pref_sealed 可見 |
| ⑧ 引導徵兵步：焦點朱砂印在、關閉掣被攔截 | ✅ | panel=true seal=true disabled=true afterClose=true |
| ⑨ 零聲望酒館 Lv.2：第 2 出戰位開放 | ✅ | roster=true 按鈕=true |
| ⑩ 徵兵營只列已解鎖兵種＋下一解鎖預告 | ✅ | 刀=1 盾=0 預告=下一解鎖：徵兵營升至 Lv.2 開放「盾兵」 |
| 零 pageerror | ✅ |  |
