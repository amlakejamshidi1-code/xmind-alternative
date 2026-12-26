const facts = [
  ['وضعیت', 'فاز ۱ (هستهٔ داده و موتور Markdown) تمام شد. فاز بعدی: ویرایشگر نقشهٔ ذهنی راست‌به‌چپ.'],
  ['پلتفرم', 'ویندوز و لینوکس — کاملاً رایگان'],
  ['استک', 'TypeScript · React · Vite · maxGraph · Tauri (فاز ۷)'],
];

export default function App() {
  return (
    <main className="shell">
      <p className="eyebrow">فاز ۱ — هستهٔ داده و موتور Markdown</p>
      <h1>نقشهٔ ذهنی، راست‌به‌چپ و متن‌باز</h1>
      <p className="lead">
        هستهٔ خالص پروژه آماده است: مدل درختی، تبدیل Markdown به نقشه و برعکس، رندر امن
        Markdown و محاسبهٔ پیشرفت تسک‌ها. از فاز بعد، ویرایشگر نقشهٔ ذهنی با پشتیبانی کامل
        فارسی ساخته می‌شود.
      </p>
      <dl className="facts">
        {facts.map(([term, value]) => (
          <div key={term} className="fact">
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
