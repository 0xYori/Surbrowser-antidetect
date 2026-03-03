import React from 'react'
import ReactDOM from 'react-dom/client'
import BrowserApp from './BrowserApp'
import './styles/browser.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserApp />
  </React.StrictMode>
)
