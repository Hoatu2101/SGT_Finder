# SGT Frontier Group Finder 1.1.0

Extension Chrome (Manifest V3) đi tìm group **Facebook** và **LinkedIn**, thêm vào ô của ma trận
**Frontier Expansion** trên Social360 (GB Submit → Frontier Expansion). Theo luồng "Find new groups" của
extension GB Submit, nhưng chỉ lấy group bỏ vào ma trận, không đụng Group Key.

Cần addon `s360_gb_submit` **19.0.6.104.2** trở lên (chống trùng link theo từng ô).

## Cài
1. Chrome → `chrome://extensions` → bật Developer mode → **Load unpacked** → chọn thư mục này.
2. Bấm icon extension → đăng nhập Social360 (nếu trình duyệt đã đăng nhập social360.sge.vn thì vào thẳng).
   Mật khẩu không lưu trong extension.

## Dùng
1. **Chọn ô:** Country, (lọc theo Industry Group), Ngành nghề → bật "Bật đánh dấu group trên Facebook / LinkedIn".
   Popup hiện số nhóm Facebook / LinkedIn đang có trong ô.
2. **Đi tìm:** chọn từ khóa (gợi ý lấy từ Keywords của ngành), tick "Kèm tên Country" nếu cần, mở **Tìm thủ công** và chép link Facebook hoặc LinkedIn để dùng khi cần.
3. **Trên trang kết quả tìm group** (Facebook `/search/groups`, LinkedIn `/search/results/groups`) hoặc **trang group**:
   - Group đã có trong ô: nhãn đỏ **"Đã có trong ô · …"**, khung kết quả viền đỏ.
   - Group chưa có: nút **"+ Thêm vào ô · …"**. Bấm là tạo nhóm trong Kho nhóm với Country / Ngành nghề / Social
     Media của ô, tên nhóm, số thành viên và Công khai / Riêng tư (nếu đọc được trên trang),
     Nguồn crawl = "Extension FE · …".

## LinkedIn (1.1.0)
- Trang group LinkedIn (cả các tab About / Members…): khung **nút cố định ở góc dưới phải** (trên thanh Messaging)
  ghi tên group và nút "+ Thêm vào ô" / nhãn "Đã có trong ô", không phụ thuộc vị trí tiêu đề.
- Nút thêm group hiện trên: kết quả tìm Groups, kết quả tìm "All" (mục Groups), trang danh sách Groups của mình.
- Tên group lấy phần chữ hiển thị (bỏ chữ ẩn "View group page"…).

## 1.1.1
- LinkedIn giao diện tìm kiếm mới (cả thẻ kết quả là một link lớn chứa tên, riêng tư/công khai, số thành viên,
  mô tả, nút "Tham gia"): nhận thẻ này, nút "+ Thêm vào ô" / "Đã có trong ô" nằm ở dòng ngay dưới thẻ
  (không lồng trong link nên bấm không mở trang group). Tên lấy dòng đầu, số thành viên và quyền riêng tư lấy các
  dòng kế, không đọc phần mô tả.
- Trang tìm group / trang group khi extension đang tắt hoặc chưa đăng nhập: hiện hộp nhắc nhỏ ở góc dưới phải
  (bấm × để ẩn).

## Chống trùng
- Link chuẩn hoá giống Odoo: `https://facebook.com/groups/<tên hoặc id>`, `https://linkedin.com/groups/<id>`
  (bỏ www / m., query, dấu / cuối, chữ thường).
- **Trong cùng 1 ô** (Country × Ngành nghề × Social Media) không thêm lại được: extension kiểm tra trước khi thêm,
  Odoo cũng chặn bằng ràng buộc. Cùng group thêm vào **ô khác** vẫn được, nút báo thêm "cũng có ở ô …".
- Giới hạn: Facebook cho 1 group 2 dạng link (tên và ID số). Hai dạng này extension coi là 2 link khác nhau.

## Cấu trúc thư mục

Chọn thư mục gốc chứa manifest.json khi tải tiện ích vào Chrome.

- background/ — Service worker, kết nối Odoo, tìm nhóm, phân loại quốc gia và quản lý hạn mức Gemini.
- popup/ — Giao diện tiện ích, nhập key, chọn ngành và hiển thị kết quả.
- content/ — Mã và kiểu hiển thị trên Facebook và LinkedIn.
- shared/ — Chuẩn hóa liên kết nhóm và xử lý blacklist dùng chung.
- icon/ — Biểu tượng tiện ích.

