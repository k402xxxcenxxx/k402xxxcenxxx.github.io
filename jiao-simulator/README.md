# 筊境 · A Moment of Stillness

沉浸式 3D 擲筊，使用 Three.js 與 cannon-es。純靜態 HTML、CSS 與 ES modules，無建置步驟、無後端；相依套件已隨網站附上，執行時不依赖 CDN。

線上體驗：https://k402xxxcenxxx.github.io/jiao-simulator/

## 操作

- 輕點「誠心擲筊」，或按住蓄力後放開。
- 空白鍵亦可蓄力／放開；鍵盤與觸控皆可使用。
- 拖曳場景旋轉視角；滾輪縮放；「回到初始視角」恢復預設。
- 預設靜音，右上角可開啟合成木質碰撞音。
- 「擲筊小記」介紹傳統筊象；按 Escape 關閉。

## 本機與 GitHub Pages

在 repository 根目錄執行：

```sh
python3 -m http.server 8000
```

開啟 http://localhost:8000/jiao-simulator/ 。ES modules 必須透過 HTTP 開啟，不能直接用 `file://`。

此 repo 已使用 GitHub Pages 的 `master` 分支根目錄發布；新增本資料夾即可上線，保留原本首頁及其他專案。所有站內資源使用相對路徑，也能將整個資料夾放到其他 GitHub Pages repo 根目錄。

## 模擬方式與限制

- 依參考照片製作紅漆月牙筊杯：內緣凹弧、收尖兩端、平面與圓凸底面；漆面高光隨旋轉變化。渲染網格與物理碰撞體使用相同形狀公式。
- 剛體重力、角速度、地面與筊杯之間的摩擦／碰撞；固定 120 Hz 模擬步進。
- 按住時間影響拋出速度。只有初始位置、旋轉和角速度使用隨機值，沒有預選筊象、強制翻面或預設結果機率。
- 兩枚休眠後以平面法向量判斷：一平一凸＝聖筊；兩平＝笑筊；兩凸＝陰筊。
- 以多段凸形組合保留月牙內凹輪廓，並使用較低解析度以兼顧手機效能；物理模型並非對特定實物的精密校準，結果機率不保證 50/25/25。
- 模擬超過 12 秒仍未安定或朝向不明時顯示「未定筊」，不強制指定答案。低幀率可能讓實際等待時間較長。
- 網站呈現民俗文化與靜心體驗，並不預測真實事件。

## 驗證

Node.js 22.7+：

```sh
node jiao-simulator/tests/physics.mjs
```

80 次不同力道投擲檢查有限座標、邊界、落定期限及結果與實際朝向一致；並驗證 reset 後狀態。

## 參考與第三方套件

概念參考：[KenHuPricer 擲茭模擬器](https://github.com/KenHuPricer/KenHuPricer.github.io/blob/main/project/jiao-simulator/index.html)。本版本重新實作視覺、模型與物理，並依一般民俗定義修正參考頁中對調的笑筊／陰筊解釋。

- Three.js 0.160.1 — MIT，見 `vendor/THREE-LICENSE.txt`
- cannon-es 0.20.0 — MIT，見 `vendor/CANNON-LICENSE.txt`

漆面細紋、石材與音效由程式產生，未使用外部圖片、字型或音效服務。
