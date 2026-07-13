# Security Policy

## 憑證處理

Site Steward 不會把平台 token 寫入瀏覽器儲存空間、資料庫或檔案。Token 經同源 HTTPS 請求送至伺服器，驗證成功後只保留在短效記憶體工作階段；工作階段到期、伺服器重啟或使用者移除連線時即清除。

請使用最小權限、可撤銷的 token，並只在可信任的自架環境使用。若懷疑憑證外洩，請立即至對應平台撤銷。

## 回報漏洞

請透過 GitHub repository 的 Private vulnerability reporting 回報。請勿在公開 Issue 附上 token、cookie、private URL、request headers 或其他秘密資料。
