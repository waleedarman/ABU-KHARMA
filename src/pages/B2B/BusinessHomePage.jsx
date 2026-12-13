import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import BusinessHero from './BusinessHero'
import BusinessCollection from './BusinessCollection'
import BusinessDiscoverQizha from './BusinessDiscoverQizha'
import BusinessForBusiness from './BusinessForBusiness'
import Heritage from '../UnsereGeschichte/Heritage'
import PathToGermany from '../UnsereGeschichte/PathToGermany'
import RecipesAi from '../UnsereGeschichte/RecipesAi'
import FaqSection from '../UnsereGeschichte/FaqSection'
import SectionDivider from '../UnsereGeschichte/SectionDivider'
import { useLanguage } from '../../i18n/LanguageContext'
import '../UnsereGeschichte/UnsereGeschichte.css'
import '../UnsereGeschichte/HeroHome.css'
import './BusinessHome.css'

function BusinessHomePage() {
  const { isRtl } = useLanguage()
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const target = document.getElementById(hash.replace('#', ''))
    if (target) {
      requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [hash])

  return (
    <main className="ak-story-page" dir={isRtl ? 'rtl' : 'ltr'}>
      <BusinessHero />
      <SectionDivider />
      <BusinessCollection />
      <SectionDivider />
      <BusinessDiscoverQizha />
      <SectionDivider />
      <Heritage />
      <SectionDivider />
      <PathToGermany />
      <SectionDivider />
      <BusinessForBusiness />
      <SectionDivider />
      <RecipesAi />
      <SectionDivider />
      <FaqSection />
    </main>
  )
}

export default BusinessHomePage
