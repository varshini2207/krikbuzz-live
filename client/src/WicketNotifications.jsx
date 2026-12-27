function WicketNotifications() {
  async function enableNotifications() {
    if (!("Notification" in window)) {
      alert("Your browser does not support notifications.");
      return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      alert("Wicket notifications enabled!");
    } else {
      alert("Notification permission was denied.");
    }
  }

  return (
    <button
      onClick={enableNotifications}
      className="login-btn"
      style={{ marginTop: "0.75rem", background: "#1e293b", border: "1px solid #334155" }}
    >
      🔔 Enable Wicket Notifications
    </button>
  );
}

export default WicketNotifications;
