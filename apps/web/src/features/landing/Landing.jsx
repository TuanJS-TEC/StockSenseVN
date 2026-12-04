import { useEffect, useRef } from 'react';
import { DISCLAIMER } from '@stocksense/core/disclaimer';
import { RANGE_CAPTION } from '@stocksense/core/labels';
import { dismissProps, useModalDialog } from '../../app/Modal.jsx';
import { navigate } from '../../app/navigation.js';
import { Market, Newcomers, Sources, Tested } from './Evidence.jsx';
import { ForecastFan } from './ForecastFan.jsx';
import { HeroVideo, jumpTo, useScenes } from './scenes.jsx';
import './landing.css';

const SAYS = ['Mức biến động: Thấp, Bình thường hoặc Cao', 'Dải giá 80% sau 2 phiên (T+2) và 5 phiên (T+5)', 'Được tính lại mỗi ngày sau phiên'];
const SAYS_NOT = ['Giá sẽ lên hay xuống', 'Nên mua hay nên bán', 'Lời bảo đảm về kết quả'];
const TOOLS = [
  ['Bảng giá và chỉ số', 'Bảng giá, VN-Index, HNX, biểu đồ nến và chỉ báo kỹ thuật.'],
  ['Bộ lọc và cảnh báo', 'Lọc cổ phiếu theo sàn, ngành, giá, thanh khoản. Theo dõi tối đa 10 mã và đặt cảnh báo giá.'],
  ['Danh mục, kế hoạch, nhật ký', 'Tự nhập giao dịch, lập kế hoạch với tỷ lệ lời/lỗ; đóng kế hoạch là có bản ghi nhật ký. Không kết nối tài khoản chứng khoán, không đặt lệnh.'],
  ['Tin tức theo mã', 'Tin từ CafeF và VnExpress kèm đánh giá cảm xúc của mô hình.'],
  ['Hỏi đáp', 'Hỏi về dữ liệu trong hệ thống và của chính bạn, câu trả lời kèm nguồn. Mô hình ngôn ngữ chạy trên máy chủ của chúng tôi.'],
];
const QUESTIONS = [
  ['Đây có phải khuyến nghị mua bán không?', <>Không. {DISCLAIMER} Hệ thống không đặt lệnh thay bạn.</>],
  ['Dải giá 80% nghĩa là gì?', <>{RANGE_CAPTION} Dải rộng hơn nghĩa là mô hình thấy giá có thể đi xa hơn.</>],
  ['Ai đăng ký được?', 'Người đủ 18 tuổi, bằng email. Tài khoản mới là Nhà đầu tư cá nhân và cần xác thực email.'],
  ['Có mất phí không?', 'Hiện không thu phí. Đây không phải sản phẩm thương mại.'],
  ['Dữ liệu của tôi được xử lý thế nào?', <>Xem <a href="/bao-mat">Thông báo Bảo mật Dữ liệu</a>. Bạn tự xóa được tài khoản trong Cài đặt.</>],
];

// The sign-in, sign-up and e-mail link screens open on top of the landing page.
function AuthDrawer({ children }) {
  const ref = useModalDialog();
  const path = window.location.pathname;
  const close = () => navigate('/');
  useEffect(() => { ref.current.querySelector('input')?.focus(); }, [path]);
  return <dialog className="lp-drawer" ref={ref} aria-label="Tài khoản" {...dismissProps(close)}>
    <div className="lp-drawer-body">
      <button type="button" className="lp-close" onClick={close}>Đóng</button>
      {children}
    </div>
  </dialog>;
}

function SignUp() {
  return <button type="button" className="lp-btn solid" onClick={() => navigate('/register')}>Tạo tài khoản</button>;
}

export function Landing({ children }) {
  const root = useRef(null);
  useScenes(root);
  return <div className="lp" ref={root} onClick={jumpTo}>
    <header className="lp-top">
      <a className="lp-brand" href="/" onClick={(event) => { event.preventDefault(); navigate('/'); window.scrollTo(0, 0); }}><img src="/logo.svg" alt="" />StockSense VN</a>
      <nav aria-label="Giới thiệu"><a href="#thi-truong">Thị trường</a><a href="#du-bao">Dự báo</a><a href="#kiem-thu">Kiểm thử</a><a href="#cong-cu">Công cụ</a><a href="#hoi-dap">Hỏi đáp</a></nav>
      <div className="lp-auth">
        <button type="button" className="lp-btn" onClick={() => navigate('/login')}>Đăng nhập</button>
        <button type="button" className="lp-btn solid" onClick={() => navigate('/register')}>Đăng ký</button>
      </div>
    </header>

    <main>
      <section className="lp-hero">
        <HeroVideo />
        <div>
          <h1><span>Giá có thể</span> <span>đi xa</span> <span>đến đâu?</span></h1>
          <p>StockSense VN ước lượng mức biến động và dải giá 80% của cổ phiếu Việt Nam sau 2 và 5 phiên. Hệ thống không dự báo giá tăng hay giảm.</p>
          <div className="lp-cta"><SignUp /><a className="lp-btn" href="#du-bao">Xem cách đọc dự báo</a></div>
          <p className="lp-note">Mô hình đang thử nghiệm. {DISCLAIMER}</p>
        </div>
        <figure>
          <ForecastFan />
          <figcaption>Minh họa bằng dữ liệu mô phỏng, không phải một mã cổ phiếu thật.</figcaption>
        </figure>
      </section>

      <Market />

      <section id="du-bao" data-scene="sky" className="lp-paper lp-forecast">
        <h2>Dự báo nói gì</h2>
        <div className="lp-eighty">
          <p className="lp-giant" aria-hidden="true">80%</p>
          <p>{RANGE_CAPTION} Dự báo áp dụng cho một số mã; các mã còn lại chỉ có giá.</p>
        </div>
        <div className="lp-says">
          <div><h3>Có</h3><ul>{SAYS.map((item) => <li key={item}>{item}</li>)}</ul></div>
          <div className="not"><h3>Không</h3><ul>{SAYS_NOT.map((item) => <li key={item}>{item}</li>)}</ul></div>
        </div>
      </section>

      <Tested />

      <Newcomers />

      <section id="cong-cu" data-scene="deep" className="lp-tools lp-rows">
        <h2>Công cụ đi kèm</h2>
        <ul>{TOOLS.map(([name, text]) => <li key={name}><h3>{name}</h3><p>{text}</p></li>)}</ul>
        <p className="lp-note">Công cụ nâng cao (khối lượng theo mức rủi ro, nhập CSV, thống kê nhật ký) mở khi bạn tự nâng cấp lên Nhà giao dịch trong Cài đặt.</p>
      </section>

      <section id="hoi-dap" data-scene="sky" className="lp-paper lp-faq">
        <h2>Câu hỏi thường gặp</h2>
        {QUESTIONS.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
      </section>

      <Sources />

      <section data-scene="deep" className="lp-end">
        <h2>Tự lập kế hoạch, ước lượng trước biên độ.</h2>
        <SignUp />
      </section>
    </main>

    <footer className="lp-foot">
      <p>{DISCLAIMER}</p>
      <nav aria-label="Pháp lý"><a href="/dieu-khoan">Điều khoản sử dụng</a><a href="/bao-mat">Thông báo bảo mật dữ liệu</a></nav>
    </footer>
    <div className="lp-grain" aria-hidden="true" />
    {children && <AuthDrawer>{children}</AuthDrawer>}
  </div>;
}
