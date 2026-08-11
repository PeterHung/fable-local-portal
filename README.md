# Fable Local

Fable Local 是供 macOS 使用的本機 AI 入口網站，透過 Ollama 操作
`fable-fusion-27b:Q4_K_M`。聊天內容只會在瀏覽器、入口網站與本機
Ollama 之間傳送。

## 功能

- 串流聊天與思考模式
- 創意程度與系統提示設定
- 模型載入、卸載與即時狀態
- 對話與偏好保存在瀏覽器本機
- 一鍵啟用及一鍵停止腳本

## 系統需求

- macOS
- Node.js 22.13 以上
- [Ollama](https://ollama.com/)
- 已註冊為 `fable-fusion-27b:Q4_K_M` 的本機模型

模型權重不包含在這個 Git 倉庫中。

## 完整部署指南

請參閱 [`DEPLOYMENT.md`](./DEPLOYMENT.md)，其中包含硬體需求、GGUF 下載與
校驗、Ollama 匯入、一鍵啟停、驗證及疑難排解。

## 安裝

```bash
git clone https://github.com/PeterHung/fable-local-portal.git
cd fable-local-portal
npm install
```

安裝完成後，可在 Finder 中雙擊：

- `outputs/啟動-Fable-入口.command`
- `outputs/停止-Fable-入口.command`

入口網站預設位於 <http://localhost:7111>。

## 開發與驗證

```bash
npm run dev
npm run lint
npm run build
```

入口網站只綁定本機位址；後端固定連線到 `127.0.0.1:11434` 的 Ollama。
