# Kiểm kê BTMH – App kiểm kê hàng hóa vàng bạc đá quý

App React Native (Expo SDK 58, TypeScript strict, Expo Router) giúp nhân viên:

1. **Quét** mã vạch 1D / QR trên tem sản phẩm (hoặc nhập tay).
2. **Tra cứu** sản phẩm ngay trong tab biên bản kiểm kê của đợt (ví dụ `kiemke1`). Mã không có trong danh sách thì app hỏi có thêm dòng mới hay bỏ qua.
3. **Chụp ảnh** sản phẩm cùng màn hình cân, **nhập trọng lượng** (mặc định Chỉ; hỗ trợ g / chỉ / lượng), đánh giá **Đạt / Không đạt** theo 4 tiêu chí của biên bản (dấu đóng, tem/vỉ, mẫu/mã, ngoại quan).
4. **Ghi thẳng** kết quả vào đúng dòng của mã hàng trong tab đó qua một Google Apps Script Web App. URL và token lấy từ biến môi trường lúc build. Offline vẫn dùng được: dữ liệu và ảnh được xếp hàng đợi trên máy rồi tự đồng bộ.
5. Một lệnh **Cập nhật tổng & kết luận** điền dòng "Tổng cộng", câu kết luận và tên người kiểm vào chính tab đó.

```
src/
  app/            Màn hình (Expo Router): (tabs)/ quét · lịch sử · hàng đợi · cài đặt,
                  login, session-form, lookup, product-form, count, capture, record/[id]
  components/     UI dùng chung, Toast, QcFields, CameraPermissionGate, SyncProvider
  config/         units.ts (đơn vị & hằng số quy đổi), appConfig.ts, codeHints.ts, theme.ts, env.ts
  db/             SQLite (records, outbox, cache sản phẩm)
  services/       sheetsApi, syncEngine (hàng đợi), syncRuntime, imageService, recordService, ...
  store/          Zustand: settings, auth, session, draft, sync
  utils/          chuẩn hóa mã, quy đổi trọng lượng, kiểm tra bất thường, scanGate, ...
apps-script/      Code.gs + appsscript.json (backend), dán vào Apps Script của Sheet
__tests__/        Jest: mã, trọng lượng, scanGate, syncEngine (hàng đợi), Code.gs (mô phỏng)
```

## 1. Cài đặt môi trường

Yêu cầu **Node 20+** (khuyến nghị 22). Với nvm:

```bash
nvm install 22 && nvm use 22
npm install
cp .env.example .env     # điền SHEETS_API_URL và SHEETS_API_TOKEN (xem mục 3)
```

Kiểm tra nhanh:

```bash
npm run typecheck        # tsc --noEmit
npm test                 # jest
npx expo lint
```

## 2. Chuẩn bị Google Sheet

App **không tạo tab dữ liệu riêng**. Mỗi đợt kiểm kê ghi thẳng vào một tab biên bản có sẵn (chọn trong app khi tạo/sửa đợt). Tab phải theo bố cục mẫu "BB KIỂM KÊ" (ví dụ `kiemke1`):

- Ô `STT` ở cột A là hàng tiêu đề; hàng ngay dưới là tiêu đề phụ; dữ liệu bắt đầu từ hàng tiếp theo và kết thúc trước hàng có cột A là `Tổng cộng`.
- Cột được nhận theo **vị trí** (sửa trong `CONFIG.template.cols` / `qcCols` đầu `apps-script/Code.gs` nếu mẫu khác):

| Cột | Nội dung | Ai điền |
| --- | --- | --- |
| A, B, C, D | STT, Nhóm hàng, **Mã hàng**, Tên sản phẩm | Có sẵn trong danh sách (app chỉ điền khi thêm dòng mới) |
| E, F | SL thực tế, TL thực tế (chỉ) | App |
| G, H | SL sổ sách, TL sổ sách | Có sẵn |
| I, J | Chênh lệch SL, TL (thực tế − sổ sách, chỉ khi có số sổ sách) | App |
| K/L, M/N, O/P, Q/R | Dấu đóng, Tem/vỉ, Mẫu/mã, Ngoại quan: `x` ở cột Đạt hoặc Không đạt | App |
| S | Chi tiết không đạt | App |

