# Laibercity

Game thế giới mở thành phố Việt Nam: đi bộ + lái xe máy, NPC, giao thông,
nhiệm vụ giao hàng, mở hàng quán. Chơi online nhiều người: thấy nhau trong
phố, chat, mua hàng ở quán của nhau.

- Chơi ngay: https://laibercity.vercel.app
- `index.html` — toàn bộ game (Three.js, model nhúng sẵn).
- `multiplayer/worker.js` — máy chủ multiplayer (Cloudflare Worker +
  Durable Object, gói miễn phí), 1 phòng thành phố tối đa 24 người.
  Deploy: `wrangler deploy` trong thư mục `multiplayer/`.
- `multiplayer/client.js` — mã client multiplayer (đã gắn trong index.html).
