# 後端 API 規格

網站的所有請求都在 [`src/lib/api.ts`](../src/lib/api.ts)。後端完成後，設定 `PUBLIC_API_BASE_URL`（例如 `https://api.example.com`，不含 `/v1`）再重新建置，網站就會改用真正的資料。

這個值會寫進前端程式，任何人都看得到，不要放金鑰。

| 方法 | 路徑 | 用在哪裡 |
|---|---|---|
| GET | `/v1/availability` | 首頁與預約頁的時段板 |
| POST | `/v1/bookings` | 預約空間 |
| POST | `/v1/enrollments` | 課程登記 |
| POST | `/v1/guests` | 顧客登記開幕禮 |
| POST | `/v1/inquiries` | 聯絡表單、場地合作、新據點通知 |

## 共通約定

- 內容格式為 JSON，日期 `YYYY-MM-DD`，時間 `HH:mm`，都是台灣時間。
- 後端要允許網站來源的 CORS，包含 `OPTIONS` 預檢與 `Content-Type` 標頭。
- 前端等待上限為 10 秒。
- 前端驗證只是輔助，後端必須重新驗證所有欄位、重新計價，並加上流量限制。

### POST 成功

回 2xx。`reference` 可省略，有的話會顯示給使用者。

```json
{ "reference": "BH-0001" }
```

### 失敗

回 4xx 或 5xx。`message` 顯示在表單下方，`fields` 顯示在對應欄位下方，兩者都可省略。

```json
{
  "message": "這個時段剛被訂走了。",
  "fields": { "slots": "請改選其他時段。" }
}
```

## GET /v1/availability

`?location=zhongli&date=2027-01-15`

```json
{
  "location": "zhongli",
  "date": "2027-01-15",
  "spaces": [
    {
      "id": "room-1",
      "slots": [
        { "start": "10:00", "end": "13:00", "status": "open" },
        { "start": "13:00", "end": "16:00", "status": "booked" }
      ]
    }
  ]
}
```

- `status` 只有 `open` 與 `booked`。沒有回傳的時段會維持不可點選。
- 位置代號：`room-1` 到 `room-4`、`nail-1`、`nail-2`，定義在 `src/data/locations.ts`。
- 時段起點：`10:00`、`13:00`、`16:00`、`19:00`，定義在 `src/data/plans.ts`。

首頁主視覺會顯示最近的一個空時段：先用明天的資料，那天全滿才往後一天查，最多查到第 7 天。

接上後端就會顯示真實日期。還沒開幕時，請把開幕日之前的時段都回 `booked`。

## POST /v1/bookings

挑時段（時租或單日）：

```json
{
  "mode": "slots",
  "location": "zhongli",
  "date": "2027-01-15",
  "spaceId": "room-2",
  "slots": ["10:00", "13:00"],
  "service": "lash",
  "name": "王小美",
  "phone": "0912-345-678",
  "email": "name@example.com",
  "note": "需要加購儀器",
  "consent": true
}
```

月租把 `spaceId`、`slots` 換成 `spaceType` 與 `preferredSlot`，`date` 是希望開始的日期：

```json
{
  "mode": "month",
  "location": "zhongli",
  "date": "2027-01-15",
  "spaceType": "room",
  "preferredSlot": "19:00"
}
```

- `service`：`nail`、`lash`、`beauty`、`teaching`
- `spaceType`：`room`、`nail`
- 沒有送出價格。計價規則：每時段 500 元，同一天同一位置滿 3 個時段改收單日 1,200 元。
- 同一時段可能同時有人送出，請在後端擋下重複預約並回 409。

## POST /v1/enrollments

`course`（`beauty-level-c`、`nail-lash-startup`）、`experience`（`none`、`some`、`working`）、`name`、`phone`、`email`、`note?`、`consent`

## POST /v1/guests

`name`、`email`、`phone?`、`interests`（`nail`、`lash`、`beauty` 的陣列，可為空）、`consent`

## POST /v1/inquiries

`topic`（`space`、`course`、`partner`、`location`、`other`）、`name`、`email`、`phone?`、`message`、`consent`
