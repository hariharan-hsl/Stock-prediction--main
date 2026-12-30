import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Smoothly fade out and remove the pre-hydration boot splash after first paint
const splash = document.getElementById('boot-splash')
if (splash) {
  const removeSplash = () => splash.remove()
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      splash.classList.add('boot-splash--hide')
      splash.addEventListener('transitionend', removeSplash, { once: true })
      setTimeout(removeSplash, 700)
    })
  })
}
