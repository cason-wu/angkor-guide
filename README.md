# 吳哥窟景點導覽（離線 PWA）

給遊客用的吳哥窟導覽，不綁任何人的行程：景點順序自由調動。

## 兩個使用情境

- **出發前**：每個景點先給「30 秒看懂」、記住 3 件事、必看清單、
  怎麼走、累了刪什麼，再往下才是背景故事。考證、來源與延伸閱讀
  收在「想多知道」，不擋路。
- **現場走**：看點照走路順序排，每點固定格式——站哪裡、先找這個
  細節、一小段故事（可朗讀）、完成後直接跳下一點，進度存在手機裡。

首頁是區域地圖（小圈／大圈／外圈／遠程），景點清單（搜尋＋篩選）是輔助
入口。第一次來的經典五座置頂，但不預設任何日期或路線。

## 檔案

- `index.html` / `app.js` / `style.css`：PWA 本體，無框架。
- `data.json`：37 個景點的內容（由筆記 repo 整理而來）。
- `img/`：照片與平面圖；`precache.json`：離線下載清單與總容量。
  照片與平面圖的檔名都帶內容雜湊（例如 `-5f48dd.jpg`）；換圖時請用新檔名，
  否則已下載的手機會一直顯示舊圖。
- `sw.js`：離線快取；核心檔要全部下載成功才換版。換版時只把新版仍在用的
  照片從舊快取搬過來，不必整包重下載；畫面會出現「網站有新版，點這裡更新」。
  下載時優先抓經典與已精編景點的照片。
- `tools/extracredits.json`：筆記 repo 以外加進來的照片作者與授權，
  `curate.py` 會合併到 `data.json`，照片放大後點 ⓘ 可看。
- `tools/curation.json` + `tools/curate.py`：遊客版精編覆寫
  （簡介、必看、看點標題／位置／先找細節／短故事）。改完內容後跑
  `python3 tools/curate.py`，它會套用到 `data.json` 並更新快取版本號。

## 離線使用

用 Safari 打開網站 → 分享 → 加入主畫面 → 從主畫面打開，在 Wi-Fi 下
等離線進度到 100%（設定頁可看）。之後無網路也能用；朗讀用手機
內建中文語音，不需網路。

## 新增順遊景點照片出處（Wikimedia Commons）
- 洞里薩湖：Krzysztof Golik，CC BY-SA 4.0
- 姊妹廟：MoonsMoon，CC BY 4.0
- 沃波寺：No(0)GoodNamesLeft，CC BY-SA 4.0
- 老法國區（老市場）：Radosław Botev，CC BY 3.0
- 吳哥藝術學校：Piseth1，CC BY-SA 3.0
- 金邊皇宮：Jean-Pierre Dalbéra，CC BY 2.0；銀閣寺：plusgood，CC BY 2.0
- angkor-thom-x1-5f48dd.jpg — Marcin Konsek, CC BY-SA 4.0, Wikimedia Commons (File:2016 Angkor, Angkor Thom, Brama południowa (21).jpg)
- angkor-thom-x2-db401e.jpg — Marcin Konsek, CC BY-SA 4.0, Wikimedia Commons (File:2016 Angkor, Angkor Thom, Brama południowa (26).jpg)
- banteay-srei-x1-fa49ee.jpg — Anandajoti, CC BY-SA 3.0, Wikimedia Commons (File:016 Banteay Srei Temple Pediment.jpg)
- banteay-srei-x2.svg — Photo Dharma from Penang, Malaysia, CC BY 2.0, Wikimedia Commons (File:Banteay Srei - 010 Temple Pediment (8581444453).jpg)
- beng-mealea-x1-00c944.jpg — Gary Todd, CC0, Wikimedia Commons (File:Ancient Khmer Temple of Beng Mealea - c.jpg)
- beng-mealea-x2-e23fa9.jpg — Gary Todd, CC0, Wikimedia Commons (File:Ancient Khmer Temple of Beng Mealea - l.jpg)
- chau-say-tevoda-x1-7c1531.jpg — Marcin Konsek, CC BY-SA 4.0, Wikimedia Commons (File:2016 Angkor, Chau Say Tevoda (06).jpg)
- chau-say-tevoda-x2-847d9b.jpg — Diego Delso, CC BY-SA 3.0, Wikimedia Commons (File:Chao Say Tevoda, Angkor, Camboya, 2013-08-16, DD 01.JPG)
- east-mebon-x1-3271a3.jpg — McKay Savage from London, UK, CC BY 2.0, Wikimedia Commons (File:Cambodia 08 - 196 - East Mebon (3239710092).jpg)
- east-mebon-x2-d112e7.jpg — L-Bit, CC BY-SA 4.0, Wikimedia Commons (File:Elephant statue East Mebon.jpg)
- elephant-terrace-x1-94392f.jpg — PIERRE ANDRE LECLERCQ, CC BY-SA 4.0, Wikimedia Commons (File:Angkor.- La terrasse des Éléphants.jpg)
- elephant-terrace-x2-da256b.jpg — Gary Todd from Xinzheng, China, CC0, Wikimedia Commons (File:Terrace of the Elephants, Angkor Thom (9725655965).jpg)
- kbal-spean-x1-624048.jpg — Prerit https://www.flickr.com/people/prerit/, CC BY-SA 2.0, Wikimedia Commons (File:KbalSpean.jpg)
- kbal-spean-x2.svg — Gary Todd from Xinzheng, China, CC0, Wikimedia Commons (File:Kbal Spean (9720671651).jpg)
- lolei-x1-304e27.jpg — Jean-Pierre Dalbéra from Paris, France, CC BY 2.0, Wikimedia Commons (File:Linteau du temple Lolei (Angkor) (6969559265).jpg)
- pre-rup-x1-5fd9aa.jpg — CEphoto, Uwe Aranas, CC BY-SA 3.0, Wikimedia Commons (File:Angkor SiemReap Cambodia Pre Rup-01.jpg)
- pre-rup-x2-6b83d1.jpg — Diego Delso, CC BY-SA 3.0, Wikimedia Commons (File:Pre Rup, Angkor, Camboya, 2013-08-16, DD 13.JPG)
- preah-khan-x1-8832f6.jpg — Jean-Pierre Dalbéra from Paris, France, CC BY 2.0, Wikimedia Commons (File:Bornes de la chaussée est (Preah Khan, Angkor) (6836883130).jpg)
- ta-prohm-x1-97d3aa.jpg — Greg Willis from Denver, CO, usa, CC BY-SA 2.0, Wikimedia Commons (File:Ta Prohm - Hall of Dancers (4203844508).jpg)
- ta-prohm-x2.svg — Greg Willis from Denver, CO, usa, CC BY-SA 2.0, Wikimedia Commons (File:Ta Prohm - Hall of Dancers Detail (4203845208).jpg)