- **Không thêm cột mới.** Ảnh được gắn làm **link trên ô Mã hàng** (bấm vào mã để mở ảnh). Người kiểm, thời gian, số cân gốc, thiết bị, đợt và ghi chú nằm trong **ghi chú (note) của ô Mã hàng**; dòng `ID: …` trong note là khóa để gửi lại/sửa/xóa không tạo trùng, **đừng xóa note này**.
- Mã hàng được ghi dạng văn bản để giữ số 0 đầu; khi tìm, mã số có/không có số 0 đầu vẫn khớp.
- Một mã có nhiều dòng (nhiều chiếc cùng mã): mỗi lần kiểm điền vào dòng chưa kiểm tiếp theo của mã đó; hết dòng thì chèn dòng mới ngay dưới dòng cuối của mã đó.
- **Tra tab `Data` khi quét:** mã chưa có trong biên bản sẽ được tìm trong tab `Data`, theo cột "Mã hàng" hoặc "Mã vạch"/"Mã vạch cũ". Tiêu đề được dò tự động trong 30 hàng đầu; đổi tên tab bằng Script Property `DATA_TAB`. Nếu thấy, Apps Script điền ngay một dòng vào biên bản: Nhóm hàng = "Tên nhóm lớn", Mã hàng, Tên hàng, SL sổ sách = "SL C.Kỳ", TL sổ sách = "TT.Lượng" (chỉ). Dòng này nằm ngay dưới dòng cuối cùng cùng nhóm hàng, hoặc ở dòng trống đầu tiên. Kết quả cân và chụp sau đó được ghi vào đúng dòng này. Mã quét lúc offline thì được tra Data khi đồng bộ.
- Ô có công thức (ví dụ Chênh lệch `=E-G`, `=F-H`) không bị ghi đè hay xóa; dòng chèn mới được chép công thức từ dòng phía trên.
- Mã không có trong cả biên bản lẫn `Data`: app hỏi người kiểm; nếu đồng ý, dòng mới được **chèn ngay dưới dòng cuối cùng có cùng Nhóm hàng** (cột B, so không phân biệt hoa thường/khoảng trắng). Nếu form để trống Nhóm hàng, Apps Script lấy nhóm của mã giống nhất (tiền tố chung dài nhất) và điền luôn cột B. Ngay dưới nhóm có dòng trống thì dùng dòng đó; nếu phải chèn giữa danh sách, STT các dòng phía sau được cộng 1 (ô STT là công thức thì giữ nguyên). Không xác định được nhóm thì ghi vào dòng trống đầu tiên (kể cả dòng đã đánh STT sẵn, giữ STT đó) hoặc chèn ngay trên `Tổng cộng`. Note có thêm `(Dòng do app thêm)`.
- Xóa bản ghi trên dòng do app thêm: dòng chèn giữa danh sách bị xóa hẳn và STT phía sau trừ lại 1; dòng ở cuối danh sách chỉ xóa nội dung, giữ STT.
- Tab `NhanVien` (`ten, pin_hash, vai_tro, hoat_dong, email`) dùng cho đăng nhập PIN và Google. Cột `email` khớp tài khoản Google với nhân viên. Các tab `SanPham`, `KiemKe`, `BB …` của phiên bản cũ không còn dùng, có thể xóa tay.

## 3. Triển khai Apps Script (từng bước)

1. Mở Google Sheet → **Tiện ích mở rộng (Extensions) → Apps Script**.
2. Xóa nội dung `Code.gs` mặc định, dán toàn bộ nội dung file `apps-script/Code.gs` của repo.
3. Bật hiển thị manifest: **Project Settings → Show "appsscript.json" manifest file in editor**, mở `appsscript.json` và dán nội dung file `apps-script/appsscript.json` (múi giờ `Asia/Ho_Chi_Minh`, quyền Sheets/Drive/UrlFetch/UI).
4. Chọn hàm `setup` → **Run**. Cấp quyền khi Google hỏi (Advanced → Go to project). Hàm chỉ tạo tab `NhanVien` nếu chưa có và liệt kê các tab đúng mẫu biên bản trong Execution log (chạy lại nhiều lần vẫn an toàn).
5. Chọn hàm `initProperties` → **Run**. Hàm tạo trong **Script Properties**:
   - `API_TOKEN` – token dài ngẫu nhiên (xem trong Execution log hoặc Project Settings → Script Properties). **Chép lại để dán vào app.**
   - `PIN_SALT` – muối băm PIN.
   - `DRIVE_FOLDER_ID` – thư mục Drive `KiemKe_Anh` chứa ảnh kiểm kê.
