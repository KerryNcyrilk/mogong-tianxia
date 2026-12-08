## Visual QA（Playwright · 1440×810 · Chromium headless）

- 截圖：**8 張**（artifact `visual-qa-screenshots`）
- 檢查項：**15／15 通過**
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
| 零白屏（城市根節點存活） | ✅ | 1 個 gov 熱區 |
| 零未捕獲 JS 錯誤（pageerror） | ✅ |  |
| 零 console.error | ✅ |  |
