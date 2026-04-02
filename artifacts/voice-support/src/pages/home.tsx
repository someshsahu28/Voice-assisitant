import { useState, useRef, useEffect, Fragment } from "react";
import { Mic, Square, Send, Package, ShieldCheck, Clock, RefreshCcw, CreditCard } from "lucide-react";
import { useSupportQuery, useTranscribeAudio, useListOrders, useGetPolicies } from "@workspace/api-client-react";
import { useMediaRecorder } from "@/hooks/use-media-recorder";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  audioUrl?: string;
  ordersFound?: any[];
}

function renderMessageText(text: string) {
  // Strip any stray markdown characters that might come through
  const cleaned = text
    .replace(/\*\*(.*?)\*\*/g, "$1")  // **bold** → plain
    .replace(/\*(.*?)\*/g, "$1")       // *italic* → plain
    .replace(/^[-•]\s+/gm, "")        // leading bullet/dash → plain
    .replace(/`(.*?)`/g, "$1");        // `code` → plain

  // Split on blank lines for paragraphs, then handle single newlines
  const paragraphs = cleaned.split(/\n\n+/);

  return paragraphs.map((para, pi) => {
    const lines = para.split("\n").filter(l => l.trim() !== "");
    return (
      <p key={pi} className={`text-[15px] leading-relaxed${pi > 0 ? " mt-2" : ""}`}>
        {lines.map((line, li) => (
          <Fragment key={li}>
            {li > 0 && <br />}
            {line}
          </Fragment>
        ))}
      </p>
    );
  });
}

const SAMPLE_QUESTIONS = [
  "Where is my order?",
  "I want to return a product",
  "What's your refund policy?",
  "My package is damaged"
];

