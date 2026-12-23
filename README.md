# Laibercity

Game thế giới mở thành phố Việt Nam: đi bộ + lái xe máy, NPC, giao thông,
nhiệm vụ giao hàng, mở hàng quán. Chơi online nhiều người: thấy nhau trong
phố, chat, mua hàng ở quán của nhau. Đường phố rộng, thành phố mở rộng
thêm đại lộ phía Đông/Tây và khu phố mới phía Bắc.

- Chơi ngay: https://laibercity.vercel.app
- `index.html` — toàn bộ game (Three.js, model nhúng sẵn).
- `multiplayer/worker.js` — máy chủ multiplayer + tài khoản (Cloudflare
  Worker + Durable Object, gói miễn phí), 1 phòng thành phố tối đa 24 người.
  Deploy: `wrangler deploy` trong thư mục `multiplayer/`.
- `multiplayer/client.js` — mã client multiplayer (đã gắn trong index.html).

## Tài khoản

Bấm **Tài khoản** ở màn hình đầu hoặc trong game để đăng ký/đăng nhập bằng
tên + mật khẩu. Mật khẩu chỉ lưu dạng băm PBKDF2 + salt trên máy chủ,
không lưu mật khẩu gốc. Phiên đăng nhập được nhớ bằng cookie HttpOnly
(kèm token dự phòng trên máy) nên lần sau vào game là tự đăng nhập.
Nhân vật, tiền, hàng quán và tiến trình tự lưu theo tài khoản — đổi máy
đăng nhập lại vẫn còn. Có đăng xuất và đổi mật khẩu trong bảng tài khoản.
Chơi khách không cần tài khoản vẫn được.

## Nội thất, cốt truyện, nhật kí, vật lý

- **Vào được hàng quán**: đứng ở biển "VÀO QUÁN" trước quán Bà Tư, Cà Phê
  Chị Mai (mở khóa Chương 2), Tạp Hóa Cô Sáu (Chương 3), quán của bạn và
  quán người chơi online rồi bấm E (hoặc nút VÀO QUÁN). Trong quán có quầy,
  tủ lạnh, bếp, kệ hàng, bàn ghế, đèn, quạt trần — lại quầy gọi món (ăn no
  chạy nhanh hơn), ngồi bàn nghỉ chân, nói chuyện chủ quán, ra cửa bấm E.
  Các quán này cũng đi bộ tới được ở phía nam đại lộ (z ≈ -179), cửa thật
  đi xuyên được, tường/mái mờ đi khi ở trong để camera không kẹt.
- **Nhân vật tương tác**: hộp thoại nhiều lựa chọn (hỏi thăm, khen, tặng trà
  sữa, hỏi đường làm ăn, nhận nhiệm vụ phụ), thiện cảm ghi nhớ theo từng
  người. Gần người chơi online bấm E để chào; mua hàng quán của nhau như cũ.
- **Cốt truyện**: 5 chương lập nghiệp mở quán (nút 📖 / phím J), nhiệm vụ
  nối tiếp, thưởng tiền, mở khóa quán mới. Tiến trình lưu theo tài khoản.
- **Nhật kí chơi**: nút 🕘 / phím H — đăng nhập, mở quán, bán hàng, giao
  hàng, mua món, tặng quà, thành tựu, cốt truyện. Lưu phía máy chủ theo tài
  khoản (tối đa 120 mục, `GET/POST /auth/history`), khách lưu trên máy.
- **Vật lý** tự viết nhẹ (không thư viện, mượt điện thoại): va chạm AABB
  dùng chung danh sách collider nên không xuyên tường; đẩy thùng hàng, đá
  bóng ở công viên Hồ Sen (nảy + trọng lực), nhảy bằng Space khi đi bộ,
  drift xe scrub tốc + khói, bị xe AI quẹt thì bật ra + rung màn hình.
- `multiplayer/expansion.js` — mã nguồn phần mở rộng trên (đã nhúng trong
  `index.html`).

## Học từ game khác (áp dụng thật, không sao chép tài sản)

- **GTA / Genshin**: chip mục tiêu cốt truyện luôn hiện kèm khoảng cách +
  cột sáng vàng dẫn đường tới điểm nhiệm vụ; điểm dịch chuyển nhanh
  (🌀, 7 điểm, phí 10.000₫, xe đi theo); thành tựu + nhật kí.
- **Play Together / Roblox**: emote 👋💃❤️ (nút cảm ứng hoặc phím 1/2/3,
  gửi chat cho người online), quà đăng nhập hằng ngày 50.000₫, minigame đá
  bóng vào khung thành công viên Hồ Sen (+20.000₫, hồi 1 phút), trang trí
  nội thất quán của mình 3 cấp bằng nút 🎨 trong quán.
- **Animal Crossing / Stardew Valley**: chu trình chiều→tối 16:00–22:00
  trong 6 phút thật (nắng dịu dần, không tối đen), giờ vàng 17–18h giảm
  20% quán NPC, quán NPC đóng cửa sau 21:30, NPC đổi vị trí theo giờ
  (Cô Lan tối qua phố đi bộ, Anh Tuấn tối vào chợ, Chú Ba tối ra vỉa hè),
  thiện cảm + tặng quà, trang trí quán.
- **Người mới**: checklist "1 phút đầu" ngay khi vào game, xong thưởng
  30.000₫. Kinh tế giữ cân bằng: thưởng ngày/hướng dẫn/minigame nhỏ so với
  vốn mở quán 250.000₫+, dịch chuyển và trang trí đều tốn tiền.
- Để đợt sau: mùa/thời tiết, lịch trình NPC đầy đủ cả ngày, minigame câu cá
  bến sông, nhà riêng mua được, chống gian lận tiền phía máy chủ — cần thêm
  thời gian/máy chủ trạng thái, tránh làm nặng bản điện thoại hiện tại.

## Map riêng: Trường PTDTNT Lào Cai

- `school.html` — bản đồ 3D Trường PTDTNT THPT tỉnh Lào Cai (file gốc
  người dùng cung cấp), đã thêm chế độ góc nhìn thứ ba chơi được: nhân vật
  học sinh, WASD/joystick, Shift chạy, Space nhảy, kéo chuột xoay camera,
  va chạm + địa hình theo bản gốc. Vào từ nút 🏫 ở màn hình đầu hoặc menu
  ☰ trong Laibercity; nút ← Về Laibercity để quay lại thành phố.
- Nội thất vào được (đợt 2): Khu học tập + Ký túc xá, mỗi tòa 4 tầng
  dùng cấu trúc tầng điển hình theo đúng footprint mô hình (học tập
  52,2×13m, ký túc cánh sau 39,5×13m, tầng cao 3,5m): hành lang 2,7m,
  phòng học 8,4×10,3m có bảng/bàn ghế, phòng nội trú giường tầng/tủ/bàn
  học, WC, cầu thang 2 vế 20 bậc (bậc cao 17,5cm, mặt bậc 30cm) có
  chiếu nghỉ + lan can. Vào bằng vòng sáng xanh ở cửa Nam + phím E /
  chạm prompt; bố trí phòng là suy luận chuẩn trường học, chưa phải mặt
  bằng đo thật — có bản vẽ/ảnh trong phòng sẽ chỉnh đúng theo thật.
