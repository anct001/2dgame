# Thiết kế chi tiết: Lương thực, Trồng trọt, Nhà ở, Nhà chứa, Chế tạo công cụ, Công nghệ

> Số liệu bên dưới có trước bộ dữ liệu thế giới (`codex/data/codex.json`, mùa 15 ngày). Chỗ nào khác nhau thì `data/` và codex được ưu tiên; xem `docs/STATE.md`.

Trạng thái: **đề xuất, chờ duyệt**. Số liệu dưới đây là điểm xuất phát để cân bằng, tất cả sẽ nằm trong `data/*.json`.
Tooltip khi rê chuột lên NPC (mục 9) **đã làm xong**.

## 0. Mốc cân bằng hiện tại (đo từ game)

| Đại lượng | Giá trị hiện tại | Ghi chú |
|---|---|---|
| Ăn mỗi dân | ~0,9 suất/ngày | `need.food` giảm 30/ngày, 1 suất hồi 35 |
| Nông dân (nông trại cũ) | 4,9 suất/ngày | 0,35/giờ × 14 giờ làm |
| Năng suất theo mùa | xuân 1,0 · hạ 1,2 · thu 1,0 · đông 0,35 | chỉ áp cho nguồn ăn được (hái lượm, nông trại); gỗ/đá/quặng không đổi theo mùa |
| Một năm | 40 ngày (4 mùa × 10 ngày) | |
| Làng 12 người cần | ~430 suất/năm | 0,9 × 12 × 40 |

**Nguyên tắc:** mọi thay đổi phải giữ được mốc này. Chơi cơ bản thì cả 8 seed không ai chết đói, nhưng mùa đông đầu vẫn phải căng.

---

## 1. Lương thực

### 1.1 Đơn vị
Giữ **1 suất = 1 bữa** làm đơn vị chung. Mỗi loại thực phẩm có `nutrition`: một đơn vị cho bao nhiêu suất.
`need.food` được nuôi bằng bất kỳ thực phẩm nào. Khi ăn, dân lấy loại **sắp hỏng nhất** trước.

### 1.2 Các loại thực phẩm

| ID | Tên | Nguồn | Dinh dưỡng | Hỏng / ngày (để ngoài) | Nhóm |
|---|---|---|---|---|---|
| `res.berries` | Quả rừng | Bụi quả (hái lượm) | 1,0 | 6% | quả |
| `res.grain` | Ngũ cốc | Ruộng lúa mì, lúa mạch | 0,8 (cháo) | 0,5% | tinh bột |
| `res.vegetables` | Rau củ | Ruộng củ cải, bắp cải | 1,0 | 3% | rau |
| `res.legumes` | Đậu | Ruộng đậu | 1,0 | 1% | đạm |
| `res.fish` | Cá | Ngư dân, bờ biển phía tây | 1,2 | 10% | đạm |
| `res.meat` | Thịt | Thợ săn (thú ở vùng đã dọn), chăn nuôi | 1,5 | 10% | đạm |
| `res.bread` | Bánh mì | Lò bánh (bột + củi) | 1,4 | 2% | tinh bột |
| `res.preserved` | Đồ khô, muối, xông khói | Nhà xông khói | 1,3 | 0,2% | đạm |

Cách hỏng: mỗi ngày mất `stock × spoil × hệ số kho` (xem mục 3). Đồ hỏng ghi vào nhật ký nếu ≥ 5 đơn vị.

### 1.3 Ăn đa dạng (đề xuất, chờ duyệt)
- Trong kho có từ 3 nhóm thực phẩm trở lên: joy +8 cho cả làng. Có 4 nhóm: joy +12.
- Chỉ có 1 nhóm suốt 10 ngày ("ăn đơn điệu"): joy −5.
- Mục đích: khuyến khích người chơi đa dạng nguồn ăn thay vì dồn hết vào một ruộng lúa.

### 1.4 Nguồn thức ăn mới

