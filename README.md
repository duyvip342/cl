# Web hosting cố định

## Reporter và trạng thái acc

Script quét kho: https://github.com/duyvip342/ps99-tracker . Script chọn dữ liệu được gửi; Setting web chỉ lọc dữ liệu đang có để hiển thị. Không tự điều khiển script từ web.

Report hỗ trợ `tracking={intervalSeconds,groups}`. Nhóm Pet bật cần rules có class/name/rarities; các nhóm Item/Potion/Enchant bật cần class/name/level. Dùng all thay cho giá trị bỏ trống trong reporter. Nhóm tắt không ghi đè dữ liệu cũ của nhóm đó. Item gửi kèm sourceClass và itemId riêng; id chỉ là ID ảnh. Web phân biệt ID, size, tier, biến thể và rarity khi gộp, kể cả hai pet dùng chung thumbnail.

Account xếp theo username. Nhịp thực tế dựa trên hai thời điểm server nhận gần nhất; quá hai nhịp không gửi sẽ Offline. Lần đầu dùng interval khai báo làm mốc tạm và báo đang đo. Bộ lọc web vẫn lưu riêng trên thiết bị. Inventory hiển thị đầy đủ class/variant/rarity/tier; Statistics có thiết lập bật/tắt từng bảng riêng.

Hàng chấm ở đáy thẻ hồ sơ biểu thị Online/Offline. Account hiển thị đầy đủ Pet/Item/Potion/Enchant đã nhận của acc đang chọn, không dùng bộ lọc Setting của tab Inventory và không hiện cấu hình reporter. Font Fredoka One theo mẫu hồ sơ. Bấm pet để xem tất cả acc đã báo cáo sở hữu đúng pet/biến thể đó và số lượng từng acc; bấm tên để mở Account. Delete account cần xác nhận, xóa kho/stats/lịch sử đã lưu; không chặn lần gửi sau. Nếu reporter vẫn chạy, acc có thể xuất hiện lại ở báo cáo kế tiếp. Cả hosting và server Node hỗ trợ thao tác này.

Đã kiểm tra trên giao diện với ba acc giả lập riêng: Huge tổng17, Golden2, TitanicRainbow3, GargantuanShinyRainbow1; Normal+BestDamage không cộng trùng; Coins Potion III5/all27; StrongPetsIII4; RAP tổng10620, xếp M8100>Z1510>A1010; Huge/h và damage theo dữ liệu fixture, Account A Offline khi dừng riêng A và M vẫn Online. Dữ liệu fixture đã được dọn. Chưa xác minh việc đọc kho Roblox thật vì phiên MCP không có kết nối client.

**https://ps99.duyvip453.workers.dev**

Bản hosting chạy trên Cloudflare Workers + SQLite Durable Object. PC/điện thoại mở trực tiếp URL này, không cần Termux hoặc tunnel. Username admin, dùng mật khẩu riêng đã được cấp; source không chứa mật khẩu hoặc writeToken. API script: POST /api/report với Bearer writeToken của **bản hosting** (khác khóa tự sinh trên Termux). Dữ liệu acc của bản hosting được giữ trong Cloudflare, không nằm trong GitHub hoặc máy cloud phone. Dữ liệu cũ ở Termux không bị xóa và chưa tự chuyển lên hosting.

Triển khai thay đổi hosting bằng `npm run deploy:cloud` sau khi build giao diện nếu có sửa UI; giữ cấu hình secrets và DO namespace. Push GitHub đơn thuần chưa tự deploy hosting, chưa thiết lập CI/Cloudflare Builds. Tự update Termux bên dưới chỉ áp dụng bản chạy local cũ.

Secrets DASH_PASSWORD và REPORT_TOKEN đặt qua Wrangler secret. Không upload cloud-secrets.json, cloud-credentials.json hay .dev.vars. Có thể xóa file secrets import sau khi deploy; credentials cần lưu riêng an toàn để dùng script gửi dữ liệu. Không mua tên miền hoặc đổi gói thanh toán khi triển khai bản này; quota tài khoản Cloudflare vẫn áp dụng.

Đã kiểm tra hosting thực tế: HTTPS health200, ẩn danh401, trang đăng nhập đúng200, assets JS/CSS200, gửi test JSON200, đọc SQLite đúng, xóa riêng test record200. Không coi đây là test mọi chức năng Roblox/script chưa viết.

---

# Một lệnh chạy web công khai và tự cập nhật

Bản hiện tại chỉ công bố link sau khi HTTPS `/api/health` trả đúng mã ngẫu nhiên của phiên web này. Có URL nhưng DNS chưa hoạt động sẽ không được báo sẵn sàng. Không truy cập được trong 90 giây hoặc tunnel ngắt: tự tạo lại, luân phiên HTTP2/QUIC và dùng IPv4. Sau khi sẵn sàng, kiểm tra lại mỗi 30 giây, lỗi liên tiếp 3 lần thì tự phục hồi. Giữ web local và updater chạy trong lúc thử lại.

