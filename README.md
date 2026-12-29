# Tính Giá Nhập Hàng Trung Quốc → Việt Nam (nhanhorder.com)

Ứng dụng web tĩnh (HTML / CSS / JavaScript thuần) tính giá nhập từng sản phẩm từ Trung Quốc về Việt Nam theo đúng bảng giá & chính sách kho `nhanhorder.com`:

- **Tiền hàng trên web & Ship nội địa TQ** quy đổi theo tỷ giá NDT (`¥ → đ`).
- **Phí mua hàng (dịch vụ)** 5 bậc (`3%` → `0%` miễn phí đơn `≥ 300tr`, làm tròn tối thiểu `10.000đ`).
- **Phí cân nặng TQ → VN** tuyến **Hà Nội** & **TP.HCM** cho cả **Order** và **Ký gửi (Bằng Tường)**, hỗ trợ cân nặng quy đổi `D × R × C / 7.000` và làm tròn tối thiểu `0,5 kg`.
- **7 cấp Khách hàng thân thiết** (chiết khấu dịch vụ, kiểm đếm, cước cân nặng và % đặt cọc).
- **Dịch vụ tùy chọn**: Kiểm đếm 5 bậc, Đóng gỗ (`20¥ + 0,8¥/kg`), Chống sốc (`5¥ + 0,68¥/kg`).
- **Copy kết quả** và **Xuất file Excel (.csv UTF-8)**.

## Chạy local / Kiểm thử

- Mở trực tiếp `index.html` trên trình duyệt.
- Chạy kiểm thử bộ máy tính giá: `node pricing-engine.test.js`.
