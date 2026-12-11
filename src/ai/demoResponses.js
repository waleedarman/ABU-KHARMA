/**
 * Replaceable mock response service for Abu Kharma AI.
 * Swap `getDemoReply` with a real API call later without changing the UI.
 */

export const TOPICS = [
  {
    id: 'recipes',
    title: 'Rezepte & Küche',
    text: 'Leckere Ideen mit Schwarzkümmelöl',
    prompt: 'Zeig mir ein einfaches Rezept mit Schwarzkümmelöl.',
  },
  {
    id: 'application',
    title: 'Anwendung',
    text: 'Tipps zur täglichen Nutzung',
    prompt: 'Wie verwende ich Schwarzkümmelöl im Alltag?',
  },
  {
    id: 'wellness',
    title: 'Wohlbefinden',
    text: 'Natürliche Vorteile für Ihre Gesundheit',
    prompt: 'Wofür wird Schwarzkümmelöl traditionell verwendet?',
  },
]

export const SUGGESTIONS = [
  { id: 'recipe', label: 'Ein einfaches Rezept', prompt: 'Gib mir ein einfaches Rezept mit Schwarzkümmelöl.' },
  { id: 'usage', label: 'Wie verwende ich das Öl?', prompt: 'Wie verwende ich Schwarzkümmelöl im Alltag?' },
  { id: 'taste', label: 'Wie schmeckt Schwarzkümmelöl?', prompt: 'Wie schmeckt Schwarzkümmelöl und wozu passt es?' },
]

const DEMO_NOTE =
  '\n\n—\n_Demo-Antwort (vorgefertigt). Keine individuelle Beratung. Bei gesundheitlichen Fragen bitte Fachpersonen fragen._'

const REPLIES = {
  recipes: [
    `Gerne – hier ein einfaches Demo-Rezept:

**Joghurt-Dip mit Schwarzkümmelöl**
1. 200 g natur Joghurt glatt rühren
2. 1 TL gefiltertes Abu-Kharma-Schwarzkümmelöl unterheben
3. Salz, Pfeffer, etwas Zitronenschale
4. Mit Kräutern und einem Tropfen Öl servieren

Passt zu Fladenbrot, Gemüse oder als Dressing-Basis.`,
    `Idee für die Küche (Demo):

**Salat-Finish**
- Gemischten Salat anrichten
- Mit Zitrone, Salz und einem Teelöffel Schwarzkümmelöl beträufeln
- Ungefiltertes Öl gibt mehr Würze, gefiltertes bleibt milder

Tipp: Öl erst am Ende zugeben, damit das Aroma frisch bleibt.`,
  ],
  application: [
    `So können Sie Schwarzkümmelöl im Alltag nutzen (Demo-Tipps):

- **In der Küche:** über Salate, Dips oder warme Gerichte träufeln
- **Äußerlich sparsam:** für Haut- oder Haarrituale, vorher verträglichkeit testen
- **Lagerung:** kühl, dunkel, fest verschlossen

Starten Sie mit kleinen Mengen und wählen Sie gefiltert (mild) oder ungefiltert (intensiver).`,
    `Tägliche Anwendung – Demo-Überblick:

1. Morgens einen Teelöffel in Joghurt oder Smoothie
2. Abends als Finish über Gemüse oder Hummus
3. Für Pflege nur verdünnt/sparsam und bei Unsicherheit abklären

Abu Kharma bietet gefilterte und ungefilterte Varianten – je nach Geschmack.`,
  ],
  wellness: [
    `Schwarzkümmelöl wird seit Generationen geschätzt (Demo-Info):

- Traditionell in der Küche und in Hausritualen
- Natürliches Produkt aus Nigella-sativa-Samen
- Abu Kharma steht für Herkunft aus Nablus und handwerkliche Qualität

Das ist allgemeine Produktinformation – keine Diagnose und kein Heilversprechen.`,
    `Zum Wohlbefinden (Demo, ohne medizinische Claims):

Viele nutzen Schwarzkümmelöl als Teil einer bewussten Ernährung und Pflege. Wichtig sind Qualität, maßvoller Gebrauch und bei Beschwerden der Rat von Fachpersonen.

Fragen Sie gerne nach Rezepten, Geschmack oder Unterschied gefiltert/ungefiltert.`,
  ],
  taste: [
    `Geschmack (Demo):

Gefiltertes Öl ist milder und klarer – gut für den täglichen Einsatz.
Ungefiltertes Öl schmeckt intensiver, leicht würzig-nussig und kann natürlich trüb sein.

Beide passen zu Joghurt, Salaten, Dips und orientalischen Gerichten.`,
  ],
  attachment: [
    `Danke für das Bild – in dieser Demo wird es nur lokal angezeigt und nicht analysiert.

Beschreiben Sie bitte kurz, wonach Sie suchen (z. B. Rezept, Anwendung oder Produktvariante), dann helfe ich mit einer Demo-Antwort weiter.`,
  ],
  followup: [
    `Gerne – worauf möchten Sie genauer eingehen?

- ein konkretes Rezept
- gefiltert vs. ungefiltert
- Tipps für die tägliche Nutzung

Schreiben Sie einfach Ihre nächste Frage.`,
    `Alles klar. Sagen Sie mir gerne, ob es um **Küche**, **Anwendung** oder **Produktwahl** geht – ich antworte in dieser Demo mit passenden Beispielen.`,
  ],
  default: [
    `Willkommen bei Abu Kharma AI (Demo).

Ich kann Ihnen Beispiele zu Rezepten, täglicher Anwendung und allgemeiner Produktinfo rund um Schwarzkümmelöl geben. Wählen Sie eine Karte, einen Vorschlag – oder stellen Sie Ihre Frage.`,
    `Danke für Ihre Nachricht. In dieser Demo antworte ich mit vorbereiteten Beispielen zu Küche, Anwendung und Tradition.

Probieren Sie z. B. „Ein einfaches Rezept“ oder fragen Sie nach dem Unterschied gefiltert/ungefiltert.`,
  ],
}

function detectTopic(text = '') {
  const q = text.toLowerCase()
  if (/bild|foto|anhang|image|attache/.test(q)) return 'attachment'
  if (/rezept|küche|kochen|salat|joghurt|essen|dip|braten/.test(q)) return 'recipes'
  if (/anwend|nutzung|alltag|wie verwende|wie nehme|dosier|pflege|haut|haar/.test(q)) return 'application'
  if (/geschmack|schmeckt|aroma|mild|intensiv|ungefiltert|gefiltert/.test(q)) return 'taste'
  if (/wohl|gesund|immun|vorteil|tradition|nablus|wohlbefinden/.test(q)) return 'wellness'
  if (/mehr|weiter|und dann|noch|genau/.test(q)) return 'followup'
  return 'default'
}

function pick(list, seed = 0) {
  if (!list?.length) return ''
  return list[Math.abs(seed) % list.length]
}

/**
 * @param {{ text: string, hasAttachment?: boolean, historyLength?: number }} input
 * @returns {Promise<{ text: string, topic: string, isDemo: true }>}
 */
export async function getDemoReply(input) {
  const text = input?.text?.trim() || ''
  const topic = input?.hasAttachment && !text ? 'attachment' : detectTopic(text)
  const pool = REPLIES[topic] || REPLIES.default
  const seed = (input?.historyLength || 0) + text.length
  const body = pick(pool, seed)

  // Simulate network/typing latency for future API swap
  await new Promise((r) => setTimeout(r, 650 + Math.min(900, text.length * 8)))

  return {
    text: `${body}${DEMO_NOTE}`,
    topic,
    isDemo: true,
  }
}
