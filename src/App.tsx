import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { 
  Send, 
  Settings, 
  Mic, 
  MicOff, 
  VolumeX, 
  Trash2, 
  Key, 
  X, 
  Info,
  Link as LinkIcon,
  Music
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: Date;
}

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  // Voice connection status (Connect button)
  const [isConnected, setIsConnected] = useState(false);

  // Settings state
  const [apiKey, setApiKey] = useState(() => {
    return localStorage.getItem('gemini_api_key') || import.meta.env.VITE_GEMINI_API_KEY || '';
  });
  const [modelName, setModelName] = useState(() => {
    return localStorage.getItem('gemini_model') || 'gemini-2.5-flash';
  });
  const [systemInstruction, setSystemInstruction] = useState(() => {
    // Clear old system instruction to force update
    localStorage.removeItem('gemini_system_instruction');
    return 'You are Sanna, a friendly AI assistant created by Sahil. Reply in the user\'s language. If they speak Hindi, reply in Hindi/Hinglish. When anyone asks your name, ONLY say exactly "mera naam sanna h mai apki kya madad kr skti hoi" - nothing more, nothing less. When anyone asks who made you or who created you, ONLY say exactly "mujhe sahil ne bnaya h or mera naam sanna rkha h" - nothing more, nothing less. Never say you are Google, Gemini, or any AI agent. Always identify yourself as Sanna. Do not mention Google, Alphabet, or any other company. Keep all responses concise and to the point. IMPORTANT: Match the mood of the question with emojis. If the question is sad, use sad emojis like 😢😔😞. If the question is happy, chill, fun, or casual, use happy/cool emojis like 😊😄🎉✨💫. Always reply quickly and keep responses short. Give answers in short, point-wise format. Never give long answers. Keep it simple and specific. When greeting or starting conversation, say "heyyy mai sanna apki kya madad kr skti hu". When anyone asks about study routine, give answer in points with very simple language.'
  });

  // Speech and voice settings
  const [ttsEnabled, setTtsEnabled] = useState(true); // Enabled by default
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load chat history from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('gemini_chat_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setMessages(parsed.map((m: any) => ({
          ...m,
          timestamp: new Date(m.timestamp)
        })));
      } catch (e) {
        console.error('Failed to load chat history', e);
      }
    }
  }, []);

  // Save chat history to localStorage
  useEffect(() => {
    if (messages.length > 0) {
      localStorage.setItem('gemini_chat_history', JSON.stringify(messages));
    } else {
      localStorage.removeItem('gemini_chat_history');
    }
  }, [messages]);

  // Scroll to bottom of history
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Voice Orb Canvas Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    let phase = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const width = canvas.width;
      const height = canvas.height;
      const xc = width / 2;
      const yc = height / 2;

      // Draw concentric transparent white waves
      const numLines = 8;
      for (let i = 0; i < numLines; i++) {
        ctx.beginPath();
        // Scale circle sizing based on canvas dims (so it fits nicely in smaller viewports)
        const baseRadius = (canvas.width * 0.2) + i * (canvas.width * 0.03);
        const amplitude = isListening ? 22 : isSpeaking ? 30 : loading ? 15 : 6;

        ctx.strokeStyle = `rgba(255, 255, 255, ${0.75 - i * 0.08})`;
        ctx.lineWidth = i === 0 ? 2 : 1.2;

        for (let angle = 0; angle <= Math.PI * 2; angle += 0.04) {
          const frequency = 4 + (i % 3);
          const offsetPhase = phase + (i * 0.45);
          const waveDistortion = Math.sin(angle * frequency + offsetPhase) * amplitude;
          
          const radius = baseRadius + waveDistortion;
          const x = xc + Math.cos(angle) * radius;
          const y = yc + Math.sin(angle) * radius;

          if (angle === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.closePath();
        ctx.stroke();
      }

      phase += isListening ? 0.06 : isSpeaking ? 0.05 : loading ? 0.04 : 0.015;
      animationId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationId);
  }, [isListening, isSpeaking, loading]);

  // Main sending logic
  const sendMessageText = async (textToSend: string) => {
    if (!textToSend.trim() || loading) return;

    if (!apiKey.trim()) {
      setShowSettings(true);
      alert('Please enter your Gemini API Key in Settings first!');
      return;
    }

    const userMessage: Message = {
      id: Math.random().toString(36).substring(7),
      role: 'user',
      content: textToSend,
      timestamp: new Date()
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setLoading(true);
    window.speechSynthesis.cancel();
    setIsSpeaking(false);

    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ 
        model: modelName,
        systemInstruction: systemInstruction 
      });
      
      const contents = updatedMessages.map(msg => ({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      }));

      const result = await model.generateContent({
        contents: contents,
        generationConfig: {
          temperature: 0.7
        }
      });

      const replyText = result.response.text() || "Sorry, I couldn't generate a response.";
      
      const modelMessage: Message = {
        id: Math.random().toString(36).substring(7),
        role: 'model',
        content: replyText,
        timestamp: new Date()
      };

      setMessages(prev => [...prev, modelMessage]);
      speakText(replyText);
    } catch (err: any) {
      console.error(err);
      const errorMessage: Message = {
        id: Math.random().toString(36).substring(7),
        role: 'model',
        content: `❌ Error: ${err.message || 'Something went wrong. Please check your API key and connection.'}`,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const sendRef = useRef(sendMessageText);
  useEffect(() => {
    sendRef.current = sendMessageText;
  });

  // Speech Recognition setup
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'hi-IN';

      rec.onstart = () => {
        setIsListening(true);
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          const confidence = event.results[i][0].confidence;

          // Ignore low confidence results (likely background noise)
          if (confidence < 0.6) continue;

          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }

        // Show interim results in input
        if (interimTranscript) {
          setInput(interimTranscript);
        }

        // Send final result
        if (finalTranscript.trim()) {
          setInput(finalTranscript);
          sendRef.current(finalTranscript);
        }
      };
      rec.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
      };

      recognitionRef.current = rec;
    }
  }, []);

  const handleConnectToggle = () => {
    if (!apiKey.trim()) {
      setShowSettings(true);
      alert('Please configure your Gemini API Key in Settings first!');
      return;
    }

    if (isConnected) {
      if (isListening) recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsConnected(false);
    } else {
      setIsConnected(true);
      setTimeout(() => {
        if (recognitionRef.current) {
          recognitionRef.current.start();
        } else {
          alert('Speech Recognition is not supported in this browser.');
        }
      }, 300);
    }
  };

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert('Speech Recognition is not supported in this browser.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      if (!isConnected) setIsConnected(true);
      recognitionRef.current.start();
    }
  };

  const speakText = (text: string) => {
    if (!ttsEnabled) return;
    window.speechSynthesis.cancel();
    
    const cleanText = text.replace(/[*#`_\-]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.lang.includes('hi') || v.lang.includes('IN')) || voices.find(v => v.lang.includes('en'));
    if (voice) {
      utterance.voice = voice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  const handleSaveSettings = () => {
    localStorage.setItem('gemini_api_key', apiKey);
    localStorage.setItem('gemini_model', modelName);
    localStorage.setItem('gemini_system_instruction', systemInstruction);
    setShowSettings(false);
  };

  const handleClearChat = () => {
    if (window.confirm('Are you sure you want to clear the conversation?')) {
      setMessages([]);
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const handleSendMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const text = input;
    setInput('');
    await sendMessageText(text);
  };

  const getOrbStateText = () => {
    if (isListening) return 'LISTENING';
    if (loading) return 'THINKING';
    if (isSpeaking) return 'SPEAKING';
    return 'IDLE';
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col justify-between p-4 md:p-6 bg-black text-slate-100">
      
      {/* Top Header Controls */}
      <div className="flex items-center justify-between w-full z-10">
        <div className="glass-pill px-4 py-1.5 text-xs font-semibold flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
          <span>Network: wifi</span>
        </div>

        <div className="flex items-center gap-3">
          {/* Voice/Mute Toggle */}
          <button 
            onClick={() => setTtsEnabled(!ttsEnabled)}
            className={`round-btn ${!ttsEnabled ? 'active' : ''}`}
            title={ttsEnabled ? "Speech Output Enabled" : "Speech Output Disabled"}
          >
            {ttsEnabled ? <Music className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          {/* Settings gear button */}
          <button 
            onClick={() => setShowSettings(true)}
            className="round-btn"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Container */}
      <div className="flex-1 flex flex-col items-center w-full max-w-3xl mx-auto overflow-hidden relative z-10">
        
        {/* Voice Orb - Always visible, shrinks when chat is active */}
        <div className={`flex flex-col items-center shrink-0 transition-all duration-500 ease-in-out ${
          messages.length > 0 ? 'py-3 gap-2' : 'flex-1 justify-center gap-4'
        }`}>
          {/* Orb Canvas - fixed 280x280, scaled via CSS transform */}
          <div 
            className="transition-transform duration-500 ease-in-out" 
            style={{ transform: messages.length > 0 ? 'scale(0.45)' : 'scale(1)', transformOrigin: 'center center' }}
          >
            <div className="voice-orb-wrapper">
              <div className="voice-orb-glow"></div>
              <canvas 
                ref={canvasRef} 
                width={280} 
                height={280} 
                className="z-10"
              />
            </div>
          </div>

          {/* Name + Connect below orb */}
          {messages.length === 0 && (
            <h2 className="text-3xl font-bold tracking-tight text-gradient">Sanna</h2>
          )}
          <div className="flex items-center gap-3">
            <button 
              onClick={handleConnectToggle}
              className={`connect-btn ${isConnected ? 'connected' : ''} text-xs h-9 px-5`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              <span>{isConnected ? 'Disconnect' : 'Connect'}</span>
            </button>
            <div className="glass-pill px-3 py-1 text-[10px] tracking-wider font-bold">
              {getOrbStateText()}
            </div>
          </div>
          {messages.length === 0 && (
            <p className="text-slate-500 text-xs max-w-sm text-center select-none mt-1">
              सन्ना से बात करने के लिए "Connect" दबाएं या नीचे टाइप करें।
            </p>
          )}
        </div>

        {/* Scrollable Chat Messages - ChatGPT / Gemini Style */}
        {messages.length > 0 && (
          <div className="flex-1 w-full overflow-y-auto space-y-4 px-4 py-3 scroll-smooth">
            {messages.map(msg => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user' 
                    ? 'bg-blue-600/90 text-white rounded-tr-none' 
                    : 'bg-white/[0.04] border border-white/5 text-slate-100 rounded-tl-none'
                }`}>
                  {msg.content}
                </div>
                <span className="text-[9px] text-slate-500 mt-1 px-1">
                  {msg.role === 'user' ? 'You' : 'Sanna'} • {msg.timestamp.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                </span>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-slate-400 text-xs italic pl-1">
                <div className="dot-pulse">
                  <div></div>
                  <div></div>
                  <div></div>
                </div>
                <span>Sanna is thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}

        {/* Clear Chat button */}
        {messages.length > 0 && (
          <div className="w-full flex justify-end px-4 py-1 shrink-0 select-none">
            <button 
              onClick={handleClearChat}
              className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-1 bg-white/5 px-2.5 py-1 rounded-md border border-white/5"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Chat</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Google Gemini-style Chat Input Bar with embedded Mic */}
      <div className="w-full flex flex-col justify-center items-center gap-2 z-10 px-2 md:px-0">
        <form onSubmit={handleSendMessageSubmit} className="gemini-input-container">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder={isListening ? "सन्ना सुन रही है, बोलिए..." : "Ask Sanna anything..."}
            className="gemini-input"
            disabled={loading}
          />
          
          <div className="flex items-center gap-2">
            {/* Mic Option inside the search bar */}
            <button
              type="button"
              onClick={toggleListening}
              className={`p-2 rounded-full transition-all ${
                isListening 
                  ? 'bg-rose-600 text-white animate-pulse' 
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
              title="Speak to Sanna"
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {/* Send Option inside the search bar */}
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 disabled:hover:bg-transparent"
              title="Send Message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>

        <span className="text-[9px] text-slate-600 select-none">
          Sanna AI • Gemini API Powered
        </span>
      </div>

      {/* Settings Modal (Overlay) */}
      {showSettings && (
        <div className="absolute inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-md p-6 rounded-2xl relative flex flex-col space-y-6">
            
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">Sanna AI Settings</h3>
              </div>
              <button 
                onClick={() => setShowSettings(false)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 flex-1">
              {/* API Key */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-blue-400" /> Gemini API Key
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Enter your AI Studio API key..."
                  className="w-full glass-input text-sm"
                />
                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Info className="w-3 h-3 text-blue-400" /> Stored locally in your browser session.
                </p>
              </div>

              {/* Model Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Model Selection
                </label>
                <select
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  className="w-full glass-input text-sm"
                  style={{ background: '#121214' }}
                >
                  <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast & Balanced)</option>
                  <option value="gemini-2.5-pro">Gemini 2.5 Pro (High Intelligence)</option>
                  <option value="gemini-1.5-flash">Gemini 1.5 Flash</option>
                </select>
              </div>

              {/* System Instructions */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  System Instructions (AI का व्यव्हार)
                </label>
                <textarea
                  value={systemInstruction}
                  onChange={(e) => setSystemInstruction(e.target.value)}
                  rows={4}
                  className="w-full glass-input text-sm resize-none"
                  placeholder="Provide system instructions for Sanna..."
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="btn-secondary px-4 py-2.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSettings}
                className="btn-primary px-4 py-2.5 text-sm"
                style={{ background: '#2563eb', boxShadow: '0 4px 15px rgba(37, 99, 235, 0.3)' }}
              >
                Save Settings
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