export default function Home() {
  const [userId, setUserId] = useState("U1");
  const [textInput, setTextInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi there. I'm your support assistant. How can I help you today?"
    }
  ]);
  
  const { isRecording, startRecording, stopRecording } = useMediaRecorder();
  const audioPlayerRef = useRef<HTMLAudioElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const transcribeMutation = useTranscribeAudio();
  const queryMutation = useSupportQuery();
  const { data: orders, isLoading: isLoadingOrders } = useListOrders();
  const { data: policies, isLoading: isLoadingPolicies } = useGetPolicies();

  const isProcessing = transcribeMutation.isPending || queryMutation.isPending;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleRecordToggle = async () => {
    if (isRecording) {
      const { base64, mimeType } = await stopRecording();
      
      try {
        const transcribeRes = await transcribeMutation.mutateAsync({
          data: { audio: base64, mimeType }
        });
        
        const text = transcribeRes.text;
        if (text) {
          handleSubmitQuery(text);
        }
      } catch (error) {
        console.error("Transcription failed:", error);
      }
    } else {
      startRecording();
    }
  };

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    handleSubmitQuery(textInput);
    setTextInput("");
  };

  const handleSubmitQuery = async (queryText: string) => {
    const userMsgId = Date.now().toString();
    setMessages(prev => [...prev, { id: userMsgId, role: "user", text: queryText }]);

    try {
      const res = await queryMutation.mutateAsync({
        data: { query: queryText, userId }
      });

      let audioUrl;
      if (res.audioBase64) {
        const binary = atob(res.audioBase64);
        const array = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          array[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([array], { type: "audio/mp3" });
        audioUrl = URL.createObjectURL(blob);
        
        if (audioPlayerRef.current) {
          audioPlayerRef.current.src = audioUrl;
          audioPlayerRef.current.play();
        }
      }

      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        text: res.responseText,
        audioUrl,
        ordersFound: res.ordersFound
      }]);
      
    } catch (error) {
      console.error("Query failed:", error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: "assistant",
        text: "I'm sorry, I'm having trouble connecting right now. Please try again."
      }]);
    }
  };

  return (
    <div className="flex h-screen bg-background overflow-hidden font-sans">
      {/* Sidebar: Context / References */}
      <aside className="hidden md:flex w-80 flex-col border-r bg-muted/30">
        <div className="p-4 border-b">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h2 className="font-semibold text-lg tracking-tight">Support Desk</h2>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active User</label>
            <Input 
              value={userId} 
              onChange={(e) => setUserId(e.target.value)}
              className="h-8 bg-background"
              placeholder="User ID"
            />
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-6">
            {/* Orders Section */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Package className="h-4 w-4" /> Recent Orders
              </h3>
              {isLoadingOrders ? (
                <div className="space-y-2">
                  <Skeleton className="h-16 w-full rounded-md" />
                  <Skeleton className="h-16 w-full rounded-md" />
                </div>
              ) : orders && orders.length > 0 ? (
                <div className="space-y-2">
                  {orders.filter(o => o.userId === userId || !userId).slice(0, 3).map(order => (
                    <Card key={order.orderId} className="bg-background shadow-sm border-muted">
                      <CardContent className="p-3 text-sm flex flex-col gap-1">
                        <div className="flex justify-between items-start">
                          <span className="font-medium text-foreground">{order.item}</span>
                          <Badge variant="outline" className={`text-[10px] uppercase ${order.status === 'delivered' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                            {order.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground text-xs font-mono">{order.orderId}</div>
                        {order.expectedDelivery && (
                          <div className="text-xs mt-1 text-muted-foreground">Expected: {order.expectedDelivery}</div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No recent orders found.</p>
              )}
            </div>

            <Separator />

            {/* Policies Section */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" /> Policies
              </h3>
              {isLoadingPolicies ? (
                <Skeleton className="h-24 w-full rounded-md" />
              ) : policies ? (
                <div className="space-y-3 text-sm">
                  <div className="flex gap-2 items-start">
                    <RefreshCcw className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Returns</p>
                      <p className="text-muted-foreground text-xs">{policies.returns.windowDays} days window. Must be in original condition.</p>
                    </div>
                  </div>
                  <div className="flex gap-2 items-start">
                    <CreditCard className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Refunds</p>
                      <p className="text-muted-foreground text-xs">Via {policies.refunds.method}, takes {policies.refunds.processingTimeDays} days.</p>
                    </div>
                  </div>
                  <div className="flex gap-2 items-start">
                    <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">Support Hours</p>
                      <p className="text-muted-foreground text-xs">{policies.supportHours}</p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </ScrollArea>
      </aside>

      {/* Main Chat Area */}
      <main className="flex-1 flex flex-col relative bg-white dark:bg-card">
        {/* Header mobile */}
        <header className="md:hidden flex items-center justify-between p-4 border-b bg-background">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <h1 className="font-semibold text-lg">Support</h1>
          </div>
        </header>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4 md:p-8">
          <div className="max-w-2xl mx-auto space-y-6 pb-32">
            {messages.map((msg) => (
              <div 
                key={msg.id} 
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div 
                  className={`max-w-[85%] rounded-2xl px-5 py-3.5 ${
                    msg.role === 'user' 
                      ? 'bg-primary text-primary-foreground rounded-br-sm' 
                      : 'bg-muted/50 text-foreground border border-border/50 rounded-bl-sm'
                  }`}
                >
                  {renderMessageText(msg.text)}
                  
                  {msg.ordersFound && msg.ordersFound.length > 0 && (
                    <div className="mt-4 space-y-2">
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Referenced Orders</p>
                      {msg.ordersFound.map(order => (
                        <div key={order.orderId} className="bg-background rounded-lg p-3 border shadow-sm flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-foreground">{order.item}</p>
                            <p className="text-xs text-muted-foreground font-mono">{order.orderId}</p>
                          </div>
                          <Badge variant="secondary" className="text-xs font-normal">
                            {order.status.replace('_', ' ')}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {isProcessing && (
              <div className="flex items-start">
                <div className="bg-muted/50 border border-border/50 rounded-2xl rounded-bl-sm px-5 py-4 flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-2 h-2 rounded-full bg-primary/80 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="p-4 md:p-6 bg-background/80 backdrop-blur-lg border-t border-border/40 absolute bottom-0 left-0 right-0">
          <div className="max-w-2xl mx-auto">
            {messages.length === 1 && !isProcessing && (
              <div className="flex flex-wrap gap-2 mb-4 justify-center">
                {SAMPLE_QUESTIONS.map(q => (
                  <button
                    key={q}
                    onClick={() => handleSubmitQuery(q)}
                    className="text-xs bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-full border border-border/50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            
            <div className="flex items-center gap-3">
              <Button
                size="icon"
                variant={isRecording ? "destructive" : "outline"}
                className={`h-14 w-14 rounded-full shadow-sm shrink-0 transition-all duration-300 ${isRecording ? 'animate-pulse ring-4 ring-destructive/20 scale-105' : 'hover:scale-105'}`}
                onClick={handleRecordToggle}
              >
                {isRecording ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-6 w-6" />}
              </Button>
              
              <form onSubmit={handleSubmitText} className="flex-1 flex relative">
                <Input 
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={isRecording ? "Listening..." : "Type your question..."}
                  disabled={isRecording || isProcessing}
                  className="h-14 rounded-full pl-5 pr-14 text-base shadow-sm bg-background border-muted-foreground/20 focus-visible:ring-primary/20"
                />
                <Button 
                  type="submit" 
                  size="icon" 
                  variant="ghost" 
                  className="absolute right-2 top-2 h-10 w-10 rounded-full text-primary hover:bg-primary/10"
                  disabled={!textInput.trim() || isRecording || isProcessing}
                >
                  <Send className="h-5 w-5" />
                </Button>
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Hidden Audio Player */}
      <audio ref={audioPlayerRef} className="hidden" />
    </div>
  );
}
