# 賽馬娘攻略網：身距查詢＋賽事攻略

**賽道查詢**：選場地 → 再選一種跑法 → 列出每個技能值幾身（平均、最差、最好）。所有場地都預先算好，選到哪條才讀哪條。

**賽事攻略**：冠軍聯賽（CM）第40屆起、LoH 第13屆起。選場次和腳質，看賽道關鍵、推薦技能、繼承。網址可直接開某一場（`#cm41`、`#loh13`）或某條賽道（`#10807-sasi`）。

- `dist/`：網站版。整個資料夾一起上傳，或雙擊 `dist/index.html` 直接開。
  - `data/skills.js` 技能清單、`data/details.js` 條件與效果（點開技能才讀）、`data/{賽道ID}.js` 該賽道五種跑法的身距（用 `src/pack.ts` 壓過，打包時會解開逐一比對）
- `dist-single/賽馬娘攻略.html`：單檔版，一個檔案帶著走，138 條賽道的結果都壓在裡面，不用網路也不用計算。

## 怎麼算
1. 同一匹馬不帶技能跑一趟，再只帶一個技能跑一趟（`src/core.ts`）。
2. 身距 ＝ 省下的秒數 × 該賽道終盤衝刺速度 ÷ 2.5。
3. 發動位置隨機的技能取 20 個等機率位置平均。
4. 時間切成每 1/45 秒一格（遊戲是 1/15）。切粗的話，換階段卡在格子前後會讓整批技能一起偏 0.1 身。
5. 智力超過 1200 時，固有、進化、金技的提速會變大（`src/wis.ts`）。結果用智力 1300 計；每招再用 1600 跑一次存下差距，所以畫面切換智力不用重算。

固定前提：速1800／耐1300／力1300／根1200／智1300（改 `src/core.ts` 的 `STATS`）、資質全 A、絕好調、良場地、耐力無限、隨機值固定在中位數。非逃馬前方有一匹同五圍的領跑馬（位置保持）。
`*`＝需對手或名次條件、`†`＝需季節／閘位／機率等前提，都假設成立。

超過 2100m 的賽道含持久力對決（スタミナ勝負）：耐力算上幹勁和綠技超過 1200，終盤跑到最高速後再提速（`engine/RaceSolver.ts` 的 `updateSyoubu`，距離倍率用 2024/10/29 改版後的值）。

腳程十足（脚色十分）也算：力量超過 1200，進終盤時自動加速約 3 秒 × 距離係數（`engine/RaceSolver.ts` 的 `releasePower`，公式出自 Race Mechanics 公式整理，和 umasim 相同；前半累積的量當成一般狀況）。下坡加速用長期平均的機率計。

身距表是單獨帶一招的效果；疊加後的只在攻略的「技能點的順序」算。
沒算：回復技、耐力技能、先頭爭奪、領先確保、發動率、依數量變動的效果值。

「技能配置推薦」頁的組合由玩家決定，沒辦法預先算，按下確認才在瀏覽器裡試算（`src/solver.ts` 決定比較哪幾套，`src/odds.ts` 在 Worker 裡跑分）。它挑的是**期望身距**最高的買法：每次照機率決定技能有沒有發動（智力發動率、常跑名次、閘位、人氣、要先發動幾個技能），整套一起跑 100 次取平均。五圍和適性由玩家填，體力照實扣（`src/odds.ts` 的 `Tank`，和 `tools/stamina.mjs` 一樣不算下坡省體力），所以回復技也有馬身；終盤加速度湊到攻略的建議量（`accel`）後只點速度，速度都點完還有剩才再點加速。