Lệnh khởi động tự dừng dashboard cũ nếu xác minh đúng PID và script thuộc cache của launcher. Không dừng chương trình khác hoặc xóa dữ liệu. Gõ `l` rồi Enter để xem link **đã kiểm tra**; gõ `p` rồi Enter để xem password riêng (không chia sẻ ảnh này), username admin. Gõ `a` rồi Enter để dừng tất cả. Không cần chạy lệnh kiểm tra bằng tay.

Mạng hoặc Cloudflare không truy cập được thì launcher tiếp tục chờ/thử lại, không thể bảo đảm kết nối bên ngoài luôn hoạt động. Mã đã test local và ghi rõ giới hạn kiểm tra; không coi test trên PC là kết quả trên Android.

```sh
pkg update -y && pkg install -y nodejs-lts git curl cloudflared && curl -fsSL "https://raw.githubusercontent.com/duyvip342/cl/main/start.sh" -o "$TMPDIR/ps99-start.sh" && bash "$TMPDIR/ps99-start.sh" duyvip342/cl main
```

- Giữ Termux chạy. Không trở về dấu nhắc là bình thường: web đang phục vụ, không phải bị treo. Trạng thái nhắc lại mỗi 30 giây; ẩn log kiểm tra Cloudflare thông thường.
- `l` rồi Enter: hiện riêng link HTTPS. `a` rồi Enter hoặc Ctrl+C: dừng web/tunnel/updater. Dữ liệu acc và khóa giữ nguyên tại ~/.ps99-dashboard.
- Mỗi 60 giây kiểm tra commit GitHub. Tải worktree tạm, kiểm tra cú pháp runtime và assets trong index.html trước khi đổi source. Không có cập nhật thì không restart. Lỗi tải/kiểm tra: giữ bản hiện tại, thử lại sau.
- Có source mới hợp lệ: tự chuyển và khởi động lại cả web/tunnel; link trycloudflare có thể đổi. Nếu bản mới lỗi ngay khi khởi động, thử quay về commit trước và tránh thử lại commit đã lỗi trong cùng phiên. Không chạy npm hoặc xóa dữ liệu acc. Rollback source không đảo ngược migration dữ liệu do source tương lai có thể thực hiện.
- Chỉ cập nhật app; không tự nâng cấp Node/Termux/cloudflared. Đóng Termux hoặc Android tắt tiến trình thì web dừng, updater không chạy nữa.
- Quick Tunnel không cho chọn tên link. Muốn link ngắn/cố định cần tên miền riêng và tunnel cố định. Gõ l để hiện link cho dễ copy.
- Đã kiểm tra Git update local, candidate lỗi bị từ chối, server/stop/persistence. Chưa test tự cập nhật trực tiếp trên Android. Chạy launcher mới một lần để bật tính năng; trang trình duyệt đang mở có thể cần refresh sau khi source đổi.

---

# Chạy/cập nhật bằng một lệnh Termux

Upload **nội dung** thư mục này lên gốc repo GitHub public của bạn, bao gồm `site/`, `public/`, `start.sh`, `run.mjs` và các file nguồn. Không upload node_modules hoặc dữ liệu acc.

Thay `duyvip342/cl` bằng repo thực tế ở cả hai vị trí dưới đây, nhánh mặc định `main`:

```sh
pkg update -y && pkg install -y nodejs-lts git curl cloudflared && curl -fsSL "https://raw.githubusercontent.com/duyvip342/cl/main/start.sh" -o "$TMPDIR/ps99-start.sh" && bash "$TMPDIR/ps99-start.sh" duyvip342/cl main
```

Mỗi lần chạy lệnh: tải launcher, clone source mới từ GitHub vào thư mục tạm, rồi chạy bản đã build trong `site/` và Cloudflare tunnel. Chờ dòng LINK WEB MO TREN MAY KHAC rồi mở URL HTTPS đó trên máy bất kỳ. Không cần phiên Termux thứ hai để chạy tunnel. Không cần npm install trên điện thoại. Nếu tải thất bại, lệnh dừng, không âm thầm chạy bản cũ. Giao diện sửa trên PC phải được build lại và upload cả site.

**Dừng:** gõ `a` rồi Enter ngay trong Termux đang chạy. Ctrl+C cũng dừng. Launcher dừng cả tiến trình web và tunnel, giải phóng lock và dọn source tạm. Không có nút dừng trên web. Không cần xóa/cài lại Termux. Nếu mở thêm launcher khi một bản đang chạy cùng thư mục dữ liệu, bản thứ hai sẽ báo lỗi thay vì chạy chồng.

