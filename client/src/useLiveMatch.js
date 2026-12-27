import { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function useLiveMatch(matchId = "demo") {
  const [balls, setBalls] = useState([]);
  const [score, setScore] = useState({
    runs: 0,
    wickets: 0
  });
  const [wicketAlert, setWicketAlert] = useState(null);
  const lastSeqRef = useRef(0);

  useEffect(() => {
    const socket = io(API_URL, {
      path: "/ws",
      query: {
        matchId,
        since: lastSeqRef.current
      }
    });

    socket.io.on("reconnect_attempt", () => {
      socket.io.opts.query = {
        matchId,
        since: lastSeqRef.current
      };
    });

    socket.on("ball", (newBall) => {
      const isLiveDelivery = Boolean(newBall.score);

      setBalls((previousBalls) => {
        const exists = previousBalls.some(
          (ball) => ball.seq === newBall.seq
        );

        if (exists) {
          return previousBalls;
        }

        const updated = [...previousBalls, newBall].sort(
          (a, b) => a.seq - b.seq
        );

        if (newBall.score) {
          setScore(newBall.score);
        } else {
          const totalRuns = updated.reduce((sum, b) => sum + (b.runs || 0), 0);
          const totalWickets = updated.reduce((sum, b) => sum + (b.wicket ? 1 : 0), 0);
          setScore({ runs: totalRuns, wickets: totalWickets });
        }

        return updated;
      });

      lastSeqRef.current = Math.max(
        lastSeqRef.current,
        newBall.seq
      );

     
      if (isLiveDelivery && newBall.wicket) {
        const msg = `🏏 WICKET! India ${newBall.score.runs}/${newBall.score.wickets} (Over ${newBall.over})`;
        setWicketAlert(msg);
        setTimeout(() => setWicketAlert(null), 5000);

        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("🏏 WICKET!", {
            body: `India ${newBall.score.runs}/${newBall.score.wickets} | Over: ${newBall.over}`
          });
        }
      }
    });

    socket.on("commentary_update", (update) => {
      setBalls((previousBalls) =>
        previousBalls.map((ball) =>
          ball.seq === update.seq
            ? { ...ball, commentary: update.commentary }
            : ball
        )
      );
    });

    return () => {
      socket.disconnect();
    };
  }, [matchId]);

  return { balls, score, wicketAlert };
}
