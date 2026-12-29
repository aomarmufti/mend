"use client";

import { LandmarkSmoother } from "@/components/coach/landmarkSmoother";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import type {
  NormalizedLandmark,
  PoseLandmarker as PoseLandmarkerType,
} from "@mediapipe/tasks-vision";
import { LANDMARK, type Point } from "@/components/coach/poseMath";
import {
  trackHold,
  initialHoldTracker,
  evaluateSignal,
  resolveInPosition,
  holdWithMargin,
  initialReadability,
  DEFAULT_HOLD_CONFIG,
  trackReps,
  initialRepTrackerState,
  DEFAULT_REP_CONFIG,
  type RepTrackerState,
  type RepConfig,
  type RepCue,
  type HoldTracker,
  type HoldCue,
  type HoldConfig,
  type HoldSignal,
  type ReadabilityTracker,
} from "@/components/coach/holdMath";
import { RestingPlace, afterRep, evaluateAssisted, limbIndices, limbOf, measure, trunkLean } from "@/components/coach/assistedMath";
import { OwnArm, PatientLock, tapToFrame, torsoOf } from "@/components/coach/patientLock";
import { SET_REST_SEC, SHORT_REST_SEC, fillSide } from "@/data/strokeExercises";
import {
  assessSetup,
  stepGate,
  initialGate,
  meanLuminance,
  DEFAULT_SETUP,
  HINT_COPY,
  type GateState,
  type HintId,
  type SetupCheck,
  type SetupSpec,
} from "@/components/coach/setupCheck";

export type Framing = "side" | "front" | "any";
export type Posture = "standing" | "sitting" | "lying";
import { ReferenceLoop, type ReferenceClip } from "@/components/coach/ReferenceLoop";
import { ExerciseDemo } from "@/components/coach/ExerciseDemo";
import type { MoveNetDetector } from "@/components/coach/movenet";
import { hasDemo } from "@/components/coach/exerciseDemos";
import { logExercise, type SetDetail } from "@/lib/exerciseLog";

import { readActiveConditionSlug } from "@/lib/activeCondition";
import { coachVideoConstraints, isIOS } from "@/lib/device";
import { SetupGuide } from "@/components/coach/SetupGuide";
import { drawFramingGuide, framingGuide, type FramingGuide } from "@/components/coach/framingGuide";
import { SetStrip } from "@/components/coach/SetStrip";
import { AvatarAnimator, FigureCover, type AvatarLook } from "@/components/coach/avatar";
import { GetReadyCard } from "@/components/coach/GetReadyCard";
import { getReadyFor } from "@/data/getReady";
import { GUIDE_PLAYS, readTips, setTips } from "@/lib/tips";
import { subscribe as subscribeStore } from "@/lib/store";
import { markCompletedToday } from "@/lib/localSession";
import { deviceProps, track } from "@/lib/analytics";
import { readPrefs, setPrefs, usePrefs } from "@/lib/prefs";
import { VOICE, sayCorrection, stopSpeaking, tone } from "@/components/coach/coachVoice";
import { easeReading, initialSupport, initialVoice, stepVoice, type VoiceMemory } from "@/components/coach/formCoach";
import { allRecords } from "@/lib/exerciseLog";
import { FULL_VIEW, fitView, isFull, toView, viewAspect, type Fit, type View } from "@/components/coach/viewport";
import { Pill, Ring, btnPrimary } from "@/components/ui/kit";
import { AvatarIcon, SpeakerIcon } from "@/components/icons";

// Self-hosted so the coach works on a weak connection or none at all, and
// so starting a health activity does not hand a third-party CDN the user's IP.
const WASM_BASE_URL = "/mediapipe/wasm";
const MODEL_URL = "/mediapipe/models/pose_landmarker_lite.task";

const CALIBRATION_FRAMES = 30;
/** MoveNet reports a few times a second, so fewer readings make the same few seconds. */
const MOVENET_CALIBRATION_FRAMES = 10;
const UI_INTERVAL_MS = 100;
/** After this long, offer to start without a perfect line-up. */
const LINEUP_ESCAPE_MS = 8_000;
/** No person found for this long: explain setup instead of repeating "Step into view". */
const NO_BODY_HELP_MS = 5_000;
/**
 * The GPU delegate can load and then return nothing, or throw on every
 * frame, on some phones (iOS Safari's WebGL in particular). If the GPU model
 * has found no one in this many frames, or failed this many in a row, the
 * coach rebuilds it on the CPU once.
 */
const GPU_ERROR_FRAMES = 8;
/**
 * A GPU model that works but is slow is worse than the CPU one: on an Intel
 * Mac in Safari the GPU took seconds per frame where the CPU took ~120 ms.
 * After a short warm-up, if the median GPU detection is slower than this,
 * switch to the CPU once.
 */
const GPU_WARMUP_FRAMES = 5;
const GPU_SLOW_SAMPLES = 10;
const GPU_SLOW_MS = 150;
/**
 * "Found no one" is not the same as "broken": someone walking back from the
 * laptop is simply not in view yet, and rebuilding the model on the CPU after
 * a second and a half of an empty room (as this once did) throws away the
 * good GPU model and slows everything down. Instead, once the GPU model has
 * seen no one for this many frames, a CPU model gets a second opinion on one
 * frame every PROBE_EVERY frames. Only if the CPU sees a person the GPU is
 * missing does the coach switch.
 */
const GPU_EMPTY_FRAMES = 90;
const PROBE_EVERY = 60;
/**
 * Frames go to the model through a 2D canvas, not the <video> element.
 * Uploading a camera-backed <video> straight into WebGL yields blank frames
 * on some browser and GPU combinations (Safari among them), so the model
 * runs but never finds anyone, while 2D drawImage of the same video works.
 * Downscaling also makes each detection cheaper; landmarks are normalised,
 * so nothing downstream changes.
 */
const DETECT_MAX_WIDTH = 640;
/** Run detection at least this often even if video.currentTime looks stuck. */
const STALE_FRAME_MS = 100;

export type { HoldSignal };

export interface HoldExerciseConfig {
  slug: string;
  name: string;
  signal: HoldSignal;
  targetReps: number;
  /**
   * "hold" reaches a position and stays there (a stretch); "reps" reaches it
   * and returns (a squat, a lunge). Both read the same signal — they differ
   * only in when a repetition is banked. Defaults to "hold".
   */
  mode?: "hold" | "reps";
  hold?: Partial<HoldConfig>;
  rep?: Partial<RepConfig>;
  /** Shown once, before calibration — how to position the camera. */
  setupHint: string;
  /** Done alone, on the `shoulderSide`, rather than with a helper on the `weakSide`. */
  solo?: boolean;
  /** For assisted exercises: how many sets of `targetReps`, one after another. */
  sets?: number;
  /** Pause for a short rest after this many reps. */
  restEvery?: number;
  /** Get-ready steps and set-up captions, with {side} / {other} still to fill in. */
  ready?: string[];
  guide?: [string, string, string];
}

interface Baselines {
  hipY: { left: number | null; right: number | null };
  ankleY: { left: number | null; right: number | null };
  torsoLength: number | null;
}

const emptyBaselines: Baselines = {
  hipY: { left: null, right: null },
  ankleY: { left: null, right: null },
  torsoLength: null,
};

function visibilityOf(p: NormalizedLandmark): number {
  return typeof p.visibility === "number" ? p.visibility : 1;
}

function correct(p: NormalizedLandmark, aspect: number): Point {
  return { x: p.x * aspect, y: p.y };
}

function torsoLengthOf(landmarks: NormalizedLandmark[], aspect: number): number | null {
  const shoulder = landmarks[LANDMARK.leftShoulder] ?? landmarks[LANDMARK.rightShoulder];
  const hip = landmarks[LANDMARK.leftHip] ?? landmarks[LANDMARK.rightHip];
  if (!shoulder || !hip) return null;
  const a = correct(shoulder, aspect);
  const b = correct(hip, aspect);
  const length = Math.hypot(a.x - b.x, a.y - b.y);
  return length > 0 ? length : null;
}

const REP_CUE_COPY: Record<RepCue, (remaining: number) => string | null> = {
  ready: () => null,
  descending: () => "Good, keep going.",
  holding: () => "That's the depth. Now come back.",
  counted: (remaining) => (remaining > 0 ? "Counted. Next one when you're ready." : "That's the set, nice work."),
  tooFast: () => "Not quite far enough. Go a little further.",
};

interface CueContext {
  targetSec: number;
  remaining: number;
  lastSetSec: number;
}

const CUE_COPY: Record<HoldCue, (c: CueContext) => string | null> = {
  seek: () => null,
  holding: () => null,
  nearly: () => "Nearly there, hold it.",
  banked: ({ targetSec, remaining }) =>
    remaining > 0
      ? `Good job, full ${targetSec} seconds. Release, then set up the next one.`
      : `Good job, full ${targetSec} seconds. That's the set done.`,
  // Counted, and honest about what was counted.
  "banked-partial": ({ lastSetSec, targetSec, remaining }) =>
    remaining > 0
      ? `Counted: ${lastSetSec}s of ${targetSec}s, a partial set. Next one when you're ready.`
      : `Counted: ${lastSetSec}s of ${targetSec}s, a partial set. That's the last one.`,
  paused: () => "Paused. Get back into position and the timer carries on from here.",
  "released-early": ({ targetSec }) =>
    `Too short to count. Aim for at least a few seconds, ideally the full ${targetSec}.`,
};

/** Rest between sets of a hold. A suggestion, not a prescription, and it can be skipped. */
const REST_SEC = 15;

interface UiState {
  cue: HoldCue | RepCue;
  inPosition: boolean;
  /** The timer is frozen, waiting for them to get back into position. */
  paused: boolean;
  /** Seconds of rest left between sets, or null when not resting. */
  restSec: number | null;
  /** How long this rest is in full, for the bar. */
  restOf: number;
  /** Bodies in the picture, and whether the patient has been lost among them. */
  people: number;
  lost: boolean;
  elapsedSec: number;
  reps: number;
  partials: number;
  /** Correction while out of position, or the coaching line while in it. */
  message: string;
  tone: "good" | "warn" | "bad" | "neutral";
  /** Line-up: what to do next, the 3-2-1 count, and the four checks. */
  hint: HintId;
  count: number | null;
  checks: SetupCheck[];
  lineupMs: number;
}

export interface CoachResult {
  reps: number;
  partials: number;
  sets: SetDetail[];
  durationMs: number;
}

type Vision = Awaited<ReturnType<typeof import("@mediapipe/tasks-vision").FilesetResolver.forVisionTasks>>;
type PoseLandmarkerClass = typeof import("@mediapipe/tasks-vision").PoseLandmarker;
type Delegate = "GPU" | "CPU";
/**
 * VIDEO tracks across frames and needs strictly increasing timestamps. IMAGE
 * judges each frame on its own, with no timestamp state, so it is the last
 * resort when VIDEO keeps throwing: slower and less steady, but it cannot fail
 * on the bookkeeping that VIDEO can.
 */
type DetectMode = "VIDEO" | "IMAGE";
/**
 * The pose library ships a SIMD and a non-SIMD WebAssembly build and picks one
 * by feature detection. Safari reports SIMD support but has been seen trapping
 * inside the allocator ("Out of bounds memory access ... _malloc") on every
 * frame, so the non-SIMD build is kept as an explicit alternative.
 */
