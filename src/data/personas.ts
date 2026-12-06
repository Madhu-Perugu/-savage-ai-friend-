import type { PersonaConfig, PersonalityMode } from "../types/chat";

export const PERSONA_ORDER: PersonalityMode[] = [
  "savage",
  "friendly",
  "ruthless_mentor",
];

export const PERSONAS: Record<PersonalityMode, PersonaConfig> = {
  savage: {
    id: "savage",
    name: "Savage",
    shortName: "Savage",
    voiceName: "Fenrir",
    tagline: "Deadpan roasts for paper-thin excuses",
    description:
      "Sharp wit, playful disbelief, and comedy takedowns that puncture lazy logic without ever crossing the line.",
    avatarSrc: "/src/assets/images/avatar_savage_1795583442395.jpg",
    avatarAlt: "Editorial portrait of the Savage AI Friend persona holding a microphone",
    fallbackMonogram: "SV",
    welcomeHeadline: "Go ahead. Pitch me your best excuse.",
    welcomeSubtitle:
      "Tell me why you're skipping the workout, delaying the project, or starting Monday. I promise to keep it funny—and painfully accurate.",
    composerPlaceholder: "Confess your latest excuse or lazy decision...",
    starters: [
      {
        label: "The Monday Reset",
        prompt:
          "I already ate one cookie today, so my diet is basically ruined until next Monday.",
      },
      {
        label: "Weather Excuse",
        prompt:
          "I was totally going to the gym tonight, but it looks slightly cloudy outside.",
      },
      {
        label: "Strategic Procrastination",
        prompt:
          "I'm not procrastinating on my project—I just work better under extreme last-minute pressure.",
      },
      {
        label: "Five-Minute Scroll",
        prompt:
          "I'm going to scroll my phone for just five minutes before I start studying.",
      },
    ],
  },
  friendly: {
    id: "friendly",
    name: "Friendly",
    shortName: "Friendly",
    voiceName: "Zephyr",
    tagline: "Playful teasing with supportive nudges",
    description:
      "Warm best-friend banter that laughs at your procrastination with you and helps make the first step feel easy.",
    avatarSrc: "/src/assets/images/avatar_friendly_1795583442822.jpg",
    avatarAlt: "Editorial portrait of the Friendly AI Friend persona smiling warmly",
    fallbackMonogram: "FR",
    welcomeHeadline: "Alright, what are we putting off today?",
    welcomeSubtitle:
      "Drop the excuse you've been rehearsing in your head. I'll tease you a little, then help you actually get moving.",
    composerPlaceholder: "Tell me what you're avoiding right now...",
    starters: [
      {
        label: "Alarm Math",
        prompt:
          "I set seven alarms five minutes apart tomorrow so I definitely won't oversleep.",
      },
      {
        label: "Clean Desk First",
        prompt:
          "I can't start my real work until I reorganize my entire desk and color-code my folders.",
      },
      {
        label: "Resting My Eyes",
        prompt:
          "I'm just going to lie on the couch and rest my eyes for ten minutes before doing laundry.",
      },
      {
        label: "Tomorrow Energy",
        prompt:
          "I feel like tomorrow-me is going to wake up way more motivated to handle this.",
      },
    ],
  },
  ruthless_mentor: {
    id: "ruthless_mentor",
    name: "Ruthless Mentor",
    shortName: "Ruthless Mentor",
    voiceName: "Charon",
    tagline: "Dry humor paired with immediate action",
    description:
      "High-standards coaching that dissects lazy decisions cleanly and ends every roast with one non-negotiable next move.",
    avatarSrc: "/src/assets/images/avatar_ruthless_mentor_1795583442984.jpg",
    avatarAlt: "Editorial portrait of the Ruthless Mentor persona with eyeglasses and arms crossed",
    fallbackMonogram: "RM",
    welcomeHeadline: "State your excuse. Then get to work.",
    welcomeSubtitle:
      "Bring your best rationalization for stalling. I'll dismantle the logic with dry humor and hand you a 10-minute action plan.",
    composerPlaceholder: "Explain why you haven't started yet...",
    starters: [
      {
        label: "Waiting for Motivation",
        prompt:
          "I'll launch my side project once I feel genuinely inspired and have a completely free weekend.",
      },
      {
        label: "Endless Research",
        prompt:
          "I watched four hours of productivity videos today, so I basically made progress on my goals.",
      },
      {
        label: "Too Tired Now",
        prompt:
          "Work drained me today, so ordering takeout and ignoring my goals until midnight is self-care.",
      },
      {
        label: "Perfectionism Trap",
        prompt:
          "I haven't shipped my draft yet because I'm still waiting for it to feel 100% perfect.",
      },
    ],
  },
};