6. (Tùy chọn) Thêm `GEMINI_API_KEY` (và `GEMINI_MODEL`, mặc định `gemini-2.5-flash`) vào Script Properties để bật nút **Đọc số từ ảnh** – xem mục 7.
7. **Deploy → New deployment → Select type: Web app**
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   - Bấm **Deploy**, chép **Web app URL** (kết thúc bằng `/exec`).
   - Mỗi lần sửa `Code.gs` phải **Deploy → Manage deployments → Edit → New version** thì URL cũ mới nhận mã mới.
8. Kiểm tra: mở URL `/exec` trong trình duyệt, phải thấy `{"ok":true,"data":{"service":"stockcheck-btmh",...}}`.

> Bảo mật: "Anyone" chỉ để app gọi được; mọi action (trừ health check) **bắt buộc đúng** `API_TOKEN`. Token nằm trong Script Properties và trong biến môi trường lúc build (`SHEETS_API_TOKEN`). Bản web là file JS công khai nên ai mở được trang đều có thể lấy token từ bundle. Đổi token bằng cách sửa `API_TOKEN`, cập nhật env, rồi build/deploy lại.

### Giao thức

App gửi `POST` JSON (`Content-Type: text/plain;charset=utf-8` để tránh preflight CORS): `{ "action", "token", "payload" }`. Phản hồi: `{ "ok": true, "data": ... }` hoặc `{ "ok": false, "error": { "code", "message" } }`. Các action: `ping, listTabs, getEmployees, loginWithGoogle {id_token}, findByCode {code, tab}, saveCountRecord {…, tab, allow_append, row_hint}, deleteCountRecord {id, tab}, uploadImage, ocrWeight, buildReport {tab}` (`createProduct`/`updateProduct` chỉ còn để tương thích hàng đợi cũ, không ghi gì). `saveCountRecord` tìm dòng theo thứ tự: `ID` trong note ô Mã hàng → `row_hint` (khi người kiểm chọn ghi đè một dòng) → dòng chưa kiểm đầu tiên của mã → thêm dòng (chỉ khi mã đã có, hoặc `allow_append`; nếu không trả lỗi `NOT_IN_LIST`). Mọi thao tác ghi chạy trong `LockService`, nên gửi lại không tạo dòng trùng và nhiều máy ghi cùng lúc không đè nhau.

### PIN nhân viên (tùy chọn)

Trong Sheet có menu **Kiểm kê → Đặt PIN nhân viên**: nhập tên và PIN 4–8 số. Script lưu băm `sha256(salt:tên:pin)` vào tab `NhanVien`. Nếu tab `NhanVien` trống, app cho nhập tên tự do, không cần PIN.

### Đăng nhập Google

1. Tạo OAuth client trên Google Cloud Console (Web, và thêm iOS/Android nếu build native).
2. Thêm Script Property `GOOGLE_CLIENT_IDS`: các client ID, cách nhau dấu phẩy. Phải **Deploy lại** Apps Script sau khi dán `Code.gs` mới.
3. Chạy **Thiết lập (tab NhanVien)** để thêm cột `email`, rồi menu **Gắn email Google cho nhân viên**.
4. Điền `GOOGLE_WEB_CLIENT_ID` (và iOS/Android nếu có) vào `.env` / Vercel, rồi build lại.
5. Redirect URI: bản web dùng origin hiện tại (ví dụ `http://localhost:8081`); bản native dùng `vn.btmh.stockcheck:/oauthredirect`. Thêm đúng URI đó vào OAuth client.

PIN vẫn dùng được song song.

## 4. Cấu hình app (`.env`)

