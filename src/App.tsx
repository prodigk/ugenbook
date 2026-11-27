import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { FavoritesProvider } from "@/contexts/FavoritesContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ScrollToTop } from "@/components/ScrollToTop";
import { LibraryFooter } from "@/components/LibraryFooter";
import Index from "./pages/Index";
import BookDetail from "./pages/BookDetail";
import Admin from "./pages/Admin";
import Login from "./pages/Login";
import WritingShelf from "./pages/WritingShelf";
import Likes from "./pages/Likes";
import OAuthConsent from "./pages/OAuthConsent";
import McpDocs from "./pages/McpDocs";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <AuthProvider>
            <FavoritesProvider>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/book/:id" element={<BookDetail />} />
                <Route path="/s/:code" element={<BookDetail />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/login" element={<Login />} />
                <Route path="/likes" element={<Likes />} />
                <Route path="/ai-shelf" element={<WritingShelf />} />
                <Route
                  path="/ai-shelf/:bookId/:kind"
                  element={<WritingShelf />}
                />
                <Route path="/favorites" element={<Likes />} />
                <Route path="/mcp" element={<McpDocs />} />
                <Route
                  path="/.lovable/oauth/consent"
                  element={<OAuthConsent />}
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
              <LibraryFooter />
            </FavoritesProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
