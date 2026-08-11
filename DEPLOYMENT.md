# Fable Local 部署指南

本指南說明如何在自己的電腦部署 Fable Local 入口網站，以及如何將指定的
Fable Fusion 27B GGUF 模型匯入 Ollama。模型推論和聊天資料預設只在本機進行。

> [!IMPORTANT]
> Git 倉庫不包含模型權重。模型檔約 18.05 GB，必須另外從 Hugging Face 下載。

## 1. 部署範圍

- 一鍵啟用與停止腳本：macOS
- 入口網站：macOS、Linux 或 Windows 均可手動啟動
- 推論服務：[Ollama](https://ollama.com/)
- 預設模型名稱：`fable-fusion-27b:Q4_K_M`
- 預設網站位址：<http://localhost:7111>
- 預設 Ollama 位址：`http://127.0.0.1:11434`

## 2. 建議硬體

| 項目 | 建議規格 |
| --- | --- |
| Apple Silicon | 32 GB 以上統一記憶體；64 GB 使用上更寬裕 |
| NVIDIA GPU | 建議至少 24 GB VRAM |
| 儲存空間 | 匯入期間至少保留 40 GB；匯入後可刪除原始 GGUF |
| 作業系統 | macOS Sonoma 14 或更新版本 |
| Node.js | 22.13 或更新版本 |

目前選用的 Q4_K_M 權重為 26.9B 參數；在 Apple Silicon 上實測載入約占用
19.4 GB 統一記憶體。24 GB 裝置可能發生明顯記憶體壓力，16 GB 裝置不建議
部署此版本。

## 3. 安裝必要軟體

### macOS

1. 從 [Ollama 官方網站](https://ollama.com/download/mac) 安裝 Ollama。
2. 安裝 [Node.js](https://nodejs.org/) 22.13 或更新版本。
3. 確認命令可使用：

```bash
ollama --version
node --version
npm --version
git --version
```

Ollama 官方目前要求 macOS Sonoma 14 以上；Apple M 系列支援 CPU 與 GPU，
Intel Mac 則只有 CPU 推論，執行此 27B 模型通常不實用。

## 4. 下載模型

本專案使用以下模型倉庫中的「非 MTP」Q4_K_M 檔案：

- [Rayjl/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-NEO-MAX-MTP-GGUF](https://huggingface.co/Rayjl/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-NEO-MAX-MTP-GGUF)
- 檔名：`Qwen3.6-27B-Fable-Fus-711-UnHeretic-NM-DAU-NEO-MAX-NEO-Q4_K_M.gguf`
- 檔案大小：18,047,255,072 bytes
- SHA-256：`8440f2a076f149f65bf16975f3a08359936ba2658fc1827b51a30b717de49acb`

請勿誤選名稱中含有 `MTP-Q4_K_M` 的另一個檔案；本入口目前是按照上方
非 MTP 檔案完成驗證。

### 方法 A：使用 Hugging Face CLI

依照 [Hugging Face CLI 官方說明](https://huggingface.co/docs/huggingface_hub/en/guides/cli)
安裝 `hf`，接著執行：

```bash
MODEL_REPO="Rayjl/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-NEO-MAX-MTP-GGUF"
MODEL_FILE="Qwen3.6-27B-Fable-Fus-711-UnHeretic-NM-DAU-NEO-MAX-NEO-Q4_K_M.gguf"
MODEL_DIR="$HOME/Models/fable-fusion-27b"

mkdir -p "$MODEL_DIR"
hf download "$MODEL_REPO" "$MODEL_FILE" --local-dir "$MODEL_DIR"
cd "$MODEL_DIR"
shasum -a 256 "$MODEL_FILE"
```

### 方法 B：使用瀏覽器

打開上方 Hugging Face 模型頁，進入 **Files and versions**，下載指定的
`NEO-Q4_K_M.gguf`。完成後使用以下命令驗證檔案：

```bash
shasum -a 256 "/模型所在路徑/Qwen3.6-27B-Fable-Fus-711-UnHeretic-NM-DAU-NEO-MAX-NEO-Q4_K_M.gguf"
```

輸出的雜湊值必須與本節列出的 SHA-256 完全相同。

## 5. 匯入 Ollama

進入 GGUF 所在目錄，建立名為 `Modelfile` 的純文字檔：

```dockerfile
FROM ./Qwen3.6-27B-Fable-Fus-711-UnHeretic-NM-DAU-NEO-MAX-NEO-Q4_K_M.gguf

PARAMETER num_ctx 16384
PARAMETER repeat_penalty 1
PARAMETER temperature 0.7
PARAMETER top_k 20
PARAMETER top_p 0.8
```

執行匯入：

```bash
cd "$HOME/Models/fable-fusion-27b"
ollama create fable-fusion-27b:Q4_K_M -f Modelfile
```

Ollama 支援使用 `FROM ./檔名.gguf` 匯入 GGUF；相對路徑以 `Modelfile`
所在目錄為準。詳細格式請參閱 [Ollama Modelfile 官方文件](https://docs.ollama.com/modelfile)。

確認匯入結果：

```bash
ollama show fable-fusion-27b:Q4_K_M
ollama run fable-fusion-27b:Q4_K_M "只回答：模型部署成功"
```

確認模型正常後，可以刪除原始下載的 GGUF，Ollama 內部的模型副本不會受影響。
請先確認 `ollama show` 成功再刪除，並注意刪除動作無法復原。

## 6. 安裝入口網站

```bash
git clone https://github.com/PeterHung/fable-local-portal.git
cd fable-local-portal
npm ci
npm test
```

`npm test` 會先完成正式建置，再檢查首頁、本機 Ollama 位址與啟停腳本。

## 7. 啟動與停止

### macOS 一鍵啟動

第一次使用時確認腳本具有執行權限：

```bash
chmod +x outputs/啟動-Fable-入口.command outputs/停止-Fable-入口.command
```

之後可以在 Finder 雙擊：

- `outputs/啟動-Fable-入口.command`
- `outputs/停止-Fable-入口.command`

啟用腳本會依序：

1. 確認或啟動 Ollama。
2. 確認指定模型已安裝。
3. 啟動入口網站。
4. 預先載入模型 10 分鐘。
5. 開啟 <http://localhost:7111>。

停止腳本會關閉入口網站並卸載模型，以釋放統一記憶體或 VRAM。若 Ollama
原本由其他應用啟動，停止腳本會保留共用的 Ollama 背景服務。

### 手動啟動

適用於 macOS、Linux 或 Windows：

```bash
npm run dev -- --host localhost --port 7111
```

另一個終端機可用下列命令預先載入模型：

```bash
curl http://127.0.0.1:11434/api/generate \
  -H "Content-Type: application/json" \
  -d '{"model":"fable-fusion-27b:Q4_K_M","prompt":"","stream":false,"keep_alive":"10m"}'
```

### 更換網站埠號

若 `7111` 已被占用，可從終端機指定其他埠號；啟動與停止時必須使用相同值：

```bash
FABLE_PORT=7112 ./outputs/啟動-Fable-入口.command
FABLE_PORT=7112 ./outputs/停止-Fable-入口.command
```

## 8. 部署驗證

### Ollama

```bash
curl http://127.0.0.1:11434/api/tags
ollama ps
```

### 入口網站

```bash
curl http://localhost:7111/api/ollama/status
```

正常狀態會回傳類似：

```json
{
  "online": true,
  "installed": true,
  "running": true,
  "model": {
    "name": "fable-fusion-27b:Q4_K_M",
    "parameters": "26.9B",
    "quantization": "Q4_K_M"
  }
}
```

瀏覽器開啟 <http://localhost:7111> 後，傳送一則簡短訊息即可完成端到端驗證。
第一次載入通常比後續回答慢。

## 9. 常見問題

### 顯示「找不到本機模型」

入口固定尋找 `fable-fusion-27b:Q4_K_M`。檢查名稱：

```bash
ollama list
ollama show fable-fusion-27b:Q4_K_M
```

若使用其他名稱匯入，請重新執行 `ollama create` 並使用本指南指定的名稱。

### 顯示「網站套件尚未安裝」

```bash
cd /你的路徑/fable-local-portal
npm ci
```

### `ollama: command not found`

先重新啟動終端機。Apple Silicon Homebrew 的常見位置是
`/opt/homebrew/bin/ollama`；官方 macOS 應用也可能將命令連結至
`/usr/local/bin/ollama`。

### 記憶體不足或系統大量使用交換空間

1. 關閉其他大型模型與高記憶體應用。
2. 使用停止腳本卸載模型後重新啟動。
3. 將 `app/api/ollama/chat/route.ts` 內的 `num_ctx` 從 `16384` 降為
   `8192`，再重新啟動網站。
4. 若仍不足，改用較小模型或較低位元量化；品質也會相應下降。

### 網頁在線，但模型顯示待機

這是正常狀態。按網站左側的載入按鈕，或重新執行一鍵啟用腳本即可。

### macOS 不允許開啟 `.command`

先執行本節前面的 `chmod +x`。若 Finder 仍阻擋，可在檔案上按右鍵選擇
**打開**，再確認執行。

## 10. 安全與隱私

- 網站預設只監聽 `localhost`，不要直接將 `7111` 或 `11434` 暴露至公網。
- 若需要跨裝置使用，請透過具有身份驗證的 VPN 或反向代理保護連線。
- 對話記錄與設定保存在目前瀏覽器的 Local Storage；清除瀏覽器網站資料即可移除。
- 本機模型仍可能產生錯誤或不合適內容，重要資訊必須另外查證。
- 使用模型前請自行閱讀並遵守 Hugging Face 模型頁列出的授權與使用條件。

## 11. 移除

只移除 Ollama 中的模型：

```bash
ollama rm fable-fusion-27b:Q4_K_M
```

入口網站本身不會安裝系統服務；停止網站後，刪除 cloned repository 即可移除。

## 參考資料

- [Ollama：macOS](https://docs.ollama.com/macos)
- [Ollama：Importing a Model](https://docs.ollama.com/import)
- [Ollama：Modelfile Reference](https://docs.ollama.com/modelfile)
- [Hugging Face CLI](https://huggingface.co/docs/huggingface_hub/en/guides/cli)
- [Fable Fusion GGUF 模型頁](https://huggingface.co/Rayjl/Qwen3.6-27B-Fable-Fusion-711-Uncensored-Heretic-NM-DAU-NEO-MAX-MTP-GGUF)
