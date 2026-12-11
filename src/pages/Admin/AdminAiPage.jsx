import { useEffect, useState } from 'react'
import { useAdminI18n } from './useAdminI18n'
import { AdminService } from '../../services'
import { EmptyState, PageHeader, Tabs } from './AdminUi'

function AdminAiPage() {
  const { t } = useAdminI18n()
  const [intel, setIntel] = useState(null)
  const [draft, setDraft] = useState('')
  const [tab, setTab] = useState('assistant')
  const [messages, setMessages] = useState([{ role: 'bot', text: t.adminAiWelcome }])

  useEffect(() => {
    AdminService.getIntelligence().then(setIntel)
    return AdminService.subscribe(() => {
      AdminService.getIntelligence().then(setIntel)
    })
  }, [])

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'bot') {
        return [{ role: 'bot', text: t.adminAiWelcome }]
      }
      return prev
    })
  }, [t.adminAiWelcome])

  async function ask(event) {
    event.preventDefault()
    const q = draft.trim()
    if (!q) return
    setMessages((prev) => [...prev, { role: 'user', text: q }])
    setDraft('')
    const result = await AdminService.askIntelligence(q)
    setMessages((prev) => [...prev, { role: 'bot', text: `${result.answer}\n\n${result.disclaimer}` }])
  }

  return (
    <div>
      <PageHeader title={t.adminAiTitle} description={t.adminAiLead} />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'assistant', label: t.adminAssistant },
          { id: 'insights', label: t.adminInsights, count: intel?.insights?.length || 0 },
        ]}
      />

      {tab === 'assistant' ? (
        <section className="ak-admin-surface" style={{ maxWidth: 720 }}>
          <div className="ak-admin-surface__body">
            <div className="ak-admin-ai-thread">
              {messages.map((msg, idx) => (
                <div
                  key={`${msg.role}-${idx}`}
                  className={`ak-admin-ai-msg${msg.role === 'user' ? ' ak-admin-ai-msg--user' : ''}`}
                >
                  {msg.text}
                </div>
              ))}
            </div>
            <form className="ak-admin__toolbar" onSubmit={ask}>
              <input
                style={{ flex: 1, minWidth: 180 }}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t.adminAskPlaceholder}
                aria-label={t.adminAskAria}
              />
              <button type="submit" className="ak-admin-btn ak-admin-btn--primary">
                {t.adminAsk}
              </button>
            </form>
          </div>
        </section>
      ) : (
        <section className="ak-admin-surface" style={{ maxWidth: 720 }}>
          <div className="ak-admin-surface__body">
            {intel?.insights?.length ? (
              intel.insights.map((item) => (
                <article key={item.id} className="ak-admin-insight">
                  <strong>{item.title}</strong>
                  <p className="ak-admin-note" style={{ marginTop: 4 }}>
                    {item.text}
                  </p>
                </article>
              ))
            ) : (
              <EmptyState title={t.adminNoInsights} description={t.adminNoInsightsHint} />
            )}
            {intel?.disclaimer ? <p className="ak-admin-note">{intel.disclaimer}</p> : null}
          </div>
        </section>
      )}
    </div>
  )
}

export default AdminAiPage