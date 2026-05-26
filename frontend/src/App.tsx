import { useState, useRef, useEffect } from 'react';
import './App.css';

interface Message {
  text: string;
  isBot: boolean;
}

function App() {
  const [url, setUrl] = useState('');
  const [ingesting, setIngesting] = useState(false);
  const [ingested, setIngested] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleIngest = async () => {
    let targetUrl = url.trim();
    if (!targetUrl) return;
    
    // Simple client-side validation/prefixing
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = 'https://' + targetUrl;
    }
    
    setIngesting(true);
    try {
      const response = await fetch('http://localhost:8000/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (response.ok) {
        setIngested(true);
        setMessages([{ text: "URL ingested successfully! You can now ask questions about its content.", isBot: true }]);
      } else {
        const err = await response.json();
        setMessages([{ text: `Error: ${err.detail || 'Failed to ingest URL'}`, isBot: true }]);
      }
    } catch (error) {
      setMessages([{ text: "Connection error. Make sure the backend is running.", isBot: true }]);
    } finally {
      setIngesting(false);
    }
  };

  const handleSend = async () => {
    if (!question || !ingested) return;
    
    const userMsg = question;
    setQuestion('');
    setMessages(prev => [...prev, { text: userMsg, isBot: false }]);
    setLoading(true);

    try {
      const response = await fetch('http://localhost:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: userMsg }),
      });
      
      if (response.ok) {
        const data = await response.json();
        setMessages(prev => [...prev, { text: data.answer, isBot: true }]);
      } else {
        const err = await response.json();
        setMessages(prev => [...prev, { text: `Error: ${err.detail || 'Failed to get answer'}`, isBot: true }]);
      }
    } catch (error) {
      setMessages(prev => [...prev, { text: "Connection error. Make sure the backend is running.", isBot: true }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container">
      <header className="header">
        <h1>URL ChatBot</h1>
        <p>Chat with any website using RAG</p>
      </header>

      <div className="main-content">
        {!ingested ? (
          <div className="ingest-section">
            <input 
              type="text" 
              placeholder="Paste a URL here (e.g., https://example.com)" 
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={ingesting}
            />
            <button onClick={handleIngest} disabled={ingesting || !url}>
              {ingesting ? 'Analyzing...' : 'Ingest URL'}
            </button>
          </div>
        ) : (
          <div className="chat-container">
            <div className="messages">
              {messages.map((msg, i) => (
                <div key={i} className={`message ${msg.isBot ? 'bot' : 'user'}`}>
                  <div className="message-bubble">
                    {msg.text}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="message bot">
                  <div className="message-bubble typing">
                    <span>.</span><span>.</span><span>.</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            
            <div className="input-area">
              <input 
                type="text" 
                placeholder="Ask a question about the content..." 
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                disabled={loading}
              />
              <button onClick={handleSend} disabled={loading || !question}>
                Send
              </button>
            </div>
            <button className="reset-btn" onClick={() => {setIngested(false); setMessages([]); setUrl('');}}>
              Reset & Try another URL
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