| Nghề | Nơi làm | Năng suất cơ bản | Điều kiện |
|---|---|---|---|
| Hái lượm (đã có) | Bụi quả | 0,5/giờ | Bụi mọc lại 2/ngày |
| Ngư dân | Ô nước sát bờ, có Bến cá | 0,4 cá/giờ | Mùa đông ×0,5. Cần tech Đánh cá |
| Thợ săn | Rừng ở vùng đã dọn quái | 0,3 thịt/giờ + 0,1 da | Thú cạn dần, hồi 1%/ngày. Cần tech Săn bắn |
| Chăn nuôi | Chuồng (2×2) | 3 gà → 2 trứng/ngày; 2 dê → sữa, phân bón | Cần tech Thuần dưỡng; ăn 0,2 ngũ cốc/con/ngày vào mùa đông |

---

## 2. Trồng trọt

### 2.1 Ruộng (thay cho "nông trại" cố định)
Ruộng vẫn là công trình 3×3 như nông trại cũ (giữ được đặt nhà và hiển thị dạng chấm), nhưng có thêm vòng đời cây trồng.
Mỗi ruộng chọn **1 loại cây** (nút trên bảng điều khiển khi chọn ruộng).

```
Bỏ hoang → Cày (2 công-ngày) → Gieo (1) → Mọc (N ngày, tự lớn) → Chín → Gặt (2) → Bỏ hoang / gieo vụ sau
```

- **Công việc của nông dân:** cày, gieo, chăm (mỗi ngày chăm +10% tốc độ lớn, tối đa 1 người/ruộng), gặt.
  Lúc chờ cây lớn, nông dân rảnh tay sẽ đi hái lượm theo luật `fallback` đã có.
- **Cây lớn theo mùa:** xuân ×1,0 · hạ ×1,2 · thu ×0,8 · đông ×0. Riêng cây chịu lạnh lớn ×0,5 vào mùa đông.
- **Chín mà không gặt:** hỏng 10%/ngày, sau 5 ngày thì mất trắng.

### 2.2 Cây trồng (`data/crops.json`)

| Cây | Ra | Gieo vào mùa | Số ngày lớn | Sản lượng / ruộng | Độ màu mỡ | Ghi chú |
|---|---|---|---|---|---|---|
| Lúa mì | Ngũ cốc | xuân, đầu hạ | 18 | 300 | −0,15 | Cây chính; xay thành bột → bánh mì |
| Lúa mạch | Ngũ cốc | xuân → thu | 14 | 220 | −0,10 | Chịu lạnh; sau này nấu bia |
| Củ cải | Rau củ | mọi mùa trừ đông | 8 | 90 | −0,05 | Nhanh; vụ cứu đói |
| Bắp cải | Rau củ | xuân, hạ | 12 | 140 | −0,08 | |
| Đậu | Đậu | xuân, hạ | 12 | 110 | **+0,10** | Bồi lại đất (luân canh) |
| Lanh | Sợi | xuân | 15 | 40 sợi | −0,10 | Vải, lưới cá (sau này) |

Sản lượng thực = cơ bản × màu mỡ × công cụ × công nghệ × thời tiết × (1 + 0,1 × cấp kỹ năng trung bình).

**Kiểm tra cân bằng:** một ruộng một năm làm 1 vụ lúa mì (300 × 0,8 = 240 suất) và 1 vụ củ cải hoặc đậu (~100), tổng ~340 suất thô. Xay thành bánh mì thì khoảng 430 suất, đủ cho 12 người. Như vậy 1 ruộng cộng hái lượm nuôi được làng đầu game; làng lớn hơn cần 2–3 ruộng và phải chế biến. Thu hoạch dồn vào một lúc, nên **kho chứa và chống hỏng trở nên quan trọng**.

### 2.3 Độ màu mỡ của đất
- Mỗi ruộng có `fertility` từ 0,3 đến 1,2, khởi đầu 1,0. Đất cạnh đồng cỏ thuốc khởi đầu 1,1.
- Mỗi vụ cộng hoặc trừ theo bảng cây. Bỏ hoang hồi +0,02/ngày. Bón phân (chăn nuôi) +0,2 mỗi lần.
- Tech **Luân canh** cho đậu +0,15 thay vì +0,10, và bỏ hoang hồi +0,04/ngày.

