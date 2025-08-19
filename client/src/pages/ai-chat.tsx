import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutation } from "@tanstack/react-query";
import { sendChatMessage } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ArrowLeft, Send, Bot, User } from "lucide-react";

interface Message {
  id: string;
  content: string;
  isUser: boolean;
  timestamp: Date;
}

export default function AIChat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      content: "مرحباً! أنا هنا لمساعدتك في دراسة الثانوية العامة. يمكنك سؤالي عن أي موضوع في الكيمياء، الفيزياء، الرياضيات، الأحياء، أو أي مادة أخرى!\n\nHello! I'm here to help you with your Thanawya Aama studies. You can ask me about any topic in Chemistry, Physics, Mathematics, Biology, or any other subject!",
      isUser: false,
      timestamp: new Date(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const chatMutation = useMutation({
    mutationFn: sendChatMessage,
    onSuccess: (data) => {
      const aiMessage: Message = {
        id: data.id || Date.now().toString(),
        content: data.response,
        isUser: false,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiMessage]);
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: "Chat Error",
        description: error.message,
      });
    },
  });

  const handleSendMessage = () => {
    if (!inputValue.trim() || chatMutation.isPending) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      content: inputValue.trim(),
      isUser: true,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    chatMutation.mutate(inputValue.trim());
    setInputValue("");
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <>
      {/* Navigation Header */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <Link href="/">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-violet-600 hover:text-violet-700 mr-4"
                  data-testid="button-back-home"
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
              </Link>
              <div className="flex items-center">
                <Bot className="text-violet-600 mr-2 h-6 w-6" />
                <h1 className="text-2xl font-bold text-slate-800">Fahmny AI</h1>
              </div>
            </div>
            <div className="flex items-center text-sm text-slate-500">
              <div className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></div>
              Online
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 h-screen flex flex-col">
        {/* Chat Header */}
        <div className="bg-gradient-to-r from-violet-50 to-blue-50 border-b border-slate-200 p-6 text-center">
          <h2 className="text-xl font-semibold text-slate-800 mb-2">Your AI Study Assistant</h2>
          <p className="text-slate-600">
            Ask me anything about your Thanawya Aama subjects! I'm here to help you understand concepts, solve problems, and guide your learning.
          </p>
        </div>

        {/* Chat Messages Container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4" data-testid="chat-messages">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex items-start gap-3 ${message.isUser ? "justify-end" : ""}`}
              data-testid={`message-${message.id}`}
            >
              {!message.isUser && (
                <div className="w-8 h-8 bg-violet-600 rounded-full flex items-center justify-center flex-shrink-0">
                  <Bot className="text-white h-4 w-4" />
                </div>
              )}

              <div
                className={`rounded-lg p-4 max-w-md ${
                  message.isUser
                    ? "bg-violet-600 text-white"
                    : "bg-white border border-slate-200 shadow-sm"
                }`}
              >
                <p className={`whitespace-pre-wrap ${message.isUser ? "text-white" : "text-slate-800"}`}>
                  {message.content}
                </p>
                <div className={`text-xs mt-2 ${message.isUser ? "text-violet-200" : "text-slate-500"}`}>
                  {formatTime(message.timestamp)}
                </div>
              </div>

              {message.isUser && (
                <div className="w-8 h-8 bg-slate-300 rounded-full flex items-center justify-center flex-shrink-0">
                  <User className="text-slate-600 h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {/* Loading indicator */}
          {chatMutation.isPending && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-violet-600 rounded-full flex items-center justify-center flex-shrink-0">
                <Bot className="text-white h-4 w-4" />
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                <LoadingSpinner size="sm" className="text-violet-600" />
                <p className="text-slate-600 ml-2 inline">Thinking...</p>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input */}
        <div className="border-t border-slate-200 p-4 bg-white">
          <div className="flex gap-3">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask me anything about your studies... (Arabic or English)"
              className="flex-1"
              disabled={chatMutation.isPending}
              data-testid="input-chat-message"
            />
            <Button
              onClick={handleSendMessage}
              disabled={!inputValue.trim() || chatMutation.isPending}
              className="bg-violet-600 hover:bg-violet-700 flex items-center gap-2"
              data-testid="button-send-message"
            >
              {chatMutation.isPending ? (
                <LoadingSpinner size="sm" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Send
            </Button>
          </div>
          <p className="text-xs text-slate-500 mt-2 text-center">
            AI responses are generated to help with Thanawya Aama curriculum
          </p>
        </div>
      </div>
    </>
  );
}
