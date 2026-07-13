import { createApp } from './app.js'

const port = Number(process.env.PORT) || 5173
const host = process.env.HOST || '127.0.0.1'
const { app, vault } = await createApp()

const server = app.listen(port, host, () => {
  console.log(`Site Steward is running at http://${host}:${port}`)
})

function shutdown(signal) {
  console.log(`Received ${signal}; shutting down.`)
  server.close(() => {
    vault.close()
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
