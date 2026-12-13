function PackingSummary({ line, t }) {
  if (!line) return null
  const method = line.orderingMethod === 'cartons' ? t.b2bOrderByCartons : t.b2bOrderByUnits
  return (
    <dl className="ak-pack">
      <div><dt>{t.b2bOrderMethod}</dt><dd>{method}</dd></div>
      <div><dt>{t.b2bCartonCapacity}</dt><dd>{line.cartonCapacity || '—'} {t.b2bFieldUnits}</dd></div>
      <div><dt>{t.b2bTotalUnits}</dt><dd>{line.units}</dd></div>
      <div><dt>{t.b2bFullCartons}</dt><dd>{line.fullCartons ?? '—'}</dd></div>
      <div><dt>{t.b2bRemainingUnits}</dt><dd>{line.remainingUnits ?? '—'}</dd></div>
    </dl>
  )
}

export default PackingSummary