**Chạy lại:** dùng lại chính lệnh trên để lấy source mới. Dữ liệu và khóa vẫn ở `~/.ps99-dashboard/`, dùng tiếp định dạng cũ, không xóa hoặc reset. Đổi máy thì dữ liệu không tự đồng bộ: cần sao lưu/chuyển thư mục này riêng. Đừng xóa thư mục đó hoặc dữ liệu ứng dụng Termux. Biến PS99_DIR nếu dùng cần trỏ tới nơi lưu cố định ngoài source.

Mở http://127.0.0.1:3000. Username admin; mật khẩu đọc tại `~/.ps99-dashboard/credentials.json` trên thiết bị riêng. Không đưa file này lên GitHub. Launcher tự mở tunnel để truy cập từ máy khác; link trycloudflare thay đổi mỗi lần khởi động. Dữ liệu không phụ thuộc link. Launcher không dừng script Roblox từ xa. Nếu tự chạy thêm tunnel riêng, tunnel đó vẫn cần dừng riêng. PS99_TUNNEL=0 trước bash start.sh chỉ chạy local.

Giới hạn: dành cho Termux Android hỗ trợ các gói nodejs-lts/git/curl; không thể bảo đảm chạy trên mọi thiết bị hoặc khi Android đã tắt Termux. Bản này đã kiểm tra local trên Windows, chưa chạy trên điện thoại Termux.

---

# PS99 Dashboard

Web cá nhân chạy trên Termux bằng Node.js. Script tự quyết định mục cần gửi và chu kỳ gửi. Server lưu một file JSON cho mỗi username, tự phân loại kho, cộng số lượng, tính bảng xếp hạng và trả dữ liệu cho trình duyệt. Không có script Roblox trong repo.

## Chạy bản có sẵn

Giữ cả thư mục `site/` khi đưa lên GitHub. Sau khi tải repo về thư mục riêng của Termux, mở thư mục có `server.js`. Cài Node.js LTS một lần nếu máy chưa có.

```sh
pkg install nodejs-lts
node server.js
```

Nếu có npm, `npm start` cũng chạy được. Bản dựng sẵn dùng Node.js 22.12+ và không cần cài thư viện chạy server. Chỉ chạy một tiến trình server cho mỗi thư mục dữ liệu.

Mở http://127.0.0.1:3000 trên máy chạy server. Lần đầu, server tự tạo hai khóa ngẫu nhiên. Mở một phiên Termux khác để đọc trên máy riêng.

```sh
cat ~/.ps99-dashboard/credentials.json
```

- Đăng nhập bằng username `admin` và giá trị `password`.
- Chỉ script dùng `writeToken`. Ai có khóa này có thể ghi đè dữ liệu mọi acc. Không đưa khóa vào GitHub, ảnh chụp, URL hay code công khai.
- Không cần mật khẩu hay cookie Roblox. Chỉ gửi dữ liệu bạn muốn thống kê.
- Dữ liệu ở `~/.ps99-dashboard/accounts/<username-viết-thường>.json`. Sao lưu thư mục này riêng. Đổi biến môi trường `PS99_DIR` để chọn nơi lưu khác, nên đặt ngoài repo.
- Server chỉ lắng nghe trên loopback. Để mở từ máy khác, cần đường HTTPS trỏ đến cổng 3000. Không mở cổng HTTP trực tiếp ra Internet. Ví dụ dùng [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) để thử trong phiên Termux thứ hai nếu máy hỗ trợ cloudflared.

```sh
pkg install cloudflared
cloudflared tunnel --url http://127.0.0.1:3000
```

URL thử có thể thay đổi sau mỗi lần chạy. Khi dùng lâu dài nên cấu hình hostname ổn định. Termux và đường kết nối phải còn hoạt động. Chạy trực tiếp node server.js không tạo tunnel; launcher start.sh ở đầu trang đã tự tạo tunnel, không cần chạy lại bước này. Không dùng GitHub Pages để chạy Node.js.

## Giao thức nhận dữ liệu

Gửi `POST /api/report` với `Content-Type: application/json` và `Authorization: Bearer <writeToken>`. Ví dụ tối thiểu gửi hai chỉ số bất kỳ. Tên chỉ số trùng nhau được cộng trên trang Statistics, giá trị từng acc ở Account.

```json
{"user":"YourUsername","stats":{"Diamonds":12500,"Keys":7}}
```

Ví dụ chỉ cập nhật nhóm Pet và Potion, giữ nguyên Item và Enchant.

```json
{
  "user":"YourUsername",
  "groups":{
    "Pet":[{"name":"Huge Cosmic Axolotl","qty":2,"variant":"Normal"}],
    "Potion":[{"name":"Coins","level":2,"qty":4}]
  },
  "hugeTotal":12
}
```

