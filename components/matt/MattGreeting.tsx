import { ConversationProvider, useConversation } from "@elevenlabs/react-native";
import { useEffect, useRef } from "react";
import api from "@/services/authAPI";

export function MattGreeting({ line }: { line: string }) {
  return (
    <ConversationProvider isMuted>
      <GreetingAudio line={line} />
    </ConversationProvider>
  );
}

function GreetingAudio({ line }: { line: string }) {
  const heardSpeech = useRef(false);
  const { startSession, endSession } = useConversation({
    onModeChange: ({ mode }) => {
      if (mode === "speaking") heardSpeech.current = true;
      else if (heardSpeech.current) endSession();
    },
  });

  useEffect(() => {
    let active = true;
    const timeout = setTimeout(() => {
      active = false;
      endSession();
    }, 25000);
    void api.post<{ token: string }>("/matt/voice-token").then(({ data }) => {
      if (!active) return;
      startSession({
        connectionType: "webrtc",
        conversationToken: data.token,
        overrides: { agent: { firstMessage: line, language: "en" } },
        dynamicVariables: {
          urec_pocket_mode: true,
          workout_context: JSON.stringify({ phase: "preview", preferences: { trainer: { name: "Matt" } } }),
          user_name: "",
          coaching_style: "standard",
        },
      });
    }).catch(() => {
      // The greeting remains visible when voice is unavailable.
    });
    return () => {
      active = false;
      clearTimeout(timeout);
      endSession();
    };
  }, [line, startSession, endSession]);
  return null;
}
