import { Link } from 'react-router-dom'
import { useMemo } from 'react'
import filteredPhoto from '@ak-shop/filtered-product.webp'
import unfilteredPhoto from '@ak-shop/unfiltered-product.webp'
import { useLanguage } from '../../i18n/LanguageContext'
import './B2BTheme.css'

function ProductInfoPage() {
  const { t, isRtl } = useLanguage()

  const blocks = useMemo(
    () => [
      {
        title: t.b2bProductFilteredName,
        photo: filteredPhoto,
        points: [t.b2bInfoFiltered1, t.b2bInfoFiltered2],
      },
      {
        title: t.b2bProductUnfilteredName,
        photo: unfilteredPhoto,
        points: [t.b2bInfoUnfiltered1, t.b2bInfoUnfiltered2],
      },
    ],
    [t],
  )

  return (
    <main className="ak-b2b" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="ak-b2b__shell">
        <p className="ak-b2b__eyebrow">{t.b2bNavProductInfo}</p>
        <h1 className="ak-b2b__title">{t.b2bPinfoTitle}</h1>
        <p className="ak-b2b__lead">{t.b2bPinfoLead}</p>

        <div className="ak-b2b-pinfo">
          {blocks.map((block) => (
            <article key={block.title} className="ak-b2b-pinfo__card">
              <div className="ak-b2b-pinfo__media">
                <img src={block.photo} alt="" />
              </div>
              <div className="ak-b2b-pinfo__body">
                <h2>{block.title}</h2>
                <ul className="ak-b2b-pinfo__list">
                  {block.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <div className="ak-b2b__actions">
                  <Link to="/unternehmen/grosshandel" className="ak-b2b__btn ak-b2b__btn--primary">
                    {t.b2bGoWholesale}
                  </Link>
                  <Link to="/unternehmen/grosshandel?intent=sample" className="ak-b2b__btn ak-b2b__btn--ghost">
                    {t.b2bWhSvcSample}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  )
}

export default ProductInfoPage