- Chỉ bắt buộc `user` hoặc `name` là username Roblox. Tài khoản được nhận diện không phân biệt hoa thường. Trường lạ ngoài hợp đồng sẽ bị bỏ qua.
- `stats` là bảng tối đa 64 chỉ số số học. Mỗi lần gửi thay cả bảng stats của acc đó. Bỏ qua trường này nếu muốn giữ bảng cũ. Không gửi số tăng thêm thay cho số hiện tại.
- `groups` nhận các khóa Pet, Potion, Enchant, Item. Mỗi nhóm có mặt thay trọn nhóm đó. Gửi mảng rỗng để xóa riêng nhóm. Không gửi đồng thời `groups` và `items`.
- `items` là cách thay toàn bộ kho. Ví dụ `{"user":"YourUsername","items":[{"class":"Huge","name":"Cat","qty":2}]}`. Dùng `type` hoặc `class` cho từng dòng. Huge, Titanic, Gargantuan được hiểu là Pet. Class khác ngoài bốn nhóm được đưa vào Item. Gửi `items: []` sẽ xóa toàn bộ kho acc đó.
- Mỗi dòng có `name`, `qty` mặc định 1. Có thể kèm `size`, `variant`, `level` dạng số, `rarity`, `category`, `power`, `rap` mỗi đơn vị và `id` là ID ảnh Roblox nếu biết. Không gửi file ảnh. Các biến thể pet gồm Normal, Golden, Rainbow, Shiny, Shiny Golden và Shiny Rainbow. Tối đa 5.000 dòng/acc và 2 MiB/bản tin.
- `sentAt` tùy chọn, là thời gian Unix mili giây. Nếu bỏ qua, server dùng giờ nhận. Gửi kèm thời gian để tránh bản cũ ghi đè bản mới. Mỗi bản phải mới hơn lần trước của cùng acc.
- `hugeTotal` tùy chọn, là bộ đếm tích lũy Huge cày được. Lần đầu làm mốc. Huge/h cộng phần tăng giữa các báo cáo trong 60 phút vừa qua theo giờ nhận. Nếu giảm coi như đặt lại mốc. Độ chính xác phụ thuộc tần suất gửi. Không suy ra từ giao dịch hay tổng số pet đang sở hữu.
- Có thể gửi `displayName`, `rank`, `joined`. Thiếu RAP hoặc Huge/h thì bảng tương ứng chờ dữ liệu. RAP Top cộng giá trị các pet có giá.
- Thành công trả 200. Lỗi 400 sai nội dung, 401 sai khóa, 409 bản tin trùng hoặc cũ, 413 quá lớn, 415 sai Content-Type. Bản ghi bị từ chối không thay thế file cũ.
- `GET /api/state` dùng tài khoản xem web. Web kiểm tra thay đổi mỗi 5 giây. Cài đặt bộ lọc chỉ lưu trong trình duyệt và không điều khiển script.

## Tra ảnh và RAP

Username được gửi đến API công khai Roblox để tra user ID và avatar. Danh mục BIG Games hỗ trợ Pets, MiscItems, Enchants, Potions. Ảnh và giá có thể đến sau dữ liệu, dùng ảnh nhóm khi chưa tìm được. Tên ngoài danh mục hoặc biến thể đặc biệt có thể cần ID ảnh và RAP từ script. Đặt `PS99_OFFLINE=1` để tắt mọi tra cứu bên ngoài của backend. Mã nguồn tham khảo [Roblox Users](https://create.roblox.com/docs/cloud/reference/domains/users), [Roblox Thumbnails](https://create.roblox.com/docs/cloud/reference/domains/thumbnails) và [BIG Games API](https://github.com/BIG-Games-LLC/ps99-public-api-docs).

## Phát triển

```sh
npm ci
npm run build
npm test
npm start
```

Chạy build trên PC sau khi sửa React và cập nhật cả `site/` trên GitHub. `npm run dev` tại cổng 5173 chỉ xem giao diện trống. Dùng cổng 3000 để kiểm tra dữ liệu. Bộ test dùng thư mục tạm và không gửi dữ liệu thật.

Ảnh game thuộc chủ sở hữu tương ứng. Một số biểu tượng giao diện lấy từ Everline theo mẫu thiết kế. Kiểm tra quyền phân phối ảnh trước khi công khai repo. Các giấy phép thư viện đi kèm trong THIRD_PARTY.txt.

## Termux bad ELF magic

Launcher lấy PS99_NODE_BIN từ command -v node và dùng lại đường dẫn đó để chạy server. Không tái dùng process.execPath khi nó trỏ tới linker/linker64 của Android. Nếu bản cũ đã thoát với bad ELF magic, chạy lại lệnh ở đầu trang để tải bản sửa, không xóa thư mục dữ liệu.
