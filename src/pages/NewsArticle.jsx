import { Link } from '@/i18n';

export default function NewsArticle({ article }) {
  return (
    <article className="bg-cream px-5 py-16 text-ink">
      <div className="mx-auto max-w-5xl">
        <Link className="eyebrow text-bronze-deep" to="/tin-tuc">← Tin tức Norton Park</Link>
        <h1 className="heading-1 mt-6 text-balance">{article.title}</h1>
        <p className="mt-5 text-sm text-ink-soft">
          {article.tag} · <time dateTime={article.published_at}>{article.published_at.split('-').reverse().join('/')}</time> · {article.reading_time}
        </p>
        <div className="mx-auto mt-10 max-w-3xl space-y-6 text-lg leading-relaxed">
          {article.content.map((block, i) => {
            if (block.type === 'img') {
              const section = article.content.slice(0, i).findLast((item) => item.type === 'h2');
              return <img key={block.src} src={block.src} alt={section?.text || article.title}
                loading={i > 1 ? 'lazy' : 'eager'} className="my-9 h-auto w-full rounded-card" />;
            }
            if (block.type === 'h2') return <h2 key={i} className="heading-3 pt-6">{block.text}</h2>;
            if (block.type === 'h3') return <h3 key={i} className="text-xl font-semibold">{block.text}</h3>;
            if (block.href) return <p key={i}><a className="underline" href={block.href}>{block.text}</a></p>;
            return <p key={i}>{block.text}</p>;
          })}
          <Link className="btn btn-solid" to="/dang-ky">{article.cta}</Link>
        </div>
      </div>
    </article>
  );
}