```
SHEETS_API_URL=https://script.google.com/macros/s/XXXX/exec
SHEETS_API_TOKEN=<API_TOKEN trong Script Properties>
GOOGLE_WEB_CLIENT_ID=<OAuth Web client ID>
GOOGLE_IOS_CLIENT_ID=
GOOGLE_ANDROID_CLIENT_ID=
```

`.env` được đọc qua `app.config.ts` → `expo-constants` lúc build. App dùng thẳng các biến này, không còn ô nhập trên giao diện. `.env` đã nằm trong `.gitignore`. Trên Vercel phải khai báo các biến này trong Environment Variables rồi deploy lại; đổi env mà không build lại thì bản cũ vẫn giữ giá trị cũ.

## 5. Chạy trên thiết bị thật

Camera, SQLite, SecureStore... cần chạy trên máy thật. Cách nhanh nhất là development build:

```bash
npx expo run:android      # cắm điện thoại Android bật USB debugging
npx expo run:ios          # cần macOS + Xcode, máy iPhone đã bật Developer Mode
```

Hoặc build bằng EAS rồi cài (xem mục 6) và chạy `npx expo start --dev-client`. Nên dùng development build thay vì Expo Go vì app có cấu hình quyền camera và module native riêng (expo-camera, expo-sqlite, expo-secure-store); Expo Go có thể thiếu hoặc khác hành vi.

## 6. Build APK / IPA bằng EAS

```bash
npm i -g eas-cli
eas login
eas build:configure                      # lần đầu (eas.json đã có sẵn 3 profile)

# Biến môi trường cho bản build (.env không được upload lên EAS)
eas env:create --name SHEETS_API_URL   --value "https://script.google.com/macros/s/XXXX/exec" --environment preview --visibility sensitive
eas env:create --name SHEETS_API_TOKEN --value "<token>"                                       --environment preview --visibility secret

eas build -p android --profile preview   # APK cài trực tiếp (internal)
eas build -p ios     --profile preview   # IPA ad-hoc (cần Apple Developer, đăng ký UDID thiết bị)
eas build -p android --profile production # AAB đưa lên Google Play
```

Lưu ý: giá trị trong `app.config.ts → extra` nằm trong gói app. Chỉ phát hành bản nội bộ, không đưa token vào repo.

## 6b. Bản web (không cần cài APK/IPA)

Cùng một mã nguồn chạy được trên trình duyệt điện thoại (Chrome Android, Safari iPhone). Nhân viên chỉ cần mở một đường link `https://...`, có thể bấm **Thêm vào màn hình chính** để dùng như app.

```bash
npm run web              # chạy thử trên máy: http://localhost:8081
npm run web:export       # xuất bản web tĩnh vào thư mục dist/ (nhúng URL + token từ .env)
npm run web:deploy       # xuất bản + đưa lên Expo Hosting (https://<tên>.expo.app)
npm run hooks:install    # cài hook: mỗi lần commit sẽ tự chạy web:export
```

Sau `npm install`, hook pre-commit được cài sẵn. Mỗi `git commit` sẽ build web vào `dist/`; build lỗi thì commit bị hủy. `dist/` không đưa lên git. Bỏ qua một lần: `SKIP_WEB_BUILD=1 git commit ...`.


- **Bắt buộc HTTPS**: trình duyệt chỉ cho dùng camera trên trang `https://` (hoặc `localhost`). Expo Hosting, Netlify, Cloudflare Pages, Vercel đều có HTTPS sẵn. `dist/` là bản single-page: host khác cần cấu hình mọi đường dẫn trả về `index.html` (ví dụ `npx serve dist -s`).
- **Token**: bản web nhúng `SHEETS_API_URL` và `SHEETS_API_TOKEN` từ env lúc build. Nhân viên mở link là dùng được, không nhập tay. File JS là công khai: chỉ chia sẻ URL nội bộ. Lộ token thì đổi `API_TOKEN` trong Script Properties, cập nhật env, rồi deploy lại.
- **Dữ liệu offline**: bản ghi, hàng đợi và ảnh chụp nằm trong SQLite của trình duyệt (OPFS), mất mạng vẫn quét/lưu được và tự gửi khi có mạng. Service worker giữ bản app để mở lại khi mất mạng (sau lần mở đầu tiên có mạng). **Xóa dữ liệu trang web / duyệt ẩn danh sẽ mất dữ liệu chưa gửi**; trên iPhone, Safari có thể tự xóa dữ liệu của trang không mở trong ~7 ngày, nên hãy đồng bộ hết hàng đợi trước khi nghỉ.
- **Quét mã**: dùng BarcodeDetector của trình duyệt (Chrome Android) hoặc bản WebAssembly (Safari), tải từ jsdelivr ở lần quét đầu tiên rồi được lưu lại.
- **Khác biệt so với app cài đặt**: không rung khi quét; đèn flash và zoom tùy trình duyệt hỗ trợ (Safari iPhone thường không bật được đèn); hộp thoại là hộp thoại trong trang.
- Khi sửa code, chạy lại `npm run web:deploy`; người dùng tải lại trang là có bản mới (không cần cài lại).

