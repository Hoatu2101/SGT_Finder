# SGT Frontier Group Finder

**Phiên bản 1.6.3** · Tiện ích Chrome của Saigon Trade

Tìm nhóm Facebook và LinkedIn, kiểm tra nhóm đã có và lưu vào **Social360 → GB Submit → Frontier Expansion**. Mỗi nhóm được xếp theo quốc gia, ngành nghề và mạng xã hội. Ba thông tin này xác định một **ô** trong bảng Frontier Expansion.

| Bạn muốn làm gì? | Cách thực hiện | Cần khóa Gemini? |
|---|---|---|
| Tìm và phân loại nhiều nhóm Facebook | [Tìm tự động](#tu-dong) | Có |
| Tự xem kết quả Facebook hoặc LinkedIn rồi thêm từng nhóm | [Tìm thủ công](#thu-cong) | Không |
| Xử lý nhóm chưa rõ quốc gia hoặc lưu nhiều nhóm | [Kiểm tra và lưu](#luu) | Không cần gọi thêm Gemini khi bấm lưu |
| Khắc phục lỗi đăng nhập hoặc tìm kiếm bị treo | [Xử lý sự cố](#su-co) | Không |

## Cài đặt và cập nhật

Bạn cần Chrome 116 trở lên, tài khoản Social360 có quyền truy cập Frontier Expansion và tài khoản mạng xã hội cần tìm. Máy chủ Social360 cần có mô-đun `s360_gb_submit` từ bản `19.0.6.104.2` để kiểm soát liên kết trùng theo từng ô.

1. Mở `chrome://extensions/` trong Chrome và bật **Chế độ dành cho nhà phát triển**.
2. Chọn **Tải tiện ích đã giải nén** (Load unpacked). Chọn thư mục `sgt_group_finder` chứa [manifest.json](manifest.json).
3. Mở tiện ích **SGT Frontier Group Finder**. Nếu Chrome đã đăng nhập [Social360](https://social360.sge.vn/) bằng đúng hồ sơ, tiện ích sẽ dùng phiên đó. Nếu được hỏi, hãy nhập tài khoản và mật khẩu Social360.
4. Kiểm tra xem tên tài khoản, danh sách quốc gia và ngành nghề đã xuất hiện chưa.

**Khi cập nhật mã nguồn**, hãy lưu các kết quả cần giữ trước khi tải lại. Nếu tiện ích hiện nút **Tải lại tiện ích**, dùng nút này để sao lưu tạm các nhóm chưa xếp quốc gia. Nếu không có nút, mở `chrome://extensions/` và bấm biểu tượng tải lại trên thẻ tiện ích. Tải lại các trang Facebook hoặc LinkedIn đang mở và nhập lại khóa Gemini nếu dùng tìm tự động.

<a id="tu-dong"></a>
## Tìm tự động trên Facebook

1. Đăng nhập Facebook trong cùng hồ sơ Chrome với tiện ích.
2. Mở **Kết nối Gemini**, dán khóa API của bạn từ Google AI Studio, bấm **Lưu khóa** rồi **Đóng**.
3. Chọn **Quốc gia**. Dùng **Nhóm ngành** để thu hẹp danh sách, sau đó chọn **Ngành nghề**.
4. Nhập từ khóa hoặc chọn một gợi ý. Bấm **Gợi ý AI** để nhận từ khóa phù hợp với thị trường. Khi đổi nhóm ngành, hãy kiểm tra lại từ khóa trước khi tìm.
5. Chọn **Chế độ tìm** và **Số nhóm tối đa**. Lần đầu, bạn có thể thử **Cân bằng** với **5 nhóm**.
6. Bấm **Tìm tự động trên Facebook với Gemini**. Xem tiến độ trong cửa sổ tiện ích. Bạn có thể mở lại cửa sổ để xem trạng thái trong phiên Chrome.
7. [Kiểm tra kết quả và lưu vào Social360](#luu). Danh sách xem trước trong lúc tìm chưa được ghi vào hệ thống.

**Ví dụ tìm ở Thái Lan.** Chọn Thái Lan, chọn ngành linh kiện điện tử rồi bấm **Gợi ý AI**. Bạn có thể chọn một cụm tiếng Thái như `อะไหล่อิเล็กทรอนิกส์`. Tiện ích dùng từ khóa bản địa và địa danh để tìm, giữ nguyên IP và cài đặt Facebook. Ngôn ngữ của tên nhóm chưa đủ để xác nhận quốc gia.

Với Việt Nam, tiện ích ưu tiên cụm từ tiếng Việt và bỏ tên nước khỏi truy vấn. Với **Tất cả quốc gia**, tiện ích dùng tiếng Anh và ngôn ngữ của tên ngành. Số nhóm tối đa áp dụng cho toàn bộ lượt tìm. Kết quả phụ thuộc vào những nhóm Facebook hiển thị cho tài khoản của bạn.

### Chọn phạm vi tìm

| Chế độ | Số truy vấn tối đa | Số trang Giới thiệu tối đa | Số trang Giới thiệu đọc cùng lúc |
|---|---:|---:|---:|
| Nhanh | 2 | 4 | 2 |
| Cân bằng | 4 | 30 | 3 |
| Chuyên sâu | 6 | 50 | 3 |

Khi tìm tất cả quốc gia mà chưa đủ nhóm, tiện ích có thể đọc thêm trang Giới thiệu để xác định địa danh. Số trang đọc thêm còn phụ thuộc vào số nhóm đã chọn và số lượt còn lại trong chu kỳ. Xem các giá trị trong [cấu hình tìm kiếm](background/search-tools.js).

### Ưu tiên dữ liệu có sẵn

Trong **Tùy chọn nâng cao**, tùy chọn này được bật mặc định. Tiện ích thực hiện lần lượt các bước sau.

1. Tìm nhóm đã xác minh còn hạn và xét lại những nhóm từng bị loại tự động ở lượt khác. Bỏ qua nhóm chặn thủ công và nhóm bị chặn ở quốc gia đích.
2. Đối chiếu với Social360 để loại nhóm đã có trong cùng ô. Bước này không mở trang Facebook để tra cứu nhóm thiếu địa danh.
3. Dùng lại kết quả xác minh phù hợp. Với ứng viên cần kiểm tra lại, Gemini đối chiếu ngành, từ khóa và quốc gia.
4. Khi đã đủ nhóm, trả kết quả ngay. Nếu còn thiếu, tìm bổ sung trên Facebook.

Ví dụ, bạn yêu cầu 30 nhóm và có sẵn 25 nhóm đạt yêu cầu. Tiện ích sẽ tìm thêm 5 nhóm. Sau khi lọc trùng và kiểm chứng, tổng số có thể thấp hơn 30. Tắt tùy chọn này nếu muốn tìm mới. Danh sách chặn vẫn được áp dụng.

<a id="luu"></a>
## Kiểm tra và lưu kết quả

| Tình huống | Thao tác |
|---|---|
| Nhóm đã xác định được quốc gia | Kiểm tra ngành rồi bấm **Lưu vào Social360**. Nếu đổi ngành, hãy xác nhận lại khi được hỏi. |
| Nhóm chờ xác nhận quốc gia | Kiểm tra nhóm trên Facebook rồi bấm **Xác nhận quốc gia** và xác nhận lưu từng nhóm. Lưu hàng loạt bỏ qua các nhóm này. |
| Nhóm chưa xếp khi tìm tất cả quốc gia | Chọn nước ở từng dòng hoặc tích nhiều nhóm và chọn nước chung. Bấm **Phân quốc gia**, kiểm tra lại ngành rồi bấm lưu. |
| Chỉ muốn lưu nhóm của một nước | Chọn nước trong **Nhóm tìm được theo quốc gia**, kiểm tra các dòng đang hiển thị rồi bấm **Xác nhận và lưu nhóm đang lọc**. |
| Muốn lưu tất cả nhóm đủ điều kiện | Kiểm tra ngành từng dòng rồi bấm **Xác nhận và lưu tất cả vào Odoo**. Xem số nhóm đã lưu, bị trùng và gặp lỗi. |

**Phân quốc gia** cập nhật kết quả trong phiên. Chỉ thao tác lưu mới tạo bản ghi trong Social360. Nếu có dòng lỗi, kiểm tra lý do bên dưới dòng đó rồi thử lưu lại các mục còn lại.

### Nhóm bị chặn

Mở **Nhóm bị chặn** để xem lý do, chặn bằng đường dẫn hoặc bấm **Gỡ** để xét lại. Danh sách này áp dụng cho tìm tự động và được dùng chung giữa các tài khoản trên cùng hồ sơ Chrome.

- **Chặn thủ công** áp dụng cho mọi quốc gia và ngành.
- **Sai quốc gia** loại nhóm khỏi mọi ngành tại nước đang tìm. Nhóm vẫn có thể phù hợp với nước khác.
- **Cần kiểm tra** áp dụng cho cặp quốc gia và ngành đang xét. Tiện ích có thể xét lại khi có đủ bằng chứng.

<a id="thu-cong"></a>
## Tìm thủ công trên Facebook và LinkedIn

1. Chọn **một quốc gia cụ thể** và ngành nghề. Bật **Hiện nút thêm nhóm trên Facebook và LinkedIn**.
2. Nhập từ khóa. Mở **Tìm thủ công qua Facebook hoặc LinkedIn** và chọn có kèm tên quốc gia hay không.
3. Bấm **Sao chép link Facebook** hoặc **Sao chép link LinkedIn**. Dán đường dẫn vào thanh địa chỉ Chrome và nhấn Enter.
4. Trên kết quả hoặc trang nhóm, kiểm tra quốc gia và ngành ghi trên nút. Bấm **+ Thêm nhóm** để lưu ngay. Nhãn **Đã lưu** cho biết nhóm đã có trong ô đang chọn.

Trên LinkedIn, nút có thể nằm ở góc dưới bên phải trang nhóm, phía trên khung nhắn tin. Nếu trang đã mở trước khi cài hoặc cập nhật tiện ích, hãy tải lại trang.

**Quy tắc chống trùng.** Tiện ích chuẩn hóa đường dẫn, bỏ phần theo dõi và dấu gạch chéo cuối. Một liên kết chỉ được lưu một lần trong cùng ô nhưng có thể thuộc nhiều ô. Facebook có thể cấp cả đường dẫn theo tên và theo ID cho cùng một nhóm. Hai đường dẫn này vẫn có thể bị xem là hai nhóm khác nhau.

## Bảo vệ tài khoản và điều khiển lượt tìm

Bạn có **30 lượt mở trang Facebook tự động trong 10 phút**. Bộ đếm bắt đầu từ lượt đầu tiên và đặt lại sau 10 phút, kể cả khi còn lượt. Nếu dùng hết ở phút thứ 8, bạn chỉ cần chờ 2 phút. Mỗi trang tìm kiếm hoặc Giới thiệu tính một lượt, kể cả khi tải thất bại. Số lượt và thời điểm đặt lại được lưu theo hồ sơ Chrome. Đóng trình duyệt, đổi quốc gia hoặc đăng xuất Social360 không đặt lại bộ đếm.

Khi hết lượt, bấm **Tìm trong dữ liệu có sẵn**. Tiện ích vẫn đối chiếu với Social360 và dùng Gemini để kiểm tra nhóm nếu cần. Bạn vẫn cần khóa Gemini và có thể phát sinh phí. Tiện ích không mở thêm trang Facebook. Khi hết chu kỳ 10 phút, bạn có lại 30 lượt. Bấm tìm để bắt đầu lượt mới. Tiện ích không tự chạy lại. Nếu Facebook yêu cầu xác minh, cảnh báo vẫn được giữ cho đến khi bạn kiểm tra tài khoản.

| Nút | Tác dụng |
|---|---|
| **Tạm dừng** | Giữ các bước đã hoàn tất trong bộ nhớ phiên Chrome. |
| **Tiếp tục** | Dùng lại lựa chọn và dữ liệu của lượt đã tạm dừng. Bước đang dở có thể chạy lại và phát sinh phí. |
| **Dừng tìm** | Hủy lượt hiện tại, dừng đồng hồ và cho phép tìm mới. Kết quả đã ghi vào Social360 vẫn được giữ. |

Khi nhận ra cảnh báo đăng nhập, xác minh hoặc hạn chế truy cập, tiện ích dừng tìm. Hãy mở Facebook và làm theo hướng dẫn trên tài khoản. Chỉ bấm **Tôi đã kiểm tra Facebook** sau khi vấn đề đã được giải quyết. Nút này chỉ gỡ cảnh báo của tiện ích.

Giới hạn trên do tiện ích đặt ra. Việc phát hiện cảnh báo dựa vào địa chỉ trang và một số thông báo tiếng Việt, tiếng Anh nên có thể bỏ sót. Tiện ích không tự tham gia nhóm và không bảo đảm tài khoản sẽ tránh được mọi hạn chế.

## Dữ liệu và chi phí

| Nơi lưu hoặc nhận | Dữ liệu |
|---|---|
| Social360 | Thông tin đăng nhập khi xác thực. Khi lưu nhóm, hệ thống nhận tên, liên kết, quốc gia, ngành, mạng xã hội, nguồn và thông tin thành viên hoặc quyền riêng tư nếu có. Tiện ích không lưu mật khẩu. |
| Google Gemini | Ngữ cảnh ngành, quốc gia, từ khóa, tên nhóm, địa danh, số thành viên và loại nhóm tùy bước xử lý. Tiện ích chỉ dùng địa danh nhận diện được từ trang Giới thiệu cho bước kiểm chứng. |
| Bộ nhớ phiên Chrome | Khóa Gemini, tiến trình và dữ liệu tạm dừng. Khóa bị xóa khi đăng xuất từ tiện ích, tải lại tiện ích hoặc kết thúc phiên. Tối đa 12 trang kết quả gần đây được dùng lại trong 10 phút. |
| Bộ nhớ cục bộ của hồ sơ Chrome | Lựa chọn tìm kiếm, danh sách chặn, lịch sử từ khóa và dữ liệu kiểm chứng. Từ khóa tạo sẵn có thể dùng lại trong 7 ngày, địa danh và kết quả kiểm chứng trong 24 giờ. |

Tiện ích ghi nhớ tối đa 300 từ khóa từng giúp lưu nhóm mới cho mỗi tài khoản Social360 trên hồ sơ Chrome. Khi chọn quốc gia và ngành, bạn có thể dùng lại tối đa 4 gợi ý có nhiều lượt lưu nhất. **Tùy chọn nâng cao → Xóa lịch sử từ khóa của tôi** xóa thống kê cá nhân trên trình duyệt này và giữ nguyên nhóm đã lưu trên Social360.

Gemini có thể tính phí cho việc gợi ý, phân loại và kiểm chứng. Tiện ích xử lý tối đa 20 nhóm mỗi lô. Dừng tìm không hoàn lại chi phí cho yêu cầu đã gửi. Không đưa khóa Gemini hoặc mật khẩu vào mã nguồn, ảnh chụp lỗi hay tệp chia sẻ.

<a id="su-co"></a>
## Xử lý sự cố

| Dấu hiệu | Cách xử lý |
|---|---|
| Không kết nối được Social360 | Mở Social360 trong cùng hồ sơ Chrome để kiểm tra kết nối rồi bấm **Thử kết nối lại**. |
| Đã đăng nhập nhưng chưa có danh mục | Bấm **Thử kết nối lại**. Nếu vẫn thiếu danh mục, nhờ quản trị viên kiểm tra quyền truy cập và cấu hình quốc gia, ngành, mạng xã hội. |
| Tiện ích nền không phản hồi | Bấm **Tải lại tiện ích** hoặc tải lại từ `chrome://extensions/`. Kiểm tra phiên bản 1.6.3 và nhập lại khóa Gemini. |
| Đứng ở bước 4/4 hoặc đồng hồ vẫn chạy | Bấm **Dừng tìm**. Khi cửa sổ đang mở, tiện ích kiểm tra tiến trình nền mỗi 15 giây. Nếu tiến trình bị ngắt, bạn có thể bắt đầu lượt mới. |
| Gemini báo giới hạn yêu cầu | Chờ hết thời gian đếm ngược. Nếu lỗi lặp lại, kiểm tra hạn mức và mô hình trong Google AI Studio. |
| Không thấy nút thêm nhóm | Chọn một nước cụ thể, kiểm tra đăng nhập và bật hiển thị nút thêm nhóm. Tải lại trang mạng xã hội. |
| Ít kết quả hơn mong muốn | Thử từ khóa bản địa khác, kiểm tra nhóm bị chặn, nhóm đã lưu và số trang tự động còn lại. |

## Dành cho người phát triển

Tiện ích dùng Manifest V3 và được tải trực tiếp từ thư mục mã nguồn. Không cần bước biên dịch để cài vào Chrome.

| Thư mục | Chức năng |
|---|---|
| [background](background/) | Kết nối Social360, điều phối tìm kiếm, kiểm chứng, giới hạn trang và xử lý dừng. |
| [popup](popup/) | Đăng nhập, chọn thị trường, điều khiển tìm kiếm và duyệt kết quả. |
| [content](content/) | Đọc thông tin nhóm và hiển thị nút thêm nhóm trên Facebook, LinkedIn. |
| [shared](shared/) | Chuẩn hóa liên kết, quản lý danh sách chặn và lịch sử từ khóa. |
| [tests](tests/) | Kiểm thử luồng tìm kiếm, đăng nhập và điều khiển tiến trình bằng dữ liệu giả lập. |

Chạy từ thư mục chứa `manifest.json` bằng Node.js có hỗ trợ `node:test`.

```sh
node --test tests/market-search.test.js tests/popup-login.test.js
```

Kết quả đạt khi báo cáo hiển thị `fail 0`. Các bài kiểm thử dùng dữ liệu giả lập. Khi kiểm tra trực tiếp trên Chrome, hãy thử đăng nhập, tìm một nhóm, dừng ở bước kiểm chứng và mở lại tiện ích. Chỉ bấm lưu khi muốn tạo bản ghi thật trên Social360.
