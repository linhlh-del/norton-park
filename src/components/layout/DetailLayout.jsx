import { Link, useLang, useT } from '@/i18n';
import { pageMeta, pages, topicPaths } from '@/seo/site-meta';
import Register from '@/sections/home/Register';

export default function DetailLayout({ path, title, breadcrumb, parent, meta, intro, articleHeader = false, children }) {
  const t = useT();
  const lang = useLang();
  return (
    <>
      {/* giới thiệu: breadcrumb + H1 + đoạn dẫn */}
      <section className="bg-hoadau pb-20 pt-24 text-on-dark">
        <div className={`container-site flex flex-col gap-7${articleHeader ? ' max-w-6xl' : ''}`}>
          <nav aria-label="Breadcrumb" className="eyebrow hero-in text-on-dark-soft">
            <Link to="/" className="text-on-dark-soft no-underline hover:text-on-dark">{t('home')}</Link>
            <span aria-hidden="true" className="mx-2">/</span>
            {parent && (<>
              <Link to={parent.to} className="text-on-dark-soft no-underline hover:text-on-dark">{parent.label}</Link>
              <span aria-hidden="true" className="mx-2">/</span>
            </>)}
            <span aria-current="page">{breadcrumb}</span>
          </nav>
          {meta}
          <h1 className={articleHeader ? 'heading-2 text-balance' : 'heading-2 max-w-5xl'}>{title}</h1>
          {intro.map((text) => (
            <p key={text} className={`m-0 text-[17px] leading-relaxed text-stone ${articleHeader ? 'text-justify' : 'max-w-3xl'}`}>{text}</p>
          ))}
        </div>
      </section>

      {children}
      <Register />

      {/* liên kết nội bộ tới các trang con khác + bảng tính giá */}
      <nav aria-label={t('values.nav')} className="bg-ivory py-12">
        <div className="container-site flex flex-wrap gap-3">
          {topicPaths.filter((x) => x !== path).map((x) => (
            <Link key={x} to={x} className="btn btn-ghost">{pageMeta(pages[x], lang).breadcrumb} Norton Park</Link>
          ))}
          <Link to="/bang-tinh-gia" className="btn btn-solid">{pageMeta(pages['/bang-tinh-gia'], lang).breadcrumb}</Link>
        </div>
      </nav>
    </>
  );
}