### 2.4 Thời tiết và sự kiện (dùng hệ sự kiện có sẵn)

| Sự kiện | Mùa | Hiệu ứng | Phòng tránh |
|---|---|---|---|
| Hạn hán | hạ | Cây lớn ×0,5 trong 5 ngày | Mương tưới (tech Thủy lợi): miễn nhiễm |
| Sâu bệnh | xuân, hạ | 1 ruộng mất 40% | Luân canh giảm tỉ lệ một nửa |
| Chuột | mọi mùa | Mất 10% ngũ cốc trong kho thường | Nhà chứa lúa: miễn nhiễm |
| Sương giá sớm | thu | Cây chưa chín mất 30% | Lúa mạch, củ cải không bị |
| Được mùa | hạ | Ruộng chín +25% | — |

---

## 3. Nhà chứa

| Công trình | Kích thước | Giá | Sức chứa | Hệ số hỏng | Mở khóa |
|---|---|---|---|---|---|
| Trại đắm tàu (đã có) | 2×2 | — | 120 thực phẩm, 60 gỗ, 60 đá, … | ×1,0 | có sẵn |
| Kho chung (đã có) | 2×2 | 20 gỗ | 150 mỗi loại | ×1,0 | có sẵn |
| **Nhà chứa lúa** | 2×2 | 25 gỗ, 10 đá | 300 ngũ cốc/đậu/bột | ×0,2 và chống chuột | Làm ruộng |
| **Hầm củ** | 1×1 | 10 gỗ, 15 đá | 150 rau củ/quả | ×0,25 | Xây đá |
| **Nhà xông khói** | 2×2 | 20 gỗ, 10 đá | 100 đồ khô; chế biến cá/thịt | ×0,05 | Xông khói |
| **Bãi gỗ đá** | 3×3 | 15 gỗ | 300 gỗ, 300 đá | — | Mộc |
| **Nhà kho lớn** | 3×3 | 60 gỗ, 40 đá | 400 mỗi loại | ×0,8 | Thị trấn |

Hàng được cất vào kho phù hợp nhất còn chỗ (kho có hệ số hỏng thấp nhất). Hệ số hỏng tính theo tỉ lệ lượng hàng nằm trong từng loại kho.

---

## 4. Nhà ở (có nâng cấp tại chỗ)

| Bậc | Công trình | Chỗ ở | Chỗ ở (shelter) | Củi sưởi | Hồi máu | Giá nâng cấp | Mở khóa |
|---|---|---|---|---|---|---|---|
| 0 | Lều (đã có) | 2 | 60 | ×1,0 | +0 | 3 mảnh vỡ tàu | có sẵn |
| 1 | **Chòi** | 3 | 70 | ×0,9 | +5% | 10 gỗ | Mộc |
| 2 | Nhà gỗ (đã có, 2×2) | 5 | 80 | ×0,8 | +10% | 25 gỗ, 10 đá | Làng |
| 3 | **Nhà đá** | 6 | 90 | ×0,6 | +15% | 20 gỗ, 30 đá | Xây đá |
| 4 | **Nhà phố** | 8 | 95 | ×0,5 | +20% | 40 gỗ, 40 đá, 10 sắt | Thị trấn |

- **Nâng cấp tại chỗ:** chọn nhà rồi bấm "Upgrade". Thợ xây làm như xây mới, người ở không phải dọn ra.
- **Củi sưởi** là hệ số nhân vào lượng củi mỗi người đốt (hệ thống củi đã có), nên nhà tốt hơn thì tiết kiệm gỗ mùa đông.
- Về sau (lớp Thế hệ): bậc nhà quyết định số con tối đa của mỗi hộ.

---

## 5. Chế tạo: công cụ, nông cụ, trang bị

