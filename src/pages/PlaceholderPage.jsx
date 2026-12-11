import { Link } from 'react-router-dom'

function PlaceholderPage({ title }) {
  return (
    <main
      className="ak-placeholder"
      style={{
        minHeight: '70vh',
        display: 'grid',
        placeContent: 'center',
        gap: 12,
        textAlign: 'center',
        padding: 24,
        background: '#faf5ed',
        color: '#181814',
        fontFamily: "'Open Sans', Arial, sans-serif",
      }}
    >
      <h1 style={{ margin: 0, color: '#35461e', fontFamily: "Georgia, 'Times New Roman', serif" }}>
        {title}
      </h1>
      <p style={{ margin: 0, color: '#65635f' }}>Diese Seite folgt in einem späteren Schritt.</p>
      <p style={{ marginTop: 8 }}>
        <Link to="/anmelden" style={{ color: '#394b1e', fontWeight: 600 }}>
          Zur Anmeldung
        </Link>
        {' · '}
        <Link to="/unsere-geschichte" style={{ color: '#394b1e', fontWeight: 600 }}>
          Unsere Geschichte
        </Link>
      </p>
    </main>
  )
}

export default PlaceholderPage
