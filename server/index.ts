import express from 'express'
import cors from 'cors'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ThreadStore } from './lib/thread-store.js'
import { normalizeFolder } from './lib/path-utils.js'

const app = express()
const store = new ThreadStore()
const port = Number(process.env.PORT ?? 4318)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../dist')

app.use(cors())
app.use(express.json())

app.get('/api/health', (_req: express.Request, res: express.Response) => {
  res.json({ ok: true, now: new Date().toISOString() })
})

app.get('/api/projects', async (_req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const projects = await store.getProjects()
    res.json(projects)
  } catch (error) {
    next(error)
  }
})

app.get('/api/threads', async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const folder = typeof req.query.folder === 'string' ? req.query.folder : ''

  if (!folder) {
    res.status(400).json({ error: 'folder query parameter is required' })
    return
  }

  try {
    const threads = await store.getThreadsForFolder(normalizeFolder(folder))
    res.json(threads)
  } catch (error) {
    next(error)
  }
})

if (existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (_req: express.Request, res: express.Response) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  void _next
  const message = error instanceof Error ? error.message : 'Unknown server error'
  res.status(500).json({ error: message })
})

app.listen(port, () => {
  console.log(`coder-superivor server listening on http://localhost:${port}`)
})
