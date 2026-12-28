# 拉花練習台

不用打奶泡、不用做咖啡，也能練拉花的網頁。手機就是拉花缸，傾斜到奶碰到缸嘴就會流出來；電腦或另一支手機是咖啡杯，顯示拉出來的圖案。

## 怎麼用

- **一台**：選圖案，按「看示範」，再按「跟著拉」。用按鈕倒奶，或在「微調、感應器與連線」裡改用手機感應器。
- **兩台**：在電腦按「連另一台」，用手機掃 QR code，選「這支當拉花缸」。兩台要連同一個 Wi-Fi。
- 手機請用 Chrome 或 Safari 開，第一次會問要不要允許「動作與方向」。

## 資料去哪裡

不用帳號，沒有自己的伺服器，也不收集資料；滑桿設定只存在自己的瀏覽器裡。按了「連另一台」才會連到 PeerJS 的公用服務，讓兩台找到對方；之後手機的傾斜角度由兩台瀏覽器直接互傳。網路不讓兩台直連時，會改走 PeerJS 的中繼，內容仍然加密。

## 改程式

原始碼在 `src/`，改完執行 `cd src && python3 build.py` 產生 `index.html`。

測試連線（會開兩個真的瀏覽器頁面互連）：`npm i playwright peer && CHROME=/path/to/chrome node test/link.js`

## 用到的套件

[PeerJS](https://github.com/peers/peerjs) 和 [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)，都是 MIT 授權，放在 `vendor/`。
