// Figures on the landing page. Outside figures were read on their source pages on 04/12/2026; StockSense's own
// come from AI_Core (docs/reports/rangecast_fresh_report.md, rangecast_report.md) and the news table on the same
// day. The R15 rules require the failed R14 run to be shown wherever R15 is. Re-check before changing a number.
const SOURCES = [
  ['VnEconomy, 04/12/2026: số tài khoản tại ngày 30/11/2026 theo VSDC', 'https://vneconomy.vn/nha-dau-tu-ca-nhan-van-mo-281000-tai-khoan-chung-khoan-trong-thang-11.htm'],
  ['Thời báo Tài chính Việt Nam, 04/12/2026: tỷ lệ tài khoản cá nhân', 'https://thoibaotaichinhvietnam.vn/thi-truong-chung-khoan-co-hon-14-66-trieu-tai-khoan-giao-dich-208011.html'],
  ['KIS Việt Nam: phí giao dịch và thuế bán chứng khoán', 'https://kisvn.vn/hoc-dau-tu/phi-va-thue-giao-dich-chung-khoan'],
  ['ACBS: mức phí môi giới phổ biến', 'https://acbs.com.vn/blog/chi-phi-giao-dich-chung-khoan'],
];
const cite = (...numbers) => numbers.map((n) => <a key={n} className="lp-cite" href="#nguon" aria-label={`Nguồn ${n}`}>[{n}]</a>);

export function Market() {
  return <section id="thi-truong" data-scene="deep" className="lp-market">
    <h2>Rất đông người tham gia. Mỗi vòng mua bán đều tốn phí.</h2>
    <div className="lp-figures">
      <div><p className="lp-figure">14.666.355</p><p>tài khoản chứng khoán tại ngày 30/11/2026 theo VSDC; khoảng 99,82% là của nhà đầu tư cá nhân. {cite(1, 2)}</p></div>
      <div><p className="lp-figure">0,4%–0,8%</p><p>chi phí một vòng mua rồi bán, do StockSense cộng lại: phí môi giới phổ biến 0,15%–0,35% mỗi chiều và thuế 0,1% trên giá trị bán. Mức của bạn tùy công ty chứng khoán. {cite(3, 4)}</p></div>
    </div>
  </section>;
}

export function Tested() {
  return <section id="kiem-thu" data-scene="swirl" className="lp-test">
    <h2>Dải 80% đã được kiểm thế nào</h2>
    <p>Kiểm thử hồi cứu: chạy quy trình của mô hình trên dữ liệu quá khứ từ 10/2024 đến 10/2026, chấm một lần theo luật ghi trước. Đây không phải kết quả theo dõi trực tiếp.</p>
    <table>
      <caption>Tỷ lệ giá thực tế nằm trong dải, mục tiêu 80%</caption>
      <thead><tr><th scope="col">Kỳ hạn</th><th scope="col">54 mã HOSE chưa dùng để phát triển (30/11/2026)</th><th scope="col">4 mã khác (lần kiểm trước)</th></tr></thead>
      <tbody>
        <tr><th scope="row">T+2</th><td>79,9%</td><td>77,4%</td></tr>
        <tr><th scope="row">T+5</th><td>78,5%</td><td>76,1%</td></tr>
      </tbody>
      <tfoot><tr><th scope="row">Kết luận</th><td>Đạt</td><td>Không đạt: ở T+2 chưa hơn rõ mốc so sánh đơn giản</td></tr></tfoot>
    </table>
    <ul>
      <li>Lần kiểm 54 mã gồm 19.764 trường hợp T+2 và 18.792 trường hợp T+5; theo từng mã, tỷ lệ dao động từ khoảng 72% đến 89%.</li>
      <li>Trong từng quý, tỷ lệ có thể lệch hơn 10 điểm phần trăm (đo trên dữ liệu phát triển).</li>
      <li>Giai đoạn kiểm không có cú sốc thị trường kiểu tháng 3/2020, và 54 mã này không phải các mã đang có dự báo trên web.</li>
      <li>Mô hình đang chạy vẫn mang nhãn thử nghiệm.</li>
    </ul>
    <div className="lp-figures">
      <div><p className="lp-figure">18,9%</p><p>trong 32.343 lượt chấm tin theo mã (10/2021 đến 04/12/2026) được mô hình PhoBERT gắn nhãn “chưa chắc chắn”, thay vì ép thành tích cực hay tiêu cực.</p></div>
      <div><h3>Số trong chat có nguồn</h3><p>Mọi con số trong câu trả lời lấy từ bản ghi của hệ thống và kèm nguồn. Mô hình ngôn ngữ chỉ dùng để đọc câu hỏi.</p></div>
    </div>
  </section>;
}

const NEWCOMER = [
  ['Thấy biên độ trước khi mua', 'Dải giá T+2 và T+5 cho biết mô hình coi mức dao động nào là bình thường, để bạn tự đặt kỳ vọng và điểm cắt lỗ.'],
  ['Bắt đầu từ nhóm nhỏ', 'Dự báo hiện có cho 23 mã, đều thuộc rổ VN30 (tính đến 04/12/2026). Hệ thống theo dõi 30 mã.'],
  ['Hỏi ngay khi đang xem', 'Chat trả lời về giá, dự báo, tin tức, thuật ngữ và danh mục bạn tự nhập.'],
  ['Không được lợi khi bạn giao dịch nhiều', 'StockSense không đặt lệnh và không thu phí theo lệnh mua bán.'],
];

export function Newcomers() {
  return <section id="nguoi-moi" data-scene="sky" className="lp-paper lp-rows">
    <h2>Nếu bạn mới bắt đầu</h2>
    <ul>{NEWCOMER.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
  </section>;
}

export function Sources() {
  return <section id="nguon" data-scene="swirl" className="lp-sources">
    <h2>Nguồn số liệu</h2>
    <ol>{SOURCES.map(([label, url]) => <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></li>)}</ol>
    <p>Kết quả kiểm thử và số tin được chấm là dữ liệu của chính StockSense, tính đến 04/12/2026, chưa được bên thứ ba kiểm toán.</p>
  </section>;
}
