const facts = [
  ['وضعیت', 'فاز ۰ (پایه‌گذاری) تمام شد. فاز بعدی: مدل داده و موتور Markdown.'],
  ['پلتفرم', 'ویندوز و لینوکس — کاملاً رایگان'],
  ['استک', 'TypeScript · React · Vite · maxGraph · Tauri (فاز ۷)'],
];

export default function App() {
  return (
    <main className="shell">
      <p className="eyebrow">فاز ۰ — پایه‌گذاری</p>
      <h1>نقشهٔ ذهنی، راست‌به‌چپ و متن‌باز</h1>
      <p className="lead">
        اسکلت پروژه آماده است. از فاز بعد، ویرایشگر نقشهٔ ذهنی با پشتیبانی کامل فارسی،
        Markdown زنده و تسک در هر باکس ساخته می‌شود.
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