type WasmBuild = "simd" | "nosimd";
interface Engine {
  delegate: Delegate;
  mode: DetectMode;
  wasm: WasmBuild;
}

function filesetFor(wasm: WasmBuild): Vision {
  const name = wasm === "simd" ? "vision_wasm_internal" : "vision_wasm_nosimd_internal";
  return { wasmLoaderPath: `${WASM_BASE_URL}/${name}.js`, wasmBinaryPath: `${WASM_BASE_URL}/${name}.wasm` };
}

/** Safari, and every browser on iOS, which all run WebKit underneath. */
function isWebKit(): boolean {
  const ua = navigator.userAgent;
  return /Safari/.test(ua) && !/Chrome\/|Chromium|Edg\//.test(ua);
}

/** What to try next when an engine keeps throwing, or null when nothing is left. */
function nextEngine(e: Engine, flipped: boolean): Engine | null {
  if (e.delegate === "GPU") return { ...e, delegate: "CPU" };
  if (e.mode === "VIDEO") return { ...e, delegate: "CPU", mode: "IMAGE" };
  if (!flipped) return { delegate: "CPU", mode: "IMAGE", wasm: e.wasm === "simd" ? "nosimd" : "simd" };
  return null;
}

async function createLandmarker(
  vision: Vision,
  PoseLandmarker: PoseLandmarkerClass,
  prefer: Delegate = "GPU",
  mode: DetectMode = "VIDEO",
  numPoses = 1,
): Promise<{ landmarker: PoseLandmarkerType; delegate: Delegate }> {
  const options = (delegate: Delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: mode,
    numPoses,
    // MediaPipe needs a WebGL context even on the CPU delegate (it uploads
    // each frame as a texture). Left to itself, on Safari 17+ it makes one on
    // an OffscreenCanvas, which fails on some Macs: the GPU model won't load
    // ("kGpuService") and the CPU one throws on every frame ("GLctx"). A
    // fresh, ordinary canvas works everywhere we've seen.
    canvas: document.createElement("canvas"),
  });
  if (prefer === "GPU") {
    try {
      return { landmarker: await PoseLandmarker.createFromOptions(vision, options("GPU")), delegate: "GPU" };
    } catch (err) {
      console.warn("[coach] GPU pose model failed to load, using CPU", err);
    }
  }
  return { landmarker: await PoseLandmarker.createFromOptions(vision, options("CPU")), delegate: "CPU" };
}

export interface HoldCoachProps {
  config: HoldExerciseConfig;
  /** Looping footage of the movement, shown in a corner while coaching. */
  reference?: ReferenceClip | null;
  framing?: Framing;
  posture?: Posture;
  /** The exercise's coaching cues; the first is shown while in position. */
  cues?: string[];
  /** Called with the result after it is logged. Without it, navigates to `exitHref`. */
  onFinish?: (result: CoachResult) => void;
  /** Leave without saving. */
  onExit?: () => void;
  exitHref?: string;
  /** Session progress, e.g. "2 of 3", shown in the header. */
  sessionLabel?: string;
  /** Switch this exercise to the timer when the camera can't be used. */
  onUseTimer?: () => void;
}

type Status =
  | "idle"
  | "requesting"
  | "loading-model"
  | "lineup"
  | "calibrating"
  | "tracking"
  | "done"
  | "error";

/**
 * Full-screen camera coach: line up, then coach, then a summary.
 *
 * Screens 7 and 8 of the app flow. The tracking engine is the same one that
 * was already calibrated against footage (holdMath); this component adds the
 * line-up gate in front of it, scores form per rep rather than as a live
 * number, and owns the full-screen layout.
 */