## 指令
- `npm install` 後 `npm run build`：重新打包（只改畫面時用這個就好）
- `npm test`：公式的小檢查（下坡、腳程十足、名次條件、場地、智力加成、攻略的耐力數字有沒有對上），幾秒鐘。改了引擎或公式後跑
- `npm run typecheck`：型別檢查
- `npm run precompute`：重算全部賽道，存到 `data/results/`。改了技能資料、五圍或引擎後要先跑這個再打包。只重算部分：`ONLY=10807,10606`（賽道）或 `CAT=inherit`（類別）
- `node tools/check.mjs <賽道ID> [參考值.json]`：列出各跑法結果，可與參考站數字比對
- `node tools/sweep.mjs <第幾份> <共幾份>`：全 138 條賽道健檢（開 6 份平行跑約 1.5 分鐘）
- `node tools/deck.mjs loh13 senkou`：列出每張支援卡在這場給哪些有用的技能（事件二選一只算一邊）
- `node tools/order.mjs [場次..]`：算每個推薦角色的技能要照什麼順序點，存到 `data/order.json`（三場約 2 分鐘）。只有角色固有免費先放；自帶技能、繼承固有、卡片和因子一起競爭 PT，金技算進化後的效果（劇本金技最多兩個），逐招選「現在加上去，每 PT 多最多身」的，最後試著替換。能力值和場地照那一場的攻略。同時替每個角色調整卡組（只換同類型的卡，最多兩張）。改了卡組、角色、繼承或身距後要重跑，打包會提醒
- `python -X utf8 tools/roster.py`、`python -X utf8 tools/thumbs.py <資源索引.db> <遊戲的 dat 資料夾>`：更新「技能配置推薦」頁的角色清單（`data/roster.json`）和小圖（`data/thumbs/`），有新角色、新卡時跑
- `python -X utf8 tools/icons.py <資源索引.db> <遊戲 dat 資料夾>`：從台服遊戲檔取出角色頭像、支援卡縮圖，存到 `data/icons/`。新增角色或換卡後先打包、跑這個、再打包；少圖時打包會提醒
- `node tools/pt.mjs`：模擬整場育成（無人島、溫泉鄉、Dreams、特雷森軒、駿大祭），算每隻推薦角色用自己的卡組（滿凸）期望拿到多少總 PT，存到 `data/pt.json`（約 2 分鐘，`ONLY=無人島` 只算一個劇本）。前提是每次評價會都大好評、每回合選 PT 最多的行動。公式與數值參照 [mee1080/umasim](https://github.com/mee1080/umasim) 和 [BWIKI 無人島劇本](https://wiki.biligame.com/umamusume/%E6%97%A0%E4%BA%BA%E5%B2%9B%E5%89%A7%E6%9C%AC%E7%AE%80%E4%BB%8B)，程式自行重寫。
- `node tools/stamina.mjs <場次>`：試算每隻馬要多少耐力、一個白回和金回抵多少，能力值和場地讀攻略的。加 `WRITE=1` 直接寫進攻略檔（耐力目標、耐力表、換過卡或點的耗體力技不一樣的馬的 `need`），加 `BRIEF=1` 只算這些。會扣自己體力的技能照 `data/order.json` 有點的算，所以要在 `order.mjs` 之後跑。超過劇本上限（`src/deck.ts` 的 `SCENARIO`）時自動寫成「上限＋還要幾個金回」
- `node tools/accel.mjs <場次>`：加速合計快幾馬身，加 `WRITE=1` 寫進攻略的 `accels`
- `data/fresh.json` 記著身距、耐力、加速表是用哪一版程式和資料算的（`tools/fresh.mjs`），過期時打包會提醒要跑什麼
- `node tools/green.mjs cm40 senkou`：列出這場會發動的綠技最多的支援卡
- `python tools/gametora.py fetch`，再跑 `cards`、`evo`、`chars`：更新支援卡（含滿凸數值）、進化條件、角色自帶技能、固有是哪匹馬的
- `python -X utf8 tools/build-data.py <uma-skill-tools> <uma-tools>`：遊戲更新後重產 `data/skills.json`、`courses.json`，要先 `fetch`。台服公告已改、GameTora 還沒跟上的寫在檔案裡的 `TW_*`，跟上後可刪。繼承固有取自 GameTora 技能的 `gene_version`；賽道以台服版（`history/pre_santa_anita`）為準，台服沒有的標 `jpOnly`
- `python -X utf8 tools/names.py <遊戲的 master.mdb>`：從台服遊戲檔取官方名稱，補 GameTora 還沒有譯名的技能、角色、衣裝，存成 `data/names.json`（只讀取）。遊戲更新後先跑這個，再跑上面的 `cards`、`chars` 和下面的 `soon.py`
- `python -X utf8 tools/soon.py`：補上台服還沒譯名、攻略要先用的技能（用描述當暫用名稱），重產 `skills.json` 後要再跑，接著用 `IDS=` 補算身距（見 `tools/precompute.mjs`）

## 來源與授權
- `engine/` 修改自 [alpha123/uma-skill-tools](https://github.com/alpha123/uma-skill-tools)（版本見 `engine/UPSTREAM_COMMIT`），修改處標 `[攻略網]`。**GPL-3.0**：公開上線時整個工具的原始碼也要以 GPL-3.0 提供。
- 繁中名稱、台服實裝狀態與台服差異數值取自 [GameTora](https://gametora.com/zh-tw/umamusume/skills)。遊戲內容版權屬 Cygames，`data/icons/` 的圖片也是（台服還沒上線的卡片和衣裝，圖片取自 GameTora），不在本專案的授權範圍。
- 技能順序的想法參考 [Umalator](https://github.com/alpha123/uma-tools)（GPL-3.0：疊在已選技能上算、扣掉已學的白技、套提示折扣）和 umax-tools（組好後再試替換），程式是自己寫的。
- 沒有使用 dobometools 的程式或資料，只拿它的數字做驗證。
- 賽事攻略的環境、角色、能力值、支援卡整理自 kamigame 的日服同場攻略，每場頁尾附連結。

## 新增或更新賽事
- 場次清單在 `src/events/index.ts`，格式在 `src/events/types.ts`，攻略內容在 `src/events/{場次}.ts`。沒有攻略檔的場次會依賽道形狀和試算自動列技能，並標示尚未人工整理。
- 已有完整攻略（含支援卡、PT、種馬卡、耐力試算）：CM40～CM52、LoH13～LoH18。
- 台服日期預設是 GameTora 預估；遊戲公告的正式日程寫在 `data/schedule.json`，有寫就以它為準。結束日的隔天 0 點（台灣時間）起，那一場會從場次選單移除，攻略檔和試算資料都保留。
- GitHub 每天換日後跑 `.github/workflows/schedule.yml`：`tools/schedule.mjs` 到台服官網找正式日期，有新的就由 `tools/notify.mjs` 開分支和 issue，合併後才上線。官網讀不到時工作會失敗，網站照舊。