## Tìm Facebook Group bằng Gemini

1. Tải lại extension ở chrome://extensions và chấp nhận quyền truy cập generativelanguage.googleapis.com nếu Chrome hỏi.
2. Mở popup, đăng nhập Social360. Chọn **Gemini API key**, dán key của bạn và lưu. Key nằm trong chrome.storage.session, được xóa khi đăng xuất từ popup, tải lại extension hoặc kết thúc phiên Chrome.
3. Chọn quốc gia, ngành và số nhóm tối đa ngay trong popup. Mở lại popup để xem tiến trình và kết quả trong phiên Chrome. Đăng nhập Facebook trong cùng hồ sơ Chrome. Extension mở tối đa hai tab tìm kiếm nền lần lượt và đọc thẻ nhóm đang hiển thị. Gemini 3.1 Flash Lite tạo từ khóa và phân loại, mô hình kiểm chứng mặc định là Gemini 3.6 Flash. Google nhận ngữ cảnh tìm kiếm, tên, số thành viên và loại nhóm. Mỗi lượt có tối đa một yêu cầu tạo từ khóa và hai yêu cầu văn bản cho mỗi lô 20 nhóm, cộng tối đa một lần thử lại. Có thể tính phí. Dừng không hủy phí đã phát sinh.
4. Xem link và kiểm tra ngành đề xuất. Nếu đổi ngành, nhóm vẫn được lưu theo quốc gia của lượt tìm. Bấm **Lưu vào Social360** cho từng nhóm. Dữ liệu công khai có thể thiếu hoặc sai, đặc biệt với nhóm riêng tư. Extension không tự đăng nhập Facebook để xác minh.
5. Bấm **Chặn** hoặc dán link vào **Blacklist**. Chọn **Gỡ** để cho phép lại. Danh sách dùng chung cho các tài khoản trên cùng hồ sơ Chrome, chỉ áp dụng cho tìm kiếm AI. Không đồng bộ lên Odoo. Toàn bộ danh sách được lọc cục bộ trước bước kiểm chứng và khi lưu. Link tên và ID của cùng một nhóm vẫn có thể khác nhau.


## Bảo vệ tài khoản Facebook

Tiện ích giới hạn số trang Facebook tự mở trong một phiên Chrome. Mặc định là 30 trang, gồm cả tìm kiếm và Giới thiệu. Bạn có thể chọn 10, 30, 50 hoặc 100 trang trong **Tùy chọn nâng cao**. Mỗi lần chuẩn bị mở trang sẽ dùng một lượt, kể cả khi trang không tải được. Đổi quốc gia hoặc đăng xuất Social360 không đặt lại bộ đếm. Khi hết lượt, tiện ích chỉ xử lý dữ liệu đã đọc. Đây là giới hạn do tiện ích đặt ra, không bảo đảm tài khoản sẽ không bị hạn chế.

Khi nhận ra yêu cầu đăng nhập, xác minh hoặc cảnh báo hạn chế trên thẻ do tiện ích mở, tiện ích dừng tìm. Hãy kiểm tra trực tiếp trên Facebook. Chỉ bấm **Tôi đã kiểm tra Facebook** khi đã xử lý xong. Nút này chỉ gỡ cảnh báo trong tiện ích. Tiện ích không tự đăng nhập, xác minh hoặc tham gia nhóm. Việc nhận diện dựa vào địa chỉ trang và một số thông báo tiếng Việt, tiếng Anh nên có thể bỏ sót.

Bấm **Tạm dừng** để lưu các bước hoàn tất trong bộ nhớ phiên. **Tiếp tục** sử dụng lại dữ liệu của lượt cũ, kể cả khi bạn đã đổi lựa chọn trong cửa sổ tiện ích. Các bước đang dở có thể chạy lại và phát sinh phí Gemini. **Dừng tìm**, đăng xuất Social360 hoặc kết thúc phiên Chrome sẽ xóa dữ liệu tạm dừng.

Khi bật dùng kết quả đã lưu, tối đa 12 trang kết quả gần đây được giữ trong bộ nhớ phiên để tái sử dụng trong 10 phút với cùng tài khoản, từ khóa và số lượng yêu cầu không lớn hơn lần trước. Nếu cần xem dữ liệu mới, hãy tắt tùy chọn này.