export function HoldCoach({
  config,
  reference,
  framing = "side",
  posture = "standing",
  cues = [],
  onFinish,
  onExit,
  exitHref = "/plan",
  sessionLabel,
  onUseTimer,
}: HoldCoachProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<PoseLandmarkerType | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef(-1);
  const lastLandmarksRef = useRef<NormalizedLandmark[] | null>(null);
  const smootherRef = useRef(new LandmarkSmoother());
  const statusRef = useRef<Status>("idle");

  const baselineRef = useRef<Baselines>(emptyBaselines);
  const calibFramesRef = useRef(0);
  const calibSumsRef = useRef({ hipY: { left: 0, right: 0 }, ankleY: { left: 0, right: 0 }, torso: 0 });

  const holdTrackerRef = useRef<HoldTracker>(initialHoldTracker);
  const repTrackerRef = useRef<RepTrackerState>(initialRepTrackerState);
  const readabilityRef = useRef<ReadabilityTracker>(initialReadability);
  const lastSideRef = useRef<"left" | "right" | null>(null);
  const repsRef = useRef(0);
  const partialsRef = useRef(0);
  const lastSetMsRef = useRef(0);
  const setsRef = useRef<SetDetail[]>([]);
  // Form is scored per rep: the mean match over the frames of one attempt,
  // reported once the attempt banks. A number that moves while you move is
  // noise to someone mid-stretch; a number per rep is feedback.
  const attemptRef = useRef({ sum: 0, n: 0 });
  const lastUiRef = useRef(0);
  const startedAtRef = useRef(0);
  const lumaRef = useRef<{ value: number | null; at: number }>({ value: null, at: 0 });
  const lumaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lineupStartRef = useRef(0);
  // Rest between sets: until when, and whether its end still needs announcing.
  const restUntilRef = useRef(0);
  const restOnRef = useRef(false);
  // The set-up guide covers the screen while the camera and model load behind it. It
  // plays for the first few sessions (or with ?guide=1), and again on "How to set up".
  const guideActiveRef = useRef(false);
  const guideEligible = useSyncExternalStore(
    subscribeStore,
    () => new URLSearchParams(window.location.search).get("guide") === "1" || (readTips().guideSeen ?? 0) < GUIDE_PLAYS,
    () => false,
  );
  const [guideDone, setGuideDone] = useState(false);
  const [guideReplay, setGuideReplay] = useState(false);
  const showGuide = (guideEligible && !guideDone) || guideReplay;
  useEffect(() => {
    guideActiveRef.current = showGuide;
  }, [showGuide]);
  const finishGuide = () => {
    guideActiveRef.current = false;
    setGuideDone(true);
    setGuideReplay(false);
    setTips({ guideSeen: (readTips().guideSeen ?? 0) + 1 });
    // The line-up clock starts when they can see the camera, not behind the guide.
    lineupStartRef.current = performance.now();
    if (voiceOnRef.current && statusRef.current === "lineup") VOICE.lineUp("Let's get you lined up.");
  };
  // Before anything counts: which leg, and how to get into position. The camera runs behind
  // the card, but nothing starts until "I'm ready". Unilateral exercises then run once per leg.
  // Assisted exercises follow one named side of one person, with a helper in the picture.
  const movement = config.signal.kind === "assisted" ? config.signal.movement : null;
  const assisted = movement !== null;
  const helped = assisted && !config.solo;
  const sidePref = config.solo ? "shoulderSide" : "weakSide";
  const ready = config.ready ? { sides: false, steps: config.ready } : getReadyFor(config.slug, config.setupHint);
  const readyGateRef = useRef(true);
  const [cardOpen, setCardOpen] = useState(true);
  const [leg, setLeg] = useState<"left" | "right">(() => (assisted ? (readPrefs()[sidePref] ?? "right") : "right"));
  const legRef = useRef<"left" | "right">(leg);
  // The weak side is never assumed: until it has been said once, the card waits for it.
  const [sideKnown, setSideKnown] = useState(() => !assisted || readPrefs()[sidePref] !== null);
  const lockRef = useRef(new PatientLock(posture));
  const ownArmRef = useRef(new OwnArm());
  /** Everyone found in the latest reading, and everyone in it who isn't the patient. */
  const peopleRef = useRef<NormalizedLandmark[][]>([]);
  const othersRef = useRef<NormalizedLandmark[][]>([]);
  const lostRef = useRef(false);
  const spokenPeopleRef = useRef(false);
  const restingPlaceRef = useRef(new RestingPlace(movement ?? "elbowBend"));
  const restingLeanRef = useRef<number | null>(null);
  const restSumsRef = useRef({ value: 0, valueN: 0, lean: 0, leanN: 0 });
  const totalSets = config.sets ?? 1;
  const setIdxRef = useRef(0);
  const [setIdx, setSetIdx] = useState(0);
  const allDoneRef = useRef(false);
  const restOfRef = useRef(REST_SEC);
  const warnedAtRef = useRef(-Infinity);
  const [legIdx, setLegIdx] = useState(0);
  const legIdxRef = useRef(0);
  const legBaseRef = useRef(0);
  const [legBase, setLegBase] = useState(0);
  const chooseLeg = (l: "left" | "right") => {
    legRef.current = l;
    setLeg(l);
    if (assisted) {
      setSideKnown(true);
      setPrefs({ [sidePref]: l });
      ownArmRef.current.reset();
    }
  };
  const imReady = () => {
    readyGateRef.current = false;
    setCardOpen(false);
    gateRef.current = initialGate;
    lineupStartRef.current = performance.now();
    if (voiceOnRef.current) VOICE.lineUp("Get into position. It starts by itself once you're steady.");
  };
  const gateRef = useRef<GateState>(initialGate);
  const forceStartRef = useRef(false);
  const spokenCueRef = useRef<HoldCue | RepCue | null>(null);
  /** Spoken corrections and how much leeway this person gets (formCoach.ts). */
  const formVoiceRef = useRef<VoiceMemory | null>(null);
  const spokenCountRef = useRef<number | null>(null);
  // "That's it. Hold." once per hold: a wobble out and back in only gets the tone.
  const holdSpokenRef = useRef(false);
  const spokenUnreadableRef = useRef(false);
  const lostSaidAtRef = useRef(-Infinity);
  const spokenLineupRef = useRef<{ text: string; at: number; count: number | null }>({ text: "", at: 0, count: null });
  const voiceOnRef = useRef(true);
  // Detection health, for the GPU -> CPU fallback and the "can't see you" help.
  const delegateRef = useRef<Delegate>("GPU");
  const modeRef = useRef<DetectMode>("VIDEO");
  const wasmRef = useRef<WasmBuild>("simd");
  // Which tracker is live. MediaPipe is the default; MoveNet (TensorFlow.js)
  // takes over on WebKit, and anywhere MediaPipe has run out of options.
  const engineKindRef = useRef<"mediapipe" | "movenet">("mediapipe");
  const moveNetRef = useRef<MoveNetDetector | null>(null);
  const moveNetBusyRef = useRef(false);
  // Counts MoveNet results. The line-up gate and calibration judge stillness
  // and average positions, which only means something once per new reading:
  // run per screen tick on one cached reading, a few pixels of shimmer between
  // readings looks like fast movement and the countdown never finishes.
  const detectSeqRef = useRef(0);
  const gateSeqRef = useRef(-1);
  const lastGateRef = useRef<{ assessment: ReturnType<typeof assessSetup>; step: ReturnType<typeof stepGate> } | null>(null);
  const flippedRef = useRef(false);
  const detectWidthRef = useRef(DETECT_MAX_WIDTH);
  const rebuildingRef = useRef(false);
  const probeRef = useRef<PoseLandmarkerType | null>(null);
  const probingRef = useRef(false);
  const lastTsRef = useRef(0);
  const lastErrorRef = useRef("");
  const announcedRef = useRef(false);
  const simulateRef = useRef("");
  const framesRef = useRef(0);
  const hitsRef = useRef(0);
  const errorRunRef = useRef(0);
  const lastSeenRef = useRef(0);
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastDetectAtRef = useRef(0);
  const detectMsRef = useRef<number[]>([]);

  const holdConfig: HoldConfig = { ...DEFAULT_HOLD_CONFIG, ...config.hold };
  const repConfig: RepConfig = { ...DEFAULT_REP_CONFIG, ...config.rep };
  const isReps = config.mode === "reps";
  const targetSec = Math.round(holdConfig.minHoldMs / 1000);
  const holdCue = cues[0] ?? "Hold the position.";
  // Posture is judged along the body's longer axis by assessSetup, so lying
  // and standing share one spec; only the orientation differs per exercise.
  const limbName = movement ? limbOf(movement) : "arm";
  // For an assisted exercise the weak limb itself has to be readable: the strong
  // one showing instead is not good enough, and the rest of the body (legs under
  // a table) does not matter.
  const setupSpecNow = (): SetupSpec => {
    if (!movement) return { ...DEFAULT_SETUP, orientation: framing };
    const [, joint, end] = limbIndices(movement, legRef.current);
    return {
      ...DEFAULT_SETUP,
      orientation: framing,
      required: [[11, 12], [23, 24], [joint, joint], [end, end]],
      // Head to hips fills less of the frame than a whole standing body.
      minExtent: limbName === "arm" ? 0.15 : DEFAULT_SETUP.minExtent,
    };
  };
  /** Sitting for an arm exercise, legs under a table or out of shot are not a reason to step back. */
  const forSetup = (lm: NormalizedLandmark[] | null) =>
    movement && limbName === "arm" ? (lm?.map((p, i) => (i >= 25 ? { ...p, visibility: 0 } : p)) ?? null) : lm;
  const hintText = (id: HintId, side: "left" | "right"): string =>
    movement && id === "not-visible" ? `Get the whole ${side} ${limbName} in view` : HINT_COPY[id];
  /** Smoothed centre of the line-up guide along the body, so it doesn't jitter. */
  const guideAlongRef = useRef<number | null>(null);
  const guideAxisRef = useRef<FramingGuide["axis"] | undefined>(undefined);

  const [status, setStatusState] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [ui, setUi] = useState<UiState>({
    cue: "seek",
    inPosition: false,
    paused: false,
    restSec: null,
    restOf: REST_SEC,
    people: 0,
    lost: false,
    elapsedSec: 0,
    reps: 0,
    partials: 0,
    message: config.setupHint,
    tone: "neutral",
    hint: "no-body",
    count: null,
    checks: [],
    lineupMs: 0,
  });
  const [sets, setSets] = useState<SetDetail[]>([]);
  // A clear "that set counted" moment, so nobody has to guess whether it did.
  const [banner, setBanner] = useState<{ title: string; detail: string; partial: boolean } | null>(null);
  // Saved preference. The loop reads the ref so it never restarts on a toggle.
  const { voice: voiceOn, avatar: avatarOn, look: avatarLook } = usePrefs();
  useEffect(() => {
    voiceOnRef.current = voiceOn;
  }, [voiceOn]);
  // Avatar view: the figure is drawn on the canvas from the tracked pose instead of the camera picture.
  const avatarRef = useRef(false);
  const lookRef = useRef<AvatarLook>(avatarLook);
  const coverRef = useRef(new FigureCover());
  const animatorRef = useRef<AvatarAnimator | null>(null);
  useEffect(() => {
    avatarRef.current = avatarOn;
    lookRef.current = avatarLook;
  }, [avatarOn, avatarLook]);
  const [needsTap, setNeedsTap] = useState(false);
  // Full screen in either orientation; letterboxed only when covering would hide too much.
  const [fit, setFit] = useState<Fit>("cover");
  const fitRef = useRef<Fit>("cover");
  const viewRef = useRef<View>(FULL_VIEW);
  const [noBodyHelp, setNoBodyHelp] = useState(false);
  const [helpDismissed, setHelpDismissed] = useState(false);
  const [bodySeen, setBodySeen] = useState(false);
  // Brief confirmation the first time the body is read, so it is clear the
  // system has found you before it starts asking you to move.
  const [gotYou, setGotYou] = useState(false);
  // Set only when detection is failing outright, as opposed to finding no one.
  const [trackerError, setTrackerError] = useState("");
  const [diag, setDiag] = useState("");
  // Diagnostics are for us, not users: shown only with ?debug in the address.
  const debug = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).has("debug"),
    () => false,
  );
  const [showRef, setShowRef] = useState(true);

  // Start-up telemetry for this run of the coach (Shortcut 107): how long the
  // camera and model took, how long lining up took, and how it ended. Sent
  // once, anonymously, when the coach closes.
  const telemetryRef = useRef({
    t0: 0,
    modelMs: -1,
    readyMs: -1,
    firstHitFrame: -1,
    outcome: "exited" as "exited" | "done" | "timer" | "error",
    error: "",
    support: -1,
    eased: 0,
  });
  const useTimerInstead = () => {
    telemetryRef.current.outcome = "timer";
    stopSpeaking();
    onUseTimer?.();
  };

  const setStatus = (s: Status) => {
    const t = telemetryRef.current;
    const elapsed = Math.round(performance.now() - t.t0);
    if (s === "requesting") t.t0 = performance.now();
    else if (s === "lineup" && t.modelMs < 0) t.modelMs = elapsed;
    else if (s === "calibrating" && t.readyMs < 0) t.readyMs = elapsed;
    else if (s === "done" && t.outcome === "exited") t.outcome = "done";
    else if (s === "error") {
      t.outcome = "error";
      t.error = statusRef.current === "requesting" ? "camera" : "model";
    }
    statusRef.current = s;
    setStatusState(s);
  };

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    // Turning the phone asks the camera for a picture of the new shape (no new
    // permission prompt), so the full-screen view keeps the whole body in reach.
    const portraitQuery = typeof window !== "undefined" ? window.matchMedia?.("(orientation: portrait)") : undefined;
    const onRotate = () => {
      const t = stream?.getVideoTracks()[0];
      if (!t || t.readyState !== "live") return;
      t.applyConstraints(coachVideoConstraints()).catch((err) => console.warn("[coach] re-shaping camera failed", err));
    };
    portraitQuery?.addEventListener?.("change", onRotate);
    // Room for the patient, a helper and someone passing behind.
    const numPoses = assisted ? 3 : 1;

    /** Out of everyone in the picture, the one person being coached. Null if they can't be found. */
    function follow(poses: NormalizedLandmark[][]): NormalizedLandmark[] | null {
      if (!assisted) return poses[0] ?? null;
      const video = videoRef.current;
      const aspect = video && video.videoWidth ? video.videoWidth / video.videoHeight : 1;
      const now = performance.now();
      const r = lockRef.current.update(poses, aspect, now, statusRef.current === "lineup");
      peopleRef.current = poses;
      othersRef.current = r.others;
      lostRef.current = r.lost;
      if (!r.patient || limbOf(movement!) !== "arm") return r.patient;
      const torso = baselineRef.current.torsoLength ?? torsoOf(r.patient, aspect)?.length ?? 0;
      return ownArmRef.current.check(r.patient, legRef.current, aspect, torso, now);
    }

    let visionRef: { PoseLandmarker: PoseLandmarkerClass } | null = null;

    /**
     * Rebuild the model on a different engine. Used when the current one keeps
     * throwing, or when the CPU has shown the GPU is blind. The old model is
     * closed first: on phones and Safari every extra instance is a lot of
     * memory, and a second one alive beside the first is how allocation fails.
     */
    async function rebuild(engine: Engine, reason: string) {
      if (rebuildingRef.current || !visionRef) return;
      rebuildingRef.current = true;
      console.warn(`[coach] ${reason}; rebuilding the pose model (${engine.delegate}/${engine.mode}/${engine.wasm})`);
      try {
        const old = landmarkerRef.current;
        landmarkerRef.current = null;
        old?.close();
        const { landmarker, delegate } = await createLandmarker(
          filesetFor(engine.wasm),
          visionRef.PoseLandmarker,
          engine.delegate,
          engine.mode,
          numPoses,
        );
        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        delegateRef.current = delegate;
        modeRef.current = engine.mode;
        wasmRef.current = engine.wasm;
        framesRef.current = 0;
        hitsRef.current = 0;
        detectMsRef.current = [];
        errorRunRef.current = 0;
        lastTsRef.current = 0;
        lastVideoTimeRef.current = -1;
      } catch (err) {
        console.error(`[coach] ${engine.delegate}/${engine.mode}/${engine.wasm} pose model failed to build`, err);
        lastErrorRef.current = `build ${engine.delegate}/${engine.mode}/${engine.wasm}: ${err instanceof Error ? err.message : String(err)}`;
        errorRunRef.current = 30;
      } finally {
        rebuildingRef.current = false;
      }
    }

    /** Switch to the TensorFlow.js MoveNet tracker, closing MediaPipe first. */
    async function startMoveNet(reason: string) {
      if (rebuildingRef.current || engineKindRef.current === "movenet") return;
      rebuildingRef.current = true;
      console.warn(`[coach] ${reason}; switching to the MoveNet tracker`);
      try {
        const old = landmarkerRef.current;
        landmarkerRef.current = null;
        old?.close();
        probeRef.current?.close();
        probeRef.current = null;
        const { createMoveNet, chooseVariant } = await import("@/components/coach/movenet");
        const detector = await createMoveNet(chooseVariant(window.location.search));
        if (cancelled) {
          detector.close();
          return;
        }
        moveNetRef.current = detector;
        engineKindRef.current = "movenet";
        lastLandmarksRef.current = null;
        framesRef.current = 0;
        hitsRef.current = 0;
        errorRunRef.current = 0;
        lastVideoTimeRef.current = -1;
      } catch (err) {
        console.error("[coach] MoveNet failed to start", err);
        lastErrorRef.current = `movenet: ${err instanceof Error ? err.message : String(err)}`;
        errorRunRef.current = 30;
      } finally {
        rebuildingRef.current = false;
      }
    }

    /**
     * Hand a frame to MoveNet. Its detection is asynchronous, so the loop keeps
     * drawing with the latest result while one is in flight, and at most one is
     * ever in flight.
     */
    function kickMoveNet(frame: HTMLCanvasElement | HTMLVideoElement) {
      const detector = moveNetRef.current;
      if (!detector || moveNetBusyRef.current) return;
      moveNetBusyRef.current = true;
      detector
        .detect(frame)
        .then((lm) => {
          errorRunRef.current = 0;
          lastLandmarksRef.current = follow(lm ? [lm] : []);
          detectSeqRef.current += 1;
          if (lm) {
            hitsRef.current += 1;
            lastSeenRef.current = performance.now();
          }
        })
        .catch((err) => {
          errorRunRef.current += 1;
          lastErrorRef.current = err instanceof Error ? err.message : String(err);
          if (errorRunRef.current === 1) console.warn("[coach] MoveNet failed on a frame", err);
        })
        .finally(() => {
          moveNetBusyRef.current = false;
        });
    }

    /** The detection keeps throwing: step down to the next engine, if there is one. */
    function recover() {
      if (engineKindRef.current === "movenet") return;
      const current: Engine = { delegate: delegateRef.current, mode: modeRef.current, wasm: wasmRef.current };
      const next = nextEngine(current, flippedRef.current);
      if (!next) {
        void startMoveNet("MediaPipe has no engine left to try");
        return;
      }
      if (next.wasm !== current.wasm) flippedRef.current = true;
      void rebuild(next, `${current.delegate}/${current.mode}/${current.wasm} keeps failing`);
    }

    /**
     * The GPU model has seen no one for a while. That usually just means no one
     * is in view. Ask a CPU model about the current frame to find out which.
     */
    async function probeCpu() {
      if (probingRef.current || rebuildingRef.current || !visionRef) return;
      probingRef.current = true;
      try {
        if (!probeRef.current) {
          probeRef.current = (
            await createLandmarker(filesetFor(wasmRef.current), visionRef.PoseLandmarker, "CPU", "IMAGE")
          ).landmarker;
        }
        const fc = frameCanvasRef.current;
        if (cancelled || !fc) return;
        const sees = probeRef.current.detect(fc).landmarks.length > 0;
        if (sees && hitsRef.current === 0 && delegateRef.current === "GPU") {
          probeRef.current?.close();
          probeRef.current = null;
          await rebuild({ delegate: "CPU", mode: "VIDEO", wasm: wasmRef.current }, "the CPU model sees someone the GPU model does not");
        }
      } catch (err) {
        console.warn("[coach] CPU probe failed", err);
      } finally {
        probingRef.current = false;
      }
    }

    async function start() {
      // ?simulate=video-fails makes every video-mode detection throw, so the
      // recovery path can be exercised without a device that breaks that way.
      simulateRef.current = new URLSearchParams(window.location.search).get("simulate") ?? "";
      setStatus("requesting");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: coachVideoConstraints(),
          audio: false,
        });
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setError("Camera permission was denied or no camera is available. You can still do this one with the timer.");
        setStatus("error");
        return;
      }
      if (cancelled) return;

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      // Autoplay can be refused (Low Power Mode on iOS, some in-app browsers).
      // The model would then be reading a frozen frame, so ask for a tap.
      await video.play().catch((err) => {
        console.warn("[coach] video.play() refused", err);
        if (!cancelled) setNeedsTap(true);
      });

      setStatus("loading-model");
      try {
        const params = new URLSearchParams(window.location.search);
        const webkit = isWebKit();
        const want = params.get("engine");
        // iPhone and iPad: MediaPipe on its CPU delegate. A camera-check report from an
        // iPhone 16 showed the GPU path taking ~15 s to produce its first frame, while the
        // CPU path started in ~140 ms and ran at ~16 ms a frame, with no allocator trap. If
        // it fails to load, the coach falls back to MoveNet below.
        // MoveNet only ever sees one person, so where a helper is in the picture MediaPipe is
        // tried first on every WebKit browser. MoveNet is still the fallback, and the patient
        // lock still turns it away if it settles on the helper.
        const iosAuto = webkit && (isIOS() || assisted) && !want;
        // Other WebKit (desktop Safari) goes straight to MoveNet: MediaPipe's WebAssembly
        // build has been seen trapping in the allocator there, and skipping it also saves
        // loading ~11 MB of wasm. ?engine=movenet|mediapipe overrides this to try a device
        // each way.
        const useMoveNet = want === "movenet" || (webkit && want !== "mediapipe" && !iosAuto);
        let usedMediaPipe = false;
        if (!useMoveNet) {
          try {
            const { PoseLandmarker } = await import("@mediapipe/tasks-vision");
            visionRef = { PoseLandmarker };
            // Off WebKit, MediaPipe runs on the GPU model with the SIMD build, as
            // before. URL switches (?delegate=cpu|gpu, ?wasm=simd|nosimd,
            // ?mode=image) let a device be tried each way without a rebuild.
            const delegateParam = params.get("delegate");
            const engine: Engine = {
              delegate: delegateParam === "cpu" || (iosAuto && delegateParam !== "gpu") ? "CPU" : "GPU",
              mode: params.get("mode") === "image" ? "IMAGE" : "VIDEO",
              wasm: params.get("wasm") === "nosimd" ? "nosimd" : "simd",
            };
            const { landmarker, delegate } = await createLandmarker(
              filesetFor(engine.wasm),
              PoseLandmarker,
              engine.delegate,
              engine.mode,
              numPoses,
            );
            if (cancelled) {
              landmarker.close();
              return;
            }
            landmarkerRef.current = landmarker;
            delegateRef.current = delegate;
            modeRef.current = engine.mode;
            wasmRef.current = engine.wasm;
            usedMediaPipe = true;
          } catch (err) {
            if (!iosAuto) throw err;
            console.warn("[coach] MediaPipe failed to start on this iPhone, using MoveNet", err);
            visionRef = null;
          }
        }
        if (!usedMediaPipe) {
          const { createMoveNet, chooseVariant } = await import("@/components/coach/movenet");
          const detector = await createMoveNet(chooseVariant(window.location.search));
          if (cancelled) {
            detector.close();
            return;
          }
          moveNetRef.current = detector;
          engineKindRef.current = "movenet";
        }
      } catch (err) {
        if (cancelled) return;
        console.error(err);
        setError("Couldn't load the pose model on this device.");
        setStatus("error");
        return;
      }

      lineupStartRef.current = performance.now();
      setStatus("lineup");
      if (voiceOnRef.current && !guideActiveRef.current) VOICE.lineUp("Let's get you lined up.");
      loop();
    }

    function loop() {
      const process = () => {
        if (cancelled) return;
        tick();
        rafRef.current = requestAnimationFrame(process);
      };
      rafRef.current = requestAnimationFrame(process);
    }

    function sampleLuminance(video: HTMLVideoElement, now: number) {
      if (now - lumaRef.current.at < 500) return;
      lumaRef.current.at = now;
      if (!lumaCanvasRef.current) lumaCanvasRef.current = document.createElement("canvas");
      const c = lumaCanvasRef.current;
      c.width = 32;
      c.height = 18;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      try {
        ctx.drawImage(video, 0, 0, 32, 18);
        lumaRef.current.value = meanLuminance(ctx.getImageData(0, 0, 32, 18).data);
      } catch {
        lumaRef.current.value = null;
      }
    }

    function tick() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const landmarker = landmarkerRef.current;
      const useMoveNet = engineKindRef.current === "movenet";
      if (!video || !canvas || (useMoveNet ? !moveNetRef.current : !landmarker)) return;
      if (video.readyState < 2 || !video.videoWidth) return;
      // What part of the picture is on screen; follows rotation and resizing.
      const fitted = fitView(video.videoWidth, video.videoHeight, canvas.clientWidth, canvas.clientHeight);
      viewRef.current = fitted.view;
      if (fitted.fit !== fitRef.current) {
        fitRef.current = fitted.fit;
        setFit(fitted.fit);
      }
      const phase = statusRef.current;
      if (phase === "done" || phase === "error") return;
      // Nothing is judged while the set-up guide is on screen.
      if (guideActiveRef.current) return;

      const now = performance.now();
      let landmarks: NormalizedLandmark[] | null = null;

      if (rebuildingRef.current) return;
      const freshFrame = video.currentTime !== lastVideoTimeRef.current || now - lastDetectAtRef.current > STALE_FRAME_MS;
      if (freshFrame) {
        lastVideoTimeRef.current = video.currentTime;
        lastDetectAtRef.current = now;
        framesRef.current += 1;
        try {
          if (useMoveNet) {
            // MoveNet crops and scales straight from the video into its own
            // small canvas, so there is no full-size copy on the way.
            kickMoveNet(video);
            landmarks = lastLandmarksRef.current;
          } else if (landmarker) {
            if (!frameCanvasRef.current) frameCanvasRef.current = document.createElement("canvas");
            const fc = frameCanvasRef.current;
            const fw = Math.min(detectWidthRef.current, video.videoWidth);
            const fh = Math.round((fw * video.videoHeight) / video.videoWidth);
            if (fc.width !== fw || fc.height !== fh) {
              fc.width = fw;
              fc.height = fh;
            }
            fc.getContext("2d")?.drawImage(video, 0, 0, fw, fh);
            if (
              simulateRef.current === "mediapipe-fails" ||
              (simulateRef.current === "video-fails" && modeRef.current === "VIDEO")
            ) {
              throw new Error("simulated MediaPipe failure");
            }
            // Whole, strictly increasing milliseconds: two frames can never
            // share a timestamp, whatever the clock or the frame pacing does.
            const ts = Math.max(Math.round(now), lastTsRef.current + 1);
            lastTsRef.current = ts;
            const t0 = performance.now();
            const result = modeRef.current === "IMAGE" ? landmarker.detect(fc) : landmarker.detectForVideo(fc, ts);
            landmarks = follow(result.landmarks);
            lastLandmarksRef.current = landmarks;
            errorRunRef.current = 0;
            if (delegateRef.current === "GPU" && framesRef.current > GPU_WARMUP_FRAMES) {
              const ms = detectMsRef.current;
              ms.push(performance.now() - t0);
              if (ms.length >= GPU_SLOW_SAMPLES) {
                const median = [...ms].sort((a, b) => a - b)[Math.floor(ms.length / 2)];
                detectMsRef.current = [];
                if (median > GPU_SLOW_MS) {
                  void rebuild(
                    { delegate: "CPU", mode: modeRef.current, wasm: wasmRef.current },
                    `GPU pose model is slow (${Math.round(median)} ms a frame)`,
                  );
                }
              }
            }
            if (result.landmarks.length > 0) {
              hitsRef.current += 1;
              lastSeenRef.current = now;
              if (telemetryRef.current.firstHitFrame < 0) telemetryRef.current.firstHitFrame = framesRef.current;
            }
          }
        } catch (err) {
          // One dropped frame is not worth tearing the loop down for, but a
          // run of them means this delegate does not work on this device.
          errorRunRef.current += 1;
          lastErrorRef.current = err instanceof Error ? err.message : String(err);
          if (errorRunRef.current === 1) console.warn("[coach] pose detection failed on a frame", err);
          if (errorRunRef.current >= GPU_ERROR_FRAMES) recover();
        }
        if (
          engineKindRef.current === "mediapipe" &&
          delegateRef.current === "GPU" &&
          hitsRef.current === 0 &&
          framesRef.current >= GPU_EMPTY_FRAMES &&
          framesRef.current % PROBE_EVERY === 0
        ) {
          void probeCpu();
        }
      } else {
        landmarks = lastLandmarksRef.current;
      }

      const aspect = video.videoWidth / video.videoHeight;

      // ---- line up ---------------------------------------------------------
      if (phase === "lineup") {
        const setupSpec = setupSpecNow();
        const guidePosture = posture === "lying" && framing !== "any" ? "lying" : "standing";
        sampleLuminance(video, now);
        // Ready → still for a moment → 3, 2, 1 → go. Any slip resets it.
        let assessment: ReturnType<typeof assessSetup>;
        let step: ReturnType<typeof stepGate>;
        const cached = lastGateRef.current;
        if (useMoveNet && cached && gateSeqRef.current === detectSeqRef.current) {
          // No new reading since the last step: do not judge stillness again.
          ({ assessment, step } = cached);
        } else {
          // Judged on what is on screen: a foot cut off by the full-screen crop is out of frame.
          const view = viewRef.current;
          assessment = assessSetup(toView(forSetup(landmarks), view), { luma: lumaRef.current.value }, viewAspect(aspect, view), setupSpec);
          step = stepGate(gateRef.current, assessment, now);
          gateRef.current = step.state;
          gateSeqRef.current = detectSeqRef.current;
          lastGateRef.current = { assessment, step };
        }
        if ((step.go || forceStartRef.current) && !readyGateRef.current) {
          if (voiceOnRef.current) VOICE.inPositionToStart();
          setStatus("calibrating");
        } else if (voiceOnRef.current && !readyGateRef.current && othersRef.current.length > 0 && !spokenPeopleRef.current) {
          spokenPeopleRef.current = true;
          spokenLineupRef.current = { text: "", at: now + 3500, count: null };
          VOICE.lineUp("I can see more than one person. I'm following the one in green. If that's wrong, tap the person exercising.");
        } else if (voiceOnRef.current && !readyGateRef.current) {
          const last = spokenLineupRef.current;
          if (step.count !== null) {
            if (step.count !== last.count) {
              spokenLineupRef.current = { text: "", at: now, count: step.count };
              VOICE.lineUp(String(step.count));
            }
          } else if (step.hint !== "ready") {
            // A new instruction at once (after 2.5s), the same one every 6s.
            const text = hintText(step.hint, legRef.current);
            if (last.text !== text ? now - last.at > 2500 : now - last.at > 6000) {
              spokenLineupRef.current = { text, at: now, count: null };
              VOICE.lineUp(text);
            }
          }
        }
        // The line-up guide (ticket 70): drawn from the numbers the checks use.
        const raw = framingGuide(assessment, setupSpec, guidePosture, undefined, guideAxisRef.current);
        const target = raw.body ? (raw.body[0] + raw.body[1]) / 2 : 0.5;
        const prevAlong = raw.axis === guideAxisRef.current ? guideAlongRef.current : null;
        guideAxisRef.current = raw.axis;
        guideAlongRef.current = prevAlong === null ? target : prevAlong + (target - prevAlong) * 0.25;
        const guide = framingGuide(assessment, setupSpec, guidePosture, guideAlongRef.current, raw.axis);
        drawFrame(canvas, video, landmarks, null, assessment.ready, guide);
        if (now - lastUiRef.current > UI_INTERVAL_MS) {
          lastUiRef.current = now;
          const since = Math.max(lastSeenRef.current, lineupStartRef.current);
          setNoBodyHelp(!landmarks && now - since > NO_BODY_HELP_MS);
          setDiag(
            (engineKindRef.current === "movenet"
              ? `movenet/${moveNetRef.current?.backend ?? "?"}`
              : `${delegateRef.current}/${modeRef.current}/${wasmRef.current}`) +
              ` · ${video.videoWidth}×${video.videoHeight} · frames ${framesRef.current} · found ${hitsRef.current} · errors ${errorRunRef.current}` +
              (errorRunRef.current > 0 ? ` · ${lastErrorRef.current.slice(0, 120)}` : ""),
          );
          if (landmarks) {
            setBodySeen(true);
            if (!announcedRef.current) {
              announcedRef.current = true;
              setGotYou(true);
              setTimeout(() => setGotYou(false), 2200);
              if (voiceOnRef.current) VOICE.lineUp("I can see you.");
            }
          }
          setTrackerError(errorRunRef.current >= 30 ? lastErrorRef.current || "unknown error" : "");
          setUi((u) => ({
            ...u,
            hint: step.hint,
            count: step.count,
            checks: assessment.checks,
            people: landmarks ? 1 + othersRef.current.length : othersRef.current.length,
            lineupMs: now - lineupStartRef.current,
          }));
        }
        return;
      }

      // ---- calibrate resting position (only from lined-up frames) ----------
      const b = baselineRef.current;
      if (phase === "calibrating" && landmarks) {
        if (useMoveNet && gateSeqRef.current === detectSeqRef.current) {
          drawFrame(canvas, video, landmarks, null, true);
          return;
        }
        gateSeqRef.current = detectSeqRef.current;
        const torso = assisted ? (torsoOf(landmarks, aspect)?.length ?? null) : torsoLengthOf(landmarks, aspect);
        const leftHip = landmarks[LANDMARK.leftHip];
        const rightHip = landmarks[LANDMARK.rightHip];
        const leftAnkle = landmarks[LANDMARK.leftAnkle];
        const rightAnkle = landmarks[LANDMARK.rightAnkle];
        if (torso) {
          const sums = calibSumsRef.current;
          sums.torso += torso;
          if (movement) {
            // Where the weak limb rests: every rep is judged against this.
            const r = restSumsRef.current;
            const value = measure(landmarks, movement, legRef.current, aspect, torso);
            const lean = trunkLean(landmarks, legRef.current, aspect);
            if (value !== null) {
              r.value += value;
              r.valueN += 1;
            }
            if (lean !== null) {
              r.lean += lean;
              r.leanN += 1;
            }
          }
          if (leftHip && visibilityOf(leftHip) >= 0.5) sums.hipY.left += leftHip.y;
          if (rightHip && visibilityOf(rightHip) >= 0.5) sums.hipY.right += rightHip.y;
          if (leftAnkle && visibilityOf(leftAnkle) >= 0.5) sums.ankleY.left += leftAnkle.y;
          if (rightAnkle && visibilityOf(rightAnkle) >= 0.5) sums.ankleY.right += rightAnkle.y;
          calibFramesRef.current += 1;
          if (calibFramesRef.current >= (useMoveNet ? MOVENET_CALIBRATION_FRAMES : CALIBRATION_FRAMES)) {
            const n = calibFramesRef.current;
            baselineRef.current = {
              hipY: { left: sums.hipY.left / n || null, right: sums.hipY.right / n || null },
              ankleY: { left: sums.ankleY.left / n || null, right: sums.ankleY.right / n || null },
              torsoLength: sums.torso / n,
            };
            const r = restSumsRef.current;
            restingPlaceRef.current.set(r.valueN ? r.value / r.valueN : null, now);
            restingLeanRef.current = r.leanN ? r.lean / r.leanN : null;
            startedAtRef.current = Date.now();
            // Start from how this exercise has gone before for them.
            const past = allRecords().filter((r) => r.exerciseSlug === config.slug && !r.demo && !r.selfReported);
            formVoiceRef.current = initialVoice(initialSupport(past), now);
            telemetryRef.current.support = formVoiceRef.current.support;
            setStatus("tracking");
          }
        }
        drawFrame(canvas, video, landmarks, null, true);
        return;
      }
      if (phase !== "tracking") return;
      // Between legs the card is up: draw, but count nothing until they are ready.
      if (readyGateRef.current) {
        drawFrame(canvas, video, landmarks, null, false);
        return;
      }

      // A frame the model cannot read is not the same as a frame where the
      // user has let go; resolveInPosition carries the last state briefly.
      if (movement) {
        const v = landmarks && b.torsoLength ? measure(landmarks, movement, legRef.current, aspect, b.torsoLength) : null;
        if (v === null || now < restUntilRef.current) restingPlaceRef.current.hold(now);
        else restingPlaceRef.current.update(v, now);
      }
      const rawReading = landmarks && movement
        ? evaluateAssisted(
            landmarks,
            aspect,
            movement,
            legRef.current,
            { value: restingPlaceRef.current.current, lean: restingLeanRef.current },
            b.torsoLength,
            repTrackerRef.current.phase !== "ready",
          )
        : landmarks
        ? evaluateSignal(landmarks, aspect, config.signal, b.ankleY, b.torsoLength, b.hipY)
        : null;
      // For holds, being just outside the target mid-hold is not letting go.
      const held = isReps ? rawReading : holdWithMargin(rawReading, holdTrackerRef.current.phase !== "seeking");
      // Someone who finds this hard gets a few degrees' leeway to count (form score unchanged).
      const voiceMem = formVoiceRef.current;
      const eased = easeReading(held, config.signal.kind, voiceMem?.support ?? 0);
      const reading = eased.reading;
      const resolved = resolveInPosition(readabilityRef.current, reading, now);
      readabilityRef.current = resolved.tracker;
      // During the rest between sets nothing starts counting, whatever the body is doing.
      const resting = now < restUntilRef.current;
      if (restOnRef.current && !resting) {
        restOnRef.current = false;
        restUntilRef.current = 0;
        if (voiceOnRef.current) {
          if (isReps) VOICE.carryOn(repsRef.current - legBaseRef.current + 1);
          else VOICE.restOver(repsRef.current - legBaseRef.current + 1);
        }
      }
      const inPosition = resting ? false : resolved.inPosition;
      if (reading && inPosition) {
        if (assisted) {
          // Scored on how far the limb got, not averaged with the way there and back.
          attemptRef.current = { sum: Math.max(attemptRef.current.sum, reading.quality), n: 1 };
        } else {
          attemptRef.current.sum += reading.quality;
          attemptRef.current.n += 1;
        }
      }
      if (reading) lastSideRef.current = reading.side;
      else if (!inPosition) lastSideRef.current = null;

      let result: { cue: HoldCue | RepCue; repBanked: boolean; elapsedMs: number; partial: boolean; bankedMs: number };
      if (isReps) {
        // Losing sight of an assisted limb part-way must not finish the rep for it.
        if (assisted && resolved.unreadable && !resolved.inPosition) repTrackerRef.current = initialRepTrackerState;
        const r = trackReps(repTrackerRef.current, inPosition, now, repConfig);
        repTrackerRef.current = r.tracker;
        result = { cue: r.cue, repBanked: r.repBanked && !allDoneRef.current, elapsedMs: r.inZoneMs, partial: false, bankedMs: 0 };
      } else {
        const h = trackHold(holdTrackerRef.current, inPosition, now, holdConfig);
        holdTrackerRef.current = h.tracker;
        result = { cue: h.cue, repBanked: h.repBanked, elapsedMs: h.elapsedMs, partial: h.partial, bankedMs: h.bankedMs };
      }

      // ---- spoken feedback -------------------------------------------------
      if (voiceOnRef.current) {
        const previousCue = spokenCueRef.current;
        if (result.cue !== previousCue) {
          if (isReps) {
            if (result.cue === "holding") tone(660, 110);
            else if (result.cue === "tooFast" && !assisted) VOICE.notDeepEnough();
          } else if (result.cue === "holding" && previousCue !== "nearly") {
            if (holdSpokenRef.current) tone(660, 110);
            else VOICE.enteredPosition();
            holdSpokenRef.current = true;
            spokenCountRef.current = null;
          } else if (result.cue === "released-early") {
            VOICE.releasedEarly();
            holdSpokenRef.current = false;
            spokenCountRef.current = null;
          }
          spokenCueRef.current = result.cue;
        }
        if (!isReps && (result.cue === "holding" || result.cue === "nearly")) {
          const left = Math.ceil((holdConfig.minHoldMs - result.elapsedMs) / 1000);
          if (left > 0 && left <= 3 && spokenCountRef.current !== left) {
            spokenCountRef.current = left;
            VOICE.countdown(left);
          }
        }
        if (resolved.unreadable && !resolved.inPosition) {
          if (!spokenUnreadableRef.current) {
            spokenUnreadableRef.current = true;
            if (assisted) {
              // A helper leans across often. Say it now and then, and never during a rest.
              if (resting || now - lostSaidAtRef.current < 12_000) spokenUnreadableRef.current = false;
              else {
                lostSaidAtRef.current = now;
                VOICE.lineUp(`I've lost sight of the ${legRef.current} ${limbName}. Check it's in view${helped ? ", or tap the person exercising" : ""}.`);
              }
            } else VOICE.unreadable();
          }
        } else {
          spokenUnreadableRef.current = false;
        }
      }

      const warn = resting ? undefined : reading?.warn;
      if (warn && now - warnedAtRef.current > 8_000) {
        warnedAtRef.current = now;
        if (voiceOnRef.current) sayCorrection(warn);
      }

      // ---- form corrections, and how much support this person needs ---------
      if (formVoiceRef.current) {
        const before = formVoiceRef.current;
        const countingDown =
          !isReps &&
          (result.cue === "holding" || result.cue === "nearly") &&
          holdConfig.minHoldMs - result.elapsedMs <= 3500;
        const step = stepVoice(before, {
          now,
          inPosition,
          hint: reading?.hint,
          quality: reading?.quality ?? 0,
          busy: countingDown || result.repBanked || resolved.unreadable,
          idle: resting || result.cue === "paused",
          mode: isReps ? "reps" : "hold",
          eased: eased.eased,
        });
        formVoiceRef.current = step.memory;
        telemetryRef.current.support = step.memory.support;
        if (eased.eased && before.attemptSince !== null && step.memory.attemptSince === null) telemetryRef.current.eased += 1;
        if (step.say && voiceOnRef.current) sayCorrection(step.say);
      }

      if (result.repBanked) {
        holdSpokenRef.current = false;
        repsRef.current += 1;
        if (result.partial) partialsRef.current += 1;
        lastSetMsRef.current = result.bankedMs;
        const a = attemptRef.current;
        const detail: SetDetail = {
          heldMs: isReps ? 0 : result.bankedMs,
          form: a.n ? Math.round(a.sum / a.n) : null,
          partial: result.partial || undefined,
        };
        setsRef.current = [...setsRef.current, detail];
        setSets(setsRef.current);
        attemptRef.current = { sum: 0, n: 0 };
        const inSet = repsRef.current - legBaseRef.current;
        const remaining = Math.max(0, config.targetReps - inSet);
        const then = isReps
          ? afterRep(inSet, setIdxRef.current, { reps: config.targetReps, sets: totalSets, restEvery: config.restEvery })
          : null;
        const nextSet = then === "nextSet";
        const breather = then === "rest";
        if (then === "done") allDoneRef.current = true;
        if (nextSet || breather) {
          const sec = nextSet ? SET_REST_SEC : SHORT_REST_SEC;
          restOfRef.current = sec;
          restUntilRef.current = performance.now() + sec * 1000;
          restOnRef.current = true;
          repTrackerRef.current = initialRepTrackerState;
          if (voiceOnRef.current) VOICE.restNow(nextSet ? `That's set ${setIdxRef.current + 1} done.` : `${inSet}.`, sec);
        } else if (voiceOnRef.current) {
          if (isReps) VOICE.repCounted(repsRef.current - legBaseRef.current, remaining);
          else if (result.partial)
            VOICE.partialSet(Math.round(result.bankedMs / 1000), targetSec, remaining);
          else VOICE.repBanked(repsRef.current - legBaseRef.current, remaining);
        }
        spokenCountRef.current = null;
        if (nextSet) {
          // Straight on to the next set: same side, same resting position, after a longer rest.
          setIdxRef.current += 1;
          setSetIdx(setIdxRef.current);
          legBaseRef.current = repsRef.current;
          setLegBase(repsRef.current);
          setBanner({
            partial: false,
            title: `Set ${setIdxRef.current} complete`,
            detail: `${config.targetReps} reps. Rest for ${SET_REST_SEC} seconds before set ${setIdxRef.current + 1} of ${totalSets}.`,
          });
          window.setTimeout(() => setBanner(null), 3400);
        }
        if (!isReps) {
          const n = setsRef.current.length;
          const heldSec = Math.round(result.bankedMs / 1000);
          setBanner({
            partial: result.partial,
            title: result.partial ? `Set ${n} counted` : `Set ${n} complete`,
            detail: result.partial
              ? `Held ${heldSec} of ${targetSec}s, a short set. ${remaining > 0 ? `${remaining} to go.` : "That's the last one."}`
              : remaining > 0
                ? `Held ${heldSec}s. ${remaining} ${remaining === 1 ? "set" : "sets"} to go. Rest for ${REST_SEC} seconds.`
                : `Held ${heldSec}s. All ${config.targetReps} sets done.`,
          });
          if (remaining > 0) {
            restUntilRef.current = performance.now() + REST_SEC * 1000;
            restOnRef.current = true;
          }
          window.setTimeout(() => setBanner(null), remaining === 0 ? 2600 : 3400);
        }
        if (remaining === 0 && !nextSet) {
          // Give the final cue a moment on screen before the summary, or before the other leg.
          window.setTimeout(() => {
            if (cancelled || statusRef.current !== "tracking") return;
            if (ready.sides && legIdxRef.current === 0) {
              const next = legRef.current === "left" ? "right" : "left";
              legRef.current = next;
              setLeg(next);
              legIdxRef.current = 1;
              setLegIdx(1);
              legBaseRef.current = repsRef.current;
              setLegBase(repsRef.current);
              holdTrackerRef.current = initialHoldTracker;
              repTrackerRef.current = initialRepTrackerState;
              readabilityRef.current = initialReadability;
              attemptRef.current = { sum: 0, n: 0 };
              restUntilRef.current = 0;
              restOnRef.current = false;
              spokenCueRef.current = null;
              setBanner(null);
              readyGateRef.current = true;
              setCardOpen(true);
              if (voiceOnRef.current) VOICE.lineUp(`That's one leg done. Now your ${next} leg. Swap over, then tap I'm ready.`);
            } else {
              setStatus("done");
            }
          }, isReps ? 1800 : 2800);
        }
      } else if (result.elapsedMs === 0 && !inPosition) {
        attemptRef.current = { sum: 0, n: 0 };
      }

      drawFrame(canvas, video, landmarks, lastSideRef.current, inPosition || resting);

      if (now - lastUiRef.current > UI_INTERVAL_MS) {
        lastUiRef.current = now;
        const remaining = Math.max(0, config.targetReps - (repsRef.current - legBaseRef.current));
        const scripted = isReps
          ? REP_CUE_COPY[result.cue as RepCue](remaining)
          : CUE_COPY[result.cue as HoldCue]({
              targetSec,
              remaining,
              lastSetSec: Math.round(lastSetMsRef.current / 1000),
            });
        const unreadable = resolved.unreadable && !inPosition && !resting;
        const message = resting
          ? assisted
            ? `Rest. ${helped ? `Let the ${limbName} settle, well supported.` : "Shake your arms out."} Next is rep ${repsRef.current - legBaseRef.current + 1}.`
            : `Rest. Shake it out. Set ${repsRef.current - legBaseRef.current + 1} starts when you're ready.`
          : unreadable
            ? assisted
              ? lostRef.current
                ? "I've lost you. Tap the person exercising."
                : `Can't see the ${legRef.current} ${limbName}. ${helped ? "Is the helper in the way?" : "Turn so it faces the camera."}`
              : "Looking for you. Make sure your whole body is in frame."
            : warn
              ? warn
            : assisted && !inPosition && result.cue === "ready"
              ? (reading?.hint ?? "Ready when you are. Slow and gentle.")
            : assisted && result.cue === "holding"
              ? "That counts. Now slowly back."
            : assisted && result.cue === "tooFast"
              ? "Slowly does it."
            : (scripted ?? (inPosition ? holdCue : (reading?.hint ?? "Get into position to begin.")));
        const paused = result.cue === "paused";
        const good = !resting && !paused && (result.cue === "banked" || result.cue === "counted" || (inPosition && !scripted));
        const bad = result.cue === "released-early" || (result.cue === "tooFast" && !assisted) || unreadable || !!warn;
        setUi((u) => ({
          ...u,
          cue: result.cue,
          inPosition,
          paused,
          restOf: restOfRef.current,
          people: landmarks ? 1 + othersRef.current.length : othersRef.current.length,
          lost: lostRef.current,
          restSec: resting ? Math.max(1, Math.ceil((restUntilRef.current - now) / 1000)) : null,
          elapsedSec: Math.floor(result.elapsedMs / 1000),
          reps: repsRef.current - legBaseRef.current,
          partials: partialsRef.current,
          message,
          tone: bad ? "bad" : good ? "good" : paused ? "warn" : inPosition ? "good" : "warn",
        }));
      }
    }

    /** The guide is laid out in on-screen coordinates, so draw it inside the visible crop. */
    function drawGuide(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, guide: FramingGuide) {
      const v = viewRef.current;
      if (isFull(v)) {
        drawFramingGuide(ctx, canvas.width, canvas.height, guide);
        return;
      }
      ctx.save();
      ctx.translate(v.x0 * canvas.width, v.y0 * canvas.height);
      drawFramingGuide(ctx, (v.x1 - v.x0) * canvas.width, (v.y1 - v.y0) * canvas.height, guide);
      ctx.restore();
    }

    function drawFrame(
      canvas: HTMLCanvasElement,
      video: HTMLVideoElement,
      landmarks: NormalizedLandmark[] | null,
      side: "left" | "right" | null,
      good: boolean,
      guide?: FramingGuide,
    ) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (avatarRef.current) {
        // Avatar view: the camera picture stays as the background, the person is covered with a
        // soft patch, and the figure glides after them, like an avatar on a video call.
        const animator = (animatorRef.current ??= new AvatarAnimator());
        const t = performance.now();
        animator.update(landmarks, canvas.width, canvas.height, t);
        if (animator.current) coverRef.current.paint(ctx, video, animator.current, canvas.width, canvas.height, animator.visible);
        animator.draw(ctx, canvas.width, canvas.height, lookRef.current, good, false);
        if (guide) drawGuide(ctx, canvas, guide);
        return;
      }
      if (guide) drawGuide(ctx, canvas, guide);
      // Anyone else is drawn faintly, so it is plain who is being followed.
      for (const other of othersRef.current) renderBystander(ctx, canvas, other);
      if (!landmarks || landmarks.length === 0) {
        smootherRef.current.reset();
        return;
      }
      // Smooth what we draw only; scoring above still used the raw landmarks.
      const drawn = smootherRef.current.smooth(landmarks, performance.now());
      renderSkeleton(ctx, canvas, drawn, side, good, movement ? limbIndices(movement, legRef.current) : undefined);
    }

    // The same object for the whole run; the cleanup reports what it holds by then.
    const telemetry = telemetryRef.current;
    start();

    return () => {
      cancelled = true;
      const t = telemetry;
      if (t.t0 > 0) {
        track("coach_run", {
          ...deviceProps(),
          engine: engineKindRef.current,
          delegate: engineKindRef.current === "mediapipe" ? delegateRef.current : null,
          modelMs: t.modelMs >= 0 ? t.modelMs : null,
          readyMs: t.readyMs >= 0 ? t.readyMs : null,
          firstDetectionFrame: t.firstHitFrame >= 0 ? t.firstHitFrame : null,
          lineupPassed: t.readyMs >= 0,
          support: t.support >= 0 ? t.support : null,
          easedEntries: t.eased,
          outcome: t.outcome,
          error: t.error || null,
          portrait: window.innerHeight > window.innerWidth,
        });
        t.t0 = 0;
      }
      stopSpeaking();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
      probeRef.current?.close();
      probeRef.current = null;
      moveNetRef.current?.close();
      moveNetRef.current = null;
      portraitQuery?.removeEventListener?.("change", onRotate);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // config is provided by the parent and not expected to change identity
    // mid-session; re-running this effect would tear down an active camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(() => {
    stopSpeaking();
    const details = setsRef.current;
    const scored = details.filter((d) => d.form !== null);
    const durationMs = startedAtRef.current ? Date.now() - startedAtRef.current : 0;
    const bestHoldMs = Math.max(0, ...details.map((d) => d.heldMs));
    logExercise({
      conditionSlug: readActiveConditionSlug(),
      exerciseSlug: config.slug,
      exerciseName: config.name,
      reps: repsRef.current,
      sets: isReps ? (assisted ? Math.max(1, Math.ceil(repsRef.current / config.targetReps)) : 1) : repsRef.current,
      durationMs,
      avgScore: scored.length
        ? Math.round(scored.reduce((s, d) => s + (d.form ?? 0), 0) / scored.length)
        : null,
      partialReps: partialsRef.current || undefined,
      target: config.targetReps * totalSets,
      // A hundred separate reps is not a useful record, so keep one line per set.
      setDetails: assisted ? bySet(details, config.targetReps) : details,
      bestHoldMs: bestHoldMs || undefined,
    });
    if (repsRef.current > 0) markCompletedToday();
    const result: CoachResult = { reps: repsRef.current, partials: partialsRef.current, sets: details, durationMs };
    if (onFinish) onFinish(result);
    else router.push(exitHref);
  }, [config.slug, config.name, config.targetReps, isReps, assisted, totalSets, onFinish, router, exitHref]);

  const exit = () => {
    stopSpeaking();
    if (onExit) onExit();
    else router.push(exitHref);
  };

  /** Tap a person to follow them instead. Taps on buttons and cards are left alone. */
  const tapPerson = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!assisted || (statusRef.current !== "lineup" && statusRef.current !== "tracking")) return;
    if ((e.target as HTMLElement).closest("button, a, [data-panel]")) return;
    const video = videoRef.current;
    const box = canvasRef.current?.getBoundingClientRect();
    if (!video || !box) return;
    const size = { width: video.videoWidth, height: video.videoHeight };
    const at = tapToFrame({ x: e.clientX - box.left, y: e.clientY - box.top }, box, size, fitRef.current);
    if (!at) return;
    if (lockRef.current.choose(peopleRef.current, at.x, at.y, size.width / size.height, performance.now())) {
      ownArmRef.current.reset();
      smootherRef.current.reset();
      repTrackerRef.current = initialRepTrackerState;
      readabilityRef.current = initialReadability;
      lostRef.current = false;
      if (voiceOnRef.current) VOICE.lineUp("Got it. Following you.");
    }
  };

  const unit = isReps ? "Rep" : "Set";
  const formWord = assisted ? "range" : "form";
  const totalTarget = config.targetReps * totalSets;
  const totalDone = assisted ? sets.length : ui.reps;
  const summary = assisted ? bySet(sets, config.targetReps) : sets;
  const current = Math.min(ui.reps + 1, config.targetReps);
  const lastSet = sets[sets.length - 1];
  const lastSetLine = lastSet
    ? isReps
      ? `Rep ${sets.length - legBase || sets.length}: ${formWord} ${lastSet.form ?? "–"}`
      : `Set ${sets.length}: held ${Math.round(lastSet.heldMs / 1000)}s, form ${lastSet.form ?? "–"}`
    : isReps
      ? `${config.targetReps} reps`
      : `${config.targetReps} sets of ${targetSec}s`;
  const ringPct = isReps
    ? (ui.reps / Math.max(1, config.targetReps)) * 100
    : ui.cue === "banked"
      ? 100
      : (ui.elapsedSec / Math.max(1, targetSec)) * 100;
  const messageColor =
    ui.tone === "good" ? "text-success" : ui.tone === "bad" ? "text-coral" : ui.tone === "warn" ? "text-amber" : "text-ink";

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-night text-white" onClick={tapPerson}>
      <video
        ref={videoRef}
        muted
        playsInline
        className={`absolute inset-0 h-full w-full -scale-x-100 ${fit === "cover" ? "object-cover" : "object-contain"}`}
      />
      {showGuide && <SetupGuide posture={posture} captions={config.guide?.map((c) => fillSide(c, sideKnown ? leg : null, helped ? "weaker" : "affected"))} onDone={finishGuide} />}
      {cardOpen && !showGuide && (status === "lineup" || status === "tracking") && (
        <GetReadyCard
          title={legIdx === 1 ? "Switch legs" : "Get ready"}
          steps={ready.steps}
          leg={leg}
          chooseLeg={ready.sides && legIdx === 0}
          sided={ready.sides}
          assisted={assisted}
          sideKnown={sideKnown}
          unknownSide={helped ? "weaker" : "affected"}
          sideTitle={helped ? undefined : "Which shoulder blade is winging? The camera watches that arm."}
          onLeg={chooseLeg}
          cta={legIdx === 1 ? "I'm ready, start" : "I'm ready"}
          onReady={imReady}
        />
      )}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full -scale-x-100 ${fit === "cover" ? "object-cover" : "object-contain"}`}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "linear-gradient(180deg,rgba(10,25,30,.6),rgba(10,25,30,0) 24%,rgba(10,25,30,0) 56%,rgba(10,25,30,.85))" }}
      />


      <div className="relative mx-auto flex h-full max-w-md flex-col px-4 short:max-w-none short:px-[max(1rem,env(safe-area-inset-left))] pt-[calc(0.9rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={exit} aria-label="Close the coach" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-lg backdrop-blur">
            ×
          </button>
          <span className="min-w-0 flex-1 truncate font-sans text-sm font-extrabold">{config.name}</span>
          <Pill tone="glass">
            {status === "lineup" || status === "calibrating"
              ? "Line up"
              : status === "tracking"
                ? `${assisted && totalSets > 1 ? `Set ${setIdx + 1}/${totalSets} · ` : ""}${ready.sides ? `${leg === "left" ? "Left" : "Right"} leg · ` : ""}${unit} ${current} of ${config.targetReps}`
                : sessionLabel ?? "Coach"}
          </Pill>
          <button
            type="button"
            onClick={() => {
              setPrefs({ avatar: !avatarOn });
            }}
            aria-pressed={avatarOn}
            aria-label={avatarOn ? "Show the camera view" : "Show my avatar"}
            className={`flex h-9 w-9 items-center justify-center rounded-full backdrop-blur ${avatarOn ? "bg-mint text-night" : "bg-white/20"}`}
          >
            <AvatarIcon className="h-5 w-5" on={avatarOn} />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !voiceOn;
              setPrefs({ voice: next });
              if (!next) stopSpeaking();
            }}
            aria-pressed={voiceOn}
            aria-label={voiceOn ? "Mute voice" : "Turn voice on"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-sm backdrop-blur"
          >
            <SpeakerIcon className="h-5 w-5" muted={!voiceOn} />
          </button>
        </div>

        {(status === "idle" || status === "requesting" || status === "loading-model") && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-mint" />
            <p className="mt-4 font-sans text-sm text-white/85">
              {status === "loading-model" ? "Loading the coach…" : "Asking for the camera…"}
            </p>
            <p className="mt-1 font-sans text-xs text-white/55">Everything runs on this phone. Nothing is uploaded.</p>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
            <p className="font-sans text-base font-bold">{error}</p>
            {onUseTimer && (
              <button type="button" onClick={useTimerInstead} className={`${btnPrimary} mt-6`}>
                Use the timer instead
              </button>
            )}
            <button type="button" onClick={exit} className="mt-4 font-sans text-sm font-bold text-white/80 underline underline-offset-4">
              Go back
            </button>
          </div>
        )}

        {(status === "lineup" || status === "calibrating") && (
          <>
            <div className="mx-auto mt-4 rounded-full bg-white px-4 py-2.5 font-sans text-sm font-extrabold text-ink shadow-[0_8px_24px_rgba(0,0,0,.25)]">
              {status === "calibrating"
                ? "✓ Awesome, you're in position"
                : ui.count !== null
                  ? "Perfect, starting in…"
                  : gotYou
                    ? "✓ I can see you"
                    : hintText(ui.hint, leg)}
            </div>
            {assisted && ui.people > 1 && !cardOpen && (
              <p className="mx-auto mt-2 max-w-xs rounded-2xl bg-night/70 px-3 py-2 text-center font-sans text-xs font-bold text-white backdrop-blur">
                Following the person in green. Wrong one? Tap the person exercising.
              </p>
            )}
            {status === "lineup" && ui.count === null && (
              <button
                type="button"
                onClick={() => {
                  guideActiveRef.current = true;
                  setGuideReplay(true);
                }}
                className="mx-auto mt-2 font-sans text-xs font-bold text-white/80 underline underline-offset-4"
              >
                How to set up
              </button>
            )}
            <div className="flex flex-1 items-center justify-center">
              {status === "lineup" && ui.count !== null && (
                <span className="font-display text-8xl font-extrabold text-white drop-shadow-[0_4px_20px_rgba(0,0,0,.45)]" aria-live="assertive">
                  {ui.count}
                </span>
              )}
            </div>
            {/* Sits at the bottom, above the checks, so it never covers the
                person it is trying to find. */}
            {status === "lineup" && noBodyHelp && !helpDismissed && ui.count === null && (
              <div className="relative mb-2 rounded-2xl bg-night/80 p-3 pr-8 font-sans text-[11px] leading-relaxed text-white/90 backdrop-blur">
                <button
                  type="button"
                  onClick={() => setHelpDismissed(true)}
                  aria-label="Hide these tips"
                  className="absolute top-1.5 right-2 h-6 w-6 rounded-full text-sm text-white/70"
                >
                  ×
                </button>
                <p className="font-bold text-white">
                  {trackerError ? "The body tracker isn't responding on this device" : "We can't see you yet"}
                </p>
                {trackerError && <p className="mt-0.5">Reload the page to try again, or use the timer for this exercise.</p>}
                <p className="mt-0.5">
                  Set the camera at about hip height and step back until your whole body is on screen, in good light.
                </p>
                {debug && <p className="mt-1.5 font-mono text-[10px] text-white/55">{diag}</p>}
                <a href="/camera-check" className="mt-1.5 inline-block font-bold text-mint underline underline-offset-2">
                  Still nothing? Run a camera check
                </a>
              </div>
            )}
            {ui.checks.length > 0 && (
              <div className="mx-auto grid max-w-2xl grid-cols-2 gap-1.5 short:grid-cols-4">
                {ui.checks.map((c) => (
                  <Pill key={c.id} tone={c.ok ? "ok" : "warn"} className="justify-center py-1.5">
                    {c.ok ? "✓ " : ""}
                    {c.label}
                  </Pill>
                ))}
              </div>
            )}
            <p className="mt-2.5 text-center font-sans text-xs text-white/85">
              {status === "calibrating" ? (isReps ? "Finding your resting position…" : "Starting your first hold…") : config.setupHint}
            </p>
            {status === "lineup" && ui.lineupMs > LINEUP_ESCAPE_MS && (
              <div className="mt-2 flex justify-center gap-5">
                {/* Calibration needs a body to measure, so starting without
                    one would hang on "Hold still". */}
                {bodySeen && !noBodyHelp && (
                  <button
                    type="button"
                    onClick={() => {
                      forceStartRef.current = true;
                    }}
                    className="font-sans text-xs font-bold text-white underline underline-offset-4"
                  >
                    Start anyway
                  </button>
                )}
                {onUseTimer && (
                  <button
                    type="button"
                    onClick={useTimerInstead}
                    className="font-sans text-xs font-bold text-white underline underline-offset-4"
                  >
                    Use the timer instead
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {status === "tracking" && (
          <>
            {/* Sideways there is no room for the strip; the header pill and ring carry the same. */}
            <div className="mt-3 short:hidden">
              <SetStrip
                total={config.targetReps}
                done={sets.slice(legBase)}
                unit={unit}
                noun={assisted && totalSets > 1 ? `set ${setIdx + 1}` : undefined}
                liveSec={isReps ? null : ui.elapsedSec}
                targetSec={isReps ? null : targetSec}
                paused={ui.paused}
                releasing={!isReps && ui.cue === "banked" && sets.length < config.targetReps}
                restSec={ui.restSec}
              />
            </div>
            {banner && (
              <div
                className="pointer-events-none absolute inset-x-6 top-[30%] z-30 rounded-3xl bg-white p-5 text-center text-ink shadow-[0_16px_40px_rgba(0,0,0,.35)]"
                role="status"
                aria-live="assertive"
              >
                <span
                  className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full text-3xl font-extrabold text-white ${
                    banner.partial ? "bg-[#E0905A]" : "bg-mint-deep"
                  }`}
                >
                  {banner.partial ? "~" : "✓"}
                </span>
                <p className="mt-2 font-display text-2xl font-extrabold">{banner.title}</p>
                <p className="mt-1 font-sans text-sm text-ink/65">{banner.detail}</p>
              </div>
            )}
            <div className="mt-3 flex items-start justify-between">
              <div className="flex flex-col gap-2">
                <Pill tone={ui.restSec !== null || (ui.inPosition && !ui.paused) ? "ok" : "warn"} className="self-start">
                  {ui.restSec !== null ? "Resting" : ui.paused ? "Paused" : ui.inPosition ? "✓ In position" : "Get into position"}
                </Pill>
                {reference && showRef && (
                  // The clip has its own play/pause button, so hiding it is a separate corner button.
                  <div className="relative w-24">
                    <ReferenceLoop clip={reference} compact className="aspect-[3/4] w-24 rounded-xl" />
                    <button
                      type="button"
                      onClick={() => setShowRef(false)}
                      aria-label="Hide the reference clip"
                      className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink/75 text-xs text-white"
                    >
                      ×
                    </button>
                  </div>
                )}
                {reference && !showRef && (
                  <button type="button" onClick={() => setShowRef(true)} className="self-start">
                    <Pill tone="glass">▶ Watch how</Pill>
                  </button>
                )}
                {/* No filmed clip: show the animated demo in the same slot. */}
                {!reference && hasDemo(config.slug) && showRef && (
                  <button type="button" onClick={() => setShowRef(false)} aria-label="Hide the demonstration" className="w-28 text-left">
                    <ExerciseDemo slug={config.slug} compact mirror={assisted && leg === "left"} />
                  </button>
                )}
                {!reference && hasDemo(config.slug) && !showRef && (
                  <button type="button" onClick={() => setShowRef(true)} className="self-start">
                    <Pill tone="glass">▶ Watch how</Pill>
                  </button>
                )}
              </div>
              <div className="rounded-full bg-white/92 p-0.5">
                <Ring pct={ringPct} size={78} color={ui.inPosition && !ui.paused ? "#2FA67F" : "#D98A3A"}>
                  {isReps ? (
                    ui.reps
                  ) : ui.cue === "banked" ? (
                    "✓"
                  ) : (
                    <span className="flex flex-col items-center leading-none">
                      <span>{ui.elapsedSec}s</span>
                      <span className="mt-0.5 text-[9px] font-bold opacity-60">{ui.paused ? "paused" : `of ${targetSec}s`}</span>
                    </span>
                  )}
                </Ring>
              </div>
            </div>
            <div className="flex-1" />
            <div data-panel className="rounded-[22px] bg-white/95 p-3.5 text-ink shadow-[0_8px_24px_rgba(0,0,0,.2)] short:ml-auto short:w-[22rem] short:p-3">
              <p className={`font-sans text-sm font-extrabold ${ui.restSec !== null ? "text-mint-deep" : messageColor}`} aria-live="polite">
                {ui.message}
              </p>
              {ui.restSec !== null && (
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-chip">
                    <div
                      className="h-full rounded-full bg-mint-deep transition-all duration-300"
                      style={{ width: `${((ui.restOf - ui.restSec) / ui.restOf) * 100}%` }}
                    />
                  </div>
                  <span className="font-display text-lg font-extrabold">{ui.restSec}s</span>
                  <button
                    type="button"
                    onClick={() => {
                      restUntilRef.current = 0;
                    }}
                    className="rounded-full bg-chip px-3 py-1.5 font-sans text-xs font-bold text-ink/70"
                  >
                    Skip rest
                  </button>
                </div>
              )}
              <div className="mt-2 flex justify-between font-sans text-[11px] text-ink/55">
                <span>{lastSetLine}</span>
                <span>
                  {isReps
                    ? `${ui.reps} / ${config.targetReps}`
                    : ui.cue === "banked"
                      ? "Release"
                      : `Hold ${Math.min(ui.elapsedSec, targetSec)} / ${targetSec}s`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStatus("done")}
                className="mt-3 w-full rounded-full bg-chip py-2.5 font-sans text-xs font-bold text-ink/70 short:mt-2 short:py-2"
              >
                {totalDone > 0 ? "Finish" : "Stop"}
              </button>
            </div>
          </>
        )}

        {needsTap && (status === "lineup" || status === "loading-model") && (
          <button
            type="button"
            onClick={() => {
              videoRef.current?.play().then(() => setNeedsTap(false)).catch(() => {});
            }}
            className={`${btnPrimary} absolute inset-x-6 top-1/2 -translate-y-1/2`}
          >
            Tap to start the camera
          </button>
        )}

        {status === "done" && (
          <div className="flex flex-1 flex-col justify-end">
            <div className="rounded-[26px] bg-white p-5 text-ink">
              <p className="font-display text-2xl font-extrabold">
                {totalDone >= totalTarget ? "Nice work." : totalDone > 0 ? "Here's what you did." : "Nothing counted yet."}
              </p>
              <p className="mt-1 font-sans text-sm text-ink/60">
                {totalDone} of {totalTarget} {isReps ? "reps" : "sets"}
                {ui.partials ? `, ${ui.partials} partial` : ""}.
              </p>
              {summary.length > 0 && (
                <ul className="mt-3 max-h-48 space-y-1.5 overflow-auto">
                  {summary.map((s, i) => (
                    <li key={i} className="flex items-center justify-between rounded-xl bg-chip px-3 py-2 font-sans text-xs">
                      <span className="font-bold">
                        {assisted ? "Set" : unit} {i + 1}
                        {s.partial ? " · partial" : ""}
                      </span>
                      <span className="text-ink/60">
                        {!isReps && `held ${Math.round(s.heldMs / 1000)}s · `}{formWord} {s.form ?? "–"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" onClick={save} className={`${btnPrimary} mt-4`}>
                {onFinish ? "Save and continue" : "Save"}
              </button>
              {totalDone < totalTarget && (
                <button
                  type="button"
                  onClick={() => setStatus("tracking")}
                  className="mt-3 w-full font-sans text-xs font-bold text-ink/55"
                >
                  Keep going
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** One line per set, from one entry per rep: the mean of its reps, partial if it was cut short. */
function bySet(reps: SetDetail[], perSet: number): SetDetail[] {
  const out: SetDetail[] = [];
  for (let i = 0; i < reps.length; i += perSet) {
    const part = reps.slice(i, i + perSet);
    const scored = part.filter((r) => r.form !== null);
    out.push({
      heldMs: 0,
      form: scored.length ? Math.round(scored.reduce((t, r) => t + (r.form ?? 0), 0) / scored.length) : null,
      partial: part.length < perSet || undefined,
    });
  }
  return out;
}

/** Someone in the picture who is not being coached: a faint outline, no joints. */
function renderBystander(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, lm: NormalizedLandmark[]) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2 * Math.max(1, canvas.width / 640);
  ctx.setLineDash([8, 8]);
  for (const [a, b] of [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16]]) {
    if (!lm[a] || !lm[b] || visibilityOf(lm[a]) < 0.5 || visibilityOf(lm[b]) < 0.5) continue;
    ctx.beginPath();
    ctx.moveTo(lm[a].x * canvas.width, lm[a].y * canvas.height);
    ctx.lineTo(lm[b].x * canvas.width, lm[b].y * canvas.height);
    ctx.stroke();
  }
  ctx.restore();
}

function renderSkeleton(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  landmarks: NormalizedLandmark[],
  side: "left" | "right" | null,
  good: boolean,
  /** The joints being coached, where they are not the working leg. */
  limb?: number[],
) {
  const w = canvas.width;
  const h = canvas.height;
  const toXY = (p: NormalizedLandmark) => ({ x: p.x * w, y: p.y * h });
  const line = "#34D3A0";
  const active = good ? "#34D3A0" : "#F2A93B";

  const indices: number[] = limb
    ? limb
    : side === "left"
      ? [LANDMARK.leftHip, LANDMARK.leftKnee, LANDMARK.leftAnkle]
      : side === "right"
        ? [LANDMARK.rightHip, LANDMARK.rightKnee, LANDMARK.rightAnkle]
        : [];

  const connections: [number, number][] = [
    [11, 12], [11, 23], [12, 24], [23, 24],
    [11, 13], [13, 15], [12, 14], [14, 16],
    [23, 25], [25, 27], [24, 26], [26, 28],
    [27, 29], [29, 31], [28, 30], [30, 32],
  ];

  const scale = Math.max(1, w / 640);
  ctx.lineCap = "round";
  for (const [a, b] of connections) {
    const p1 = landmarks[a];
    const p2 = landmarks[b];
    if (!p1 || !p2 || visibilityOf(p1) < 0.5 || visibilityOf(p2) < 0.5) continue;
    const isActive = indices.includes(a) && indices.includes(b);
    ctx.strokeStyle = isActive ? active : line;
    ctx.lineWidth = (isActive ? 5 : 3) * scale;
    const { x: x1, y: y1 } = toXY(p1);
    const { x: x2, y: y2 } = toXY(p2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  landmarks.forEach((lm, i) => {
    if (i < 11 || visibilityOf(lm) < 0.5) return;
    const { x, y } = toXY(lm);
    const isActive = indices.includes(i);
    ctx.beginPath();
    ctx.arc(x, y, (isActive ? 6 : 4) * scale, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.lineWidth = 2 * scale;
    ctx.strokeStyle = isActive ? active : line;
    ctx.stroke();
  });
}
