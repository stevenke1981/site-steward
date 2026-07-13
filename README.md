# Site Steward

集中申請、審核與管理網站內容的控制台，支援 Cloudflare Pages、GitHub Pages、Vercel、Netlify、Render 與 WordPress.com。

## 主要功能

- 網站與內容申請、審核、發布狀態及活動紀錄介面
- 使用者操作時才輸入各平台 token / API key
- 後端向官方 API 驗證憑證，前端不保存或回傳 token
- 憑證只存在伺服器記憶體，預設 30 分鐘後自動清除
- 固定官方 API host、CSRF 保護、速率限制、安全標頭及輸入驗證

## 平台操作

| 平台 | 發布／恢復 | 下架行為 |
| --- | --- | --- |
| Cloudflare Pages | 重試目前 production deployment | 刪除目前 deployment；官方沒有可逆 pause API |
| GitHub Pages | 啟用 Pages 或要求重新建置 | 移除 Pages 設定；官方沒有 pause/restore API |
| Vercel | Unpause project | Pause project，可逆 |
| Netlify | Enable site | Disable site，可逆 |
| Render | Resume service 或觸發 deploy | Suspend service，可逆 |
| WordPress.com | 將文章設為 publish | 將文章改為 draft，可逆 |

Cloudflare Pages 與 GitHub Pages 的下架屬風險較高操作，介面會明確警告並要求二次確認。

## 本機啟動

需要 Node.js 22 以上版本。

```powershell
npm install
npm run dev
```

開啟 `http://127.0.0.1:5173`，前往「平台連線」輸入自己的憑證。

## 憑證需求

- Cloudflare Pages：API Token 與 Account ID；讀取需 Pages Read，部署操作需 Pages Write。
- GitHub Pages：建議 Fine-grained token；讀取與寫入 Pages 時授予對應 Pages 與 Repository 權限。
- Vercel：Access Token；團隊專案另填 Team ID，token 必須屬於該 team scope。
- Netlify：Personal Access Token 或 OAuth access token。
- Render：API Key。它能存取使用者所屬工作區，請視為高權限憑證。
- WordPress.com：OAuth2 access token。正式多使用者服務應註冊 WordPress.com application 並改用 Authorization Code Flow；本專案目前刻意採使用時手動輸入 token 的模式。

## 驗證與正式環境

```powershell
npm test
npm run build
npm start
```

正式環境應放在 HTTPS reverse proxy 後方。憑證保管目前是單程序、記憶體型設計，不適合多執行個體共享；重新啟動服務會主動清除所有連線，這是預期的安全行為。可透過 `SESSION_TTL_MS` 調整有效時間。

請勿將 token 放入 `.env`、原始碼、網址、Issue 或執行紀錄。

## 授權

[MIT](LICENSE)