## 7. Tính năng đọc số từ ảnh (tùy chọn)

Mặc định, chụp xong ảnh là app **tự đọc số** trên màn hình cân và điền sẵn trọng lượng + đơn vị (tắt trong **Cài đặt → Tự đọc trọng lượng sau khi chụp**). Nếu đã gõ tay số trước đó, app hỏi có thay bằng số từ ảnh không; offline thì bỏ qua và nhắc nhập tay. Nút **Đọc lại số từ ảnh** vẫn còn để đọc lại thủ công. Ảnh được gửi qua Apps Script tới Gemini. Cần `GEMINI_API_KEY` trong Script Properties; key **không** nằm trong app. 

**Dự phòng nhiều model (không cần sửa app):** `GEMINI_MODEL` nhận danh sách cách nhau dấu phẩy, ví dụ `gemini-2.5-flash-lite,gemini-3.1-flash-lite`. Khi model đứng trước trả 429 (hết quota), 404 (model đã gỡ) hoặc lỗi 5xx, script tự thử model kế tiếp, và nhớ model vừa hết quota trong 10 phút để khỏi thử lại. Có thể thêm dự phòng cuối chuỗi qua OpenRouter: đặt `OPENROUTER_API_KEY` và `OPENROUTER_MODELS` (danh sách model đọc được ảnh, đuôi `:free`). Lỗi 400/401/403 (key sai, ảnh sai) thì dừng ngay. Mỗi model Gemini có hạn mức free riêng nên chuỗi nhiều model cũng nhân hạn mức ngày lên. Kết quả OCR luôn được đánh dấu "chưa xác nhận" và app yêu cầu bạn đối chiếu với màn hình cân trước khi lưu. Nếu sửa tay số, nhãn OCR bị bỏ. Không bật OCR thì app vẫn đầy đủ chức năng nhập tay.

Cân điện tử mẫu (OKS-DJ 523A) hiển thị "TL" = lượng. Đơn vị mặc định khi OCR không nhận ra đơn vị là **Đơn vị hiển thị trên cân** trong Cài đặt (mặc định lượng). Quy đổi: 1 lượng = 10 chỉ = 37,5 g. Trọng lượng được lưu cả chỉ (4 số lẻ) và gram (3 số lẻ).

## 8. Kiểm tra thủ công theo từng bước