### 5.1 Ô trang bị của dân
Mỗi dân có 3 ô: **công cụ** (theo nghề), **vũ khí** (đã có), **giáp**.
Tự trang bị như vũ khí hiện nay: món tốt nhất còn trong kho, ưu tiên người có kỹ năng cao.

### 5.2 Xưởng
| Xưởng | Nghề | Làm ra | Mở khóa |
|---|---|---|---|
| **Xưởng mộc** (2×2, 20 gỗ) | Thợ mộc | Công cụ gỗ/đá, cung, lưới | Mộc |
| Lò rèn (đã có) | Thợ rèn | Công cụ và vũ khí sắt, thép | có sẵn |
| **Lò than** (1×1) | Thợ đốt than | Than (3 gỗ → 1 than) | Luyện thép |
| **Xưởng thuộc da** (2×2) | Thợ da | Da thuộc → giáp da | Săn bắn |

### 5.3 Bậc công cụ

| Bậc | Chất liệu | Hệ số năng suất | Độ bền (giờ làm) | Giá ví dụ (rìu) | Xưởng |
|---|---|---|---|---|---|
| 0 | Tay không | ×1,0 | — | — | — |
| 1 | Gỗ/đá | ×1,25 | 150 | 2 gỗ, 2 đá | Xưởng mộc |
| 2 | Sắt | ×1,5 | 300 | 1 gỗ, 2 quặng | Lò rèn |
| 3 | Thép | ×1,8 | 500 | 1 gỗ, 2 quặng, 2 than | Lò rèn + Luyện thép |

### 5.4 Danh sách công cụ theo nghề

| Công cụ | Nghề dùng | Ghi chú |
|---|---|---|
| Rìu | Thợ đốn | |
| Cuốc chim | Thợ đá, thợ mỏ | |
| Bộ nông cụ (cuốc + liềm) | Nông dân | Cuốc tăng tốc cày/gieo, liềm tăng tốc gặt; gộp thành 1 món cho đơn giản |
| Búa và cưa | Thợ xây | Tăng tốc độ xây |
| Dao thảo dược | Thợ thảo dược | |
| Lưới / cần câu | Ngư dân | Cần lanh để làm lưới |
| Cung | Thợ săn | Cũng là vũ khí bậc 1 (sức mạnh +1) |
| Giáp da / giáp xích | Lính | Giảm 25% / 50% máu mất khi đánh và khi bị đột kích |

**Mòn hỏng:** công cụ mất độ bền mỗi giờ dùng. Hết độ bền thì vỡ và ghi nhật ký. Như vậy xưởng luôn có việc, và quặng/gỗ có chỗ tiêu ổn định cả cuối game.
**Gợi ý giao diện:** mục Tools trên bảng điều khiển ("Woodcutters: 2/3 equipped · 1 axe breaking soon").

---

## 6. Công nghệ và kỹ thuật (tiến bộ theo tiến độ)

Có hai đường tiến bộ chạy song song.

### 6.1 Kỹ thuật: học bằng làm
Bộ đếm hoạt động (`progress.counters`): số vụ gặt, số cây đốn, số món đã rèn, v.v. Đạt ngưỡng thì **tự mở khóa** và ghi nhật ký kiểu "Nils notices beans make the soil richer → Crop rotation".
Đầu game không cần màn hình nghiên cứu; người chơi thấy làng tự khôn lên.

| Kỹ thuật | Điều kiện | Hiệu ứng |
|---|---|---|
| Làm ruộng | Hái lượm 100 quả | Mở khóa Ruộng (lúa mì, củ cải) |
| Mộc | Đốn 20 ô rừng | Xưởng mộc, chòi, công cụ bậc 1 |
| Luân canh | 3 vụ gặt, trong đó 1 vụ đậu | Đậu +0,15 màu mỡ, sâu bệnh −50% |
| Đánh cá | 5 ngày có người đứng ở bờ biển (hái lượm/đi lại) | Ngư dân, Bến cá |
| Săn bắn | Dọn xong 1 vùng quái | Thợ săn, cung, xưởng thuộc da |
| Thợ lành nghề | 10 công cụ đã làm | Công cụ bền +25% |
| Xây đá | Khai thác 100 đá | Hầm củ, nhà đá |

