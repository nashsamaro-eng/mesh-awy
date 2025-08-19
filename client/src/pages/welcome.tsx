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
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-violet-50 px-4">
      <div className="text-center">
        {/* Welcome Logo Animation */}
        {logoVisible && (
          <div className="animate-fade-in mb-16">
            <h1 className="text-6xl md:text-8xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600 mb-4">
              FahemYasta?
            </h1>
            <p className="text-xl md:text-2xl text-slate-600 font-medium">
              Your Educational Journey Starts Here
            </p>
            <div className="w-24 h-1 bg-gradient-to-r from-blue-500 to-violet-500 mx-auto mt-4 rounded-full"></div>
          </div>
        )}

        {/* Navigation Buttons */}
        {showButtons && (
          <div className="animate-slide-up space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <Link href="/study">
                <Button 
                  className="group bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 text-lg font-semibold min-w-[200px] transition-all duration-300 shadow-lg hover:shadow-xl hover:-translate-y-1"
                  data-testid="button-study"
                >
                  <BookOpen className="mr-3 h-5 w-5 group-hover:rotate-12 transition-transform duration-300" />
                  Study
                </Button>
              </Link>
              <Link href="/ai-chat">
                <Button 
                  className="group bg-violet-600 hover:bg-violet-700 text-white px-8 py-4 text-lg font-semibold min-w-[200px] transition-all duration-300 shadow-lg hover:shadow-xl hover:-translate-y-1"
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
          </div>
        )}
      </div>
    </div>
  );
}
