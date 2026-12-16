export interface ProtocolStepRecord {
  id: string;
  title: string;
  detail: string;
  durationLabel: string;
}

export type FrictionTypeKey =
  | "missing_info"
  | "overwhelm"
  | "too_many_steps"
  | "dopamine_deficit";

export type HauntLevelKey = "fresh" | "lingering" | "heavy" | "haunted";

export interface DiagnosticQuestionDef {
  id: number;
  key: string;
  text: string;
  options: string[];
}

export interface FrictionTypeMetaDef {
  type: FrictionTypeKey;
  label: string;
  wallName: string;
  shortSummary: string;
  antidote: string;
}

export const DIAGNOSTIC_QUESTIONS: DiagnosticQuestionDef[] = [
  {
    id: 1,
    key: "bodyResponse",
    text: "When you think about starting this task, what happens in your body?",
    options: [
      "Heavy, tired feeling—like I need to lie down",
      "Tight chest or stomach knot—anxiety response",
      "Restless energy—need to move or fidget",
      "Complete numbness—I feel nothing at all",
    ],
  },
  {
    id: 2,
    key: "unclearResponse",
    text: "What feels most unclear about this task right now?",
    options: [
      "I genuinely do not know what the first step is",
      "I am missing a crucial piece of information",
      "I do not know what 'done' actually looks like",
      "Everything is clear—I just cannot make myself start",
    ],
  },
  {
    id: 3,
    key: "helpResponse",
    text: "If someone sat next to you right now, what would help most?",
    options: [
      "Breaking it into smaller, specific steps",
      "Emotional reassurance that it is safe to try",
      "Making it more interesting or gamified",
      "Just sitting there while I work (body doubling)",
    ],
  },
  {
    id: 4,
    key: "durationResponse",
    text: "How long has this task been haunting you?",
    options: [
      "A few hours—it is fresh",
      "A couple of days—starting to feel guilty",
      "Over a week—the shame is building",
      "So long I have stopped counting—it lives in my head",
    ],
  },
];

export const FRICTION_TYPE_META: FrictionTypeMetaDef[] = [
  {
    type: "missing_info",
    label: "Missing Information",
    wallName: "The Fog Wall",
    shortSummary:
      "Your brain refuses to step into a dark room. A missing fact, link, or definition of done is blocking initiation.",
    antidote: "Name the single missing piece first. Do not try to finish the task while blind.",
  },
  {
    type: "overwhelm",
    label: "Emotional Overwhelm",
    wallName: "The Dread Wall",
    shortSummary:
      "Your nervous system tagged this task as a threat—stakes, judgement, or accumulated shame are triggering a freeze.",
    antidote: "Lower the stakes to an ugly 2-minute draft. Make it safe to touch before making it good.",
  },
  {
    type: "too_many_steps",
    label: "Too Many Steps",
    wallName: "The Mountain Wall",
    shortSummary:
      "This is not one task—it is a hidden project wearing a single line item's coat.",
    antidote: "Shrink the horizon to one physical opening move. Hide steps 2 through 10.",
  },
  {
    type: "dopamine_deficit",
    label: "Dopamine Deficit",
    wallName: "The Flatline Wall",
    shortSummary:
      "Everything is clear, nothing is scary—your brain simply has zero chemical reward on the table for starting.",
    antidote: "Add artificial urgency, novelty, or a body double. Stop waiting for motivation to arrive.",
  },
];

const HAUNT_LEVELS: HauntLevelKey[] = ["fresh", "lingering", "heavy", "haunted"];

const HAUNT_NOTES: Record<HauntLevelKey, string> = {
  fresh: "It is still fresh, so you can clear the snag before guilt attaches to it.",
  lingering: "A couple of days of delay has added a thin layer of guilt—drop the guilt, keep the task.",
  heavy: "Over a week on the list means shame is now heavier than the actual work. Touching it once breaks the spell.",
  haunted: "This task has become a haunted object. It is not harder than it was—it has just collected rent in your head.",
};

export interface DiagnosisResult {
  primaryFriction: FrictionTypeKey;
  secondaryFriction: FrictionTypeKey | null;
  hauntLevel: HauntLevelKey;
  diagnosisHeadline: string;
  diagnosisSummary: string;
  microStep: string;
  microStepSeconds: number;
  protocolSteps: ProtocolStepRecord[];
  whatsappText: string;
}

