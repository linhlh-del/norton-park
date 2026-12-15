import { Link, useLang, useSite, useT } from '@/i18n';
import { newsArticles } from '@/seo/site-meta';
import Media from '@/components/ui/Media';
import { CarouselDots, CarouselNav } from '@/components/ui/CarouselControls';
import KeywordHeading from '@/components/ui/KeywordHeading';
import DetailLinks from '@/components/ui/DetailLinks';
import useCarousel from '@/hooks/useCarousel';

const Arrow = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

/* Chiều cao ảnh: .np-img-* trong styles/index.css (tỉ lệ đẹp trên màn cao · vừa khung trên màn thấp) */
const darkMedia = { '--media-bg': 'var(--color-pine-deep)', '--media-ink': 'rgb(244 240 231 / 0.72)' };

/* Tin tức trang chủ: carousel thẻ bài báo (1 thẻ trên điện thoại, 2 trên máy tính bảng, 3 trên máy tính) */
export default function NewsPreview() {
  const t = useT();
  const { homeNews: press } = useSite();
  const homeNews = useLang() === 'vi' ? [
    ...newsArticles.map((a) => ({ ...a, src: 'Rever', image: a.image_url, alt: a.title, url: a.path })),
    ...press,
  ] : press;
  const c = useCarousel();
  return (
    <section id="news" className="bg-pine py-section text-on-dark" aria-roledescription="carousel" aria-label={t('news.aria')}>
      <div className="container-site flex flex-col gap-[clamp(1.25rem,4svh,3rem)]">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-3xl flex-col gap-4">
            <p data-reveal="up" className="eyebrow text-on-dark-soft">{t('news.eyebrow')}</p>
            <KeywordHeading seo={t('news.seo')} data-reveal="up" style={{ '--reveal-i': 1 }} className="heading-2">{t('news.title')}</KeywordHeading>
          </div>
          <div data-reveal="fade" className="flex flex-wrap items-center gap-4">
            <Link to="/tin-tuc" className="inline-flex min-h-11 items-center gap-2 font-sub text-xs font-semibold uppercase tracking-button text-on-dark no-underline hover:text-on-dark-soft">
              {t('news.all')} <Arrow />
            </Link>
            <CarouselNav {...c} tone="dark" labels={[t('news.prev'), t('news.next')]} />
          </div>
        </div>

        <div ref={c.trackRef} className="carousel-track gap-6" tabIndex={0} aria-label={t('news.track')}>
          {homeNews.map((n, i) => (
            <a key={n.id} href={n.url} target="_blank" rel="noopener" data-news={n.id}
              aria-roledescription="slide" aria-label={`${i + 1} / ${homeNews.length}: ${n.title}`}
              data-reveal="up" style={{ '--reveal-i': i }}
              className="carousel-slide @container group flex basis-[88%] flex-col gap-3 border-t border-on-dark/30 pt-5 sm:basis-full text-on-dark no-underline hover:text-on-dark md:basis-[calc((100%-1.5rem)/2)] lg:basis-[calc((100%-3rem)/3)]">
              <Media src={n.image} alt={n.alt} label={t('news.image')} className="np-img-news rounded-lg" style={darkMedia}
                sizes="(min-width: 1024px) 27vw, (min-width: 768px) 41vw, 100vw" />
              {/* một dòng (không xuống dòng) để tiêu đề và tóm tắt của các thẻ luôn thẳng hàng */}
              <div className="flex min-w-0 gap-4 whitespace-nowrap">
                <span className="eyebrow truncate text-on-dark-soft">{n.cat}</span>
                <span className="eyebrow shrink-0">{n.src}</span>
              </div>
              {/* tiêu đề luôn chiếm đúng 2 dòng, tóm tắt kẹp 2 dòng → các thẻ thẳng hàng, gọn trong 1 khung hình */}
              <h3 className="heading-3 line-clamp-2 min-h-[2lh]">{n.title}</h3>
              <p className="m-0 line-clamp-2 leading-relaxed text-stone">{n.excerpt}</p>
              <span className="mt-auto inline-flex items-center gap-2 font-sub text-xs font-semibold uppercase tracking-button group-hover:underline">
                {t('news.read')} <Arrow /><span className="sr-only"> {t('news.newTab', { src: n.src })}</span>
              </span>
            </a>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <CarouselDots {...c} tone="dark" />
          <DetailLinks tone="dark" links={[['/tien-do', 'more.progress']]} />
        </div>
      </div>
    </section>
  );
}