### 6.2 Công nghệ: nghiên cứu bằng tri thức
- **Tri thức** do người già (55 tuổi trở lên, không làm nặng) và nghề **Học giả** ở Nhà học (2×2, mở ở Làng) tạo ra: 1 điểm/giờ, tăng theo kỹ năng.
- Người chơi chọn 1 công nghệ để nghiên cứu. Mỗi công nghệ cần một số điểm và các công nghệ hoặc kỹ thuật tiên quyết.

| Bậc | Công nghệ | Cần | Điểm | Mở khóa / hiệu ứng |
|---|---|---|---|---|
| 1 (Làng) | Thủy lợi | Làm ruộng | 60 | Mương tưới: ruộng gần nước +25%, miễn hạn hán |
| 1 | Xay xát | Làm ruộng | 60 | Cối xay tay → bột |
| 1 | Xông khói | Đánh cá hoặc Săn bắn | 50 | Nhà xông khói, đồ khô |
| 1 | Gốm | Xây đá | 50 | Chum vại: hỏng ở mọi kho −30% |
| 1 | Thuần dưỡng | Săn bắn | 80 | Chuồng gà, dê; phân bón |
| 2 | Làm bánh | Xay xát | 80 | Lò bánh → bánh mì |
| 2 | Luyện thép | Lò rèn + 20 món sắt | 120 | Lò than, đồ thép |
| 2 | Cày nặng | Thuần dưỡng + Luyện thép | 120 | Cày nhanh gấp 2, ruộng +15% |
| 2 | Nhà chứa lúa cải tiến | Gốm | 60 | Nhà chứa lúa ×0,1 hỏng, +100 chỗ |
| 3 (Thị trấn) | Cối xay gió | Làm bánh | 150 | Xay tự động, không cần người |
| 3 | Luân canh 3 ruộng | Luân canh + Cày nặng | 150 | Bỏ hoang hồi gấp đôi, ruộng +10% |
| 3 | Kiến trúc | Xây đá + Gốm | 150 | Nhà phố, nhà kho lớn |

### 6.3 Nhịp độ dự kiến

| Giai đoạn | Ngày | Thức ăn | Nhà ở và kho | Công cụ |
|---|---|---|---|---|
| Sống sót | 0–20 | Hái lượm, củ cải | Lều, trại đắm tàu | Tay không, công cụ đá đầu tiên |
| Làng sơ khai | 20–60 | Lúa mì, đậu, cá | Chòi, nhà chứa lúa, hầm củ | Bậc 1, bắt đầu có đồ sắt |
| Làng | 60–120 | Bánh mì, đồ khô, trứng | Nhà gỗ, nhà xông khói | Bậc 2, nghiên cứu bậc 1–2 |
| Thị trấn | 120+ | Cối xay gió, 3 ruộng luân canh | Nhà đá, nhà phố | Thép, giáp |

---

## 7. Thay đổi dữ liệu (tóm tắt)

**File mới:** `crops.json`, `techs.json` (gồm cả kỹ thuật và công nghệ, có `kind: technique | research`).

**Cột mới trong file đã có:**
- `resources.json`: `edible`, `nutrition`, `spoil_per_day`, `food_group`.
- `buildings.json`: `upgrades_to`, `upgrade_cost`, `spoil_mult{res}`, `firewood_mult`, `health_regen_bonus`, `unlock_tech`.
- `items.json`: `slot` (tool/weapon/armor), `jobs[]`, `work_mult`, `durability`, `tier`, `workshop`.
- `jobs.json`: `tool_slot`.

