import { Navigate, Routes, Route } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { Suspense } from 'react'
import Home from './pages/Home.tsx'
import NotFound from './pages/NotFound.tsx'
import RouteLoading from './components/RouteLoading.tsx'
import SocialCard from './pages/SocialCard.tsx'
import Topics from './pages/Topics.tsx'
import { About, Post, Projects } from './routes.ts'
import { useAppOpened } from './hooks/useArrivalScroll.ts'

// The pages, under whichever router renders them: the browser's (main.tsx)
// or the build's, which writes each page's HTML (entry-server.tsx).
function App() {
  useAppOpened()
  return (
    <>
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/topics" element={<Topics />} />
          <Route path="/topics/:topic" element={<Home />} />
          <Route path="/social-card" element={<SocialCard />} />
          <Route path="/post/:slug" element={<Post />} />
          <Route path="/about" element={<About />} />
          <Route path="/projects" element={<Projects />} />
          <Route
            path="/untitled"
            element={
              <Navigate
                to="/intune-device-queries-to-level-up-your-device-management"
                replace
              />
            }
          />
          <Route path="/:slug" element={<Post />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Analytics />
    </>
  )
}

export default App
