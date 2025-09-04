// =============================================
// Project: Rural STEM Gamified Learning Platform
// Target: Low-cost Android phones (via PWA) & Web
// Frontend Language: TypeScript (React + Vite-style setup)
// Backend Language: Node.js (TypeScript or JavaScript)
// Database: SQLite (SQL schema provided)
// Offline: Service Worker + IndexedDB
// Multilingual: Simple i18n dictionary (en, hi, kn)
// Analytics: Local event store with online sync
// =============================================

// ─────────────────────────────────────────────
// FILE: src/main.tsx
// ─────────────────────────────────────────────
import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'

// Simple in-file i18n (extendable / can be externalized as JSON)
const translations: Record<string, Record<string,string>> = {
  en: {
    app_title: 'Rural STEM Learning',
    start_learning: 'Start Learning',
    teacher_dashboard: 'Teacher Dashboard',
    select_language: 'Language',
    math_quiz: 'Math Quiz',
    score: 'Score',
    submit: 'Submit',
    next: 'Next',
    you_unlocked: 'You unlocked',
    badge: 'badge!',
    sync_now: 'Sync Now',
    synced: 'Synced!',
    offline: 'Offline mode: your progress will sync when online.',
    welcome: 'Welcome',
  },
  hi: {
    app_title: 'ग्रामीण STEM सीख',
    start_learning: 'सीखना शुरू करें',
    teacher_dashboard: 'शिक्षक डैशबोर्ड',
    select_language: 'भाषा',
    math_quiz: 'गणित प्रश्नोत्तरी',
    score: 'अंक',
    submit: 'जमा करें',
    next: 'अगला',
    you_unlocked: 'आपने अनलॉक किया',
    badge: 'बैज!',
    sync_now: 'सिंक करें',
    synced: 'सिंक हो गया!',
    offline: 'ऑफ़लाइन मोड: आपका प्रगति डेटा ऑनलाइन होते ही सिंक होगा।',
    welcome: 'स्वागत है',
  },
  kn: {
    app_title: 'ಗ್ರಾಮೀಣ STEM ಕಲಿಕೆ',
    start_learning: 'ಕಲಿಕೆಯನ್ನು ಆರಂಭಿಸಿ',
    teacher_dashboard: 'ಶಿಕ್ಷಕರ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    select_language: 'ಭಾಷೆ',
    math_quiz: 'ಗಣಿತ ಪ್ರಶ್ನೋತ್ತರ',
    score: 'ಅಂಕ',
    submit: 'ಸಲ್ಲಿಸು',
    next: 'ಮುಂದೆ',
    you_unlocked: 'ನೀವು ಅನ್ಲಾಕ್ ಮಾಡಿದೆ',
    badge: 'ಬ್ಯಾಡ್ಜ್!',
    sync_now: 'ಸಿಂಕ್ ಮಾಡಿ',
    synced: 'ಸಿಂಕ್ ಆಯಿತು!',
    offline: 'ಆಫ್‌ಲೈನ್ ಮೋಡ್: ನಿಮ್ಮ ಪ್ರಗತಿ ಆನ್‌ಲೈನ್ ಆದಾಗ ಸಿಂಕ್ ಆಗುತ್ತದೆ.',
    welcome: 'ಸ್ವಾಗತ',
  }
}

// Simple IndexedDB wrapper (no external deps)
class LocalDB {
  private dbPromise: Promise<IDBDatabase>
  constructor(private name = 'rural-stem-db', private version = 1) {
    this.dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, this.version)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('progress')) {
          db.createObjectStore('progress', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('events')) {
          db.createObjectStore('events', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  async put(store: string, value: any) {
    const db = await this.dbPromise
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite')
      tx.objectStore(store).put(value)
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
  }
  async add(store: string, value: any) {
    const db = await this.dbPromise
    return new Promise<number>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite')
      const req = tx.objectStore(store).add(value)
      req.onsuccess = () => resolve(req.result as number)
      tx.onerror = () => reject(tx.error)
    })
  }
  async getAll(store: string) {
    const db = await this.dbPromise
    return new Promise<any[]>((resolve, reject) => {
      const tx = db.transaction(store, 'readonly')
      const req = tx.objectStore(store).getAll()
      req.onsuccess = () => resolve(req.result as any[])
      tx.onerror = () => reject(tx.error)
    })
  }
  async clear(store: string) {
    const db = await this.dbPromise
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite')
      tx.objectStore(store).clear()
      tx.oncomplete = () => resolve(true)
      tx.onerror = () => reject(tx.error)
    })
  }
}
const db = new LocalDB()

// Simple event logger for analytics (stores offline)
async function logEvent(type: string, payload: any) {
  await db.add('events', { type, payload, ts: Date.now() })
}