## Lọc quốc gia khi tìm bằng Gemini

**Từ khóa đã dùng thành công**. Mỗi nhóm mới lưu thành công từ kết quả tìm kiếm có thông tin truy vấn sẽ cộng một lượt cho cụm từ tìm ra nhóm đó. Nhóm trùng không được tính. Tiện ích giữ tối đa 300 cụm từ gần đây cho mỗi tài khoản trong hồ sơ Chrome. Khi chọn một nước và ngành, bạn có thể bấm một trong bốn cụm từ có nhiều lượt lưu nhất để tìm lại. Nếu các cụm từ này xuất hiện trong danh sách truy vấn mới, tiện ích ưu tiên chúng. Vào **Tùy chọn nâng cao** để xóa lịch sử. Dữ liệu này không đồng bộ giữa các máy.

Với Việt Nam, extension tìm theo cụm từ tiếng Việt không kèm tên nước. Địa danh trong tên hoặc trên thẻ nhóm giúp xác nhận thị trường. Nhóm khớp ngành nhưng thiếu địa danh có thể hiện ở trạng thái Chờ xác nhận, cần xác nhận trước khi lưu. Nút Xét lại nhóm thiếu địa danh dùng tên nhóm đã lưu của ô hiện tại. Với thị trường nước ngoài, Gemini được yêu cầu tạo cụm từ bằng tiếng địa phương theo ngành, cách gọi của người mua bán và địa danh. Địa danh có thể nằm trong tên hoặc trên thẻ nhóm. Riêng ngôn ngữ không đủ để xác nhận quốc gia. Nhóm có địa danh nước khác hoặc được AI xác nhận sai thị trường tự vào Blacklist theo quốc gia đang tìm, áp dụng cho mọi ngành. Mở Blacklist để xem lý do và gỡ từng mục. Nhóm chưa rõ địa điểm, sai ngành hoặc không đạt kiểm chứng nằm trong Blacklist với nhãn Cần kiểm tra, chỉ áp dụng cho ô đang tìm. Bấm liên kết dưới kết quả để xem đúng lượt vừa tìm, chép link hoặc gỡ từng mục. Chặn thủ công áp dụng toàn bộ quốc gia. Đổi quốc gia sẽ ẩn kết quả của nước cũ.


## Lưu hàng loạt

Kiểm tra ngành của từng nhóm rồi bấm **Xác nhận và lưu tất cả vào Odoo** một lần trong popup. Các nhóm đang chờ xác nhận quốc gia được bỏ qua khi lưu hàng loạt. Kiểm tra và xác nhận riêng từng nhóm. Nhóm bị chặn và nhóm đã có trong ô không được tạo lại. Nếu có lỗi, xem lý do dưới nhóm rồi dùng lại nút lưu để thử các mục còn lại.


## Tất cả quốc gia

Chọn Tất cả quốc gia và một ngành để tìm chung trên Facebook. Giới hạn số nhóm áp dụng cho cả lượt tìm. Các truy vấn dùng tiếng Anh và ngôn ngữ của tên ngành. Kết quả phụ thuộc các thẻ Facebook tải được, không bảo đảm bao phủ mọi nước.

Extension so khớp tên nước và địa danh trên thẻ với các quốc gia Social360, rồi đối chiếu hai lượt phân loại của Gemini. Mỗi nhóm cần một quốc gia duy nhất và một ngành được xác nhận. Mục Chưa xếp ô giữ các nhóm thiếu thông tin hoặc có kết quả mâu thuẫn để xem lại, không ghi vào Odoo. Blacklist thủ công, chặn theo nước và kiểm tra trùng theo ô vẫn áp dụng.

Bảng Nhóm tìm được theo quốc gia hiển thị số nhóm mới đã xác định của từng nước trong lượt tìm, sắp xếp từ nhiều đến ít. Bấm vào từng dòng để lọc. Nhóm chưa xếp ô được đếm riêng. Nút lưu hàng loạt chỉ lưu các nhóm đang hiển thị, bỏ qua nhóm đã lưu. Chọn lại Tất cả quốc gia để lưu các nhóm còn lại. Đánh dấu thủ công trên trang mạng xã hội yêu cầu chọn một quốc gia cụ thể.


