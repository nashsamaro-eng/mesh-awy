import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { BookOpen, Bot } from "lucide-react";

export default function Welcome() {
  const [showButtons, setShowButtons] = useState(false);
  const [logoVisible, setLogoVisible] = useState(true);

  useEffect(() => {
    // Check if user has already seen the animation this session
    const hasSeenAnimation = sessionStorage.getItem('hasSeenWelcomeAnimation');
    
    if (hasSeenAnimation) {
      // Skip animation, show buttons immediately
      setLogoVisible(false);
      setShowButtons(true);
    } else {
      // Play animation for first time
      sessionStorage.setItem('hasSeenWelcomeAnimation', 'true');
      const timer = setTimeout(() => {
        setLogoVisible(false);
        setTimeout(() => {
          setShowButtons(true);
        }, 500);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center desert-pattern px-4 relative overflow-hidden">
      {/* Egyptian decorative elements */}
      <div className="absolute top-10 left-10 text-6xl text-egyptian-gold/20 animate-pharaoh-float">
        🏺
      </div>
      <div className="absolute top-20 right-16 text-4xl text-egyptian-gold/30 animate-nile-sparks">
        ⭐
      </div>
      <div className="absolute bottom-20 left-20 text-5xl text-egyptian-red/25 animate-pharaoh-float">
        🐪
      </div>
      <div className="absolute bottom-32 right-12 text-3xl text-egyptian-gold/40">
        ☀️
      </div>
      
      <div className="text-center relative z-10 egyptian-card p-8 rounded-2xl max-w-2xl mx-auto">
        {/* Welcome Logo Animation */}
        {logoVisible && (
          <div className="animate-fade-in mb-16">
            <h1 className="text-6xl md:text-8xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-egyptian-red to-egyptian-gold mb-4 animate-pyramid-glow">
              FahemYasta?
            </h1>
            <p className="text-xl md:text-2xl text-egyptian-black font-medium">
              Your Educational Journey Starts Here
            </p>
            <div className="w-24 h-1 bg-gradient-to-r from-egyptian-red via-egyptian-gold to-egyptian-black mx-auto mt-4 rounded-full animate-nile-sparks"></div>
          </div>
        )}

        {/* Navigation Buttons */}
        {showButtons && (
          <div className="animate-slide-up space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Link href="/study">
                <Button 
                  className="group pharaoh-button text-egyptian-white px-8 py-4 text-lg font-semibold min-w-[200px] transition-egyptian"
                  data-testid="button-study"
                >
                  <BookOpen className="mr-3 h-5 w-5 group-hover:rotate-12 transition-transform duration-300" />
                  Study
                </Button>
              </Link>
              <Link href="/ai-chat">
                <Button 
                  className="group pharaoh-button text-egyptian-white px-8 py-4 text-lg font-semibold min-w-[200px] transition-egyptian"
                  data-testid="button-ai-chat"
                >
                  <Bot className="mr-3 h-5 w-5 group-hover:scale-110 transition-transform duration-300" />
                  Fahmny AI
                </Button>
              </Link>
            </div>
            <p className="text-slate-500 mt-6 text-sm">
              Supporting Egyptian Thanawya Aama Students
            </p>
            <div className="mt-8 pt-4 border-t border-egyptian-gold/30">
              <p className="text-xs text-egyptian-gold/70 font-medium hieroglyph-accent">
                📱 Instagram: Kirozze
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
