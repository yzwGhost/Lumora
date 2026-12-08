import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import App from './App'
import { Sprite } from './components/Sprite'
import './styles.css'

// 构建标识：控制台会打印当前加载的 bundle，用于确认浏览器是否在用最新构建
const bundle = (document.querySelector('script[type="module"]') as HTMLScriptElement | null)?.src.split('/').pop() ?? 'dev'
console.info('[Lumora] bundle', bundle)
;(window as any).__LUMORA_BUNDLE__ = bundle

createRoot(document.getElementById('root')!).render(
  <>
    <Sprite />
    <App />
    <Toaster
      position="bottom-center"
      offset={{ bottom: 88 }}
      toastOptions={{ className: 'lumora-toast', duration: 2600 }}
    />
  </>,
)
