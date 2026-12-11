import { Alert } from "react-native";

export function confirmMattVoice(start: () => void) {
  Alert.alert(
    "Use Matt voice coaching?",
    "Matt uses ElevenLabs, a third-party AI service. While Matt is on, ElevenLabs processes your microphone audio, conversation transcripts, workout details, and connected gym and equipment context to respond and help log your sets. Conversation data may be retained according to the service configuration. You can stop Matt anytime or log your workout manually.",
    [
      { text: "Not now", style: "cancel" },
      { text: "Allow and start Matt", onPress: start },
    ],
  );
}

export function confirmAssistantSharing(send: () => void) {
  Alert.alert(
    "Use the UREC AI assistant?",
    "Recent messages may be sent to Groq to generate answers. When web search is enabled, Tavily can receive a search query derived from your question. Avoid including personal or sensitive information. Your choice applies to this conversation.",
    [
      { text: "Not now", style: "cancel" },
      { text: "Allow and send", onPress: send },
    ],
  );
}
