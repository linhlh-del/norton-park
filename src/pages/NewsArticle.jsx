import DetailLayout from '@/components/layout/DetailLayout';

export default function NewsArticle({ article }) {
  const [intro, ...body] = article.content;
  const meta = (
    <p className="m-0 text-sm text-stone">
      <time dateTime={article.published_at}>{article.published_at.split('-').reverse().join('/')}</time> · {article.reading_time}
    </p>
  );
  return (
    <DetailLayout articleHeader path={article.path} title={article.title} intro={[intro.text]} meta={meta}
      parent={{ to: '/tin-tuc', label: 'Tin tức' }} breadcrumb={article.tag}>
      <article className="bg-ivory py-[clamp(3rem,9svh,6rem)]">
        <div className="container-site max-w-6xl">
          <div className="space-y-6 text-[17px] leading-relaxed">
            {body.map((block, i) => {
              if (block.type === 'img') {
                const section = body.slice(0, i).findLast((item) => item.type === 'h2');
                return <img key={block.src} src={block.src} alt={block.alt || section?.text || article.title}
                  loading={i ? 'lazy' : 'eager'}
                  className="mx-auto block h-auto max-h-[min(80svh,calc(var(--np-screen)-2rem))] w-auto max-w-full rounded-card object-contain" />;
              }
              if (block.type === 'h2') return <h2 key={i} className="heading-3 pt-6">{block.text}</h2>;
              if (block.type === 'h3') return <h3 key={i} className="text-xl font-semibold">{block.text}</h3>;
              return <p key={i} className="text-justify">{block.text}</p>;
            })}
            <section aria-labelledby="sources" className="border-t border-line-strong pt-8">
              <h2 id="sources" className="heading-3">Nguồn tham khảo</h2>
              <ul className="mt-5 list-disc space-y-4 pl-5 text-base">
                {article.sources.map(({ href, text }) => (
                  <li key={href}><a className="underline underline-offset-4" href={href}
                    target="_blank" rel="noopener noreferrer">{text}</a></li>
                ))}
              </ul>
            </section>
            <a className="btn btn-solid" href="#register">{article.cta}</a>
          </div>
        </div>
      </article>
    </DetailLayout>
  );
}