// Sync events to backend when online
async function syncEvents(): Promise<boolean> {
  const events = await db.getAll('events')
  if (!events.length) return true
  try {
    const res = await fetch('/api/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: await getDeviceId(), events })
    })
    if (res.ok) {
      await db.clear('events')
      return true
    }
  } catch {}
  return false
}

async function getDeviceId(): Promise<string> {
  const key = 'deviceId'
  const existing = (await db.getAll('settings')).find((s:any)=>s.key===key)
  if (existing) return existing.value
  const v = crypto.randomUUID()
  await db.put('settings', { key, value: v })
  return v
}

// Language context
const LangCtx = React.createContext<{ lang: string; setLang: (l:string)=>void }>({ lang: 'en', setLang: ()=>{} })
function useT() {
  const { lang } = React.useContext(LangCtx)
  return (k: string) => translations[lang]?.[k] ?? translations['en'][k] ?? k
}

// Simple content (could be fetched per-language from backend)
const QUIZ: Record<string, { q: string; options: string[]; answer: number }[]> = {
  en: [
    { q: 'What is 12 × 3?', options: ['36', '24', '15', '30'], answer: 0 },
    { q: 'Area of a 4×5 rectangle?', options: ['9', '20', '25', '10'], answer: 1 },
  ],
  hi: [
    { q: '12 × 3 कितना?', options: ['36', '24', '15', '30'], answer: 0 },
    { q: '4×5 आयत का क्षेत्रफल?', options: ['9', '20', '25', '10'], answer: 1 },
  ],
  kn: [
    { q: '12 × 3 ಎಷ್ಟು?', options: ['36', '24', '15', '30'], answer: 0 },
    { q: '4×5 ಆಯತದ ವಿಸ್ತೀರ್ಣ?', options: ['9', '20', '25', '10'], answer: 1 },
  ],
}

function LanguagePicker() {
  const { lang, setLang } = React.useContext(LangCtx)
  const t = useT()
  return (
    <label className="inline-flex items-center gap-2">
      <span>{t('select_language')}:</span>
      <select className="border rounded p-1" value={lang} onChange={e=>setLang(e.target.value)}>
        <option value="en">English</option>
        <option value="hi">हिन्दी</option>
        <option value="kn">ಕನ್ನಡ</option>
      </select>
    </label>
  )
}

function AppShell({ children }: { children: React.ReactNode }) {
  const t = useT()
  const [isOnline, setIsOnline] = React.useState<boolean>(navigator.onLine)
  const [synced, setSynced] = React.useState(false)

  React.useEffect(() => {
    const go = async () => {
      if (navigator.onLine) {
        const ok = await syncEvents()
        setSynced(ok)
      }
    }
    go()
    const onOnline = () => { setIsOnline(true); go() }
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [])

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="p-3 shadow bg-white flex items-center justify-between">
        <nav className="flex items-center gap-4">
          <Link to="/" className="font-semibold">🏫 {t('app_title')}</Link>
          <Link to="/learn" className="underline">{t('start_learning')}</Link>
          <Link to="/teacher" className="underline">{t('teacher_dashboard')}</Link>
        </nav>
        <div className="flex items-center gap-4">
          <LanguagePicker />
          <button className="border rounded px-2 py-1" onClick={async()=>{ const ok = await syncEvents(); setSynced(ok) }}>{t('sync_now')}</button>
        </div>
      </header>
      {!isOnline && (
        <div className="bg-yellow-100 text-yellow-900 p-2 text-center">{t('offline')}</div>
      )}
      {synced && (
        <div className="bg-green-100 text-green-900 p-2 text-center">✅ {t('synced')}</div>
      )}
      <main className="p-4 max-w-3xl mx-auto">{children}</main>
    </div>
  )
}

function Home() {
  const t = useT()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('welcome')} 👋</h1>
      <p>
        This PWA works offline, stores student progress locally, and syncs when online. It demonstrates multilingual content and a simple gamified quiz with badges.
      </p>
      <ul className="list-disc pl-6">
        <li>🎮 {t('math_quiz')} with points & badges</li>
        <li>🌐 {t('select_language')}: English / हिन्दी / ಕನ್ನಡ</li>
        <li>📶 Offline-first (IndexedDB + Service Worker)</li>
        <li>📊 Teacher analytics with per-student progress</li>
      </ul>
    </div>
  )
}

function Badge({ label }:{label:string}) {
  return <span className="inline-block bg-indigo-600 text-white px-2 py-1 rounded-full text-sm">🏅 {label}</span>
}

