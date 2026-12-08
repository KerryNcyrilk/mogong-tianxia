# WP-56B 驗收證據

- `upgrade_modal_centered.png`：1440×810，官府升級彈窗 780px 寬，中心對齊主城底圖可視區中心（875,315），未壓左欄與底欄。
- `upgrade_modal_mobile_390.png`：390×844，彈窗 366px 寬，仍居中於可視區，內容超高時內層滾動。

實測（visual-qa ⑩）：官府 780px · 中心 875,315；農田 780px · 中心 875,315（可視區中心同值）。
閘門：tsc、vitest 1,268 passed／4 skipped、oxlint 0 error／71 warning、build、city-check／v3-check／ui-check、visual-qa 15／15。
