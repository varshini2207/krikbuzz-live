import { useEffect, useState } from "react";
import { io } from "socket.io-client";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function ChatPanel() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");

  const token = localStorage.getItem("token");

  useEffect(() => {
    fetch(`${API_URL}/api/matches/demo/chat`)
      .then((res) => res.json())
      .then((data) => setMessages(data.messages || []))
      .catch(console.error);

        const socket = io(API_URL, {
      path: "/ws",
      query: { matchId: "demo" }
    });


    socket.on("chat_message", (message) => {
      setMessages((previous) => {
        if (previous.some((item) => item._id === message._id)) {
          return previous;
        }
        return [...previous, message];
      });
    });

    return () => socket.disconnect();
  }, []);

    async function sendMessage(e) {
    e.preventDefault();
    if (!text.trim()) return;

    const token = localStorage.getItem("token");
    if (!token) {
      alert("Please log in before sending a message.");
      return;
    }

    try {
      const response = await fetch(
        `${API_URL}/api/matches/demo/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ text })
        }
      );

      const data = await response.json();

      if (response.ok) {
        setText("");
      } else if (response.status === 401 || response.status === 403) {
        alert("Session expired. Please log in again.");
      } else {
        alert(data.error || data.message || "Failed to send message.");
      }
    } catch {
      alert("Could not connect to the server.");
    }
  }

  return (
    <section className="panel chat-panel" id="chat">
      <div className="panel-header">
        <div>
          <span className="panel-icon">💬</span>
          <h2>Fan Zone</h2>
        </div>
        <span className="panel-tag chat-tag">
          <span className="online-dot"></span> LIVE CHAT
        </span>
      </div>

      <div className="chat-banner">
        <span>🎉</span>
        <div>
          <h3>Feel the cricket fever!</h3>
          <p>Connect with fans. Celebrate every shot.</p>
        </div>
      </div>

      <div className="chat-messages" style={{ maxHeight: 250, overflowY: "auto" }}>
        {messages.length === 0 ? (
          <p style={{ opacity: 0.7, padding: "0.5rem" }}>
            No messages yet. Say hello!
          </p>
        ) : (
          messages.map((message) => {
            const senderName = message.userId?.name || "Fan";
            return (
              <div className="chat-message" key={message._id}>
                <div className="chat-avatar avatar-green">
                  {senderName.charAt(0).toUpperCase()}
                </div>
                <div className="chat-bubble">
                  <b>{senderName}</b>
                  <p>{message.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form className="chat-input-area" onSubmit={sendMessage}>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Join the conversation..."
        />
        <button type="submit" className="send-btn">➤</button>
      </form>

      <p className="chat-note">
        Be respectful. Let's keep cricket fun for everyone.
      </p>
    </section>
  );
}