export function diagnoseTaskFriction(input: {
  taskTitle: string;
  contextNote?: string | null;
  bodyResponse: number;
  unclearResponse: number;
  helpResponse: number;
  durationResponse: number;
}): DiagnosisResult {
  const scores: Record<FrictionTypeKey, number> = {
    missing_info: 0,
    overwhelm: 0,
    too_many_steps: 0,
    dopamine_deficit: 0,
  };

  // Q1: Body response
  if (input.bodyResponse === 0) {
    scores.too_many_steps += 2;
    scores.overwhelm += 1;
  } else if (input.bodyResponse === 1) {
    scores.overwhelm += 3;
  } else if (input.bodyResponse === 2) {
    scores.dopamine_deficit += 3;
  } else if (input.bodyResponse === 3) {
    scores.dopamine_deficit += 2;
    scores.overwhelm += 2;
  }

  // Q2: Unclear response (heaviest signal)
  if (input.unclearResponse === 0) {
    scores.too_many_steps += 3;
    scores.missing_info += 1;
  } else if (input.unclearResponse === 1) {
    scores.missing_info += 4;
  } else if (input.unclearResponse === 2) {
    scores.missing_info += 3;
    scores.overwhelm += 1;
  } else if (input.unclearResponse === 3) {
    scores.dopamine_deficit += 3;
  }

  // Q3: What would help most
  if (input.helpResponse === 0) {
    scores.too_many_steps += 3;
  } else if (input.helpResponse === 1) {
    scores.overwhelm += 3;
  } else if (input.helpResponse === 2) {
    scores.dopamine_deficit += 3;
  } else if (input.helpResponse === 3) {
    scores.dopamine_deficit += 2;
    scores.too_many_steps += 1;
  }

  // Q4: Duration / haunt weight
  const hauntLevel: HauntLevelKey = HAUNT_LEVELS[input.durationResponse] ?? "lingering";
  if (input.durationResponse >= 2) {
    scores.overwhelm += 1;
  }

  const ranked = (Object.entries(scores) as [FrictionTypeKey, number][]).sort(
    (a, b) => b[1] - a[1],
  );
  const primaryFriction = ranked[0][0];
  const secondaryFriction = ranked[1][1] >= 2 ? ranked[1][0] : null;

  const task = input.taskTitle.trim();
  const hauntNote = HAUNT_NOTES[hauntLevel];

  let diagnosisHeadline = "";
  let diagnosisSummary = "";
  let microStep = "";
  let microStepSeconds = 120;
  let protocolSteps: ProtocolStepRecord[] = [];

  if (primaryFriction === "missing_info") {
    diagnosisHeadline = "MISSING INFORMATION — THE FOG WALL";
    diagnosisSummary = `You are not stalling on "${task}" out of laziness. Your brain spotted a missing fact or fuzzy finish line and hit the brakes. ${hauntNote}`;
    microStep = `Open a blank note and write one single question you need answered before "${task}" can move—then send one message or run one search for that answer only.`;
    microStepSeconds = 120;
    protocolSteps = [
      {
        id: "step-1",
        title: "Name the exact blank",
        detail: `Finish this sentence for "${task}": "I cannot start until I know ___." Keep it under 12 words.`,
        durationLabel: "60 sec",
      },
      {
        id: "step-2",
        title: "Fetch only that one piece",
        detail: "Look up that single link, email, or number—or text one person to ask. Do not start the main task yet.",
        durationLabel: "2 min",
      },
      {
        id: "step-3",
        title: "Define 'good enough done'",
        detail: `Write one bullet describing the minimum version of "${task}" that counts as finished today.`,
        durationLabel: "60 sec",
      },
    ];
  } else if (primaryFriction === "overwhelm") {
    diagnosisHeadline = "EMOTIONAL OVERWHELM — THE DREAD WALL";
    diagnosisSummary = `Your nervous system is treating "${task}" like a threat—not a chore. High stakes, perfectionism, or built-up guilt is tripping your freeze response. ${hauntNote}`;
    microStep = `Open whatever file, tab, or room "${task}" lives in and look at it for 90 seconds without fixing anything. Just break eye contact with the ghost.`;
    microStepSeconds = 90;
    protocolSteps = [
      {
        id: "step-1",
        title: "Touch the haunted object",
        detail: `Open the email, document, or tab for "${task}" and leave it on screen. No replies, no edits yet—just remove the mystery.`,
        durationLabel: "90 sec",
      },
      {
        id: "step-2",
        title: "Write the deliberately terrible draft",
        detail: "Give yourself permission to do the worst possible version first. Ugly bullet points beat a blank page.",
        durationLabel: "2 min",
      },
      {
        id: "step-3",
        title: "Pick a hard stop",
        detail: "Decide right now that you are allowed to stop after 5 minutes. Safety unlocks momentum.",
        durationLabel: "5 min",
      },
    ];
  } else if (primaryFriction === "too_many_steps") {
    diagnosisHeadline = "TOO MANY STEPS — THE MOUNTAIN WALL";
    diagnosisSummary = `"${task}" is pretending to be one task when it is actually six steps jammed together. Your working memory is overloaded before you even begin. ${hauntNote}`;
    microStep = `Ignore the finish line for "${task}". Do only the physical setup move (open the app, pull out the paper, or title a blank doc) and stop there.`;
    microStepSeconds = 120;
    protocolSteps = [
      {
        id: "step-1",
        title: "Do the zero-brain setup move",
        detail: `Put the tools for "${task}" in front of you—open the tab, create the file, or put the form on the desk. Nothing else.`,
        durationLabel: "60 sec",
      },
      {
        id: "step-2",
        title: "Write only the next 3 tiny verbs",
        detail: `Split "${task}" into 3 concrete actions that each take under 3 minutes. Hide the rest of the project.`,
        durationLabel: "2 min",
      },
      {
        id: "step-3",
        title: "Cross off verb #1 only",
        detail: "Finish the first tiny verb and physically mark it done. Decide whether to continue only after it is ticked.",
        durationLabel: "3 min",
      },
    ];
  } else {
    diagnosisHeadline = "DOPAMINE DEFICIT — THE FLATLINE WALL";
    diagnosisSummary = `You already know how to do "${task}"—your brain just sees zero stimulation or urgency in it, so the ignition refuses to fire. ${hauntNote}`;
    microStep = `Put on one upbeat track or set a 2-minute countdown, stand up, and race the clock to start "${task}" before the timer hits zero.`;
    microStepSeconds = 120;
    protocolSteps = [
      {
        id: "step-1",
        title: "Change the sensory channel",
        detail: "Put on a high-tempo track, brown noise, or move to a different chair/standing spot before touching the task.",
        durationLabel: "60 sec",
      },
      {
        id: "step-2",
        title: "Run a 2-minute sprint",
        detail: `Hit the 2-minute starter timer and see how much of "${task}" you can knock over before it beeps. Treat it like a speedrun.`,
        durationLabel: "2 min",
      },
      {
        id: "step-3",
        title: "Lock in a body double or finish ping",
        detail: `Text a friend "Starting ${task} for 10 mins, will reply when done"—external eyes beat willpower every time.`,
        durationLabel: "60 sec",
      },
    ];
  }

  const meta = FRICTION_TYPE_META.find((m) => m.type === primaryFriction)!;

  const whatsappText = [
    `SOR7ED — THE FRICTION FINDER`,
    `Task: ${task}`,
    `Snag: ${meta.label} (${meta.wallName})`,
    ``,
    `2-MIN MICRO-STEP:`,
    microStep,
    ``,
    `UNBLOCKING PROTOCOL:`,
    ...protocolSteps.map((s, idx) => `${idx + 1}. ${s.title} (${s.durationLabel}) — ${s.detail}`),
    ``,
    `Move the nearest obstacle. Cancel the motivational keynote.`,
    `See it. Send it. SOR7ED.`,
  ].join("\n");

  return {
    primaryFriction,
    secondaryFriction,
    hauntLevel,
    diagnosisHeadline,
    diagnosisSummary,
    microStep,
    microStepSeconds,
    protocolSteps,
    whatsappText,
  };
}
