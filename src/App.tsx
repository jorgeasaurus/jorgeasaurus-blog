import { Navigate, Outlet, Routes, Route } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { Suspense } from 'react'
import NotFound from './pages/NotFound.tsx'
import RouteLoading from './components/RouteLoading.tsx'
import ListingField from './components/ListingField.tsx'
import SocialCard from './pages/SocialCard.tsx'
import { About, Home, Post, Projects, Topics } from './routes.ts'

// The pages, under whichever router renders them: the browser's (main.tsx)
// or the build's, which writes each page's HTML (entry-server.tsx).
function App() {
  return (
    <>
      <Routes>
        <Route path="/social-card" element={<SocialCard />} />
        <Route
          element={
            <ListingField>
              <Suspense fallback={<RouteLoading />}>
                <Outlet />
              </Suspense>
            </ListingField>
          }
        >
          <Route path="/" element={<Home />} />
          <Route path="/topics" element={<Topics />} />
          <Route path="/topics/:topic" element={<Home />} />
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
        </Route>
      </Routes>
      <Analytics />
    </>
  )
}

export default App