## Phân quốc gia cho nhóm chưa xếp ô

Khi tìm Tất cả quốc gia, nếu thẻ nhóm chưa đủ địa danh và chưa đủ số nhóm, extension thử đọc mục Giới thiệu trong tab nền. Tối đa số nhóm đã chọn được kiểm tra thêm. Chỉ địa danh nhận diện được chuyển sang bước AI, không gửi toàn bộ giới thiệu. Trường hợp chưa rõ hoặc hai bước AI không đồng ý vẫn cần người dùng kiểm tra.

Chọn nước riêng ở từng dòng hoặc tích nhiều nhóm rồi chọn nước chung. Bấm **Phân quốc gia** để cập nhật thống kê trong phiên. Nhóm được gán thủ công dùng ngành đã tìm làm mặc định. Kiểm tra ngành trước khi bấm **Xác nhận và lưu tất cả vào Odoo**. Khi nâng cấp bằng nút Tải lại tiện ích trong popup, tên và link nhóm chưa xếp được lưu tạm để khôi phục cho đúng tài khoản và ngành.


## Tốc độ tìm kiếm (1.5.0)

| Chế độ | Số truy vấn tối đa | Số tab Giới thiệu cùng lúc | Số trang Giới thiệu tối đa |
|---|---:|---:|---:|
| Nhanh | 2 | 2 | 4 |
| Cân bằng | 4 | 3 | 30 |
| Chuyên sâu | 6 | 3 | 50 |

Mỗi lượt chạy tối đa hai truy vấn Facebook cùng lúc. Tìm theo tất cả quốc gia mới đọc thêm mục Giới thiệu, trong giới hạn số nhóm đã chọn. Các ô đã có trong Odoo và Blacklist được kiểm tra trước khi đọc thêm. Với nhóm chưa xác định được quốc gia, URL từng xuất hiện ở nước khác vẫn có thể được kiểm tra để tránh bỏ sót. Danh sách xem trước cập nhật theo từng đợt và chưa dùng để ghi Odoo.

Cache cục bộ lưu tối đa 750 mục theo tài khoản Social360. Từ khóa dùng lại trong 7 ngày. Địa danh từ Giới thiệu và phân loại đã được xác minh dùng lại trong 24 giờ khi thông tin nhận dạng còn khớp. Không lưu API key hoặc nội dung đầy đủ của mục Giới thiệu trong cache. Bỏ chọn Dùng lại từ khóa và nhóm đã xác minh để tìm mới. Nếu cần kiểm tra số đo, xem tổng thời gian và bốn giai đoạn trong popup.

### Ưu tiên dữ liệu có sẵn

Trong **Tùy chọn nâng cao**, bật **Ưu tiên dữ liệu có sẵn** để đối chiếu nhóm đã xác minh còn hạn trong 24 giờ với các mục bị loại tự động. Tiện ích kiểm tra trùng trên Social360 trước khi gửi ứng viên cho Gemini. Khi tài khoản, quốc gia, ngành, từ khóa, mô hình và dữ liệu nhận dạng khớp, tiện ích có thể dùng lại kết quả xác minh.

Trong bước đối chiếu, tiện ích không mở Facebook để tra cứu nhóm thiếu địa danh. Nhóm đó vẫn được giữ để xem xét sau. Nếu chỉ thiếu một phần, tiện ích tìm bù lần lượt và giảm số lượng yêu cầu theo số nhóm có địa danh đã tìm thấy. Số nhóm cuối cùng có thể thấp hơn mục tiêu sau khi lọc trùng và kiểm chứng.

Khi bật cache, tiện ích xét trước nhóm bị loại ở lượt tìm khác dựa trên ngành và địa danh. Nhóm chặn thủ công, bị chặn ở ô đích hoặc đã có trên Odoo trong cùng ô sẽ bị bỏ qua. Gemini kiểm tra ngành, từ khóa và thị trường khi chưa có kết quả xác minh còn hạn. Chỉ tìm thêm trên Facebook khi thiếu nhóm. Kết quả vẫn cần người dùng xác nhận để lưu Odoo. Có thể tìm một quốc gia hoặc tất cả. Mục cần kiểm tra chỉ được gỡ khỏi ô đích khi đã xác minh đạt. Các ứng viên chưa có cache được kiểm tra theo lô 20 đến khi đủ nhóm hoặc hết ứng viên.