| Bước | Cách kiểm tra |
| --- | --- |
| (a) Khung app | `npx expo start --dev-client`; mở app → màn hình đăng nhập, có 4 tab sau khi vào, đổi giao diện sáng/tối trong Cài đặt. |
| (b) Apps Script | Mở URL `/exec` thấy JSON `ok:true`. Trong app: Cài đặt → **Kiểm tra kết nối** → toast "Kết nối thành công". Sai token trong env → báo token không đúng. |
| (c) Quét | Cấp quyền camera (thử từ chối → có nút mở Cài đặt). Quét mã 1D/QR → rung nhẹ → màn hình tra cứu. Thử nút đèn flash, zoom, nhập tay. Mã có số 0 đầu (ví dụ `0012345`) phải giữ nguyên. |
| (c2) Đợt & tab | Cài đặt → **Tạo đợt kiểm kê mới** (hoặc **Sửa đợt đang chọn**) → danh sách tab tải từ Sheet → chọn `kiemke1` → Lưu. Màn hình Quét hiện tên tab dưới đợt. |
| (d) Mã ngoài danh sách | Quét mã không có trong tab → hộp thoại hỏi thêm dòng mới hay bỏ qua → Thêm → form có mã điền sẵn và gợi ý → cân & chụp → dòng mới xuất hiện trong vùng dữ liệu (trên `Tổng cộng`). |
| (e) Cân & ảnh | Quét mã có trong tab → thấy tên, SL/TL sổ sách → chụp ảnh → nhập trọng lượng (thử `0,0408` với đơn vị lượng, giá trị cực lớn để thấy cảnh báo) → chọn Đạt/Không đạt → Lưu → cột E, F, I, J, K–S của đúng dòng được điền, ô Mã hàng có link ảnh và note người kiểm/thời gian, ảnh nằm trong thư mục Drive `KiemKe_Anh`. Quét lại cùng mã → hộp thoại trùng (ghi đè dòng đã kiểm / kiểm thêm chiếc khác). |
| (f) Offline | Bật chế độ máy bay → quét và lưu vài bản ghi → tab **Hàng đợi** hiện "chờ gửi". Tắt chế độ máy bay → tự đồng bộ. Build với token sai để thấy mục "Lỗi", sửa env, build lại, rồi bấm **Thử lại**. Gửi lại cùng bản ghi không tạo dòng trùng. |
| (g) Lịch sử & cài đặt | Tab **Lịch sử**: tìm theo mã/tên, mở một bản ghi để sửa hoặc xóa (xóa trên Sheet: dòng có sẵn chỉ bị xóa kết quả, link và note; dòng do app thêm bị xóa trắng), **Cập nhật tổng & kết luận trên Sheet** → dòng `Tổng cộng` có công thức SUM, câu "TỔNG n SẢN PHẨM ĐƯỢC KIỂM ĐẠT…", tên người kiểm được điền vào các dòng `- Ông/Bà:` còn trống. Cài đặt: đổi đơn vị, chất lượng ảnh, dọn ảnh đã tải lên. |

## 9. Cấu hình có thể chỉnh

- Đơn vị và hằng số quy đổi: `src/config/units.ts`.
- Ngưỡng cảnh báo trọng lượng, độ trễ quét, preset ảnh, số lần thử đồng bộ, bật/tắt bắt buộc ảnh (`REQUIRE_PHOTO`): `src/config/appConfig.ts`.
- Gợi ý theo tiền tố mã (PY, PH, BT, VT, 24C...), tuổi vàng V10/V14/V18/V24: `src/config/codeHints.ts`.
- Vị trí cột, nhãn `STT` / `Tổng cộng`, câu kết luận, ký hiệu `x`: `CONFIG.template` đầu `apps-script/Code.gs`. Trong Sheet còn có menu **Kiểm kê → Cập nhật tổng & kết luận cho tab đang mở**.

## 10. Hạn chế đã biết

- Khung ngắm chỉ hướng dẫn người dùng, không lọc vùng quét (tem nhỏ, in xoay 90° vẫn đọc được vì quét toàn khung hình).
- Lịch sử đợt lưu **cục bộ trên từng máy**; Sheet là nơi tổng hợp của mọi máy.
- Thông tin sổ sách (SL/TL) lấy từ cột G, H của tab; ô trống thì không tính chênh lệch.
- Offline, app không kiểm tra được mã có trong danh sách hay không. Nếu mã không có, mục trong Hàng đợi báo lỗi "không có trong danh sách"; mở bản ghi → **Gửi lại** để cho phép thêm dòng.
- Nếu xóa tay note `ID:` trên ô Mã hàng, lần gửi lại/sửa bản ghi đó sẽ ghi vào dòng chưa kiểm khác của cùng mã.
- Ảnh trên Drive được chia sẻ "bất kỳ ai có link" để mở từ Sheet; có thể tắt bằng `CONFIG.shareImages = false`.
- Bản web phụ thuộc trình duyệt: cần HTTPS, camera/quét mã chậm hơn app cài đặt một chút, dữ liệu offline nằm trong bộ nhớ trình duyệt (xem mục 6b).