**State mới:**
- `Building.crop`: `crop_id, stage, growth, fertility, tended_today`.
- `Item.durability` và `Item.slot`; dân có tối đa 1 món mỗi ô.
- `GameState.progress`: `counters{}`, `unlocked[]`, `research{tech_id, points}`, `knowledge`.

Save lên **v4**, kèm migration: nông trại cũ thành ruộng trồng lúa mì độ màu mỡ 1,0; `res.food` cũ chuyển thành `res.berries`.

## 8. Lộ trình làm (mỗi bước: code, test, chạy thử 8 seed, commit riêng)

| Bước | Nội dung | Điều kiện đạt khi chạy thử |
|---|---|---|
| P1 ✅ | Nhiều loại thực phẩm, hư hỏng, nhà chứa lúa, hầm củ | Không ai chết đói khi chơi cơ bản; mùa đông đầu kho xuống dưới 30% |
| P2 ✅ | Ruộng có vòng đời, bảng cây trồng, độ màu mỡ, sự kiện thời tiết | 1 ruộng nuôi được khoảng 12 người; có kế hoạch luân canh |
| P3 ✅ | Ô công cụ, xưởng mộc, bậc công cụ, độ bền | Có công cụ thì năng suất +25–50%; xưởng luôn có việc |
| P4 ✅ | Kỹ thuật học bằng làm và cây công nghệ, nhà học, tri thức | Kỹ thuật đầu tiên trước ngày 15; công nghệ bậc 1 trước ngày 60 |
| P5 ✅ | Bậc nhà ở, nâng cấp tại chỗ | Nhà đá giảm củi đốt khoảng 40% |
| P6 ✅ | Đánh cá, săn bắn, chăn nuôi | Ăn đa dạng đạt 3 nhóm vào khoảng ngày 40 |
| P7 ✅ | Chế biến: xay xát, làm bánh, xông khói | Bánh mì và đồ khô chiếm ≥ 50% thức ăn mùa đông năm 2 |

### Ghi chú khi làm P2
- Lanh chưa làm (chưa có chỗ dùng sợi), sẽ thêm cùng vải/lưới cá.
- Thu hoạch chỉ vào kho khi còn chỗ; phần còn lại nằm ngoài ruộng, thối 10%/ngày, mất sau 5 ngày.
- Chế độ Auto: chọn cây kịp chín trước mùa đông, tránh lặp cây vụ trước, gieo đậu khi độ màu mỡ < 85%, gieo cây nhanh nhất khi kho còn dưới 8 ngày ăn.
- Tàu đắm có sẵn 60 lúa vì vụ đầu đến khoảng ngày 16–26 (trước đây nông trại ra lúa đều mỗi ngày).
- Tỉ lệ hạn hán 3%/ngày, sâu bệnh 2%/ngày (mùa hạ/xuân), thấp hơn bản nháp để làng 1 ruộng không sụp.

### Ghi chú khi làm P3
- Làm bậc 1 (gỗ/đá, xưởng mộc) và bậc 2 (sắt, lò rèn). Thép (bậc 3, cần than + Luyện thép) và giáp để sang P4/P6.
- Thêm giỏ cho người hái lượm (không có trong bản nháp) vì nông dân rảnh tay đi hái lượm.
- Bộ nông cụ vừa làm nhanh việc ruộng vừa tăng sản lượng gặt theo hệ số công cụ.
- Xưởng không dùng 15 gỗ cuối cùng (để dành củi và sửa nhà). Sửa nhà trả gỗ thay mảnh vỡ tàu.
- Chạy thử: xưởng mộc chỉ bận 6–23% giờ làm với 7 người dùng công cụ, vì lò rèn sớm thay bằng đồ sắt. Chưa đạt "xưởng luôn có việc"; sẽ đạt khi làng đông hơn hoặc thêm đồ mới (cung, lưới, giáp da).