function Learn() {
  const { lang } = React.useContext(LangCtx)
  const t = useT()
  const [i, setI] = React.useState(0)
  const [sel, setSel] = React.useState<number | null>(null)
  const [score, setScore] = React.useState(0)
  const [badge, setBadge] = React.useState<string | null>(null)
  const quiz = QUIZ[lang] ?? QUIZ.en
  const q = quiz[i]

  async function submit() {
    if (sel === null) return
    const correct = sel === q.answer
    setScore(s => s + (correct ? 10 : 0))
    await db.add('progress', { ts: Date.now(), q: q.q, correct })
    await logEvent('answer', { q: q.q, correct })
    if (correct && score + 10 >= 20) {
      setBadge('Math Starter')
      await logEvent('badge_unlocked', { badge: 'Math Starter' })
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">{t('math_quiz')}</h2>
      <div className="p-4 rounded-lg bg-white shadow">
        <div className="mb-2 text-gray-700">Q{i+1}. {q.q}</div>
        <div className="grid gap-2">
          {q.options.map((opt, idx) => (
            <label key={idx} className={`border rounded p-2 cursor-pointer ${sel===idx?'ring-2 ring-indigo-600':''}`}>
              <input type="radio" className="mr-2" name="opt" onChange={()=>setSel(idx)} checked={sel===idx} />
              {opt}
            </label>
          ))}
        </div>
        <div className="flex items-center gap-2 mt-3">
          <button className="bg-indigo-600 text-white px-3 py-1 rounded" onClick={submit}>{t('submit')}</button>
          <button className="border px-3 py-1 rounded" onClick={()=>{ setSel(null); setI(Math.min(i+1, quiz.length-1)); }}>{t('next')}</button>
          <div className="ml-auto font-semibold">{t('score')}: {score}</div>
        </div>
        {badge && (
          <div className="mt-3">{t('you_unlocked')} <Badge label={`${badge} ${t('badge')}`} /></div>
        )}
      </div>
    </div>
  )
}

function Teacher() {
  const [progress, setProgress] = React.useState<any[]>([])
  React.useEffect(() => { (async ()=>{
    const rows = await db.getAll('progress')
    setProgress(rows)
  })() }, [])

  const perDay = progress.reduce<Record<string, { attempts: number; correct: number }>>((acc, r:any)=>{
    const day = new Date(r.ts).toISOString().slice(0,10)
    acc[day] ??= { attempts: 0, correct: 0 }
    acc[day].attempts += 1
    acc[day].correct += r.correct ? 1 : 0
    return acc
  }, {})
  const rows = Object.entries(perDay).map(([day, agg])=>({ day, ...agg }))

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">📊 Teacher Analytics (Local Demo)</h2>
      <p className="text-sm text-gray-600">Aggregated attempts & correctness per day. In production, these sync to the server for class-level analytics.</p>
      <div className="overflow-x-auto">
        <table className="min-w-full bg-white rounded shadow">
          <thead>
            <tr className="text-left">
              <th className="p-2">Date</th>
              <th className="p-2">Attempts</th>
              <th className="p-2">Correct</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r=> (
              <tr key={r.day} className="border-t">
                <td className="p-2">{r.day}</td>
                <td className="p-2">{r.attempts}</td>
                <td className="p-2">{r.correct}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td className="p-2" colSpan={3}>No data yet. Ask students to try the quiz.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Root() {
  const [lang, setLang] = React.useState<'en'|'hi'|'kn'>('en')
  React.useEffect(()=>{
    // register service worker for offline caching
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(()=>{})
    }
  }, [])
  return (
    <LangCtx.Provider value={{ lang, setLang }}>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<Home/>} />
            <Route path="/learn" element={<Learn/>} />
            <Route path="/teacher" element={<Teacher/>} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </LangCtx.Provider>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Root />)

// ─────────────────────────────────────────────
// FILE: public/sw.js  (Service Worker)
// Offline-first: cache shell + content
// ─────────────────────────────────────────────
const CACHE = 'rural-stem-cache-v1'
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
]
self.addEventListener('install', (e) => {
  e.waitUntil((async ()=>{
    const cache = await caches.open(CACHE)
    await cache.addAll(ASSETS)
    self.skipWaiting()
  })())
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async()=>{
    const keys = await caches.keys()
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))
    self.clients.claim()
  })())
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  e.respondWith((async()=>{
    const cache = await caches.open(CACHE)
    const cached = await cache.match(req)
    try {
      const fresh = await fetch(req)
      cache.put(req, fresh.clone())
      return fresh
    } catch {
      return cached || new Response('Offline', { status: 503 })
    }
  })())
})

// ─────────────────────────────────────────────
// FILE: index.html  (minimal shell for PWA)
// ─────────────────────────────────────────────
/*
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="theme-color" content="#ffffff"/>
    <title>Rural STEM Learning</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
*/

