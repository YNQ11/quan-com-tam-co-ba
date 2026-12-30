# Quán Cơm Tấm Cô Ba

Game quản lý quán cơm tấm vỉa hè Sài Gòn, chơi ngay trên trình duyệt (máy tính và điện thoại).

**Chơi tại:** https://ynq11.github.io/quan-com-tam-co-ba/

## Cách chơi
- Di chuyển: phím mũi tên / WASD, điện thoại dùng cần gạt.
- Làm: Space hoặc E, điện thoại bấm nút LÀM khi đứng gần trạm hoặc bàn khách.
- Sườn: tủ thịt → lò nướng (đừng để cháy) → nồi cơm. Thêm trứng ở bếp trứng, bì chả ở khay.
- Kệ chờ giữa quầy: đặt tạm 2 món để lấy sau.
- Bưng sai món: khách mất 20% kiên nhẫn. Đổ thùng rác: mất tiền nguyên liệu.
- 4 ca sáng – trưa – chiều mưa – tối khó dần, nâng cấp quán giữa các ca.

## Chơi cùng bạn (2–4 người)
1. Một người bấm **Chơi cùng bạn → Tạo phòng**, nhận mã 4 số.
2. Gửi mã (hoặc nút "Chép link mời") cho bạn bè; mỗi người mở link trên máy mình, nhập mã, bấm **Vào phòng**.
3. Chủ phòng bấm **Mở quán!**. Chủ phòng nên để tab game mở trong suốt ván.

Kết nối trực tiếp giữa các máy (WebRTC) qua máy chủ ghép phòng miễn phí của PeerJS.

## Đồ hoạ
- `dohoa.js`: vật liệu, ánh sáng, bóng tiếp đất, quán tính nhân vật, mức đồ hoạ. `thegioi.js`: nhà phố, xe chạy, chim sẻ, vũng nước.
- Nút **Đồ hoạ** ở màn hình chính: Tự động / Cao / Vừa / Nhẹ. Thử nhanh bằng link: `?dohoa=cao`, `?dohoa=vua`, `?dohoa=nhe`.

## Nguồn
- Mô hình 3D CC0 từ Poly Pizza: Quaternius, Kenney, CreativeTrio, iPoly3D, AliceCassie. Chỉnh sửa trong Blender.
- three.js (MIT), PeerJS (MIT).
