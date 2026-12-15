import { useLang } from '@/i18n';
import { pageMeta, pages } from '@/seo/site-meta';
import { DeferredMap, track } from '@/pages/Home';
import Location from '@/sections/home/Location';
import Facts from '@/sections/home/Facts';
import LandscapeStory from '@/sections/home/LandscapeStory';
import ProjectSpirit from '@/sections/home/ProjectSpirit';
import Lifestyle from '@/sections/home/Lifestyle';
import Blocks from '@/sections/home/Blocks';
import Residences from '@/sections/home/Residences';
import CalcTeaser from '@/sections/home/CalcTeaser';
import DetailLayout from '@/components/layout/DetailLayout';
import Developer from '@/sections/home/Developer';
import NewsPreview from '@/sections/home/NewsPreview';
import { DeveloperBody, FaqBody, OverviewBody, PolicyBody, PriceBody, ProgressBody } from '@/sections/detail/DetailBodies';

/* Section tái sử dụng từ trang chủ (và thân trang chi tiết) cho từng trang con */
const SECTIONS = {
  '/tong-quan': () => (<><OverviewBody /><Facts /></>),
  '/vi-tri': () => (<><Location /><DeferredMap onTrack={track} /><Facts /></>),
  '/tien-ich': () => (<><LandscapeStory /><ProjectSpirit /><Lifestyle /></>),
  '/mat-bang': () => (<><Blocks /><Residences /><CalcTeaser /></>),
  '/gia-ban': () => (<><PriceBody /><CalcTeaser /></>),
  '/chinh-sach-ban-hang': () => <PolicyBody />,
  '/chu-dau-tu': () => (<><Developer /><DeveloperBody /></>),
  '/tien-do': () => (<><ProgressBody /><NewsPreview /></>),
  '/hoi-dap': () => <FaqBody />,
};

/**
 * Trang con theo nhóm từ khoá ngách (/vi-tri, /tien-ich, /mat-bang và bản /en).
 * Title / description / canonical / JSON-LD lấy từ pages[path] (src/seo/site-meta.js) — mỗi trang một <h1> riêng.
 */
export default function Topic({ path }) {
  const lang = useLang();
  const p = pageMeta(pages[path], lang);
  const Body = SECTIONS[path];
  return (
    <DetailLayout path={path} title={p.h1} breadcrumb={p.breadcrumb} intro={p.intro}>
      <Body />
    </DetailLayout>
  );
}