// ─────────────────────────────────────────────
// FILE: public/manifest.webmanifest (installable on Android)
// ─────────────────────────────────────────────
/*
{
  "name": "Rural STEM Learning",
  "short_name": "STEM",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
*/

// ─────────────────────────────────────────────
// FILE: server/index.ts (Node + Express backend)
// ─────────────────────────────────────────────
/*
import express from 'express'
import cors from 'cors'
import sqlite3 from 'sqlite3'
import { open } from 'sqlite'

const app = express()
app.use(cors())
app.use(express.json())

let db: any
async function init() {
  db = await open({ filename: './data.db', driver: sqlite3.Database })
  await db.exec(`
    CREATE TABLE IF NOT EXISTS devices (
      device_id TEXT PRIMARY KEY,
      last_seen INTEGER
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT,
      ts INTEGER,
      type TEXT,
      payload TEXT
    );
    CREATE TABLE IF NOT EXISTS progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT,
      ts INTEGER,
      correct INTEGER
    );
  `)
}

app.post('/api/sync', async (req, res) => {
  const { deviceId, events } = req.body
  if (!deviceId || !Array.isArray(events)) return res.status(400).json({ error: 'bad_request' })
  await db.run('INSERT OR REPLACE INTO devices(device_id, last_seen) VALUES (?, ?)', deviceId, Date.now())
  const stmt = await db.prepare('INSERT INTO events(device_id, ts, type, payload) VALUES (?, ?, ?, ?)')
  for (const e of events) {
    await stmt.run(deviceId, e.ts, e.type, JSON.stringify(e.payload))
    if (e.type === 'answer') {
      await db.run('INSERT INTO progress(device_id, ts, correct) VALUES (?, ?, ?)', deviceId, e.ts, e.payload.correct ? 1 : 0)
    }
  }
  await stmt.finalize()
  res.json({ ok: true })
})

app.get('/api/analytics/summary', async (req, res) => {
  const rows = await db.all('SELECT date(ts/1000, "unixepoch") as day, COUNT(*) attempts, SUM(correct) correct FROM progress GROUP BY day ORDER BY day DESC LIMIT 30')
  res.json(rows)
})

app.get('/api/content/:lang', async (req, res) => {
  const { lang } = req.params
  // In production, serve curated, localized content here
  res.json({ lessons: [], quizzes: [] })
})

init().then(()=>{
  const port = process.env.PORT || 8080
  app.listen(port, ()=>console.log('API on :'+port))
})
*/

// ─────────────────────────────────────────────
// FILE: server/schema.sql (SQLite schema & indices)
// ─────────────────────────────────────────────
/*
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS devices (
  device_id TEXT PRIMARY KEY,
  last_seen INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT,
  ts INTEGER,
  type TEXT,
  payload TEXT
);
CREATE INDEX IF NOT EXISTS events_device_idx ON events(device_id);
CREATE TABLE IF NOT EXISTS progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT,
  ts INTEGER,
  correct INTEGER
);
CREATE INDEX IF NOT EXISTS progress_day_idx ON progress(ts);
*/

// ─────────────────────────────────────────────
// FILE: README.md (Deployment & Notes)
// ─────────────────────────────────────────────
/*
# Rural STEM Gamified Learning Platform (Starter)

## Languages Used
- **Frontend:** TypeScript (React, PWA)
- **Backend:** Node.js (TypeScript or JavaScript)
- **Database:** SQLite (SQL schema provided)

## Features
- Offline-first PWA (Service Worker + IndexedDB)
- Multilingual UI (English, Hindi, Kannada) — easily extensible
- Simple gamified quiz with points & badge
- Local analytics + server sync
- Installable on Android (Add to Home Screen)

## Getting Started

### Frontend
```bash
# using Vite (recommended)
npm create vite@latest rural-stem -- --template react-ts
cd rural-stem
npm i
# add Tailwind (optional aesthetics) and copy src/main.tsx, public/sw.js, manifest
npm run dev
```

### Backend
```bash
mkdir server && cd server
npm init -y
npm i express cors sqlite3 sqlite
# if using TS:
npm i -D typescript ts-node @types/express @types/node
# copy index.ts and schema.sql
npx ts-node index.ts
```

### Sync
- Frontend posts events to `/api/sync` when online.
- Expose server under same origin or set CORS.

## Extending
- Replace in-file quizzes with content fetched from `/api/content/:lang`.
- Add subject modules (Physics, Chemistry, Biology) with mini-games.
- Add role-based auth for teachers (PIN) and school-level aggregation.
- Use Background Sync / Periodic Sync (where supported) for robust uploads.

## Measuring the 15% Engagement Lift
- Track DAU, time-on-task, sessions/week and compare baseline vs. post-launch.
- Export `/api/analytics/summary` to teacher dashboard and CSV.
*/
