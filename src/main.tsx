import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/global.css'
import { editorStore } from './ui/store'

// Development builds expose the store so browser tests can set up circuits directly.
if (import.meta.env.DEV) Object.assign(window, { __editorStore: editorStore })

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