### Ghi chú khi làm P4
- Kỹ thuật đã làm: Làm ruộng (hái 30 quả), Mộc (đốn 60 gỗ), Xây đá (khai thác 60 đá), Luân canh, Thợ lành nghề. Đánh cá và Săn bắn để sang P6.
- Nghiên cứu đã làm: Thủy lợi, Gốm, Nhà chứa lúa cải tiến, Luyện thép (lò than, công cụ thép). Xay xát, Làm bánh, Xông khói, Thuần dưỡng, Cày nặng... làm cùng P6–P7.
- Nhà học mở bằng Xây đá (không chờ lên Làng), giá 15 gỗ + 30 đá vì gỗ luôn khan hơn đá.
- Tri thức chưa chọn nghiên cứu thì được để dành, chọn sau vẫn dùng được.
- Chạy thử: nghiên cứu đầu tiên xong vào ngày 53–85, chỉ 1/8 seed đạt mốc "trước ngày 60" vì kiểu chơi thử thiếu gỗ để xây Nhà học.

## 9. Tooltip NPC (đã làm)
Rê chuột lên một chấm dân thì hiện thẻ gồm: tên, danh hiệu anh hùng, giới tính, tuổi, nguồn gốc, nghề, nghề đang làm tạm (nếu có), việc hiện tại, máu, độ hài lòng, các nhu cầu, vũ khí (sức mạnh, chất lượng), sức mạnh, danh vọng, nhà ở, chỗ làm, tính cách, kỹ năng.
Bảng chọn bên phải dùng chung thẻ này. Từ P3, thẻ sẽ có thêm ô công cụ và giáp kèm độ bền.

## 10. Câu hỏi cần bạn chốt
1. **Ăn đa dạng** (mục 1.3): có làm không?
2. **Nghiên cứu**: dùng cả hai đường (học bằng làm và điểm tri thức), hay chỉ học bằng làm?
3. **Công cụ mòn hỏng** (mục 5.4): có làm không? Mòn hỏng tạo nhu cầu lâu dài nhưng thêm việc quản lý.
4. **Chăn nuôi, đánh cá, săn bắn** (P6): có trong phạm vi lúc này không?
5. **Ruộng**: giữ công trình 3×3 như đề xuất, hay cho người chơi tự vẽ từng ô ruộng tự do (đẹp hơn nhưng nhiều việc hơn)?

### Ghi chú khi làm P5
- Nâng cấp tại chỗ chỉ giữa hai nhà cùng kích thước: Lều → Chòi (1×1), Nhà gỗ → Nhà đá (2×2). Chòi lên Nhà gỗ thì phải xây mới.
- Nhà phố chưa làm vì chưa có tài nguyên sắt; sẽ thêm cùng giai đoạn Thị trấn.
- Chòi và Nhà đá cũng xây mới được (12 gỗ; 45 gỗ + 40 đá).

### Ghi chú khi làm P6 (chăn nuôi)
- Codex chỉ có gà rừng (`tameable`, nuôi từ giai đoạn làng), không có dê, nên chưa có sữa và phân bón.
- Thuần dưỡng là kỹ thuật học bằng làm (săn được 15 thịt), không phải nghiên cứu, vì chưa có kỹ thuật Săn bắn để làm điều kiện trước.
- Gà không tự có: người chăn nuôi bắt gà rừng sống ở vùng đã dọn về chuồng. Bản đồ không có gà rừng gần làng thì chuồng bỏ trống.

### Ghi chú khi làm P7
- Xay xát, Xông khói, Làm bánh là nghiên cứu như bảng công nghệ. Xông khói không đòi kỹ thuật trước vì chưa có kỹ thuật Đánh cá/Săn bắn.
- Cối xay dừng khi kho có 40 bột: bột không ăn được, xay quá tay thì làng mất lương thực (chạy thử từng làm chết đói 11 người).
- Mục tiêu "bánh mì và đồ khô ≥ 50% thức ăn mùa đông năm 2" đạt khoảng 45% (trung vị): quả và rau hỏng nhanh hơn nên được ăn trước, bánh mì thay gần hết phần ngũ cốc. Chưa chỉnh số để ép đạt.
- Cối xay gió (bậc 3) chưa làm.
