# 07 – Kiểm soát tồn: bấm "Thành phẩm" phải hiện ngay

## Vấn đề
Trang `/kiem-soat-ton`, bấm tab Thành phẩm chờ rất lâu. Đo `GET /api/kiem-soat-ton?loai_kho=san_pham`: ~9–11 s (NVL chỉ 0,4 s). Nguyên nhân: `loadTonKhoSanPhamFromKho` (server.ts) đọc phiếu + dòng nhập/xuất theo trang 1000 dòng **tuần tự**, thêm đọc ngưỡng tồn tối thiểu và phiếu treo cũng tuần tự.

## Đã làm (code đã sửa trong working tree, CHƯA kiểm chứng lần cuối)
`server.ts`:
- Thêm helper top-level `fetchAllPagesParallel(build, pageSize, concurrency)` (cạnh `mapInWaves`): trang đầu lấy `count: 'exact'`, các trang còn lại chạy song song theo đợt.
- `loadTonKhoSanPhamFromKho`: phiếu và dòng của mỗi loại (nhập/xuất) đọc đồng thời, mỗi bên dùng `fetchAllPagesParallel`.
- `GET /api/kiem-soat-ton`: `loadTonKhoGop`, đọc phiếu treo (`treoPromise`) chạy song song; đọc ngưỡng tồn tối thiểu dùng `fetchAllPagesParallel` (bắt lỗi thiếu cột như cũ); thêm cache 15 s `khoReadCacheGet/Set` (key `kiem-soat-ton:` + originalUrl; cache tự xóa khi có request ghi).
`src/features/kiem-soat-ton/index.tsx`:
- `controlDataCache` (Map theo `loaiKho|tenKho`) + `parseControlData`: bấm lại tab hiện ngay bản đã có, dữ liệu mới thay vào sau; sau lần tải đầu tự tải sẵn tab còn lại.

Số đo trước khi hết quota (sau bước đọc song song phiếu/dòng): Thành phẩm 4,3 s lần đầu, 0,007 s lần hai; dữ liệu trả về giống hệt trước (49.909 B). Chưa đo sau bước song song đọc ngưỡng và bước client.

## Việc Codex cần làm (theo thứ tự)
1. `npm run lint`: chỉ cho phép lỗi cũ `src/app/menus.tsx ... '@iconify/types'`. Có lỗi khác thì sửa tối thiểu.
2. `npm run build` phải thành công.
3. Chạy server production trên cổng riêng: `ALT_PORT=3917 NODE_ENV=production node dist/server.cjs` (`.env` ghi đè biến `PORT` nên bắt buộc dùng `ALT_PORT`; không dùng cổng 3000 vì có thể là server dev của người dùng). Đợi ~10 s rồi đo bằng curl:
   - `/api/kiem-soat-ton?loai_kho=san_pham` hai lần liên tiếp (lần 2 phải gần như tức thì).
   - `/api/kiem-soat-ton?loai_kho=nvl`.
4. So sánh nội dung với bản gốc đã lưu: `.../scratchpad/ksp-baseline-san_pham.json` và `ksp-baseline-nvl.json` (cùng thư mục scratchpad của phiên): `items` và `summary` phải giống hệt (so JSON; nếu dữ liệu kho vừa thay đổi và chênh nhỏ, nêu rõ chênh gì). Không giống = lỗi logic → sửa.
5. Nếu lần đầu Thành phẩm vẫn > 3 s, đo xem thời gian nằm ở đâu (`loadTonKhoSanPhamFromKho`, `enrichProductTonKhoRows`, đọc ngưỡng) và tối ưu phần chậm nhất theo cùng cách (song song, không đổi kết quả). Không đổi API contract.
6. Tắt server cổng 3917 sau khi đo (chỉ kill tiến trình đang LISTEN ở 3917).

## Ràng buộc
- Không `git commit`, không `git push`, không đụng `.env` hay database (chỉ đọc qua API), không mở `src/App.monolith.backup.tsx`, không đổi giao diện/nghiệp vụ.
- Báo cáo cuối bằng tiếng Việt: kết quả lint/build, bảng thời gian trước/sau, kết luận so sánh dữ liệu, các thay đổi thêm (nếu có).
