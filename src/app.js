import {createManagerShell} from "./manager-shell.js";
import {workspaceHome, readHomeCalendar} from "./workspace-home.js";
import {createBreakMusic} from './break-music.js';
import { registrationFields, readRegistrationFields, defaultRegistrationProfile, newRegistrationDivision } from './tournament-registration.js';
import {mountNdaGate} from "./nda-ui.js";
import {showAccessLoading} from "./access-loading.js";
import { installNativeVenue } from "./venue-native.js";
import { App } from "@capacitor/app";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { PBNControllerAudio, mountVenueAudio, venuePreferences } from "@pbnetwork/controller-audio";
import { staffInviteFromLink, staffInviteLink } from "./staff-invite.js";
import { SecureStorage } from "@aparajita/capacitor-secure-storage";
import { controllerDeckStyle,raceToComplete,applyMatchTerms,useTeamTimeout,parseMercyRuleLead,mercyRuleLead,mercyRuleReached } from "./controller-rules.js";
import { beginPointDraft, normalizePointDraft, selectPointType, adjustPointScore, previewPointScore, commitPointDraft, resolveSelectedPoint, startingEnd } from "./point-flow.js";
import {towelPoint, captainTimeout, fieldPointKey} from "./towel-flow.js";
import { renderControllerView, isFinalBreakCountdown } from "./controller-view.js";
import { createControllerAudio, isAudioCancellation } from "./controller-audio.js";

import { Geolocation } from "@capacitor/geolocation";
import { createPbnRequest } from "./companion-api.js";
import { controllerEventFromLink } from "./controller-handoff.js";
import { workTime, htmlText, staffJoinView, organizerStaffView } from "./companion-view.js";
import { createOfficialSetup } from "./official-setup.js";
import { companionHomeView, deskIcon, deskHeader, deskNavigation, deskEventRow, deskDate, deskTime, deskScheduleItems, deskItems } from "./companion-home.js";
import { calendarDate, calendarToday, calendarMonthDate, initialCalendarDate, shiftCalendarDay, shiftCalendarMonth } from "./desk-calendar.js";
import {createPermanentDeletion,deleteResourceButton} from "./permanent-deletion.js";
import { eventListingControls } from "./event-listing-controls.js";
import { createFieldManager, managerMatchesView } from "./field-manager.js";
import { createOrganizerManager } from "./organizer-manager.js";
import { createLearningCenter } from "./learning-center.js";
import { createControllerTraining } from "./controller-training.js";
import { tournamentPairings, scheduleTournament } from "./tournament-schedule.js";
import { playableRow, completedMatches, nextEventMatch, eventStandings } from "./event-progress.js";

import {fieldWelcomeView, bindFieldWelcome} from "./field-welcome.js";

(() => {
    "use strict";
    const playerController = Capacitor.getPlatform() !== "ios" && (location.pathname.startsWith("/game-time/player-controller-assets/") || new URLSearchParams(location.search).get("product") === "player");
    const embeddedController = playerController && window.parent !== window;
    window.pbnControllerProduct = playerController ? "GAMETIME" : "FIELD_MANAGER";
    document.body.classList.toggle("player-controller", playerController);
    let parentOrigin = location.origin, embeddedSession = null, connectSession;
    const sessionReady = embeddedController ? new Promise((resolve) => {
      connectSession = resolve;
    }) : Promise.resolve();
    if (embeddedController) {
      window.addEventListener("message", (event) => {
        const allowed = event.origin === location.origin || ["capacitor://localhost", "http://localhost", "https://localhost"].includes(event.origin);
        if (event.source !== window.parent || !allowed || event.data?.type !== "pbn:controller-session") return;
        const session = event.data.session;
        if (!session?.user?.id || typeof session.token !== "string") return;
        parentOrigin = event.origin;
        embeddedSession = { ...session, cookie: !session.token };
        connectSession();
      });
      const notifyParent = () => window.parent.postMessage({ type: "pbn:controller-ready" }, "*");
      notifyParent();
      window.addEventListener("pageshow", notifyParent);
    }
    function navigateToGameTime(path) {
      if (embeddedController) window.parent.postMessage({ type: "pbn:controller-navigate", path }, parentOrigin);
      else window.location.assign("https://www.pbnetwork.tv/game-time/app" + path);
    }
    function eventControllerProduct(event) {
      if (event?.controllerProduct) return event.controllerProduct;
      if (/scrimmage|challenge|practice/i.test(event?.eventType || "")) return "GAMETIME";
      const profile = event?.registrationProfile;
      return profile?.competitionType === "PRACTICE" && (!profile.organizerType || profile.organizerType === "PERSONAL") && !profile.leagueId && !profile.leagueName ? "GAMETIME" : "FIELD_MANAGER";
    }
    const controllerMatchesProduct = (event) => eventControllerProduct(event) === window.pbnControllerProduct;
    let managerLeagueFilter = "", managerMatchFilter = "all";
    let newEventRegistrationDraft = null;
    let newEventTournamentPlanDraft = null;
    const STORAGE_KEY = playerController ? "pbn_game_time_player_controller_v1" : "pbn_game_time_controller_v3";
    const EVENT_LOG_KEY = "pbn_game_time_action_log_v1";
    const VENUE_DIRECTORY_KEY = "pbn_controller_venue_directory_v1";
    const AUTH_SESSION_KEY = "pbn_member_session_v1";
    const DEFAULT_API_ORIGIN = "https://www.pbnetwork.tv";
    const OTHER_VENUE = "__other_venue__";
    const SCORING_PRESETS = [
      ["Race-to", "Race-to"],
      ["Uncapped", "Uncapped points"],
      ["Round robin", "Round robin"],
      ["ICPL", "ICPL"]
    ];
    const BREAK_OPTIONS = [["", "No required break"], ["Lunch", "Lunch break"], ["Field maintenance", "Field maintenance"], ["Scheduled break", "Scheduled break"]];
    const $ = (selector) => document.querySelector(selector);
    const app = $("#app");
    let startupLoading = true, restoringSession = null, startupProgress = 0.08, startupMessage = "Restoring your sign-in\u2026";
    let staffInviteOpening = null, launchLinkReady = Promise.resolve();
    function controllerLoading(message = startupMessage, progress = startupProgress) {
      startupMessage = message;
      startupProgress = progress;
      if (playerController) message = message.replaceAll("Field Manager", "Match Controller");
      showAccessLoading(app, { product: playerController ? "game-time" : "controller", message, progress });
    }
    let ndaApproved = false, ndaGatePromise = null, ndaDestroy = null;
    async function ensureControllerNda() {
      if (ndaGatePromise) return ndaGatePromise;
      operatorShell?.sync(false);
      const generation = accountGeneration;
      loginMusic?.pause();
      ndaApproved = false;
      staffAuthReady = false;
      if (modal.open) modal.close();
      ndaGatePromise = (async () => {
        const session = await readSecureSession();
        return new Promise((resolve) => {
          ndaDestroy = mountNdaGate(app, {
            product: playerController ? "game-time" : "controller",
            onStateChange: (status) => {
              if (status.error && generation === accountGeneration) {
                loginNotice = status.error;
                ndaDestroy?.();
                ndaDestroy = null;
                ndaGatePromise = null;
                void signOut(true);
                resolve(false);
              }
            },
            request: (path, options3) => authRequest(path, options3, session?.token),
            onAccepted: () => {
              ndaDestroy?.();
              ndaDestroy = null;
              ndaGatePromise = null;
              if (generation !== accountGeneration) {
                resolve(false);
                return;
              }
              ndaApproved = true;
              controllerLoading("Preparing Field Manager\u2026", 0.4);
              resolve(true);
            },
            onDeclined: async () => {
              ndaDestroy?.();
              ndaDestroy = null;
              ndaGatePromise = null;
              if (generation === accountGeneration) await signOut();
              resolve(false);
            }
          });
        });
      })();
      return ndaGatePromise;
    }
    window.addEventListener("pbn:nda-required", () => {
      if (state.authenticated && !ndaGatePromise) void ensureControllerNda().then((ok) => {
        if (ok) {
          staffAuthReady = true;
          render();
          void refreshRemoteEvents();
        }
      });
    });
    const modal = $("#modal");
    const modalBody = $("#modalBody");
    const now = () => (/* @__PURE__ */ new Date()).toISOString();
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const defaultState = {
      version: 3,
      authenticated: false,
      authMode: null,
      member: null,
      startRole: null,
      remoteEvents: [],
      remoteSetups: [],
      officialSetupPending: null,
      activeEventId: "event-demo",
      eventWorkspaces: {},
      pendingCreations: {},
      ownerUserId: null,
      route: "login",
      connection: { configured: false, name: "PBN Backend", baseUrl: "" },
      audio: { countdownCue: "field-reference-beep", cueLibraryVersion: 2 },
      operator: { name: "Demo Operator", role: "Event Director" },
      session: { active: false, type: null, label: null, format: null, pointLimit: null, deckStyle: null },
      league: { id: "league-demo", name: "PBN Demo League", season: "2026 Season" },
      event: { id: "event-demo", source: "demo", name: "Fall Championship", date: "Sep 19\u201320, 2026", startDate: "2026-09-19", endDate: "2026-09-20", venue: "PBN Field Complex", format: "Race-to preset", status: "Draft" },
      divisions: [{ id: "d1", name: "Open X-Ball", teams: 8, format: "Race-to-4" }, { id: "d2", name: "3v3 Novice", teams: 6, format: "Race-to-2" }],
      teams: ["RED LEGION", "DAMAGE", "AFTERMATH", "DYNASTY", "IMPACT", "HEAT", "INFAMOUS", "REBELS"],
      fields: [{ id: "f1", name: "Field 1", pitLeft: "Pit 1", pitRight: "Pit 2" }, { id: "f2", name: "Field 2", pitLeft: "Pit 3", pitRight: "Pit 4" }],
      staff: [{ name: "Brady", role: "Event Director" }, { name: "Unassigned", role: "Field Referee" }, { name: "Unassigned", role: "Broadcast Crew" }],
      schedule: [
        { id: "m1", time: "9:00 AM", field: "Field 1", left: "RED LEGION", right: "DAMAGE", status: "On deck" },
        { id: "m2", time: "9:20 AM", field: "Field 1", left: "AFTERMATH", right: "DYNASTY", status: "Scheduled" },
        { id: "m3", time: "9:40 AM", field: "Field 1", left: "IMPACT", right: "HEAT", status: "Scheduled" },
        { id: "m4", time: "10:00 AM", field: "Field 1", left: "INFAMOUS", right: "REBELS", status: "Scheduled" },
        { id: "m5", time: "10:20 AM", field: "Field 1", left: "DAMAGE", right: "AFTERMATH", status: "Scheduled" }
      ],
      standings: [
        { team: "RED LEGION", w: 2, l: 0, diff: 5 },
        { team: "DYNASTY", w: 2, l: 0, diff: 3 },
        { team: "DAMAGE", w: 1, l: 1, diff: 1 },
        { team: "IMPACT", w: 1, l: 1, diff: 0 }
      ],
      controller: {
        phase: "READY",
        gameMs: 6e5,
        breakMs: 12e4,
        breakDefaultMs: 12e4,
        activeAnchor: null,
        activeMatch: { id: "m1", leftTeamId: "m1-left", rightTeamId: "m1-right", leftTeam: "RED LEGION", rightTeam: "DAMAGE", leftScore: 0, rightScore: 0, leftPhysicalTeamId: "m1-left", rightPhysicalTeamId: "m1-right", leftPhysicalTeam: "RED LEGION", rightPhysicalTeam: "DAMAGE", gameMs: 6e5 },
        inactiveMatch: { id: "m2", leftTeamId: "m2-left", rightTeamId: "m2-right", leftTeam: "AFTERMATH", rightTeam: "DYNASTY", leftScore: 0, rightScore: 0, leftPhysicalTeamId: "m2-left", rightPhysicalTeamId: "m2-right", leftPhysicalTeam: "AFTERMATH", rightPhysicalTeam: "DYNASTY", gameMs: 6e5 },
        pendingBaseSide: null,
        pointDraft: null,
        pointHistory: [],
        undoStack: [],
        lastAnnouncement: null
      },
      scheduleDraft: { step: 1, days: 2, fields: 2, start: "09:00", matchMinutes: 20, breaks: "Lunch at 12:00", restSlots: 1, generated: false, published: false, version: 1 },
      activity: [],
      sync: { pending: 0, localVersion: 0, lastSync: null, error: null, conflict: false }
    };
    function normalizeControllerState(controller) {
      let next = { ...clone(defaultState.controller), ...controller };
      next.undoStack = Array.isArray(next.undoStack) ? next.undoStack : [];
      next.pointHistory = Array.isArray(next.pointHistory) ? next.pointHistory : [];
      if (next.activeMatch) next.activeMatch.gameNumber ||= next.inactiveMatch?.gameNumber === 1 ? 2 : 1;
      if (next.inactiveMatch) next.inactiveMatch.gameNumber ||= next.activeMatch?.gameNumber === 1 ? 2 : 1;
      try {
        next = normalizePointDraft(next);
        delete next.pointDraftError;
      } catch (error) {
        next.pointDraftError = error.message;
      }
      return next;
    }
    function loadState(key = STORAGE_KEY) {
      try {
        let saved = JSON.parse(localStorage.getItem(key));
        if (!saved && playerController && key.startsWith(STORAGE_KEY + ":")) {
          const legacy = JSON.parse(localStorage.getItem(key.replace(STORAGE_KEY, "pbn_game_time_controller_v3")));
          if (legacy) {
            legacy.eventWorkspaces = Object.fromEntries(Object.entries(legacy.eventWorkspaces || {}).filter(([, workspace]) => controllerMatchesProduct(workspace.event)));
            if (!controllerMatchesProduct(legacy.event)) {
              legacy.activeEventId = null;
              legacy.controller = clone(defaultState.controller);
              legacy.session = clone(defaultState.session);
              legacy.route = "match-control";
            }
            saved = legacy;
          }
        }
        if (!saved || saved.version !== 3) return clone(defaultState);
        const migratedAudio = saved.audio?.cueLibraryVersion === 2 ? { ...clone(defaultState.audio), ...saved.audio } : clone(defaultState.audio);
        const migrated = { ...clone(defaultState), ...saved, audio: migratedAudio, controller: { ...clone(defaultState.controller), ...saved.controller || {} } };
        if (!Object.prototype.hasOwnProperty.call(saved, "activeEventId") && saved.event?.id && saved.event.id !== "event-demo") {
          migrated.activeEventId = saved.event.id;
          migrated.eventWorkspaces = {};
          migrated.divisions = [];
          migrated.teams = [];
          migrated.fields = [];
          migrated.staff = [];
          migrated.schedule = [];
          migrated.standings = [];
          migrated.controller = { ...clone(defaultState.controller), eventId: saved.event.id, activeMatch: null, inactiveMatch: null, activeAnchor: null, pointHistory: [], undoStack: [] };
          migrated.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: saved.event.id, fields: 0, generated: false, published: false };
          migrated.session = { active: false, type: null, eventId: saved.event.id, label: saved.event.name, format: saved.event.format, pointLimit: saved.event.pointLimit || null, deckStyle: saved.event.deckStyle || null };
        }
        if (migrated.session?.type === "event" && migrated.session.eventId === migrated.event?.id) {
          const configuredDeck = migrated.event.matchTerms?.deckStyle || migrated.event.deckStyle;
          migrated.session.deckStyle = controllerDeckStyle(configuredDeck, Boolean(migrated.controller.inactiveMatch));
          if (migrated.session.deckStyle === "single") migrated.controller.inactiveMatch = null;
        }
        migrated.controller = normalizeControllerState(migrated.controller);
        for (const workspace of Object.values(migrated.eventWorkspaces || {})) {
          if (workspace?.controller) workspace.controller = normalizeControllerState(workspace.controller);
        }
        return migrated;
      } catch {
        return clone(defaultState);
      }
    }
    let state = loadState();
    let frame = null;
    let clockPickerMode = "jump";
    let audioContext = null;
    let cueSequence = 0;
    let cueCompletionTimer = null;
    let lastAudioError = null;
    const controllerAudio = createControllerAudio({
      getContext: ensureAudio,
      native: Capacitor.getPlatform() === "ios" ? PBNControllerAudio : null,
      onError: reportAudioError
    });
    let authView = "sign-in";
    let loginNotice = "";
    let loginMusic;
    function startLoginMusic() {
      if (!loginMusic) {
        loginMusic = new Audio("https://www.pbnetwork.tv/game-time/login-media/music");
        loginMusic.loop = true;
        loginMusic.volume = 0.2;
      }
      void Promise.resolve(loginMusic.play()).catch(() => {
      });
    }
    document.addEventListener("pointerdown", () => {
      if (!state.authenticated) startLoginMusic();
    }, { capture: true });
    let authBusy = false;
    let volatileSession = null;
    let accountGeneration = 0;
    let remoteEventsLoading = false, remoteEventsSequence = 0;
    let deskFilter = "all";
    let deskCalendar = { selectedDate: null, mode: "calendar" };
    let remoteEventsError = "";
    let pendingEventId = null;
    let openingEventId = null;
    let publishingEvent = false, publishingListing = false;
    let listingMutation = null;
    let staffManagement = null;
    let staffManagementBusy = false;
    let staffManagementError = "";
    let staffRoleRequest = null;
    let staffMineView = null;
    let fieldPollBusy = false;
    const fieldOperatorDevice = crypto.randomUUID();
    let fieldLinks = [];
    let fieldLinkUrls = /* @__PURE__ */ new Map();
    let conflictPreview = null;
    let pendingStaffInvite = null;
    let staffAuthReady = false;
    let staffPreview = null;
    let staffLookup = 0;
    let staffCode = "";
    let staffDay = null;
    let staffError = "";
    let staffBusy = false;
    let syncTimer = null;
    let syncBusy = false;
    let lastClockPersist = 0;
    const coinConfirmations = /* @__PURE__ */ new Map();
    const coinSyncedScores = /* @__PURE__ */ new Map();
    const scoreKey = (controller) => {
      const match = controller?.activeMatch;
      return controller?.phase === "MATCH_COMPLETE" && match ? `${match.id}/${match.leftScore}/${match.rightScore}` : null;
    };
    let coinConfirming = false;
    const remoteRevisions = /* @__PURE__ */ new Map();
    let venueDirectory = [];
    try {
      const cached = JSON.parse(localStorage.getItem(VENUE_DIRECTORY_KEY));
      if (Array.isArray(cached)) venueDirectory = cached;
    } catch {
    }
    let venueDirectoryRequest = null;
    let trainingReturnRoute = "learning-center";
    const learning = createLearningCenter({ root: app, memberId: () => state.ownerUserId, navigate: route, changed: render, startTraining: openControllerTraining });
    const controllerTraining = createControllerTraining({
      root: app,
      display: (markup) => page(markup, null, "controller-screen arena-screen training-screen"),
      onExit: () => route(trainingReturnRoute),
      onComplete: () => learning.trainingComplete(),
      announce: (message) => speak(message),
      stopAudio: stopControllerAudio
    });
    function openControllerTraining() {
      if (state.controller?.activeAnchor) return toast("Pause your current match before opening the test scrimmage.");
      if (publishingEvent || publishingListing || openingEventId) return toast("Let the current event finish saving or opening before starting training.");
      learning.close();
      trainingReturnRoute = state.route === "training-controller" ? "learning-center" : state.route;
      route("training-controller");
    }
    function renderControllerTraining() {
      if (controllerTraining.active) controllerTraining.render();
      else controllerTraining.start();
    }
    function queueControllerSync() {
      if (state.authMode !== "member" || state.event?.source !== "PBN" || state.event.coinResult || state.sync.conflict) return;
      if (!remoteRevisions.has(state.activeEventId) && Number.isInteger(state.sync.revision)) remoteRevisions.set(state.activeEventId, state.sync.revision);
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => void flushControllerSync(), 450);
    }
    async function flushControllerSync() {
      if (syncBusy) {
        queueControllerSync();
        return;
      }
      if (!state.sync.pending && !state.sync.inFlight && !coinConfirmations.has(state.activeEventId)) return;
      const eventId = state.activeEventId;
      const generation = accountGeneration;
      if (!eventId || state.event?.source !== "PBN" || state.event.coinResult || state.sync.conflict) return;
      syncBusy = true;
      const session = await readSecureSession();
      if (!hasMemberSession(session)) {
        syncBusy = false;
        return;
      }
      if (state.activeEventId !== eventId) {
        syncBusy = false;
        return;
      }
      try {
        if (!remoteRevisions.has(eventId)) {
          const restored = await restoreControllerWorkspace(eventId);
          if (!restored || state.sync.conflict) return;
        }
        captureActiveEventWorkspace();
        let batch = state.sync.inFlight;
        if (!batch) {
          const snapshot2 = clone(state.eventWorkspaces[eventId]);
          delete snapshot2.sync;
          // Incomplete bracket slots are derived on the server, never paid entries.
          if (paidLeagueDraw() && snapshot2.scheduleDraft?.published && snapshot2.tournamentPlan)
            snapshot2.schedule = snapshot2.schedule.filter(m => m.phase !== "PLAYOFF" || (m.leftEntryId && m.rightEntryId));
          const completedScore2 = scoreKey(snapshot2.controller);
          const confirmCoinResult = coinConfirmations.get(eventId) === true && completedScore2 !== null && coinSyncedScores.get(eventId) === completedScore2;
          batch = { mutationId: crypto.randomUUID(), revision: remoteRevisions.get(eventId), snapshot: snapshot2, confirmCoinResult, localVersion: state.sync.localVersion || 0 };
          state.sync.inFlight = batch;
          save();
        }
        const snapshot = batch.snapshot;
        const completedScore = scoreKey(snapshot.controller);
        const { localVersion, ...command } = batch;
        const result = await authRequest(`/api/game-time/player/controller/${encodeURIComponent(eventId)}`, { method: "PUT", body: JSON.stringify(command) }, session.token);
        if (generation !== accountGeneration) return;
        coinSyncedScores.set(eventId, completedScore);
        remoteRevisions.set(eventId, result.revision);
        const sync = state.activeEventId === eventId ? state.sync : state.eventWorkspaces[eventId]?.sync;
        if (sync) {
          sync.lastSync = now();
          sync.revision = result.revision;
          sync.pending = (sync.localVersion || 0) === localVersion ? 0 : 1;
          sync.error = null;
          delete sync.inFlight;
        }
        if (result.coinResult) {
          coinConfirmations.delete(eventId);
          if (state.activeEventId === eventId) state.event.coinResult = result.coinResult;
          if (state.eventWorkspaces[eventId]?.event) state.eventWorkspaces[eventId].event.coinResult = result.coinResult;
          if (sync) sync.pending = 0;
        }
        save();
      } catch (error) {
        if (generation !== accountGeneration) return;
        const sync = state.activeEventId === eventId ? state.sync : state.eventWorkspaces[eventId]?.sync;
        if (sync) {
          sync.error = error.message;
          sync.pending = 1;
          if (error.status === 409) sync.conflict = true;
        }
        save();
        if (error.status === 409 || coinConfirmations.has(eventId)) {
          coinConfirmations.delete(eventId);
          toast(error.message);
        }
        if (error.status === 0 || error.status >= 500) {
          clearTimeout(syncTimer);
          syncTimer = setTimeout(() => {
            if (!document.hidden && state.activeEventId === eventId) void flushControllerSync();
          }, 1e4);
        }
      } finally {
        syncBusy = false;
        if (generation !== accountGeneration) return;
        if (!coinConfirmations.has(eventId)) coinConfirming = false;
        else if (state.activeEventId === eventId) queueControllerSync();
        if (state.activeEventId === eventId && state.sync.pending && !state.sync.error) queueControllerSync();
        if (state.activeEventId === eventId && !modal.open && ["live-controller", "event-dashboard"].includes(state.route)) render();
      }
    }
    async function restoreControllerWorkspace(eventId, force = false) {
      const session = await readSecureSession();
      if (!hasMemberSession(session)) return false;
      const generation = accountGeneration;
      try {
        const saved = await authRequest(`/api/game-time/player/controller/${encodeURIComponent(eventId)}`, { method: "GET" }, session.token);
        if (generation !== accountGeneration) return false;
        const local2 = state.eventWorkspaces[eventId];
        if (!force && local2?.sync?.pending && !(saved?.practiceEpoch && saved.practiceEpoch!==local2.practiceEpoch)) {
          const expected = local2.sync.inFlight?.revision ?? local2.sync.revision;
          const repeated = saved?.mutationId && saved.mutationId === local2.sync.inFlight?.mutationId;
          if (!Number.isInteger(expected) || saved?.revision !== expected && !repeated) {
            local2.sync.conflict = true;
            local2.sync.error = "Another Controller has a newer score. Review both copies to continue.";
            if (state.activeEventId === eventId) state.sync = clone(local2.sync);
          }
          remoteRevisions.set(eventId, expected ?? saved?.revision ?? 0);
          return true;
        }
        remoteRevisions.set(eventId, saved?.revision ?? 0);
        coinSyncedScores.set(eventId, scoreKey(saved?.snapshot?.controller));
        if (saved?.snapshot) {
          const snapshot = clone(saved.snapshot);
          const localSettings = local2?.event?.controllerSettings;
          if (snapshot.event && localSettings?.updatedAt > (snapshot.event.controllerSettings?.updatedAt || "")) {
            snapshot.event.controllerSettings = localSettings;
          }
          if (local2?.scheduleDraft?.updatedAt > (snapshot.scheduleDraft?.updatedAt || "")) {
            snapshot.scheduleDraft = local2.scheduleDraft;
          }
          state.eventWorkspaces[eventId] = snapshot;
          if (saved.coinResult && snapshot.event) snapshot.event.coinResult = saved.coinResult;
          snapshot.sync = { ...clone(defaultState.sync), practiceEpoch:saved.practiceEpoch, revision: saved.revision, lastSync: saved.savedAt || now() };
        }
        return true;
      } catch (error) {
        if (generation === accountGeneration && state.activeEventId === eventId) {
          state.sync.error = error.message;
          save();
        }
        toast(`Could not load the shared score. Your device copy is kept: ${error.message}`);
        return false;
      }
    }
    function captureActiveEventWorkspace() {
      const eventId = state.activeEventId;
      if (!eventId) return;
      state.eventWorkspaces ||= {};
      state.eventWorkspaces[eventId] = clone({
        eventId,
        savedAt: now(),
        practiceEpoch:state.sync?.practiceEpoch,
        agreementRevision: state.event?.agreementRevision,
        league: state.league,
        event: state.event,
        tournamentPlan: state.tournamentPlan || state.event?.tournamentPlan,
        divisions: state.divisions,
        teams: state.teams,
        fields: state.fields,
        staff: state.staff,
        schedule: state.schedule,
        standings: state.standings,
        controller: state.controller,
        scheduleDraft: state.scheduleDraft,
        session: state.session,
        recovery: state.eventWorkspaces[eventId]?.recovery,
        sync: { ...state.sync, revision: remoteRevisions.get(eventId) ?? state.sync.revision ?? null }
      });
    }
    function save() {
      captureActiveEventWorkspace();
      try {
        const json = JSON.stringify(state);
        localStorage.setItem(STORAGE_KEY, json);
        if (state.ownerUserId) localStorage.setItem(STORAGE_KEY + ":" + state.ownerUserId, json);
      } catch {
        state.sync.storageError = "Device storage is unavailable. Keep Controller open while shared updates save.";
      }
    }
    function selectMemberWorkspace(user) {
      controllerTraining.stop();
      learning.reset();
      const previousOwner = state.ownerUserId || state.member?.id;
      if (previousOwner !== user.id) {
        if (modal.open) modal.close();
        modalBody.innerHTML = "";
        if (previousOwner) save();
        state = loadState(STORAGE_KEY + ":" + user.id);
        if ((state.ownerUserId || state.member?.id) !== user.id) {
          state = clone(defaultState);
          state.activeEventId = null;
          state.event = { id: "", source: "local", name: "Choose an event", venue: "", status: "Draft" };
          for (const key of ["teams", "divisions", "fields", "staff", "schedule", "standings"]) state[key] = [];
          state.controller = emptyControllerForEvent(null);
        }
        remoteRevisions.clear();
        coinConfirmations.clear();
        coinSyncedScores.clear();
        staffPreview = null;
        staffManagement = null;
        staffMineView = null;
      }
      accountGeneration += 1;
      operatorPage = "";
      homeCalendar = null;
      fieldLinkUrls.clear();
      fieldManager.reset();
      organizerManager.reset();
      permanentDelete.reset();
      newEventRegistrationDraft = null;
      newEventTournamentPlanDraft = null;
      managerLeagueFilter = "";
      managerMatchFilter = "all";
      publishingEvent = false;
      publishingListing = false;
      listingMutation = null;
      openingEventId = null;
      staffBusy = false;
      staffManagementBusy = false;
      staffLookup += 1;
      state.ownerUserId = user.id;
      state.sync = { ...clone(defaultState.sync), ...state.sync };
      remoteEventsError = "";
      remoteEventsLoading = false;
      deskFilter = "all";
      deskCalendar = { selectedDate: null, mode: "calendar" };
    }
    function escapeHtml(value) {
      return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[character]);
    }
    function remoteEventDateLabel(event) {
      const date = event.endDate && event.endDate !== event.startDate ? `${event.startDate} \u2013 ${event.endDate}` : event.startDate;
      return [date, event.startTime].filter(Boolean).join(" \xB7 ");
    }
    function eventDates(event) {
      const [start, end = start] = String(event.date || "").match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
      const demo = event.id === defaultState.event.id && event.date === defaultState.event.date ? defaultState.event : {};
      return {
        startDate: event.startDate || start || demo.startDate || "",
        endDate: event.endDate || end || demo.endDate || "",
        startTime: event.startTime || String(event.date || "").match(/ · (\d{2}:\d{2})$/)?.[1] || ""
      };
    }
    function scoringPreset(value) {
      const format2 = String(value || "").trim();
      if (/^race-to(?: preset|-[1-7])?$/i.test(format2)) return "Race-to";
      return SCORING_PRESETS.find(([preset]) => preset.toLowerCase() === format2.toLowerCase())?.[0] || format2;
    }
    function eventSettingsLocked(event) {
      return Boolean(event.coinChallenge || event.matchTerms && event.eventType !== "Paintball tournament");
    }
    async function readSecureSession() {
      if (embeddedController) return embeddedSession;
      if (volatileSession) return volatileSession;
      try {
        const value = await SecureStorage.getItem(AUTH_SESSION_KEY);
        return value ? JSON.parse(value) : null;
      } catch {
        return null;
      }
    }
    async function writeSecureSession(session) {
      if (embeddedController) {
        embeddedSession = session;
        return;
      }
      volatileSession = session;
      try {
        await SecureStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
      } catch {
        toast("Signed in for this session. Secure storage could not remember it yet.");
      }
    }
    async function clearSecureSession() {
      if (embeddedController) {
        embeddedSession = null;
        return;
      }
      volatileSession = null;
      try {
        await SecureStorage.removeItem(AUTH_SESSION_KEY);
      } catch {
      }
    }
    function authApiOrigin() {
      if (isHostedController()) return window.location.origin;
      const configured = state.connection?.baseUrl?.trim();
      return (configured || DEFAULT_API_ORIGIN).replace(/\/$/, "");
    }
    function isHostedController() {
      return /^https?:$/.test(window.location.protocol) && ["/game-time-controller/index.html", "/game-time/player-controller-assets/index.html"].includes(window.location.pathname);
    }
    const controllerRequest = createPbnRequest({ origin: authApiOrigin, nativeHttp: Capacitor.getPlatform() === "ios" ? (options3) => CapacitorHttp.request(options3) : null });
    const authRequest = (path, options3 = {}, token = null) => controllerRequest(path, { ...options3, headers: { ...options3.headers, "X-PBN-Controller-Mode": playerController ? "player" : "field-manager" } }, token);
    if (Capacitor.getPlatform() === "ios") installNativeVenue(readSecureSession, (options3) => CapacitorHttp.request(options3));
    const hasMemberSession = (session) => !!session?.user?.id && (!!session.token || isHostedController());
    async function acceptAuthSession(session) {
      startupLoading = true;
      controllerLoading("Connecting your account\u2026", 0.18);
      sessionStorage.removeItem("pbn-controller-signed-out");
      await writeSecureSession(session);
      selectMemberWorkspace(session.user);
      state.authenticated = true;
      state.authMode = "member";
      state.member = session.user;
      state.operator = { name: session.user.screenName || session.user.firstName || session.user.email, role: "PBN Member" };
      state.route = "command-home";
      try {
        await prepareControllerEntry(session.token);
        save();
      } finally {
        startupLoading = false;
        render();
      }
    }
    const officialSetup = createOfficialSetup({
      modal,
      body: modalBody,
      origin: authApiOrigin,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      getPending: () => state.officialSetupPending,
      setPending: (value) => {
        state.officialSetupPending = value;
        save();
      },
      request: async (path, options3 = {}) => {
        const generation = accountGeneration, owner = state.ownerUserId;
        const session = await readSecureSession();
        if (generation !== accountGeneration || owner !== state.ownerUserId || !hasMemberSession(session)) throw Error("Sign in to your PBN account to set up an event.");
        const result = await authRequest("/api/game-time/player/" + path, options3, session.token);
        if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
        return result;
      },
      saved: async () => {
        await refreshRemoteEvents();
      },
      openController: async (id) => {
        await refreshRemoteEvents();
        const event = state.remoteEvents.find((item) => item.id === id);
        if (event) await activateRemoteEvent(event);
        else toast("Your setup is saved. Refresh My PBN events to open it.");
      }
    });
    async function requestFieldData(path, options3 = {}) {
      const generation = accountGeneration, owner = state.ownerUserId;
      const session = await readSecureSession();
      if (generation !== accountGeneration || owner !== state.ownerUserId || state.authMode !== "member" || !hasMemberSession(session)) throw Error("Sign in to your PBN account to manage a field.");
      const result = await authRequest(path, options3, session.token);
      if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
      return result;
    }
    const fieldManager = createFieldManager({
      root: app,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: requestFieldData,
      changed: () => {
        if (!startupLoading && !modal.open && ["field-hub", "command-home", "settings", "all-events"].includes(state.route)) render();
      },
      navigate: route,
      events: () => state.remoteEvents || []
    });
    const organizerManager = createOrganizerManager({
      root: app,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: async (path, options3 = {}) => {
        const generation = accountGeneration, owner = state.ownerUserId, session = await readSecureSession();
        if (generation !== accountGeneration || owner !== state.ownerUserId || state.authMode !== "member" || !hasMemberSession(session)) throw Error("Sign in to manage your organizers.");
        const value = await authRequest(path, options3, session.token);
        if (generation !== accountGeneration || owner !== state.ownerUserId) throw Error("The signed-in account changed.");
        return value;
      },
      changed: () => {
        if (!startupLoading && !modal.open && ["field-hub", "all-events", "event-library", "command-home"].includes(state.route)) render();
      },
      member: () => state.member,
      openTournament: (preset) => showNewEventSetup(preset)
    });
    function forgetDeletedWorkspaces(ids) {
      const removed = new Set(ids);
      for (const [localId, pending] of Object.entries(state.pendingCreations || {})) if (removed.has(pending.createdId)) removed.add(localId);
      if (removed.has(state.activeEventId)) {
        stopFrame();
        stopControllerAudio();
        clearTimeout(syncTimer);
        state.activeEventId = null;
        state.event = { id: "", source: "local", name: "Choose an event", venue: "", status: "Draft" };
        state.controller = emptyControllerForEvent(null);
        state.session = { ...clone(defaultState.session), active: false, eventId: null };
        state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: null };
        state.sync = { ...clone(defaultState.sync) };
        for (const key of ["teams", "divisions", "fields", "staff", "schedule", "standings", "activity"]) state[key] = [];
        if (!["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "match-control", "settings"].includes(state.route)) state.route = "match-control";
      }
      for (const id of removed) {
        delete state.eventWorkspaces?.[id];
        delete state.pendingCreations?.[id];
        remoteRevisions.delete(id);
        coinConfirmations.delete(id);
        coinSyncedScores.delete(id);
      }
      for (const [id, pending] of Object.entries(state.pendingCreations || {})) if (removed.has(pending.createdId)) {
        delete state.pendingCreations[id];
        delete state.eventWorkspaces?.[id];
      }
      state.remoteEvents = (state.remoteEvents || []).filter((e) => !removed.has(e.id));
      state.remoteSetups = (state.remoteSetups || []).filter((e) => !removed.has(e.id));
      try {
        localStorage.setItem(logStorageKey(), JSON.stringify(getLog().filter((entry) => !removed.has(entry.eventId))));
      } catch {
      }
      save();
    }
    const permanentDelete = createPermanentDeletion({
      root: document,
      modal,
      body: modalBody,
      stamp: () => `${state.ownerUserId}:${accountGeneration}`,
      request: async (path, options3) => {
        const generation = accountGeneration, session = await readSecureSession();
        if (generation !== accountGeneration || !hasMemberSession(session)) throw Error("Sign in to permanently delete a shared item.");
        const result = await authRequest(path, options3, session.token);
        if (generation !== accountGeneration) throw Error("The signed-in account changed.");
        return result;
      },
      resolveTarget: (target) => {
        if (publishingEvent || publishingListing || listingMutation || coinConfirming) throw Error("Wait for the current save to finish, then try again.");
        if (target.type !== "LOCAL") return target;
        const saved = state.eventWorkspaces?.[target.id];
        if (!saved) throw Error("This saved session is unavailable.");
        const pending = state.pendingCreations?.[target.id];
        const name = saved.session?.label || saved.event?.name;
        if (pending) return { type: pending.createdId ? "EVENT" : "CREATION", id: pending.createdId || pending.requestId, localId: target.id, name };
        if (saved.event?.source === "PBN") return { type: "EVENT", id: target.id, localId: target.id, name };
        return { ...target, localOnly: true, name: saved.session?.label || saved.event?.name };
      },
      beforeDelete: async (target, preview) => {
        if (publishingEvent || publishingListing || listingMutation || coinConfirming) throw Error("Wait for the current save to finish, then try again.");
        if ([...preview.eventIds || [], target.localId].includes(state.activeEventId)) {
          if (state.controller?.activeAnchor) throw Error("Pause the match clock before permanently deleting it.");
          if (!target.localOnly) {
            await flushControllerSync();
            if (state.sync.pending || state.sync.inFlight || state.sync.conflict || syncBusy) throw Error("Save the current match before deleting it. Check the connection and retry.");
          }
        }
      },
      onDeleted: async (result, target) => {
        const generation = accountGeneration;
        remoteEventsSequence++;
        forgetDeletedWorkspaces([...result.eventIds || [], ...target.localId ? [target.localId] : []]);
        if (target.type === "LEAGUE") managerLeagueFilter = "";
        organizerManager.reset();
        fieldManager.reset();
        render();
        if (!target.localOnly) {
          await Promise.allSettled([refreshRemoteEvents(), organizerManager.load(true), fieldManager.load(true)]);
          if (generation === accountGeneration) render();
        }
      },
      notify: toast
    });
    let guideKey = "", guideNode = null, fullVenue = false, tourStep = -1;
    function renderVenueGuide() {
      if (!window.createVenueWalkthrough || !ndaApproved || startupLoading) return false;
      const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
      if (!field || !state.member?.id) return false;
      const key = [accountGeneration, state.member.id, field.id].join(":");
      if (key !== guideKey) {
        guideKey = key;
        guideNode = window.createVenueWalkthrough({
          field,
          fields: manager.hub.fields,
          member: state.member,
          organizers: organizerManager.context,
          refreshOrganizers: () => organizerManager.load(true),
          defaultProfile: defaultRegistrationProfile,
          nextEvent: (leagueId) => (state.remoteEvents || []).filter((event) => event.fieldId === field.id && event.registrationProfile?.leagueId === leagueId && event.visibility !== "DELETED" && (event.endDate || event.startDate) >= localDateValue()).sort((a, b) => (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime))[0],
          dashboard: (showTour) => {
            if (key !== guideKey || !["field-hub", "command-home"].includes(state.route)) return;
            tourStep = showTour ? 0 : -1;
            fullVenue = true;
            route("field-hub");
          },
          leave: () => {
            fullVenue = true;
            route("field-hub");
          },
          openWorkspace: async (id) => {
            await refreshRemoteEvents();
            const event = state.remoteEvents.find((e) => e.id === id);
            if (!event) throw Error("Refresh the event list and try again.");
            await activateRemoteEvent(event);
          }
        });
      }
      if (app.contains(guideNode) && guideNode.dataset.route === state.route) return true;
      page("<div data-venue-guide-host></div>", "command-home", "command-screen field-manager-screen");
      const host = app.querySelector("[data-venue-guide-host]");
      if (host) {
        guideNode.dataset.route = state.route;
        host.append(guideNode);
      }
      return true;
    }
    const boardTour = [
      ["Community", "Post to your community", "Share venue news or a poll. Players can reply with a photo."],
      ["Teams", "See who plays here", "Open an affiliated team to see its roster."],
      ["Upcoming", "See what\u2019s scheduled", "Find events and player matches hosted at your field."]
    ];
    function dashboardActions() {
      const status = guideNode?.guideStatus();
      if (!status?.complete) return '<button type="button" class="secondary" data-action="venue-guide">Venue setup</button>';
      const tour = boardTour[tourStep];
      return tour ? '<section class="venue-tour fm-panel" aria-live="polite"><small>' + tour[0] + " \xB7 " + (tourStep + 1) + " of 3</small><h2>" + tour[1] + "</h2><p>" + tour[2] + '</p><button type="button" class="primary" data-action="venue-tour-next">' + (tourStep === 2 ? "Finish tour" : "Next") + '</button> <button type="button" class="secondary" data-action="venue-tour-finish">Skip tour</button></section>' : "";
    }
    function openVenueStep(kind) {
      fullVenue = false;
      renderVenueGuide();
      guideNode?.openStep(kind);
    }
    window.refreshManagerPosts = () => fieldManager.load(true);
    window.managerBoardPosts = () => fieldManager.snapshot().hub?.posts || [];
    function renderFieldHub() {
      const current = fieldManager.snapshot();
      if (guideKey !== [accountGeneration, state.member?.id, current.selected].join(":")) {
        fullVenue = false;
        tourStep = -1;
      }
      if (current.mode !== "claim" && !fullVenue && renderVenueGuide()) return;
      const m = fieldManager.snapshot();
      page((m.hub?.owned.length ? dashboardActions() : "") + (guideNode?.guideStatus().complete ? "" : learning.entry("venue")) + '<button type="button" class="secondary" data-route="field-playlists">Field playlists</button>' + fieldManager.fieldsView(), "command-home", "command-screen field-manager-screen");
      if (fullVenue && guideNode?.guideStatus().complete) {
        const shell = app.querySelector(".app-shell");
        if (shell) {
          const status = guideNode.guideStatus();
          shell.dataset.leagueHint = String(!status.hasLeague);
          shell.dataset.eventHint = String(!status.hasEvent);
          if (boardTour[tourStep]) shell.dataset.tourTab = boardTour[tourStep][0];
        }
      }
    }
    function renderMatchControl() {
      if (playerController) return renderPlayerMatchControl();
      const rows = deskItems(state).filter((row) => controllerMatchesProduct(row.event));
      const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event, "Open Event Control")).join("");
      page('<div class="desk-page-heading"><h1>Event Control</h1></div><p>Choose your venue or league event to run its matches.</p><section class="fm-panel">' + (remoteEventsError ? '<p role="alert">' + escapeHtml(remoteEventsError) + "</p>" : "") + content + (!rows.length ? '<p>No events ready for control.</p><button class="primary" data-route="all-events">Open Events</button>' : "") + "</section>", "command-home", "command-screen field-manager-screen");
    }
    function renderPlayerMatchControl() {
      const rows = deskItems(state).filter((row) => controllerMatchesProduct(row.event));
      const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event, "Open match")).join("");
      page('<div class="player-control-heading"><h1>Match Controller</h1><button type="button" class="secondary" data-action="refresh-events">Refresh</button></div><div class="player-control-actions"><button class="primary" data-action="open-new-event">Create practice tournament</button><button class="secondary" data-player-path="/scrimmages">Scrimmages</button><button class="secondary" data-player-path="/coin-challenges">Challenges</button></div>' + (remoteEventsError ? '<p role="alert">' + escapeHtml(remoteEventsError) + "</p>" : "") + content + (!rows.length ? "<p>" + (remoteEventsLoading ? "Loading matches\u2026" : "Your agreed scrimmages, ready challenges and practice tournaments appear here.") + "</p>" : ""), "command-home", "player-control-home");
    }
    async function loadRemoteEvents(token) {
      const generation = accountGeneration, loadRun = ++remoteEventsSequence;
      remoteEventsLoading = true;
      remoteEventsError = "";
      try {
        const [ready, setups] = await Promise.allSettled([
          authRequest("/api/game-time/player/controller-events", { method: "GET" }, token),
          authRequest("/api/game-time/player/controller-setups", { method: "GET" }, token)
        ]);
        if (ready.status === "rejected") throw ready.reason;
        const events = ready.value;
        if (generation !== accountGeneration || loadRun !== remoteEventsSequence) return false;
        state.remoteEvents = Array.isArray(events) ? events : [];
        if (setups.status === "fulfilled") {
          state.remoteSetups = setups.value?.items || [];
          if (setups.value?.deletedEventIds?.length) forgetDeletedWorkspaces(setups.value.deletedEventIds);
        } else remoteEventsError = "Ready matches loaded. Retry to update pending GameTime setups.";
        const active = state.remoteEvents.find((event) => event.id === state.activeEventId);
        if (active && state.event?.source === "PBN") {
          state.event.eventCode = active.eventCode;
          state.event.canViewEventCode = active.canViewEventCode === true;
          state.event.visibility = active.visibility;
          state.event.publishedToGameTime = active.publishedToGameTime === true;
        }
        const deleted = state.remoteSetups?.find((item) => item.id === state.activeEventId && item.visibility === "DELETED");
        if (deleted && state.event?.source === "PBN") {
          parkActiveWorkspace();
          clearTimeout(syncTimer);
          state.event.visibility = "DELETED";
          state.event.publishedToGameTime = false;
          state.session.active = false;
          if (!["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "match-control", "settings", "join-staff"].includes(state.route)) state.route = "command-home";
        }
        save();
        return true;
      } catch (error) {
        if (generation === accountGeneration) remoteEventsError = error.message || "Unable to load GameTime events.";
        return false;
      } finally {
        if (generation === accountGeneration && loadRun === remoteEventsSequence) remoteEventsLoading = false;
      }
    }
    async function refreshRemoteEvents() {
      if (state.authMode !== "member") return;
      const session = await readSecureSession();
      if (!hasMemberSession(session)) return;
      const refreshed = await loadRemoteEvents(session.token);
      if (!modal.open) {
        if (["command-home", "all-events", "event-library", "scrimmage-library", "account-activity"].includes(state.route)) renderCommandHome();
        else if (state.route === "match-control") renderMatchControl();
        else if (state.route === "field-hub") renderFieldHub();
      }
      if (refreshed && pendingEventId) void resumeEventHandoff();
    }
    function restoreAuthSession() {
      if (restoringSession) return restoringSession;
      startupLoading = true;
      controllerLoading("Restoring your sign-in\u2026", 0.12);
      const request = restoreAuthSessionNow().finally(() => {
        if (restoringSession !== request) return;
        restoringSession = null;
        startupLoading = false;
        render();
      });
      restoringSession = request;
      return request;
    }
    async function prepareControllerEntry(token) {
      const generation = accountGeneration;
      if (!await ensureControllerNda() || generation !== accountGeneration) return false;
      controllerLoading("Loading your fields and events\u2026", 0.5);
      await Promise.all(playerController ? [loadRemoteEvents(token)] : [loadRemoteEvents(token), fieldManager.load(), organizerManager.load()]);
      if (playerController) {
        state.startRole = "player";
        if (["command-home", "role-choice", "field-hub", "event-library", "all-events"].includes(state.route)) state.route = "match-control";
      }
      if (generation !== accountGeneration) return false;
      if (!playerController && state.startRole === "player") {
        state.startRole = null;
        state.route = "role-choice";
      }
      controllerLoading("Loading your event roles\u2026", 0.7);
      if (!playerController) await loadStaffMine();
      if (generation !== accountGeneration) return false;
      staffAuthReady = true;
      controllerLoading("Preparing your destination\u2026", 0.86);
      await launchLinkReady;
    // On an ordinary launch, reopen the last managed page. Keep event links,
    // live matches, and unfinished event work in their own flow.
    if (!playerController && !pendingEventId && !state.session?.active && !state.controller?.activeAnchor &&
        ["field-hub","command-home","role-choice","field-bookings","event-library","all-events","settings","account-activity","field-playlists","match-control"].includes(state.route)) {
      if (!state.startRole && homeScopes().length) state.startRole = "overview";
      state.route = state.startRole ? "command-home" : "role-choice";
    }
      if (!playerController && !pendingEventId && new URLSearchParams(location.search).get('view') === 'field-playlists') state.route = 'field-playlists';
    if (!playerController && !pendingEventId && new URLSearchParams(location.search).get('view') === 'field-bookings') state.route = 'field-bookings';
      if (resumeStaffInvite()) await staffInviteOpening;
      else await resumeEventHandoff();
      if (generation !== accountGeneration) return false;
      controllerLoading("Finishing Field Manager\u2026", 0.96);
      const image = app.querySelector("img");
      let timer;
      await Promise.race([
        Promise.all([document.fonts?.ready, image?.decode?.().catch(() => {
        })]),
        new Promise((resolve) => {
          timer = setTimeout(resolve, 8e3);
        })
      ]).finally(() => clearTimeout(timer));
      return generation === accountGeneration;
    }
    async function restoreAuthSessionNow() {
      await sessionReady;
      let saved = await readSecureSession();
      let cookieVerified = false;
      if (embeddedController && saved?.cookie) {
        const shared = await authRequest("/api/game-time/web-session");
        if (shared?.user?.id !== saved.user.id) throw Error("Your account changed. Reopen Match Controller.");
        saved = { ...shared, cookie: true };
        embeddedSession = saved;
        cookieVerified = true;
      }
      if (isHostedController() && !embeddedController && sessionStorage.getItem("pbn-controller-signed-out") !== "1") {
        try {
          const shared = await authRequest("/api/game-time/web-session");
          if (shared?.user?.id) {
            saved = { ...shared, cookie: true };
            cookieVerified = true;
            await writeSecureSession(saved);
          }
        } catch (error) {
          if (saved?.cookie && [401, 402, 403].includes(error.status)) {
            saved = null;
            await clearSecureSession();
          }
        }
      }
      if (saved?.cookie && cookieVerified && isHostedController()) {
        selectMemberWorkspace(saved.user);
        state.authenticated = true;
        state.authMode = "member";
        state.member = saved.user;
        state.operator = { name: saved.user.screenName || saved.user.email, role: "PBN Member" };
        if (state.route === "login") state.route = "command-home";
        await prepareControllerEntry(null);
        return;
      }
      if (!saved?.token) {
        state.authenticated = false;
        state.authMode = null;
        state.member = null;
        state.route = "login";
        save();
        render();
        return;
      }
      try {
        let session = saved;
        const refreshWithinMs = 7 * 24 * 60 * 60 * 1e3;
        const verified = await authRequest("/api/mobile-auth/me", { method: "GET" }, saved.token);
        session = { ...saved, ...verified };
        if (!embeddedController && (!saved.expiresAt || new Date(saved.expiresAt).getTime() - Date.now() <= refreshWithinMs)) {
          const refreshed = await authRequest("/api/mobile-auth/refresh", { method: "POST" }, saved.token);
          session = refreshed;
          await writeSecureSession(session);
        }
        selectMemberWorkspace(session.user);
        state.authenticated = true;
        state.authMode = "member";
        state.member = session.user;
        state.operator = { name: session.user.screenName || session.user.firstName || session.user.email, role: "PBN Member" };
        if (state.route === "login") state.route = "command-home";
        if (!await prepareControllerEntry(session.token)) return;
        save();
      } catch (error) {
        loginNotice = error.message || "Couldn\u2019t verify account access. Please sign in again.";
        await signOut(true);
        return;
      }
      if (state.authenticated && !ndaApproved) await prepareControllerEntry(saved.token);
    }
    function logStorageKey() {
      return state.ownerUserId ? EVENT_LOG_KEY + ":" + state.ownerUserId : EVENT_LOG_KEY;
    }
    function getLog() {
      try {
        return JSON.parse(localStorage.getItem(logStorageKey())) || [];
      } catch {
        return [];
      }
    }
    function logAction(type, payload = {}) {
      const entry = { id: crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`, eventId: state.activeEventId || state.event?.id || null, at: now(), type, payload, syncStatus: state.connection.configured ? "pending" : "local-only" };
      const log = [...getLog(), entry].slice(-500);
      try {
        localStorage.setItem(logStorageKey(), JSON.stringify(log));
      } catch {
      }
      state.activity = log.slice(-30).reverse();
      if (state.event?.source === "PBN" && !state.event.coinResult) {
        state.sync.pending = 1;
        state.sync.localVersion = (state.sync.localVersion || 0) + 1;
      }
      save();
      queueControllerSync();
      return entry;
    }
    function getEventLog(eventId = state.activeEventId || state.event?.id) {
      return getLog().filter((entry) => entry.eventId === eventId);
    }
    const appleFocusDevice = Capacitor.getPlatform() === "ios" ||
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const supportsMatchFocus = appleFocusDevice || Capacitor.getPlatform() === "android" || /Android|Mobi/i.test(navigator.userAgent);
    const focusShortcutKey = "pbn.controller.match-focus-shortcut.v1";
    let focusShortcutSaved = false;
    try { focusShortcutSaved = localStorage.getItem(focusShortcutKey) === "1"; } catch {}

    function focusButton(beforeMatch = false) {
      if (!supportsMatchFocus) return "";
      if (beforeMatch && appleFocusDevice && focusShortcutSaved) {
        return '<button type="button" class="secondary wide" data-action="run-match-focus">Turn on Do Not Disturb</button>';
      }
      const label = beforeMatch ? "Show me how" : "Set up Do Not Disturb";
      return `<button type="button" class="secondary wide" data-action="match-focus-setup">${label}</button>`;
    }
    function showMatchFocusSetup() {
      if (!supportsMatchFocus) return;
      if (!appleFocusDevice) {
        modalBody.innerHTML = `<h2>Do Not Disturb</h2>
          <p>Open Quick Settings and turn on <strong>Do Not Disturb</strong>. On some devices it’s under <strong>Modes</strong>.</p>
          <p>In device Settings, search for Do Not Disturb. Review allowed callers, messages and apps, and keep media sounds enabled for the field PA.</p>
          <div class="button-row"><button type="submit" value="done" class="primary wide" formnovalidate>Done</button></div>`;
        if (!modal.open) modal.showModal();
        return;
      }
      modalBody.innerHTML = `<h2>Do Not Disturb</h2>
        <p>Before the match, open Control Center, touch and hold <strong>Focus</strong>, then tap <strong>Do Not Disturb</strong>.</p>
        <p class="muted">In Settings → Focus → Do Not Disturb, choose which people and apps can reach you. Turn off Allow Repeated Calls to silence repeat callers during play.</p>
        <details${focusShortcutSaved ? " open" : ""}><summary>One-tap setup for match day</summary>
          <p>In Shortcuts, add the <strong>Set Focus</strong> action. Set Do Not Disturb to <strong>On</strong> until turned off, then name the shortcut <strong>PBN Match Focus</strong>.</p>
          <button type="button" class="secondary wide" data-action="create-match-focus">Create in Shortcuts</button>
          <p><label><input type="checkbox" data-focus-installed${focusShortcutSaved ? " checked" : ""}> I’ve saved PBN Match Focus on this device</label></p>
          <button type="button" class="secondary wide" data-action="run-match-focus"${focusShortcutSaved ? "" : " hidden"}>Turn on Do Not Disturb</button>
        </details>
        <div class="button-row"><button type="submit" value="done" class="primary wide" formnovalidate>Done</button></div>`;
      modalBody.querySelector("[data-focus-installed]").addEventListener("change", event => {
        focusShortcutSaved = event.target.checked;
        try { localStorage.setItem(focusShortcutKey, focusShortcutSaved ? "1" : "0"); } catch {}
        modalBody.querySelector('[data-action="run-match-focus"]').hidden = !focusShortcutSaved;
        const entry = app.querySelector("[data-focus-action]");
        if (entry) entry.innerHTML = focusButton(true);
      });
      if (!modal.open) modal.showModal();
    }
    function openMatchFocusShortcut(create) {
      if (!appleFocusDevice || (!create && !focusShortcutSaved)) return;
      // Only launch on the operator's tap. Focus state is managed by the OS.
      const url = create ? "shortcuts://create-shortcut" : "shortcuts://run-shortcut?name=PBN%20Match%20Focus";
      if (window.top !== window) window.open(url, "_blank", "noopener");
      else window.location.assign(url);
    }
    function audioAlertText() {
      try {
        const last = JSON.parse(sessionStorage.getItem(logStorageKey() + ":pa-alert"));
        if (typeof last?.message === "string" && Number.isFinite(last.at)) {
          const time = new Date(last.at).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
          return `Last PA alert at ${time} · ${last.message}`;
        }
      } catch {}
      return "";
    }
    function audioAlertMarkup() {
      return '<p class="muted" data-pa-alert aria-live="polite">' + escapeHtml(audioAlertText()) + '</p>';
    }
    function reportAudioError(error, label) {
      const code = error?.code || error?.error || error?.name;
      let reason = "playback failed";
      if (["not-allowed", "NotAllowedError"].includes(code)) reason = "the device blocked playback";
      else if (code === "FEMALE_VOICE_UNAVAILABLE") reason = "select or install a female English voice on this device";
      else if (code === "PLAYBACK_TIMEOUT") reason = "playback timed out";
      else if (["UNAVAILABLE", "voice-unavailable", "language-unavailable", "synthesis-unavailable"].includes(code)) reason = "the device voice was unavailable";
      else if (["AUDIO_SESSION_ERROR", "audio-busy", "audio-hardware"].includes(code)) reason = "the audio output was unavailable";
      const message = `${label} — ${reason}.`;
      const at = Date.now();
      try { sessionStorage.setItem(logStorageKey() + ":pa-alert", JSON.stringify({at, message})); } catch {}
      const detail = document.querySelector("[data-pa-alert]");
      if (detail) detail.textContent = audioAlertText();
      if (lastAudioError?.message === message && at - lastAudioError.at < 3000) return;
      lastAudioError = {message, at};
      toast(message, 5000);
    }
    function toast(message, duration = 2200) {
      const el = $("#toast");
      el.textContent = message;
      el.classList.add("show");
      clearTimeout(toast.timer);
      toast.timer = setTimeout(() => el.classList.remove("show"), duration);
    }
    function formatMs(ms) {
      const total = Math.max(0, Math.ceil(ms / 1e3));
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    }
    function spokenDuration(ms) {
      const total = Math.max(0, Math.ceil(ms / 1e3));
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      const parts = [];
      if (minutes) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
      if (seconds) parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
      return parts.join(" and ") || "zero seconds";
    }
    function route(name, pageKey) {
    operatorShell?.close();
    if (!playerController && state.authMode === 'member' && !state.startRole && state.route === 'role-choice' && name !== 'role-choice') state.startRole = 'overview';
    if (name === 'command-home') {
      if (state.route !== name) homeCalendar = null;
      if (typeof pageKey === 'string') selectHomePage(pageKey);
    }
    if (playerController && ["field-hub", "all-events", "event-library", "role-choice", "leagues", "league-home", "staff", "join-staff"].includes(name)) name = "match-control";
      if (name !== "all-events") venueEventNode = null;
      if (name !== "training-controller") controllerTraining.stop();
      if (state.event?.visibility === "DELETED" && !["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "field-bookings", "field-playlists", "match-control", "settings", "learning-center", "training-controller", "login", "join-staff"].includes(name)) {
        toast("Restore this listing from Deleted listings before opening its event tools.");
        name = "command-home";
      }
      stopFrame();
      if (name !== "live-controller") controllerAudio.cancelCountdown();
      if (modal.open) modal.close();
      if (name !== state.route) {
        deskFilter = "all";
        managerLeagueFilter = "";
        managerMatchFilter = "all";
      }
      state.route = name;
      save();
      render();
      if (!playerController && name === "field-hub") void fieldManager.load(true);
      if (!playerController && name === "settings" && state.authMode === "member") void fieldManager.load();
      if (!playerController && ["field-hub", "all-events", "event-library"].includes(name)) void organizerManager.load(true);
      if (["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "match-control"].includes(name)) {
        void refreshRemoteEvents();
        if (!playerController) void loadStaffMine();
      }
      if (name === "staff") void loadStaffManagement();
    }
    function nav(active) {
      return `<nav class="bottom-nav" aria-label="Primary navigation">
    <button data-route="command-home" class="${active === "command-home" ? "active" : ""}"><span>\u2302</span>Home</button>
    <button data-route="master-schedule" class="${active === "master-schedule" ? "active" : ""}"><span>\u25A4</span>Schedule</button>
    <button data-route="live-controller" class="${active === "live-controller" ? "active" : ""}"><span>\u25C9</span>Control</button>
    <button data-route="settings" class="${active === "settings" ? "active" : ""}"><span>\u2699</span>Settings</button>
  </nav>`;
    }
    function topbar(title, back = "event-dashboard") {
      return `<header class="topbar"><button class="icon-btn" data-route="${back}" aria-label="Back">&#8592;</button><h1>${escapeHtml(title)}</h1>${connectionStatusButton()}</header>`;
    }
    let unmountFieldPlaylists;
    let playlistOwner;
    let bookingsOwner = '', bookingScope = null;
  async function renderBookings() {
    if (playerController || state.authMode !== 'member' || !ndaApproved) return route('settings');
    const owner = state.ownerUserId + ':' + accountGeneration;
    if (bookingsOwner === owner && app.querySelector('[data-booking-desk]')) return;
    page('<div class="bk" data-booking-desk><p role="status">Loading bookings…</p></div>', 'command-home', 'command-screen field-manager-screen');
    const host = app.querySelector('[data-booking-desk]');
    if (!host) return;
    bookingsOwner = owner;
    const preferred = bookingScope || {all:!!operatorShell,type:state.startRole === 'league' ? 'LEAGUE' : 'FIELD',id:fieldManager.snapshot().selected};
    bookingScope = null;
    try {
      const { mountFieldBookings } = await import('./field-bookings.js?v=operator-1');
      if (!host.isConnected || bookingsOwner !== owner) return;
      await mountFieldBookings(host,requestFieldData,preferred,() => deskScheduleItems(state).map(({event}) => ({...event, day:deskDate(event)?.raw,time:event.startTime || ''})), async agreement => {
        await refreshRemoteEvents();
        if (!host.isConnected) return;
        const selected = state.remoteEvents.find(event => event.id === agreement.eventId);
        if (!selected) throw Error('Tournament setup is unavailable. Refresh and try again.');
        await activateRemoteEvent(selected, {openControl:false, leagueTask:'setup', hostAgreement:agreement});
      });
    } catch {
      if (host.isConnected) {
        bookingsOwner = '';
        host.innerHTML = '<p role="alert">Could not open bookings.</p><button type="button" data-route="field-bookings">Try again</button>';
      }
    }
  }
  async function renderFieldPlaylists() {
      if (playerController || state.authMode !== 'member' || !ndaApproved) return route('settings');
      const owner = state.ownerUserId + ':' + accountGeneration;
      if (playlistOwner === owner && app.querySelector('[data-field-playlists]')) return;
      page('<div class="field-playlists" data-field-playlists><p role="status">Loading anthems…</p></div>', 'settings', 'command-screen field-manager-screen');
      const host = app.querySelector('[data-field-playlists]');
      if (!host) return;
      playlistOwner = owner;
      try {
        const { mountFieldPlaylists } = await import('./field-playlists.js');
        if (host.isConnected && playlistOwner === owner) unmountFieldPlaylists = mountFieldPlaylists(host, requestFieldData, escapeHtml, fieldManager.snapshot().hub?.owned);
      } catch {
        if (host.isConnected) {
          playlistOwner = null;
          host.innerHTML = '<p role="alert">Could not load field playlists.</p><button class="secondary" data-route="field-playlists">Retry</button>';
        }
      }
    }
    const breakMusic = createBreakMusic({
    getContext: ensureAudio,
    load: (event, field) => requestFieldData('/api/game-time/player/break-music?' + new URLSearchParams({event, field})),
    loadHls: async () => {
      const url = new URL('/game-time/field-playlists/player.mjs', window.location.href);
      return (await import(url.href)).default;
    }
  });
  let returningToField = false, nativeInactive = false;
  function suspendFieldAudio() {
    returningToField = true;
    breakMusic.suspend();
  }
  function restoreFieldAudio() {
    if (!returningToField || nativeInactive || document.hidden || ndaGatePromise || !ndaApproved) return;
    returningToField = false;
    if (state.route !== 'live-controller' || !venueOperator()) {
      breakMusic.clear();
      breakMusic.recover();
      return;
    }
    // Reacquire the iOS audio session, then use the current anchored clock.
    const generation = accountGeneration;
    const resume = () => {
      if (document.hidden || returningToField) return;
      if (generation !== accountGeneration) breakMusic.clear();
      syncBreakMusic();
      breakMusic.recover();
    };
    if (window.Capacitor?.isNativePlatform?.()) void unlockCueAudio().then(resume,resume);
    else resume();
  }
  function syncBreakMusic() {
    if (nativeInactive || document.hidden || ndaGatePromise) return;
    if (state.route !== 'live-controller' || !venueOperator()) { breakMusic.clear(); return; }
    if (returningToField) { restoreFieldAudio(); return; }
    const c = state.controller;
    const field = state.event.fieldId || state.event.matchTerms?.fieldId || '';
    breakMusic.sync(state.activeEventId, field, state.event.source === 'local', c.phase,
      c.activeAnchor?.kind === 'break' ? anchoredRemaining(c.activeAnchor) : c.breakMs);
  }
  document.addEventListener('click', () => {
    if (state.route === 'live-controller' && venueOperator()) {
      breakMusic.unlock();
      if (!window.Capacitor?.isNativePlatform?.()) void unlockCueAudio();
    }
  }, true);
  window.addEventListener('pagehide', suspendFieldAudio);
  window.addEventListener('pageshow', restoreFieldAudio);
  if (window.Capacitor?.isNativePlatform?.()) {
    void App.addListener('appStateChange', ({isActive}) => {
      nativeInactive = !isActive;
      if (isActive) restoreFieldAudio();
      else suspendFieldAudio();
    }).catch(() => {});
  }
    let unmountVenueAudio;
    function venueOperator() {
      if (!state.authenticated || !ndaApproved || state.authMode !== "member" ||
          !state.member?.id || state.member.id !== state.ownerUserId) return false;
      if (state.route === "settings" && !playerController &&
          (fieldManager.snapshot().hub?.owned?.length || organizerManager.context().leagues.length)) return true;
      if (!["settings", "live-controller"].includes(state.route) || !state.controller?.activeMatch ||
          !state.activeEventId || state.event?.id !== state.activeEventId ||
          state.event.visibility === "DELETED" || controllerEditingLocked()) return false;
      return state.event.source === "local" || state.remoteEvents.some(event => event.id === state.activeEventId);
    }
    let operatorPage = "", boardRevision = 0;
    const operatorShell = playerController ? null : createManagerShell({
      context: () => ({
        member: state.member, stamp: accountGeneration + ':' + state.ownerUserId,
        route: state.route, selected: operatorPage, scopes: homeScopes(), fields:fieldManager.snapshot().hub?.fields || [],
        today: localDateValue(), events:deskScheduleItems(state,'events'), staff:staffMineView?.active,
        posts:fieldManager.snapshot().hub?.posts || [],
        active:!!(state.session?.active && state.controller?.activeMatch && controllerMatchesProduct(state.event) && state.event?.visibility !== 'DELETED'),
        label:state.session?.label || state.event?.name || 'Current match',
        error:organizerManager.snapshot().error || fieldManager.snapshot().error || remoteEventsError
      }),
      request:requestFieldData, route, toast,
      calendar:(scope, current)=>readHomeCalendar(requestFieldData,scope,current),
      posted: key => {
      boardRevision++;
      route('command-home',operatorPage === 'all' ? 'all' : key);
    },
    createLeague: () => {
        route('event-library');
        const create = app.querySelector('[data-org-action="league"]');
        if (organizerManager.snapshot().form === 'program') {toast('Finish or cancel the existing draft before creating a league.');return;}
        if (!organizerManager.snapshot().form) create?.click();
        app.querySelector('[data-org-form]')?.scrollIntoView({block:'start'});
      },
      createVenue: () => {
        fieldManager.snapshot().mode = "claim";
        route('field-hub');
        app.querySelector('#fmClaimForm')?.scrollIntoView({block:'start'});
      },
      createEvent: scope => {
        if (scope.type==='LEAGUE') return showNewEventSetup({organizerType:'LEAGUE',organizerId:scope.id,competitionType:'RANKED',eventScope:'ONE_OFF'});
        const manager=fieldManager.snapshot();
        if (!manager.hub?.owned.some(f=>f.id===scope.id)) return toast("Choose a verified venue.");
        if (manager.selected!==scope.id) Object.assign(manager,{selected:scope.id,mode:'',editing:null,draft:null,preview:false});
        beginVenueEvent();
      }
    });
    function page(content, active, className = "") {
      if (state.authenticated || state.route === "live-controller") loginMusic?.pause();
      if (state.route !== 'live-controller' || !venueOperator()) breakMusic.clear();
      unmountFieldPlaylists?.();
      unmountFieldPlaylists = null;
      playlistOwner = null;
      unmountVenueAudio?.();
      unmountVenueAudio = null;
      if (startupLoading) {
        if (!ndaGatePromise) controllerLoading();
        return;
      }
      if (state.authenticated && !ndaApproved) {
        if (!ndaGatePromise) void ensureControllerNda().then((ok) => {
          if (ok) render();
        });
        return;
      }
      const desk = !playerController && state.authenticated && state.route !== "login" && !className.includes("arena-screen");
      if (playerController) {
        content = content.replaceAll("Event overview", "Match setup").replaceAll("Live Controller", "Match Controller");
      }
      const chooser = desk && state.route === "role-choice";
      const ui = desk && state.authMode === 'member' && operatorShell;
      if (operatorShell) operatorShell.sync(Boolean(ui));
      const pageDocument = app.ownerDocument;
      pageDocument.body?.classList.toggle("event-desk", desk);
      pageDocument.querySelector('meta[name="theme-color"]')?.setAttribute("content", desk ? "#0b1e39" : "#07070c");
      const eventNavigation = desk && !chooser && state.activeEventId && !["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "field-bookings", "field-playlists", "match-control", "settings", "learning-center", "training-controller", "join-staff", "leagues", "league-home"].includes(state.route) ? `<nav class="desk-event-nav" aria-label="Current event"><button type="button" data-route="event-dashboard"${state.route === "event-dashboard" ? ' aria-current="page"' : ""}>Overview</button><button type="button" data-route="master-schedule"${state.route === "master-schedule" ? ' aria-current="page"' : ""}>Schedule</button><button type="button" data-route="live-controller">Open controller</button></nav>` : "";
      app.innerHTML = `<div class="app-shell${desk ? " event-desk-shell" : ""}">${ui ? ui.header() : desk ? deskHeader(state) : ""}<section class="screen ${className}${desk ? " event-desk-screen" : ""}">${className.includes("arena-screen") ? "" : connectionNotice()}${eventNavigation}${playerController ? "" : learning.tourView(state.route)}${content}</section>${ui ? ui.footer() : desk && !chooser ? deskNavigation(state.route==="account-activity"?"settings":state.route, true) : !desk && active ? nav(active) : ""}</div>`;
      if (ui) ui.mount(app);
      if (desk && state.event?.hostAgreementId && ['fields','teams','schedule-builder','publishing','event-dashboard'].includes(state.route)) {
      const league = state.event.registrationProfile?.leagueId;
      const slot = app.querySelector('.desk-event-nav');
      if (league && slot) slot.insertAdjacentHTML('afterend','<div class="ha-setup-host"><span><strong>'+escapeHtml(state.event.venue)+'</strong> · '+escapeHtml(state.event.hostArea || 'Whole venue')+' · '+escapeHtml(state.event.startDate)+'</span><button type="button" data-route="field-bookings" data-booking-league="'+escapeHtml(league)+'" data-booking-agreement="'+escapeHtml(state.event.hostAgreementId)+'">Host agreement</button></div>');
    }
    if (desk && state.authMode === 'member' && ['field-hub','event-library'].includes(state.route)) {
      const screen = app.querySelector('.screen');
      screen?.insertAdjacentHTML('afterbegin','<button type="button" class="bk-shortcut" data-route="field-bookings">Calendar &amp; bookings</button>');
    }
    if (venueOperator()) {
        const settingsOnly = state.route === "settings";
        const target = settingsOnly ? app.querySelector(".screen .card") : app.querySelector("[data-prematch-focus]") || app.querySelector(".arena-header");
        if (target) {
          const host = document.createElement("div");
          target.after(host);
          unmountVenueAudio = mountVenueAudio(host, {
            authorized: venueOperator, settingsOnly,
            native: Capacitor.getPlatform() === "ios" ? PBNControllerAudio : null,
            onMusic: value => breakMusic.level(value),
            testBuzzer: () => controllerAudio.testBuzzer()
          });
        }
      }
      if (!playerController) learning.afterRender(state.route);
    }
    const pageDefinitions = {
      "login": renderLogin,
      "role-choice": renderRoleChoice,
      "command-home": renderCommandHome,
    "account-activity": renderCommandHome,
      "all-events": renderCommandHome,
      "event-library": renderCommandHome,
      "scrimmage-library": renderCommandHome,
      "field-hub": renderFieldHub,
      "field-playlists": renderFieldPlaylists,
    "field-bookings": renderBookings,
      "match-control": renderMatchControl,
      "learning-center": () => page(learning.hub(), "settings", "command-screen field-manager-screen"),
      "training-controller": renderControllerTraining,
      "join-staff": renderStaffJoin,
      "leagues": renderLeagues,
      "league-home": renderLeagueHome,
      "event-dashboard": renderDashboard,
      "event-settings": renderEventSettings,
      "schedule-builder": renderScheduleBuilder,
      "master-schedule": renderMasterSchedule,
      "live-controller": renderController,
      "standings": renderStandings,
      "playoffs": renderPlayoffs,
      "teams": renderTeams,
      "divisions": renderDivisions,
      "fields": renderFields,
      "staff": renderStaff,
      "activity": renderActivity,
      "publishing": renderPublishing,
      "settings": renderSettings
    };
    function render() {
      if (startupLoading) {
        if (!ndaGatePromise) controllerLoading();
        return;
      }
      if (state.authenticated && !ndaApproved) {
        if (!ndaGatePromise) void ensureControllerNda().then((ok) => {
          if (ok) render();
        });
        return;
      }
      if (!playerController && state.authMode === 'member' && ndaApproved && !state.startRole && homeScopes().length) {
        state.startRole = 'overview';
        if (state.route === 'role-choice') state.route='command-home';
      }
      if (!playerController && state.authenticated && ndaApproved && !state.startRole && !state.session?.active && !state.controller?.activeAnchor && ["command-home", "all-events", "event-library", "scrimmage-library", "account-activity", "field-hub", "match-control", "role-choice"].includes(state.route)) {
        state.route = "role-choice";
        save();
      }
      (pageDefinitions[state.route] || renderLogin)();
    }
    function renderRoleChoice() {
      if (playerController) return renderPlayerMatchControl();
      page(fieldWelcomeView(), null, "command-screen fm-role-choice-screen");
      bindFieldWelcome(app.querySelector(".fm-welcome"));
    }
    function renderLogin() {
      startLoginMusic();
      const signIn = authView === "sign-in";
      page(`<div class="auth-screen"><section class="auth-card"><div class="auth-logo"><img src="/nda-brand/game-time-logo.png" alt="PBN Game Time" style="width:260px;max-width:100%"><small>FIELD MANAGER</small></div><h1>${signIn ? "SIGN IN TO YOUR ACCOUNT" : "CREATE YOUR PBN ACCOUNT"}</h1><p class="auth-intro">${signIn ? "Manage your fields and leagues, or run a match with your PBN account." : "Create one free account for PBN Game Time and PBNetwork.tv."}</p>
    <form id="${signIn ? "signInForm" : "signUpForm"}" class="auth-form">
      ${signIn ? "" : `<div class="auth-name-row"><div class="field"><label>First name</label><input id="authFirstName" autocomplete="given-name" required maxlength="40"></div><div class="field"><label>Last name</label><input id="authLastName" autocomplete="family-name" required maxlength="40"></div></div>`}
      <div class="field"><label>Email</label><input id="authEmail" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required></div>
      <div class="field"><label>Password</label><input id="authPassword" type="password" autocomplete="${signIn ? "current-password" : "new-password"}" placeholder="Enter your password" minlength="8" required></div>
      ${signIn ? "" : `<div class="field"><label>Confirm password</label><input id="authConfirmPassword" type="password" autocomplete="new-password" minlength="8" required></div><label class="terms-check"><input id="authTerms" type="checkbox" required><span>I agree to the <a href="https://www.pbnetwork.tv/legal/terms" target="_blank">Terms</a> and <a href="https://www.pbnetwork.tv/legal/privacy" target="_blank">Privacy Policy</a>.</span></label>`}
      <p id="authError" class="auth-error" role="alert">${escapeHtml(loginNotice)}</p>
      <button class="auth-submit" type="submit" ${authBusy ? "disabled" : ""}>${authBusy ? "Please wait\u2026" : signIn ? "Sign in" : "Create account"}</button>
    </form>
    <p class="auth-switch-copy">${signIn ? "Need a free account?" : "Already have an account?"} <button data-action="toggle-auth">${signIn ? "Sign up" : "Sign in"}</button></p>
  </section></div>`, null);
    }
    let venueEventNode = null;
    function beginVenueEvent() {
      const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
      if (!field) return;
      const user = state.ownerUserId;
      const editor = window.venueEventEditor.open({
        user,
        field,
        remoteDraft: manager.hub.eventDrafts?.[field.id],
        context: organizerManager.context,
        preferredLeague: guideNode?.dataset.route && guideKey === [accountGeneration, state.member?.id, field.id].join(":") ? guideNode.guideStatus().leagueId : "",
        profileFor: defaultRegistrationProfile,
        leave: () => {
          venueEventNode = null;
          route("all-events");
        },
        finish: () => {
          if (state.ownerUserId !== user) return;
          delete manager.hub.eventDrafts[field.id];
          if (venueEventNode === editor) venueEventNode = null;
          if (state.route === "all-events") renderCommandHome();
          void fieldManager.load(true);
          void refreshRemoteEvents();
          toast("Event published to the community and map.");
        }
      });
      venueEventNode = editor;
      route("all-events");
    }
    window.addEventListener("venue-compose-event", () => {
      const home = app.querySelector('[data-venue-home]');
      if (home?.dataset.workspaceType === 'LEAGUE') {
        const id = home.dataset.venueHome;
        if (organizerManager.context().leagues.some(league => league.id === id))
          showNewEventSetup({ organizerType:'LEAGUE', organizerId:id, competitionType:'RANKED', eventScope:'ONE_OFF' });
        return;
      }
      if (!home || home.dataset.venueHome === fieldManager.snapshot().selected) beginVenueEvent();
    });

  let homeCalendar = null;
  function homeScopes() {
    const context = organizerManager.context();
    const venues = fieldManager.snapshot().hub?.owned ?? context.fields;
    return [...venues.map(item => ({type:'FIELD', id:item.id, name:item.name, logoUrl:item.logoUrl})),
      ...context.leagues.map(item => ({type:'LEAGUE', id:item.id, name:item.name, logoUrl:item.logoUrl}))];
  }
  function homePreference() { return 'pbn:home-workspace:' + state.ownerUserId; }
  function selectHomePage(key) {
    const scopes = homeScopes();
    if (key !== 'all' && !scopes.some(s => s.type + ':' + s.id === key)) return;
    operatorPage = key;
    homeCalendar = null;
    try { localStorage.setItem(homePreference(), key); } catch {}
  }
  app.addEventListener('change', event => {
    if (!event.target.matches('[data-home-picker]')) return;
    selectHomePage(event.target.value);
    renderWorkspaceHome();
  });
  function renderWorkspaceHome() {
    const scopes = homeScopes();
    let preferred = operatorPage;
    if (!preferred) try { preferred = localStorage.getItem(homePreference()); } catch {}
    const selected = scopes.find(item => item.type + ':' + item.id === preferred);
    const allPages = scopes.length > 1 && (preferred === 'all' || (!selected && state.startRole === 'overview'));
    if (operatorShell && (allPages || !scopes.length)) {
      operatorPage = allPages ? 'all' : '';
      homeCalendar = null;
      page(gameDayLaunch()+operatorShell.home(), 'command-home', 'command-screen field-manager-screen operator-home-screen');
      return;
    }
    const scope = selected || scopes.find(item => item.type === (state.startRole === 'league' ? 'LEAGUE' : 'FIELD')) || scopes[0];
    operatorPage = scope ? scope.type + ':' + scope.id : '';
    const manager = fieldManager.snapshot();
    if (scope?.type === 'FIELD' && manager.selected !== scope.id && manager.hub?.owned.some(f=>f.id===scope.id)) {
      Object.assign(manager,{selected:scope.id,mode:'',editing:null,draft:null,preview:false});
    }
    const key = scope && JSON.stringify([accountGeneration, state.ownerUserId, scope.type, scope.id]);
    if (scope && homeCalendar?.key !== key) {
      const record = homeCalendar = {key};
      const current = () => homeCalendar === record && state.route === 'command-home' && key === JSON.stringify([accountGeneration,state.ownerUserId,scope.type,scope.id]);
      readHomeCalendar(requestFieldData, scope, current).then(value => { record.value = value; })
        .catch(() => { record.value = {error:true}; }).finally(() => {
          if (current() && !modal.open) renderWorkspaceHome();
        });
    }
    page(gameDayLaunch()+workspaceHome({scopes,scope,calendar:scope && homeCalendar?.value,events:state.remoteEvents || [],
      today:localDateValue(),role:state.startRole,staff:staffMineView,session:state.session,generation:accountGeneration+"-"+boardRevision,
      ownerError:organizerManager.snapshot().error || fieldManager.snapshot().error,eventsError:remoteEventsError}),
      'command-home','command-screen field-manager-screen');
  }

  function renderCommandHome() {
    if (!playerController && state.route==="command-home" && state.authMode==="member") return renderWorkspaceHome();
      if (playerController) return renderPlayerMatchControl();
      if (state.route === "all-events") {
        const manager = fieldManager.snapshot();
        if (venueEventNode) {
          if (app.contains(venueEventNode)) return;
          page("<div data-event-wizard></div>", "command-home", "command-screen field-manager-screen");
          app.querySelector("[data-event-wizard]")?.append(venueEventNode);
          return;
        }
        const draft = manager.selected && window.venueEventEditor.read(state.ownerUserId, manager.selected, manager.hub?.eventDrafts?.[manager.selected]);
        const localEvents = (manager.hub?.posts || []).filter((post) => post.fieldId === manager.selected && post.kind === "EVENT" && post.state === "PUBLISHED" && Date.parse(post.endsAt) > Date.now()).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)));
        const venueListings = localEvents.map((post) => '<article class="fm-post"><div><h3>' + escapeHtml(post.title) + "</h3><p>" + escapeHtml((post.eventType || "Venue event") + " \xB7 " + new Date(post.startsAt).toLocaleString()) + '</p></div><a class="secondary" href="https://www.pbnetwork.tv/game-time/fields/' + encodeURIComponent(post.fieldId) + "?post=" + encodeURIComponent(post.id) + '">View event</a></article>').join("");
        const fieldTools = manager.selected ? organizerManager.fieldView(manager.selected) : "";
        const rows = deskItems(state, "events");
        const content = rows.map((row) => row.local ? renderSavedSession(row.id, row.workspace) : renderRemoteEventSummary(row.event)).join("");
        const status = remoteEventsError ? escapeHtml(remoteEventsError) : remoteEventsLoading ? "Loading events\u2026" : rows.length || localEvents.length ? "" : "No events scheduled.";
        return page(gameDayLaunch()+'<section class="fm-workspace"><div class="desk-page-heading"><h1>Events</h1><button type="button" class="primary" data-action="schedule-field-event">' + (draft ? "Resume event draft" : "Schedule an event") + '</button></div><section class="fm-panel"><p role="status">' + status + "</p>" + venueListings + content + "</section>" + (fieldTools ? "<details><summary>Venue tournament tools</summary>" + fieldTools + "</details>" : "") + "</section>", "command-home", "command-screen field-manager-screen");
      }
      if (state.route === "event-library") return page(organizerManager.leaguesView(), "command-home", "command-screen field-manager-screen");
      const view = state.route === "scrimmage-library" ? "scrimmages" : "dashboard";
      if (!calendarDate(deskCalendar.selectedDate)) deskCalendar.selectedDate = initialCalendarDate(deskScheduleItems(state));
      const sameView = app.querySelector("[data-desk-view]")?.dataset.deskView === view;
      const scroll = sameView ? app.querySelector(".app-shell")?.scrollTop || 0 : 0;
      page(companionHomeView({ state, staff: staffMineView, loading: remoteEventsLoading, error: remoteEventsError, eventSummary: renderRemoteEventSummary, savedSummary: renderSavedSession, listingBusy: Boolean(listingMutation), view, filter: deskFilter, calendar: deskCalendar, manager: fieldManager.snapshot(), leagueFilter: managerLeagueFilter }), "command-home", "command-screen");
      if (scroll && app.querySelector(".app-shell")) app.querySelector(".app-shell").scrollTop = scroll;
    }
    function renderSavedSession(eventId, workspace) {
      const session = workspace.session || {};
      const controller = workspace.controller;
      const match = session.active ? controller?.activeMatch : null;
      const label = session.type === "scrimmage" ? "Scrimmage" : workspace.event.source === "PBN" ? "PBN event" : "Saved on this device";
      const details = match ? `${match.leftTeam} ${match.leftScore} \u2013 ${match.rightScore} ${match.rightTeam} \xB7 ${formatMs(controller.gameMs)} remaining` : [workspace.event.date, workspace.event.venue].filter(Boolean).join(" \xB7 ");
      return deskEventRow({ event: { ...workspace.event, name: session.label || workspace.event.name }, attributes: `data-action="resume-saved-session" data-event-id="${escapeHtml(eventId)}"`, details: match ? details : [deskDate(workspace.event)?.label, deskTime(workspace.event.startTime), workspace.event.venue].filter(Boolean).join(" \xB7 "), label: match ? "Resume" : "Continue setup", note: label + (controller?.phase?.endsWith("PAUSED") ? " \xB7 Paused" : "") }) + deleteResourceButton("LOCAL", eventId, session.label || workspace.event.name, permanentDelete.busy);
    }
    function renderRemoteEventSummary(event, label = "Manage") {
      const settings = state.eventWorkspaces?.[event.id]?.event?.controllerSettings;
      const details = !eventSettingsLocked(event) && settings ? settings : event;
      return deskEventRow({ event: { ...event, ...details }, attributes: `data-action="open-remote-event" data-event-id="${escapeHtml(event.id)}"`, details: [deskDate(details)?.label, deskTime(details.startTime), details.venue, details.format].filter(Boolean).join(" \xB7 "), label }) + (state.route === "match-control" ? eventListingControls((state.remoteSetups || []).find((item) => item.id === event.id), permanentDelete.busy) : "");
    }
    function renderLeagues() {
      state.route = "event-library";
      renderCommandHome();
    }
    function renderLeagueHome() {
      state.route = "event-library";
      renderCommandHome();
    }
    function eventCodeControl() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      if (typeof code !== "string" || !/^[A-Z0-9]{6}$/.test(code)) return "";
      return `<div class="button-row"><strong>Event code <span>${code}</span></strong><button class="secondary" type="button" data-action="copy-event-code" aria-label="Copy event code">Copy code</button><button class="secondary" type="button" data-action="share-staff-invite">Share staff link</button></div>`;
    }
    async function copyEventCode() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        toast("Event code copied.");
      } catch {
        toast("Could not copy. You can enter the displayed code on another Controller.");
      }
    }
    function renderStaffJoin() {
      page(topbar("Join Event Staff", "command-home") + staffJoinView({ view: staffPreview, code: staffCode, day: staffDay, error: staffError, busy: staffBusy }), "command-home");
    }
    async function lookupStaffEvent(input2, day = null, quiet = false) {
      if (staffBusy) return;
      const lookup = ++staffLookup, generation = accountGeneration;
      staffCode = input2.trim();
      staffDay = day;
      staffError = "";
      if (!quiet) staffPreview = null;
      if (!/^[a-z0-9]{6}(?:-\((sun|mon|tue|wed|thu|fri|sat)\))?$/i.test(staffCode)) {
        staffError = "Enter the six-character event code.";
        return renderStaffJoin();
      }
      staffBusy = true;
      if (!quiet) renderStaffJoin();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) {
          pendingStaffInvite = { code: staffCode, day };
          route("login");
          return;
        }
        const params = new URLSearchParams({ code: staffCode });
        if (day) params.set("day", day);
        const event = await authRequest("/api/game-time/player/staff/join?" + params, {}, session.token);
        if (lookup === staffLookup && generation === accountGeneration) {
          staffPreview = event;
          staffPreview.receivedAt = Date.now();
          staffDay = event.selectedDay;
        }
      } catch (error) {
        if (lookup === staffLookup && generation === accountGeneration) staffError = error.message || "Could not find the event. Retry the connection.";
      } finally {
        if (lookup === staffLookup && generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    function resumeStaffInvite() {
      if (!staffAuthReady || !pendingStaffInvite || state.authMode !== "member") return false;
      const { code, day } = pendingStaffInvite;
      pendingStaffInvite = null;
      route("join-staff");
      staffInviteOpening = lookupStaffEvent(code, day);
      return true;
    }
    function openStaffInvite(url) {
      const origin2 = isHostedController() ? window.location.origin : void 0;
      const eventId = controllerEventFromLink(url, origin2);
      if (eventId) {
        pendingEventId = eventId;
        void resumeEventHandoff();
        return;
      }
      const invite = staffInviteFromLink(url, origin2);
      if (invite) {
        pendingStaffInvite = invite;
        resumeStaffInvite();
      }
    }
    async function shareStaffInvite() {
      const code = state.event?.canViewEventCode === true ? state.event.eventCode : null;
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session) || !code) return;
        await authRequest("/api/game-time/player/staff/share", { method: "POST", body: JSON.stringify({ code }) }, session.token);
        const url = staffInviteLink(code, staffManagement?.selectedDay || null);
        modalBody.innerHTML = `<h2>Share staff link</h2><div class="field"><label for="staffShareUrl">Invite link</label><input id="staffShareUrl" value="${escapeHtml(url)}" readonly></div><div class="button-row"><button type="button" class="primary" data-action="send-staff-invite">${navigator.share ? "Share link" : "Copy link"}</button><button class="secondary" value="cancel">Close</button></div>`;
        if (!modal.open) modal.showModal();
      } catch (error) {
        if (error.name !== "AbortError") toast(error.message || "Could not share the staff link.");
      }
    }
    async function sendStaffInvite() {
      const link = $("#staffShareUrl");
      if (!link) return;
      try {
        if (navigator.share) await navigator.share({ title: "Join Event Staff", url: link.value });
        else {
          await navigator.clipboard.writeText(link.value);
          toast("Staff link copied.");
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          link.select();
          toast("Select and copy the staff link.");
        }
      }
    }
    async function copyStaffDayLink() {
      if (!staffPreview) return;
      try {
        await navigator.clipboard.writeText(staffInviteLink(staffPreview.code, staffDay));
        toast("Staff link copied.");
      } catch {
        toast("Could not copy the staff link.");
      }
    }
    async function loadStaffManagement(day = null) {
      if (state.event?.source !== "PBN") return;
      const eventId = state.activeEventId, generation = accountGeneration;
      staffManagementBusy = true;
      staffManagementError = "";
      if (state.route === "staff") renderStaff();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to manage event staff.");
        const params = new URLSearchParams({ eventId });
        if (day) params.set("day", day);
        const [view] = await Promise.all([authRequest("/api/game-time/player/staff/session?" + params, {}, session.token), loadVenueDirectory()]);
        if (generation !== accountGeneration || state.activeEventId !== eventId) return;
        staffManagement = view;
        state.staff = (view.roster || []).filter((person) => person.leftAt === null).map((person) => ({ name: person.name, role: view.roles.find((role) => role.id === person.roleId)?.name || person.roleId }));
      } catch (error) {
        if (generation === accountGeneration) staffManagementError = error.message;
      } finally {
        if (generation === accountGeneration && state.activeEventId === eventId) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function configureStaff(form) {
      if (staffManagementBusy || !staffManagement) return;
      const input2 = {
        eventId: state.activeEventId,
        day: staffManagement.selectedDay,
        fieldId: form.querySelector("#staffField").value,
        timezone: form.querySelector("#staffTimezone").value,
        rate: Number(form.querySelector("#staffRate").value),
        roles: [...form.querySelectorAll('[name="staffRole"]:checked')].map((input22) => input22.value)
      };
      staffManagementBusy = true;
      staffManagementError = "";
      renderStaff();
      const generation = accountGeneration;
      try {
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/configure", { method: "POST", body: JSON.stringify(input2) }, session?.token);
        if (generation === accountGeneration && state.activeEventId === input2.eventId) {
          staffManagement = view;
          toast("Staffing is open. Share the event code with your crew.");
        }
      } catch (error) {
        if (generation === accountGeneration) staffManagementError = error.message;
      } finally {
        if (generation === accountGeneration) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function claimStaffRole(roleId) {
      if (staffBusy || !staffPreview?.configured || !staffDay) return;
      const code = staffPreview.code, day = staffDay, generation = accountGeneration, key = [code, day, roleId].join("/");
      if (staffRoleRequest?.key !== key) staffRoleRequest = { key, requestId: crypto.randomUUID() };
      const requestId = staffRoleRequest.requestId;
      staffBusy = true;
      staffError = "";
      renderStaffJoin();
      try {
        const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15e3, maximumAge: 0 });
        const location2 = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp };
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/claim", { method: "POST", body: JSON.stringify({ code, day, roleId, requestId, location: location2 }) }, session?.token);
        if (generation !== accountGeneration) return;
        staffRoleRequest = null;
        if (staffCode.toUpperCase() === code && staffDay === day) staffPreview = view;
        toast("Role claimed. Work time starts with the event.");
        if (!playerController) void loadStaffMine();
        void refreshRemoteEvents();
      } catch (error) {
        if (generation === accountGeneration) staffError = /permission|denied|location/i.test(error.message) ? "Allow Precise Location and visit the field to claim this role." : error.message;
      } finally {
        if (generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    async function leaveStaffRole(shiftId) {
      if (staffBusy) return;
      const generation = accountGeneration, code = staffPreview?.code, day = staffDay;
      staffBusy = true;
      staffError = "";
      renderStaffJoin();
      try {
        const session = await readSecureSession();
        await authRequest("/api/game-time/player/staff/leave", { method: "POST", body: JSON.stringify({ shiftId }) }, session?.token);
        if (generation !== accountGeneration) return;
        if (code) staffPreview = await authRequest("/api/game-time/player/staff/join?" + new URLSearchParams({ code, day }), {}, session.token);
        if (!playerController) await loadStaffMine();
        toast("Role finished. Earned Paintballs are in your GameTime account.");
      } catch (error) {
        if (generation === accountGeneration) staffError = error.message;
      } finally {
        if (generation === accountGeneration) {
          staffBusy = false;
          if (state.route === "join-staff") renderStaffJoin();
        }
      }
    }
    async function loadStaffMine() {
      const generation = accountGeneration;
      try {
        const session = await readSecureSession();
        if (hasMemberSession(session)) {
          const mine = await authRequest("/api/game-time/player/staff/mine", {}, session.token);
          if (generation === accountGeneration) {
            staffMineView = mine;
            if (!modal.open) {
              if (["command-home", "all-events", "event-library", "scrimmage-library", "account-activity"].includes(state.route)) renderCommandHome();
              else if (state.route === "match-control") renderMatchControl();
              else if (state.route === "field-hub") renderFieldHub();
            }
          }
        }
      } catch {
      }
    }
    async function openStaffController() {
      const eventId = staffPreview?.eventId || staffMineView?.active?.eventId;
      if (!eventId) return;
      pendingEventId = eventId;
      await resumeEventHandoff();
    }
    function showFinishStaffDay() {
      if (!staffManagement?.configured || staffManagement.endedAt) return;
      modalBody.innerHTML = `<h2>Finish this staff day?</h2><p>Close the roles for ${escapeHtml(staffManagement.selectedDay)} and add each worker\u2019s earned Paintballs to their GameTime account.</p><div class="button-row"><button class="secondary" value="cancel">BACK</button><button class="primary" type="button" data-action="confirm-finish-staff">FINISH &amp; PAY</button></div>`;
      modal.showModal();
    }
    async function finishStaffDay() {
      if (staffManagementBusy || !staffManagement) return;
      const input2 = { eventId: state.activeEventId, day: staffManagement.selectedDay }, generation = accountGeneration;
      staffManagementBusy = true;
      try {
        const session = await readSecureSession();
        const view = await authRequest("/api/game-time/player/staff/finish", { method: "POST", body: JSON.stringify(input2) }, session?.token);
        if (generation !== accountGeneration) return;
        staffManagement = view;
        modal.close();
        toast("Staff day finished. Earned Paintballs are paid.");
      } catch (error) {
        if (generation === accountGeneration) {
          staffManagementError = error.message;
          modal.close();
        }
      } finally {
        if (generation === accountGeneration) {
          staffManagementBusy = false;
          if (state.route === "staff") renderStaff();
        }
      }
    }
    async function resumeEventHandoff() {
      if (!pendingEventId || !staffAuthReady || state.authMode !== "member" || openingEventId) return;
      const eventId = pendingEventId, generation = accountGeneration;
      openingEventId = eventId;
      try {
        const session = await readSecureSession();
        if (!await loadRemoteEvents(session?.token)) throw Error(remoteEventsError || "GameTime could not load this event. Retry the connection.");
        if (generation !== accountGeneration) return;
        const event = state.remoteEvents.find((event2) => event2.id === eventId);
        if (!event) throw Error("This event is not ready for your Controller. Check the GameTime agreement or claim its Controller operator role.");
        pendingEventId = null;
        await activateRemoteEvent(event, { openControl: playerController });
      } catch (error) {
        if (generation === accountGeneration) toast(error.message);
      } finally {
        if (generation === accountGeneration) openingEventId = null;
      }
    }
    function connectionStatusButton() {
      if (state.pendingCreations?.[state.activeEventId]) return '<button type="button" class="companion-sync pending" data-action="publish-event"' + (publishingEvent ? " disabled" : "") + ">" + (publishingEvent ? "SAVING EVENT." : "RETRY SAVE") + "</button>";
      if (state.event?.source !== "PBN") return '<span class="companion-local">On this device</span>';
      const error = state.sync.error || state.sync.conflict;
      return `<button type="button" class="companion-sync${error ? " failed" : state.sync.pending ? " pending" : " saved"}" data-action="${state.sync.conflict ? "review-sync" : "retry-sync"}" aria-label="${state.sync.conflict ? "Review score conflict" : "Check GameTime connection"}">${state.sync.conflict ? "REVIEW SCORE" : error ? "RETRY SAVE" : state.sync.pending ? "SAVING\u2026" : state.sync.lastSync ? "GAMETIME \u2713" : "CONNECTING\u2026"}</button>`;
    }
    function connectionNotice() {
      const creation = state.pendingCreations?.[state.activeEventId];
      if (creation) return `<aside class="companion-notice" role="status"><span>${escapeHtml(creation.error || "Saving this event to GameTime.")}</span><button class="secondary" type="button" data-action="publish-event"${publishingEvent ? " disabled" : ""}>${publishingEvent ? "SAVING." : "RETRY SAVE"}</button></aside>`;
      if (!state.sync.storageError && (state.event?.source !== "PBN" || !state.sync.error && !state.sync.conflict)) return "";
      return `<aside class="companion-notice" role="status"><span>${escapeHtml(state.sync.storageError || state.sync.error || "Review the latest shared score.")}</span>${connectionStatusButton()}</aside>`;
    }
    async function retryControllerSync() {
      if (state.sync.conflict) return reviewSyncConflict();
      await restoreAuthSession();
      if (state.sync.pending || state.sync.inFlight) queueControllerSync();
      else await refreshRemoteEvents();
      if (!modal.open) render();
    }
    async function reviewSyncConflict() {
      const eventId = state.activeEventId, generation = accountGeneration;
      if (state.route === "live-controller" && state.sync.conflict) breakMusic.unlock();
      try {
        const path = "/api/game-time/player/controller/" + encodeURIComponent(eventId);
        const session = await readSecureSession();
        let saved = await authRequest(path, {}, session?.token);
        if (generation !== accountGeneration || state.activeEventId !== eventId) return;
        const batch = state.sync.inFlight;
        if (state.sync.conflict && batch && !state.event.coinChallenge && !saved?.coinResult &&
            saved?.operatorId === state.ownerUserId && saved.mutationId === batch.mutationId &&
            saved.revision === batch.revision + 1) {
          const { localVersion, ...command } = batch;
          let receipt;
          try {
            receipt = await authRequest(path, {
              method: "PUT", body: JSON.stringify({ ...command, verifyReceipt: true })
            }, session?.token);
          } catch (error) {
            if (error.status !== 409) throw error;
            saved = await authRequest(path, {}, session?.token);
          }
          if (generation !== accountGeneration || state.activeEventId !== eventId ||
              !state.sync.conflict || state.sync.inFlight?.mutationId !== batch.mutationId) return;
          if (receipt && receipt.revision === batch.revision + 1) {
            state.sync.revision = receipt.revision;
            state.sync.lastSync = now();
            state.sync.pending = (state.sync.localVersion || 0) === localVersion ? 0 : 1;
            state.sync.conflict = false;
            state.sync.error = null;
            delete state.sync.inFlight;
            remoteRevisions.set(eventId, receipt.revision);
            save();
            render();
            if (state.sync.pending) queueControllerSync();
            toast("Score is synced.");
            return;
          }
        }
        captureActiveEventWorkspace();
        conflictPreview = { eventId, generation, saved, local: clone(state.eventWorkspaces[eventId]) };
        const score = (controller) => {
          const match = controller?.activeMatch;
          return match ? `${match.leftTeam} ${match.leftScore} \u2014 ${match.rightScore} ${match.rightTeam}` : "No match started";
        };
        modalBody.innerHTML = `<h2>Review the shared score</h2><p>Another Controller saved a different version. Choose the score to continue with.</p><section class="card"><small>ON THIS DEVICE</small><p>${escapeHtml(score(state.controller))}</p><small>IN GAMETIME</small><p>${escapeHtml(score(saved?.snapshot?.controller))}</p></section><div class="button-row"><button class="primary" type="button" data-action="use-server-score">USE GAMETIME COPY</button>${!saved?.coinResult ? '<button class="secondary" type="button" data-action="use-local-score">USE THIS DEVICE</button>' : ""}<button class="secondary" value="cancel">BACK</button></div>`;
        modal.showModal();
      } catch (error) {
        toast(error.message || "Could not load the shared score. Retry the connection.");
      }
    }
    function resolveSyncConflict(useLocal) {
      const preview = conflictPreview;
      if (!preview || preview.generation !== accountGeneration || preview.eventId !== state.activeEventId) return;
      if(useLocal && preview.saved?.practiceEpoch && preview.saved.practiceEpoch!==preview.local.practiceEpoch)
        return toast("The owner changed this practice. Load the shared version.");
      state.eventWorkspaces[preview.eventId].recovery = clone(preview.local);
      delete state.eventWorkspaces[preview.eventId].recovery.recovery;
      if (!useLocal) {
        const workspace = preview.saved?.snapshot;
        if (!workspace) return toast("The shared event has no saved match. Use the device copy.");
        for (const key of ["league", "event", "divisions", "teams", "fields", "staff", "schedule", "standings", "scheduleDraft", "session"]) if (workspace[key] !== void 0) state[key] = clone(workspace[key]);
        state.controller = normalizeControllerState(clone(workspace.controller));
        if (preview.saved.coinResult) state.event.coinResult = preview.saved.coinResult;
      }
      state.sync = { ...clone(defaultState.sync), practiceEpoch:preview.saved?.practiceEpoch,revision: preview.saved?.revision ?? 0, lastSync: preview.saved?.savedAt || null, pending: useLocal ? 1 : 0, localVersion: useLocal ? 1 : 0 };
      remoteRevisions.set(preview.eventId, state.sync.revision);
      coinConfirmations.delete(preview.eventId);
      coinConfirming = false;
      conflictPreview = null;
      modal.close();
      save();
      render();
      if (useLocal) queueControllerSync();
    }
    function renderDashboard() {
      if (!controllerMatchesProduct(state.event)) return renderMatchControl();
      const next = nextScheduledMatch();
      const steps = eventSetupSteps().filter((step) => !playerController || step.route !== "staff");
      const complete = steps.filter((step) => step.done).length;
      const nextStep = steps.slice(0, 4).find((step) => !step.done);
      const actionLabel = nextStep ? { "event-settings": "Finish event details", teams: "Add teams & divisions", "schedule-builder": "Build match schedule", "master-schedule": "Review match schedule", fields: "Set up fields & pits" }[nextStep.route] || nextStep.title : next ? "Open Match Controller" : "Review match schedule";
      const actionRoute = nextStep?.route || "master-schedule";
      const publication = state.event.publishedToGameTime ? "Listed in GameTime" : "Private event";
      page(`${topbar(playerController ? "Match setup" : "Event Control", "command-home")}<section class="event-command-hero"><div><span class="eyebrow">${escapeHtml(state.event.date)}</span><h2>${escapeHtml(state.event.name)}</h2><p>${escapeHtml(state.event.venue)}</p><span class="event-publication">${publication}</span></div>
  <div class="event-next-action"><span class="eyebrow">${nextStep ? "NEXT SETUP STEP" : next ? "MATCH CONTROLLER" : "SCHEDULE"}</span><h3>${nextStep ? escapeHtml(actionLabel) : next ? escapeHtml(next.left) + " vs " + escapeHtml(next.right) : "No match is ready yet"}</h3><p>${nextStep ? escapeHtml(nextStep.detail) : next ? escapeHtml(next.field) + " \xB7 " + escapeHtml(next.time) : "Add or review your scheduled matches to continue."}</p><button class="primary" ${!nextStep && next ? 'data-action="run-event"' : `data-route="${actionRoute}"`}>${escapeHtml(actionLabel)} \u203A</button></div></section>
  ${!playerController && !state.scheduleDraft?.gameDay && state.event.source==="PBN" && !state.event.privateShowcase && state.event.visibility==="PRIVATE" && state.event.registrationProfile?.competitionType==="PRACTICE" ? '<a class="primary wide" style="display:block;text-align:center;padding:14px;margin:12px 0" target="_top" href="https://www.pbnetwork.tv/game-time/practice?event='+encodeURIComponent(state.activeEventId)+'">Practice access & test controls</a>' : ''}
  ${gameDayTools()}${mixedDeckButton()}<div class="readiness-head"><div><h2>Event setup</h2><p>${complete} of ${steps.length} sections complete</p></div></div><div class="readiness-bar" aria-hidden="true"><span style="width:${complete / steps.length * 100}%"></span></div>
  <section class="setup-path" aria-label="Event setup checklist">${steps.filter((step) => !playerController || !["staff"].includes(step.route)).map((step, index) => `<button class="setup-step ${step.done ? "done" : step === nextStep ? "current" : ""}" data-route="${step.route}"><i>${step.done ? "\u2713" : index + 1}</i><span><strong>${step.title}</strong><small>${step.detail}</small></span><b>\u203A</b></button>`).join("")}</section>
  ${playerController ? "" : `<details class="event-tools event-management"><summary>Listing & staff access</summary><div>${state.event.eventType === "Paintball tournament" ? `<button data-route="publishing">${state.event.publishedToGameTime ? "Manage GameTime listing" : "Publish to GameTime"}</button>` : ""}<button data-route="staff">Manage event staff</button></div>${eventCodeControl() || (state.event.source === "PBN" ? "" : '<p class="form-note">Private draft saved on this device.</p>')}${state.event.source === "PBN" ? eventListingControls((state.remoteSetups || []).find((item) => item.id === state.activeEventId), Boolean(listingMutation) || permanentDelete.busy) : deleteResourceButton("LOCAL", state.activeEventId, state.event.name, permanentDelete.busy)}</details>`}
  <details class="event-tools"><summary>Results & event tools</summary><div><button data-route="standings">Scores & standings</button><button data-route="playoffs">Playoffs</button><button data-route="activity">Activity log</button><button data-route="settings">Recovery & connection</button></div></details>`, "command-home", "event-command-screen");
    }
    function eventSetupSteps() {
      const assignedStaff = state.staff.filter((person) => person.name !== "Unassigned").length;
      return [
        { title: "Event details", detail: "Format, dates, venue, and rules", route: "event-settings", done: Boolean(state.event.name && state.event.date && state.event.venue) },
        { title: "Teams & divisions", detail: `${state.teams.length} teams \xB7 ${state.divisions.length} divisions`, route: "teams", done: state.teams.length >= 2 && state.divisions.length >= 1 },
        { title: "Build schedule", detail: state.scheduleDraft.generated ? `${state.schedule.length} matches generated` : "Generate and review match times", route: state.scheduleDraft.generated ? "master-schedule" : "schedule-builder", done: state.scheduleDraft.generated },
        { title: "Fields & pits", detail: `${state.fields.length} fields configured`, route: "fields", done: state.fields.length >= 1 },
        { title: "Staff & broadcast", detail: state.staff.length > 0 && assignedStaff === state.staff.length ? "All roles assigned" : state.staff.length ? `${state.staff.length - assignedStaff} roles need attention` : "No staff assigned", route: "staff", done: state.staff.length > 0 && assignedStaff === state.staff.length },
        { title: "GameTime listing", detail: state.event.publishedToGameTime ? "Published for signups and the map" : "Publish for registration, or keep the event private", route: "publishing", done: Boolean(state.event.publishedToGameTime) }
      ];
    }
    function menu(target, count, title, text) {
      return `<button class="menu-card" data-route="${target}"><span class="count">${count}</span><strong>${title}</strong><small>${text}</small></button>`;
    }
    function optionMarkup(options3, value) {
      const selected = String(value ?? "");
      const choices = selected && !options3.some(([key]) => String(key) === selected) ? [[selected, selected], ...options3] : options3;
      return choices.map(([key, label]) => `<option value="${escapeHtml(key)}" ${String(key) === selected ? "selected" : ""}>${escapeHtml(label)}</option>`).join("");
    }
    function selectField(id, label, options3, value) {
      return `<div class="field"><label for="${id}">${label}</label><select id="${id}" name="${id}">${optionMarkup(options3, value)}</select></div>`;
    }
    function tournamentTimingFields(prefix, terms = {}) {
      return `<div class="field setup-full"><h3>Match rules</h3><p class="muted">The Controller uses these clocks. Schedule slots reserve playing time plus turnaround; stopped-clock games may finish later.</p></div>${[
        ["MatchMinutes", "Match clock (minutes)", 1, 180, terms.matchMinutes ?? 10],
        ["BreakSeconds", "Between-point break (seconds)", 10, 1800, terms.breakSeconds ?? 120],
        ["BetweenMatchesSeconds", "Between-match break (seconds)", 0, 3600, terms.betweenMatchesSeconds ?? 300],
        ["TimeoutSeconds", "Team timeout (seconds)", 10, 600, terms.timeoutSeconds ?? 60],
        ["TimeoutsPerTeam", "Timeouts per team per match", 0, 5, terms.timeoutsPerTeam ?? 1]
      ].map(([key, label, min, max, value]) => `<div class="field"><label for="${prefix + key}">${label}</label><input type="number" id="${prefix + key}" name="${prefix + key}" min="${min}" max="${max}" step="1" value="${value}" required></div>`).join("")}<div class="field"><label for="${prefix}MercyRuleLead">Mercy rule \u2014 point lead (optional)</label><input type="number" id="${prefix}MercyRuleLead" name="${prefix}MercyRuleLead" min="1" max="1000" step="1" placeholder="No mercy rule" value="${escapeHtml(terms.mercyRuleLead ?? "")}"><small>End the match when either team leads by this many points. Leave blank to disable.</small></div>`;
    }
    function readTournamentTiming(prefix) {
      return { mode: "TIMED", matchMinutes: Number($("#" + prefix + "MatchMinutes").value), breakSeconds: Number($("#" + prefix + "BreakSeconds").value), betweenMatchesSeconds: Number($("#" + prefix + "BetweenMatchesSeconds").value), timeoutSeconds: Number($("#" + prefix + "TimeoutSeconds").value), timeoutsPerTeam: Number($("#" + prefix + "TimeoutsPerTeam").value), mercyRuleLead: parseMercyRuleLead($("#" + prefix + "MercyRuleLead").value) };
    }
    function numberOptions(min, max, label) {
      return Array.from({ length: max - min + 1 }, (_, index) => {
        const value = min + index;
        return [value, label(value)];
      });
    }
    function venueOptions(region, current) {
      const options3 = /* @__PURE__ */ new Map();
      const add = (name, label = name) => {
        if (typeof name === "string" && name.trim() && !options3.has(name.toLowerCase())) options3.set(name.toLowerCase(), [name, label]);
      };
      add(current);
      for (const field of venueDirectory) {
        if (region && field.region !== region) continue;
        const location2 = [field.city, field.region].filter(Boolean).join(", ");
        add(field.name, location2 ? `${field.name} \xB7 ${location2}` : field.name);
      }
      if (!region) {
        for (const event of state.remoteEvents) add(event.venue);
        add(defaultState.event.venue);
        add("Local practice");
      }
      return [["", "Choose a venue"], ...options3.values(), [OTHER_VENUE, "Other venue\u2026"]];
    }
    function refreshVenueOptions(regionChanged = false) {
      const venue = $("#eventVenue");
      const region = $("#venueRegion");
      if (!venue || !region || venue.matches(":disabled")) return;
      const regions = [...new Set(venueDirectory.map((field) => field.region).filter(Boolean))].sort();
      region.innerHTML = optionMarkup([["", "All regions"], ...regions.map((name) => [name, name])], region.value);
      region.closest(".field").hidden = !regions.length;
      const selected = venue.value;
      const current = state.event.venue;
      const options3 = venueOptions(region.value, current);
      const stillListed = options3.some(([value]) => value === selected);
      venue.innerHTML = optionMarkup(options3, regionChanged && !stillListed ? "" : selected);
      updateCustomVenue(venue);
    }
    function updateCustomVenue(venue) {
      const custom = $("#customVenue");
      if (!custom) return;
      const show = venue.value === OTHER_VENUE;
      custom.closest(".field").hidden = !show;
      custom.disabled = !show;
      custom.required = show;
    }
    async function loadVenueDirectory() {
      if (state.authMode !== "member") return;
      if (venueDirectoryRequest) return venueDirectoryRequest;
      venueDirectoryRequest = (async () => {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to load GameTime fields.");
        const fields = await authRequest("/api/game-time/player/fields", {}, session.token);
        venueDirectory = fields.filter((field) => typeof field.name === "string" && field.name.trim()).map((field) => ({ id: field.id, name: field.name.trim(), city: field.city, region: field.state })).sort((a, b) => a.name.localeCompare(b.name));
        try {
          localStorage.setItem(VENUE_DIRECTORY_KEY, JSON.stringify(venueDirectory));
        } catch {
        }
        refreshVenueOptions();
        refreshScrimmageVenues();
      })().catch((error) => {
        toast(error.message || "Could not load fields. Retry when connected.");
      }).finally(() => {
        venueDirectoryRequest = null;
      });
      return venueDirectoryRequest;
    }
    function refreshScrimmageVenues() {
      const select2 = $("#scrimmageVenue");
      if (select2) select2.innerHTML = optionMarkup([["", "Practice on this device"], ...venueDirectory.filter((field) => field.id).map((field) => [field.id, [field.name, field.city, field.region].filter(Boolean).join(" - ")])], select2.value);
    }
    function updateEventPointLimit(format2) {
      const limit = $("#eventPointLimit");
      limit.closest(".field").hidden = format2 !== "Race-to";
    }
    function renderEventSettings() {
      const event = state.event;
      const dates = eventDates(event);
      const format2 = scoringPreset(event.format);
      const locked = eventSettingsLocked(event);
      const singleDay = event.eventType === "Paintball scrimmage" || event.source === "local" && state.session?.type === "scrimmage";
      const presets = singleDay ? SCORING_PRESETS.slice(0, 2) : SCORING_PRESETS;
      const sessionLimit = state.session?.eventId === event.id ? state.session.pointLimit : null;
      const pointLimit = event.pointLimit || sessionLimit || String(event.format || "").match(/-([1-7])$/)?.[1] || 3;
      const notice = locked ? "These details come from the confirmed match rules." : event.source === "PBN" ? "Changes apply to the Controller\u2019s event settings." : "";
      page(`${topbar("Event Settings")}
    <form id="eventSettingsForm" class="card">
      ${notice ? `<p class="form-note muted">${notice}</p>` : ""}
      <fieldset class="field-grid" ${locked ? "disabled" : ""}>
        <div class="field"><label for="eventName">Event name</label><input id="eventName" name="eventName" value="${escapeHtml(event.name)}" maxlength="100" required></div>
        <div class="field"><label for="eventStartDate">${dates.endDate && dates.endDate !== dates.startDate ? "Start date" : "Date"}</label><input id="eventStartDate" name="eventStartDate" type="date" value="${escapeHtml(dates.startDate)}" required></div>
        ${singleDay && (!dates.endDate || dates.endDate === dates.startDate) ? "" : `<div class="field"><label for="eventEndDate">End date (optional)</label><input id="eventEndDate" name="eventEndDate" type="date" min="${escapeHtml(dates.startDate)}" value="${escapeHtml(dates.endDate === dates.startDate ? "" : dates.endDate)}"></div>`}
        ${locked ? "" : `<div class="field" hidden><label for="venueRegion">Venue region</label><select id="venueRegion"><option value="">All regions</option></select></div>`}
        <div class="field"><label for="eventVenue">Venue</label><select id="eventVenue" name="eventVenue" required>${optionMarkup(locked ? [[event.venue, event.venue]] : venueOptions("", event.venue), event.venue)}</select></div>
        <div class="field" hidden><label for="customVenue">Venue name</label><input id="customVenue" name="customVenue" maxlength="160" disabled></div>
        ${selectField("eventFormat", "Scoring preset", [["", "Choose a preset"], ...presets], format2)}
        ${selectField("eventPointLimit", "Race-to points", numberOptions(1, 7, (n) => `${n} ${n === 1 ? "point" : "points"}`), pointLimit)}
        ${event.eventType === "Paintball tournament" ? tournamentTimingFields("event", event.matchTerms || {}) : ""}
      </fieldset>
      ${locked ? "" : `<button class="primary wide form-save" type="submit">SAVE CHANGES</button>`}
    </form>`, "settings");
      updateEventPointLimit(format2);
      if (!locked) {
        refreshVenueOptions();
        loadVenueDirectory();
      }
    }
    function saveEventSettings(form) {
      if (eventSettingsLocked(state.event)) return;
      const data = new FormData(form);
      const name = data.get("eventName").trim();
      const startDate = data.get("eventStartDate");
      const endDate = data.get("eventEndDate") || startDate;
      const venue = data.get("eventVenue") === OTHER_VENUE ? data.get("customVenue").trim() : data.get("eventVenue");
      const format2 = data.get("eventFormat");
      if (!name || !venue || !format2) return toast("Enter a name and choose a venue and scoring preset.");
      const startTime = eventDates(state.event).startTime;
      const pointLimit = format2 === "Race-to" ? data.get("eventPointLimit") : "";
      let settings;
      try {
        settings = { name, startDate, endDate, startTime, venue, format: format2, pointLimit, ...state.event.eventType === "Paintball tournament" ? { matchTerms: readTournamentTiming("event") } : {} };
      } catch (error) {
        return toast(error.message);
      }
      if (settings.matchTerms && state.controller.matchTerms) state.controller.matchTerms.mercyRuleLead = settings.matchTerms.mercyRuleLead;
      if(state.scheduleDraft.mixed && settings.matchTerms){
        Object.assign(state.scheduleDraft.mixed,{minutes:settings.matchTerms.matchMinutes,pause:settings.matchTerms.breakSeconds,race:format2==="Race-to"?Number(pointLimit):0});
        for(const row of state.schedule)if(row.mixedDeck)row.date=startDate;
      }else if (settings.matchTerms&&!state.scheduleDraft.gameDay) state.scheduleDraft.matchMinutes = Math.ceil(settings.matchTerms.matchMinutes + settings.matchTerms.betweenMatchesSeconds / 60);
      settings.fieldId = venueDirectory.find((field) => field.name === venue)?.id || null;
      Object.assign(state.event, settings, { date: remoteEventDateLabel(settings) });
      if (state.event.source === "PBN") state.event.controllerSettings = { ...settings, updatedAt: now() };
      if (state.session?.eventId === state.event.id) Object.assign(state.session, { label: name, format: format2, pointLimit });
      logAction("EVENT_SETTINGS_UPDATED");
      renderEventSettings();
      toast("Controller event settings saved.");
    }
    function staffOnly() {
      return state.scheduleDraft?.mixed?.staff ?? state.scheduleDraft?.staffOnly ?? state.connection?.staffEvents?.[state.activeEventId] ?? false;
    }
    function staffSwitch() {
      return '<button type="button" class="secondary" data-action="staff-mode">Phone timeouts & concessions · ' + (staffOnly() ? 'OFF' : 'ON') + '</button>';
    }
    function mixedDeckButton(){
      if(state.scheduleDraft?.gameDay==="library" || state.scheduleDraft?.gameDay==="pairs" || playerController || state.event?.eventType!=="Paintball tournament" || state.event.privateShowcase || state.event.hostAgreementId)return "";
      return '<button type="button" class="primary" data-action="mixed-deck">'+(state.scheduleDraft?.mixed?"Review & print split decks":"Mixed division split deck")+'</button>';
    }
    function openMixedDeck(){
      const eventId=state.activeEventId;
      if(playerController||!eventId||state.event?.eventType!=="Paintball tournament"||state.event.privateShowcase)return;
      const draft=state.scheduleDraft;
      const locked=()=>Boolean(tournamentDrawLocked()||draft.published||state.event.staffOperator||state.sync?.conflict||state.pendingCreations?.[eventId]||paidLeagueDraw());
      if(state.fields.length!==1||state.divisions.length!==2)return toast("Choose one field and two divisions for mixed split deck.");
      if(state.divisions.some(d=>!(d.teamNames?.length>=2)))return toast("Enter each division’s teams in the tournament setup first.");
      const names=()=>JSON.stringify(state.divisions.map(d=>[d.id,d.teamNames]));
      const original=names(),version=draft.version;
      const saved=draft.mixed;
      const terms=state.event.matchTerms||{};
      const sorted=state.divisions.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
      const initial={ds:sorted.map(d=>({id:d.id,name:d.name,names:d.teamNames.slice(),cut:Math.ceil(d.teamNames.length/2)})),
        games:4,rest:1,cross:true,pack:true,repeat:false,start:draft.start||state.event.startTime||"07:30",slot:draft.gameDay?draft.matchMinutes:30,
        minutes:terms.matchMinutes||5,pause:terms.breakSeconds||120,race:state.event.format==="Race-to"?Number(state.event.pointLimit||4):0,...saved,staff:staffOnly()};
      const prior=[];
      if(saved){
        for(const r of state.schedule.filter(m=>m.mixedDeck)){
          const row=prior[r.prelimBlock-1]??=[null,null];
          row[r.deck==="B"?1:0]={division:r.divisionId,left:r.left,right:r.right};
        }
      }
      if(locked()&&!prior.length)return toast("Use an unpublished manual draw before play. Paid events require registration review.");
      const dialog=document.createElement("dialog"),host=document.createElement("div");
      dialog.style.cssText="width:min(1060px,96vw);max-width:96vw;max-height:94dvh;padding:0;border:0;border-radius:12px;background:#0d1621;overflow:auto";
      dialog.append(host);host.close=()=>dialog.close();dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);
      window.PbnMixed.show(host,initial,prior,state.event.name,(cfg,sets)=>{
        if(eventId!==state.activeEventId||draft!==state.scheduleDraft||version!==draft.version||original!==names()||locked())throw Error("The event changed or is locked. Reopen the schedule.");
        if(state.fields.length!==1||!state.event.startDate)throw Error("Choose one field and the event date.");
        const schedule=window.PbnMixed.rows(cfg,sets,eventId,state.event.startDate,state.fields[0],state.divisions);
        if(state.schedule.length&&!confirm("Replace the current draft with "+schedule.length+" matches? The schedule stays unpublished."))return false;
        const rules={...terms,mode:"TIMED",matchMinutes:cfg.minutes,breakSeconds:cfg.pause,betweenMatchesSeconds:terms.betweenMatchesSeconds??120,timeoutsPerTeam:terms.timeoutsPerTeam??1,timeoutSeconds:terms.timeoutSeconds??60};
        const format=cfg.race?"Race-to":"Uncapped",pointLimit=cfg.race||null;
        Object.assign(state.event,{startTime:cfg.start,deckStyle:"split",format,pointLimit,matchTerms:rules});
        state.event.date=remoteEventDateLabel(state.event);
        const plan=state.tournamentPlan||state.event.tournamentPlan;
        for(const d of state.divisions){
          const spec=plan?.divisions?.find(v=>v.divisionId===d.id);
          if(spec)Object.assign(spec,{matchesPerTeam:cfg.games,matchesPerDay:cfg.games,prelimStartDate:state.event.startDate,prelimEndDate:state.event.startDate,fieldNames:[state.fields[0].name]});
          Object.assign(d,{preliminaryMatchesPerTeam:cfg.games,preliminaryMatchesPerDay:cfg.games,bracketCount:cfg.ds.find(v=>v.id===d.id)?.cut% d.teamNames.length?2:1});
        }
        if(plan)state.event.tournamentPlan=state.tournamentPlan=plan;
        Object.assign(draft,{mixed:cfg,start:cfg.start,matchMinutes:cfg.slot,restSlots:cfg.rest,days:1,fields:1,generated:true,published:false,version:(draft.version||0)+1});
        state.schedule=schedule;
        state.standings=[];
        state.controller=emptyControllerForEvent(eventId);
        state.session={active:false,type:"event",eventId,label:state.event.name,format,pointLimit,deckStyle:"split"};
        state.connection.staffEvents ||= {};
        state.connection.staffEvents[eventId]=cfg.staff;
        logAction("SCHEDULE_GENERATED",{version:draft.version,matches:schedule.length});
        route("master-schedule");
      },locked());
      dialog.showModal();
    }
    function openPrelimBlocks(){
      if(["pairs","library"].includes(state.scheduleDraft.gameDay))return toast("This tournament uses your saved set order.");
      if(state.scheduleDraft.mixed||state.scheduleDraft.gameDay==="teams")return openMixedDeck();
      const eventId=state.activeEventId;
      const dialog=document.createElement("dialog"), host=document.createElement("div");
      dialog.style.cssText="width:min(1040px,96vw);max-height:92vh;padding:0;border:none;background:#0c121a;overflow:auto";
      dialog.append(host);
      host.close=()=>dialog.close();
      dialog.onclose=()=>dialog.remove();
      document.body.append(dialog);
      const lines=[];
      let last;
      for(const row of state.schedule.filter(r=>r.phase!=="PLAYOFF")){
        const division=state.divisions?.find(d=>d.id===row.divisionId)?.name||row.divisionName||row.division||"Division";
        if(!row.prelimBlock||last!==row.prelimBlock)lines.push(division);
        last=row.prelimBlock;
        lines[lines.length-1]+=" | M"+(state.schedule.indexOf(row)+1)+" / "+row.left+" / "+row.right;
      }
      window.PbnBlocks.show(host,lines.join("\n"),(plan,[,start,dual,single])=>{
        if(!eventId||eventId!==state.activeEventId||eventSettingsLocked(state.event)||state.session?.active||state.scheduleDraft.published||Object.keys(completedMatches(state.controller)).length)throw Error("Use an unstarted, unpublished event draft.");
        if(state.fields.length!==1||!state.event.startDate||controllerDeckStyle(state.event.matchTerms?.deckStyle||state.event.deckStyle,true)!=="split")throw Error("Choose one field, an event date and split deck.");
        if(tournamentDrawLocked()||paidLeagueDraw())throw Error("Use a manual tournament draft.");
        const bind=matches=>window.PbnBlocks.bind(plan,matches,state.fields[0],state.event.startDate,state.divisions||[]);
        let rows;
        try{rows=bind(state.schedule)}catch(error){
          if(plan.warnings.length||state.schedule.some(r=>r.phase))throw error;
          rows=bind(window.PbnBlocks.fromRoster(plan,state.divisions||[],eventId));
          if(state.schedule.length&&!confirm("Replace the current "+state.schedule.length+" draft matches with "+rows.length+" from the new draw?"))throw Error("Original draft kept.");
          state.controller=emptyControllerForEvent(eventId);
          state.standings=[];
        }
        state.schedule=rows;
        Object.assign(state.scheduleDraft,{start,matchMinutes:dual,singleMinutes:single,days:1,fields:1,generated:true,version:(state.scheduleDraft.version||0)+1});
        logAction("SCHEDULE_GENERATED",{version:state.scheduleDraft.version});
        save();
        route("master-schedule");
      },state.scheduleDraft);
      dialog.showModal();
    }
    function renderScheduleBuilder() {
      const d = state.scheduleDraft;
      page(`${topbar("Schedule Builder")}${mixedDeckButton()}${playerController?"":'<div class="button-row"><button type="button" data-action="prelim-blocks">Split-deck prelims</button>'+staffSwitch()+'</div>'}<div class="steps">${[1, 2, 3, 4].map((n) => `<i class="${n <= d.step ? "on" : ""}"></i>`).join("")}</div><form id="scheduleBuilderForm" class="card"><span class="eyebrow">STEP ${d.step} OF 4</span>${scheduleStep(d)}<div class="button-row">${d.step > 1 ? `<button class="secondary" type="button" data-action="schedule-back">BACK</button>` : ""}<button class="primary" type="submit">${d.step === 4 ? "GENERATE SCHEDULE" : "CONTINUE"}</button></div></form>`, "master-schedule");
      if (d.step === 3) updateScheduleBreakTime($("#draftBreaks").value);
    }
    function scheduleStep(d) {
      if (d.step === 1) return `<h2>Event structure</h2><div class="field-grid">
    ${selectField("draftDays", "Event days", numberOptions(1, 31, (n) => `${n} ${n === 1 ? "day" : "days"}`), d.days)}
    ${selectField("draftFields", "Active fields", numberOptions(0, 32, (n) => n === 0 ? "None configured" : `${n} ${n === 1 ? "field" : "fields"}`), d.fields)}
  </div>`;
      if (d.step === 2) return `<h2>Match timing</h2><div class="field-grid">
    <div class="field"><label for="draftStart">First match</label><input id="draftStart" name="draftStart" type="time" value="${escapeHtml(d.start)}" required></div>
    ${selectField("draftMinutes", "Minutes per slot", numberOptions(1, 180, (n) => `${n} ${n === 1 ? "minute" : "minutes"}`), d.matchMinutes)}
  </div>`;
      if (d.step === 3) {
        const savedBreak = String(d.breaks || "").match(/^(.+) at (\d{2}:\d{2})$/);
        const breakKind = BREAK_OPTIONS.some(([kind]) => kind === savedBreak?.[1]) ? savedBreak[1] : d.breaks;
        return `<h2>Constraints</h2><div class="field-grid">
      ${selectField("draftBreaks", "Required break", BREAK_OPTIONS, breakKind)}
      <div class="field"><label for="draftBreakTime">Break time</label><input id="draftBreakTime" name="draftBreakTime" type="time" value="${escapeHtml(savedBreak?.[2] || "12:00")}"></div>
      ${selectField("draftBreakMinutes", "Break duration", Array.from({ length: 36 }, (_, i) => [(i + 1) * 5, `${(i + 1) * 5} minutes`]), d.breakMinutes || 30)}
      ${selectField("draftRest", "Rest protection", numberOptions(0, 10, (n) => n === 0 ? "No minimum rest" : `Minimum ${n} match ${n === 1 ? "slot" : "slots"}`), d.restSlots ?? 1)}
    </div>`;
      }
      const rest = d.restSlots ?? 1;
      return `<h2>Review schedule settings</h2><div class="list">
    <div class="list-row"><div><strong>Field capacity</strong><small>${escapeHtml(d.fields)} fields across ${escapeHtml(d.days)} days</small></div></div>
    <div class="list-row"><div><strong>Match timing</strong><small>Starts at ${escapeHtml(d.start)} \xB7 ${escapeHtml(d.matchMinutes)} minutes per slot</small></div></div>
    <div class="list-row"><div><strong>Breaks and rest</strong><small>${escapeHtml(d.breaks || "No required break")} \xB7 ${rest ? `Minimum ${escapeHtml(rest)} match ${rest === 1 ? "slot" : "slots"} between matches` : "No minimum rest"}</small></div></div>
  </div>`;
    }
    function updateScheduleBreakTime(kind) {
      const time = $("#draftBreakTime");
      const show = kind !== "" && BREAK_OPTIONS.some(([value]) => value === kind);
      time.closest(".field").hidden = !show;
      time.disabled = !show;
      time.required = show;
      const duration = $("#draftBreakMinutes");
      if (duration) {
        duration.disabled = !show;
        duration.closest(".field").hidden = !show;
      }
    }
    function saveScheduleStep(form) {
      const data = new FormData(form);
      const draft = state.scheduleDraft;
      if (draft.step === 1) {
        draft.days = Number(data.get("draftDays"));
        draft.fields = Number(data.get("draftFields"));
      } else if (draft.step === 2) {
        draft.start = data.get("draftStart") || draft.start;
        draft.matchMinutes = Number(data.get("draftMinutes"));
      } else if (draft.step === 3) {
        const kind = data.get("draftBreaks");
        const time = data.get("draftBreakTime");
        draft.breaks = time ? `${kind} at ${time}` : kind;
        draft.restSlots = Number(data.get("draftRest"));
        draft.breakMinutes = Number(data.get("draftBreakMinutes") || 30);
      }
      draft.updatedAt = now();
      if (state.event?.source === "PBN") {
        state.sync.pending = 1;
        state.sync.localVersion = (state.sync.localVersion || 0) + 1;
        save();
      }
      queueControllerSync();
    }
    function advanceScheduleBuilder(form) {
      saveScheduleStep(form);
      const draft = state.scheduleDraft;
      if (draft.step === 4) {
        if (eventSettingsLocked(state.event)) return toast("Agreed scrimmage and challenge schedules are managed in GameTime.");
        if(state.scheduleDraft.mixed||state.scheduleDraft.gameDay==="teams")return openMixedDeck();
        if(["pairs","library"].includes(state.scheduleDraft.gameDay))return toast("This tournament uses your saved set order.");
        if (state.session?.active || Object.keys(completedMatches(state.controller)).length) return toast("Finish or clear the active tournament before rebuilding its schedule.");
        const fields = Array.from({ length: draft.fields }, (_, i) => state.fields[i] || { id: `${state.event.id}-field-${i + 1}`, name: `Field ${i + 1}`, pitLeft: "Pit 1", pitRight: "Pit 2" });
        let schedule;
        try {
          schedule = scheduleTournament({ pairs: state.schedule, fields, startDate: state.event.startDate, days: draft.days, start: draft.start, slotMinutes: draft.matchMinutes, restSlots: draft.restSlots ?? 1, breakAt: String(draft.breaks || "").match(/ at (\d{2}:\d{2})$/)?.[1] || "", breakMinutes: draft.breakMinutes || 30 });
        } catch (error) {
          return toast(error.message);
        }
        state.schedule = schedule;
        state.fields = fields;
        draft.published = false;
        state.event.endDate = new Date(Date.parse(state.event.startDate + "T00:00:00Z") + (draft.days - 1) * 864e5).toISOString().slice(0, 10);
        state.event.date = remoteEventDateLabel(state.event);
        draft.generated = true;
        draft.version += 1;
        logAction("SCHEDULE_GENERATED", { version: draft.version });
        return route("master-schedule");
      }
      draft.step += 1;
      save();
      renderScheduleBuilder();
    }
    function renderMasterSchedule() {
      refreshTournament();
      page(`${topbar("Master Schedule")}${gameDayTools()}${mixedDeckButton()}<section class="card"><div class="section-title" style="margin-top:0"><h2>Schedule v${state.scheduleDraft.version}</h2><span class="status ${state.scheduleDraft.published ? "good" : "warn"}">${state.scheduleDraft.published ? "PUBLISHED" : "DRAFT"}</span></div><div class="list">${state.schedule.map(matchRow).join("")}</div><div class="button-row"><button class="secondary" data-route="schedule-builder">EDIT VERSION</button><button class="primary" data-action="publish-schedule">PUBLISH</button></div></section>`, "master-schedule");
    }
    function matchRow(m) {
      const deck=m.mixedDeck?"Set "+m.prelimBlock+" · Deck "+m.deck+" · "+m.divisionName+" · ":"";
      return `<div class="list-row"><div><strong>${escapeHtml(m.left || "TBD")} vs ${escapeHtml(m.right || "TBD")}</strong><small>${escapeHtml(deck+m.time+(m.projectedTime?" · Est. "+m.projectedTime:""))} \xB7 ${escapeHtml(m.field)}</small></div><span class="status">${escapeHtml(m.status)}</span></div>`;
    }
    function controllerEditingLocked() {
      return !controllerMatchesProduct(state.event) || Boolean(state.event?.privateShowcase && state.event?.showcaseMode === "GAMETIME" || state.event?.coinResult || coinConfirming || state.sync.conflict || publishingEvent && state.pendingCreations?.[state.activeEventId]);
    }
    function currentDeckStyle() {
      return controllerDeckStyle(state.event?.matchTerms?.deckStyle || state.event?.deckStyle || state.session?.deckStyle, Boolean(state.controller.inactiveMatch));
    }
    function controllerStatus(controller) {
      if (controller.pointDraftError) return controller.pointDraftError;
      return {
        READY: "Ready to start",
        POINT_LIVE: "Point in play",
        GAME_PAUSED: "Game paused",
        BREAK_RUNNING: "Break running",
        BREAK_PAUSED: "Break paused",
        POINT_STOPPED_WAITING_DECISION: "Point review",
        POINT_CONFIRMED: "Point saved",
        MATCH_COMPLETE: "Match complete"
      }[controller.phase] || "Clock stopped";
    }
    let pointSelection = null;
    function renderController() {
      syncBreakMusic();
      if (!controllerMatchesProduct(state.event)) return renderMatchControl();
      if (!state.controller?.activeMatch) {
        page(topbar("Live Controller", "event-dashboard") + '<section class="card empty"><h2>No match is ready</h2><p>This event has no scheduled teams yet. Add teams and build its schedule before opening the controller.</p></section>', "event-dashboard");
        return;
      }
      state.controller = normalizeControllerState(state.controller);
      if (state.controller.phase === "POINT_CONFIRMED" && !controllerEditingLocked()) finalizePointDecision(false);
      const c = state.controller;
      const match = c.activeMatch;
      const pending = c.phase === "POINT_STOPPED_WAITING_DECISION";
      const locked = controllerEditingLocked();
      if (!pending || pointSelection?.id !== c.pointDraft?.id) pointSelection = null;
      const kind = c.pointDraft?.kind;
      const correcting = ["READY", "BREAK_PAUSED", "GAME_PAUSED", "MATCH_COMPLETE"].includes(c.phase);
      const scoreEnabled = !locked && !c.pointDraftError && correcting;
      const visibleScore = (side) => {
        try {
          return previewPointScore(c, side);
        } catch {
          return scoreForPhysical(side);
        }
      };
      const next = currentDeckStyle() === "split" ? c.inactiveMatch : null;
      const field = state.fields.find((item) => item.name === state.schedule.find((item2) => item2.id === match.id)?.field) || state.fields[0];
      const terms = c.matchTerms || state.event?.matchTerms;
      const raceTo = terms?.mode === "RACE_TO" ? terms.raceTo : state.scheduleDraft?.mixed?.race||null;
      const timeoutsLeft = (id) => Math.max(0, (terms?.timeoutsPerTeam || 0) - (c.timeoutsUsed?.[id] || 0));
      const view = {
        active: {
          label: "Game " + match.gameNumber,
          leftName: match.leftTeam,
          rightName: match.rightTeam,
          leftScore: match.leftScore,
          leftStartingEnd: startingEnd(match, "left"),
          leftTimeouts: timeoutsLeft(match.leftTeamId),
          rightScore: match.rightScore,
          rightStartingEnd: startingEnd(match, "right"),
          rightTimeouts: timeoutsLeft(match.rightTeamId),
          pitLeft: field?.pitLeft || "Pit 1",
          pitRight: field?.pitRight || "Pit 2",
          gameClock: terms?.mode==="RACE_TO" && !c.regulationClock ? "Untimed" : formatMs(c.gameMs),
          raceTo,
          breakClock: formatMs(c.phase === "POINT_LIVE" || c.phase === "GAME_PAUSED" ? c.nextBreakMs ?? c.breakDefaultMs : c.breakMs),
          status: controllerStatus(c)
        },
        inactive: next ? {
          label: "Game " + next.gameNumber,
          finishReason: next.finishReason,
          complete: !!next.complete,
          leftName: next.leftTeam,
          rightName: next.rightTeam,
          leftScore: next.leftScore,
          rightScore: next.rightScore,
          clock: terms?.mode==="RACE_TO" && !c.regulationClock ? "Untimed" : formatMs(next.gameMs)
        } : null,
        title: playerController ? "Match Controller" : "Event Controller",
        fieldConnections: !playerController,
        phase: c.phase,
        towelEnabled: !locked && c.phase === "POINT_LIVE",
        towelNotice: pending && c.lastTowel?.pointId === c.pointDraft?.id ? "TOWEL \u2014 " + c.lastTowel.teamName + ". Referee: decide the point below." : "",
        selectedType: kind,
        selectedTeam: pointSelection?.side || null,
        baseEnabled: !locked && ["POINT_LIVE", "GAME_PAUSED"].includes(c.phase),
        gameEditable: gameClockEditable(c),
        pauseEnabled: !locked && ["POINT_LIVE", "GAME_PAUSED", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase),
        paused: c.phase === "GAME_PAUSED" || c.phase === "BREAK_PAUSED",
        scoreEnabled,
        typeEnabled: !locked && pending && !c.pointDraftError,
        startBreakEnabled: !locked && c.phase === "READY",
        preMatchFocus: !locked && c.phase === "READY" ? focusButton(true) : "",
        startBreakLabel: "Start",
        practiceTools:isPrivatePractice() && state.event.canViewEventCode ? "https://www.pbnetwork.tv/game-time/practice?event="+encodeURIComponent(state.activeEventId)+"#test" : null,
        undoEnabled: !locked && c.undoStack.length > 0,
        breakEditable: !locked && !(state.event?.coinChallenge && c.phase === "MATCH_COMPLETE"),
        breakWarning: isFinalBreakCountdown(c.breakMs),
        scoreMinusLeftEnabled: scoreEnabled && match.leftScore > 0,
        scoreMinusRightEnabled: scoreEnabled && match.rightScore > 0,
        settled: locked,
        eventCode: state.event?.canViewEventCode === true ? state.event.eventCode || null : null,
        syncMarkup: connectionStatusButton() + (state.event?.privateShowcase ? '<div class="showcase-operator"><strong>PRIVATE SHOWCASE \xB7 ' + (state.event.showcaseMode === "CONTROLLER" ? "Teams simulated" : state.event.showcaseMode === "GAMETIME" ? "Controller simulated in GameTime" : "Simulation off") + '</strong><button type="button" data-action="showcase-controller">SHOWCASE THIS CONTROLLER</button><small>Simulated captains call timeouts between points and towel during live play. Referee decisions remain yours.</small></div>' : ""),
        timeoutEnabled: !controllerEditingLocked() && ["READY", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase) && c.breakMs >= 1e4 && Boolean(terms?.timeoutsPerTeam),
        hasTimeouts: Boolean(c.matchTerms || state.event.matchTerms),
        hasEventTools: state.session?.type === "event" || Boolean(state.event?.matchTerms) || !playerController && state.event?.source === "PBN",
        completionMarkup: c.phase === "MATCH_COMPLETE" ? controllerCompletionPanel() : ""
      };
      page(renderControllerView(view), null, "controller-screen arena-screen");
      startFrame();
    }
    function scoreForPhysical(side, match = state.controller.activeMatch) {
      const teamId2 = side === "left" ? match.leftPhysicalTeamId : match.rightPhysicalTeamId;
      return teamId2 === match.leftTeamId ? match.leftScore : match.rightScore;
    }
    function controllerCompletionPanel() {
      const result = state.event?.coinResult;
      const controls = !state.event?.coinChallenge ? `<p>${state.event.source !== "PBN" ? "Final score saved on this device." : state.sync.error || state.sync.pending ? "Final score is saved on this device and waiting to reach GameTime." : "Final score saved to GameTime."}</p>` : result === "SETTLED" ? "<p>Official result saved. Paintballs settled.</p>" : result === "REVIEW" ? "<p>Official result saved. Awaiting review.</p>" : `<button type="button" class="primary wide" data-action="confirm-coin-result"${coinConfirming || state.sync.conflict ? " disabled" : ""}>${coinConfirming ? "Confirming." : "Confirm final score"}</button>`;
      const next = nextScheduledMatch();
      return `<section class="arena-result"><h3>${state.controller.activeMatch.finishReason === "MERCY_RULE" ? "Mercy rule \xB7 final score" : "Match complete"}</h3><p>Final score ${state.controller.activeMatch.leftScore} - ${state.controller.activeMatch.rightScore}</p>${controls}${next && !state.event.coinChallenge ? `<button type="button" class="primary wide" data-action="next-match">NEXT: ${escapeHtml(next.left)} vs ${escapeHtml(next.right)}</button>` : ""}<a class="companion-return" href="https://www.pbnetwork.tv/game-time">BACK TO GAMETIME</a></section>`;
    }
    function showControllerTools() {
      const c = state.controller;
      const terms = state.controller?.matchTerms || state.event?.matchTerms;
      const betweenPoints = ["READY", "BREAK_RUNNING", "BREAK_PAUSED"].includes(c.phase);
      const timeouts = terms ? '<section class="controller-card"><h3>Team timeouts</h3><div class="button-row">' + ["left", "right"].map((side) => {
        const id = side === "left" ? c.activeMatch.leftPhysicalTeamId : c.activeMatch.rightPhysicalTeamId;
        const name = side === "left" ? c.activeMatch.leftPhysicalTeam : c.activeMatch.rightPhysicalTeam;
        const remaining = Math.max(0, terms.timeoutsPerTeam - (c.timeoutsUsed?.[id] || 0));
        return '<button type="button" class="secondary" data-action="team-timeout" data-side="' + side + '"' + (!betweenPoints || c.breakMs < 1e4 || !remaining || controllerEditingLocked() ? " disabled" : "") + ">" + escapeHtml(name) + " \xB7 " + remaining + " left</button>";
      }).join("") + "</div></section>" : "";
      const mercy = mercyRuleLead(state.event);
      const rules2 = terms ? `<section class="controller-card"><h3>Match rules</h3><p>${mercy === null ? "Mercy rule: off" : "Mercy rule: " + mercy + "-point lead"}</p><p>${terms.mode === "TIMED" ? `${escapeHtml(terms.matchMinutes)} minute match clock` : `Race to ${escapeHtml(terms.raceTo)}`} \xB7 ${escapeHtml(terms.breakSeconds)}s between points</p><p>${escapeHtml(terms.timeoutsPerTeam)} timeout(s) per team \xB7 ${escapeHtml(terms.timeoutSeconds)}s each</p>${terms.betweenMatchesSeconds != null ? `<p>${escapeHtml(terms.betweenMatchesSeconds)}s between matches</p>` : ""}${terms.equipment ? `<p>${escapeHtml(terms.equipment)} \xB7 ${escapeHtml(terms.fieldType)}</p>` : ""}${terms.penaltyRules ? `<p>${escapeHtml(terms.penaltyRules)}</p>` : ""}</section>` : mercy !== null ? `<section class="controller-card"><h3>Match rules</h3><p>Mercy rule: ${mercy}-point lead</p></section>` : "";
      const upcoming = state.schedule.filter((match) => playableRow(match) && match.id !== c.activeMatch.id && !completedMatches(c)[match.id]).slice(0, 5);
      const schedule = upcoming.length ? '<section class="controller-card"><h3>Next up</h3>' + upcoming.map((match) => '<div class="list-row"><div><strong>' + escapeHtml(match.left) + " vs " + escapeHtml(match.right) + "</strong><small>" + escapeHtml(match.time) + " \xB7 " + escapeHtml(match.field) + "</small></div></div>").join("") + "</section>" : "";
      modalBody.innerHTML = "<h2>Event tools</h2>" + eventCodeControl() + timeouts + rules2 + schedule + (!playerController && state.event?.source === "PBN" ? '<button type="button" class="secondary wide" data-action="captain-access">GameTime captain access</button>' : "") + '<div class="button-row"><button type="button" class="secondary" data-route="event-dashboard">Event setup</button><button type="button" class="secondary" data-route="master-schedule">Full schedule</button><button type="button" class="secondary" data-route="standings">Standings</button></div>';
      modal.showModal();
    }
    function standingsGrid(teams, matches, planned) {
      const c = state.controller, finals = completedMatches(c);
      const games = new Map(teams.map(t => [planned ? t.teamId : t.team, []]));
      const seen = new Set();
      function add(row) {
        if (!row || seen.has(row.id) || row.status === "BYE") return;
        seen.add(row.id);
        const final = finals[row.id];
        const live = [c.activeMatch, c.inactiveMatch].find(m => m?.id === row.id && !m.complete &&
          (m.leftScore || m.rightScore || (m === c.activeMatch && ["POINT_LIVE","GAME_PAUSED","POINT_STOPPED_WAITING_DECISION"].includes(c.phase))));
        const result = final || live;
        const left = planned ? row.leftEntryId ?? row.leftTeamId : row.left ?? row.leftTeam;
        const right = planned ? row.rightEntryId ?? row.rightTeamId : row.right ?? row.rightTeam;
        const a = planned ? result?.leftEntryId ?? left : result?.leftTeam ?? left;
        const b = planned ? result?.rightEntryId ?? right : result?.rightTeam ?? right;
        const valid = result && (!planned || !final || result.complete === true) &&
          ((a === left && b === right) || (a === right && b === left)) &&
          [result.leftScore,result.rightScore].every(v => Number.isInteger(Number(v)) && Number(v) >= 0);
        for (const [id,opponent] of [[left,row.right],[right,row.left]]) {
          const own = id === a ? result?.leftScore : result?.rightScore;
          const other = id === a ? result?.rightScore : result?.leftScore;
          games.get(id)?.push(valid ? {own:Number(own),other:Number(other),opponent,live:!final} : null);
        }
      }
      matches.forEach(add);
      if (!planned) Object.values(finals).forEach(add);
      const columns = Array.from({length:Math.max(1,...Array.from(games.values(),list=>list.length))},(_,i)=>i);
      const rows = teams.map((team,i) => {
        const list = games.get(planned ? team.teamId : team.team);
        const done = list.filter(g=>g && !g.live);
        const wins = planned ? team.matchWins : team.w;
        const losses = planned ? done.filter(g=>g.own<g.other).length : team.l;
        const draws = planned ? done.filter(g=>g.own===g.other).length : team.d;
        const cells = columns.map(n=>{
          const g = list[n];
          if (!g) return '<td class="pending">—</td>';
          const outcome = g.live ? 'Live' : g.own>g.other ? 'Win' : g.own<g.other ? 'Loss' : 'Tie';
          const score = g.own+'–'+g.other;
          const label = escapeHtml(outcome+' '+score+(g.opponent?' vs '+g.opponent:''));
          return '<td class="result-'+outcome+'" title="'+label+'" aria-label="'+label+'">'+score+(g.live?'<small> LIVE</small>':'')+'</td>';
        }).join('');
        const extra = planned ? '<td>'+team.pointsScored+'</td><td>'+team.pointsConceded+'</td><td>'+Math.floor(team.activeGameMs/60000)+':'+String(Math.floor(team.activeGameMs/1000%60)).padStart(2,'0')+'</td>' : '<td>'+(team.diff>0?'+':'')+team.diff+'</td>';
        return '<tr><th scope="row"><span>'+(team.seed||i+1)+'</span>'+escapeHtml(planned?team.name:team.team)+'</th><td><b>'+wins+'–'+losses+'</b>'+(draws?'<small> '+draws+' T</small>':'')+'</td>'+cells+extra+'</tr>';
      }).join('');
      return '<div class="fm-results" tabindex="0"><table aria-label="Game scores by team"><thead><tr><th>Team</th><th>W/L</th>'+
        columns.map(n=>'<th>Game '+(n+1)+'</th>').join('')+(planned?'<th>Scored</th><th>Allowed</th><th>Time</th>':'<th>Diff</th>')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
    }
    function renderBasicStandings() {
      state.standings = eventStandings(state.teams, state.controller);
      page(topbar("Scores & Standings")+'<section class="fm-division"><h2>'+escapeHtml(state.event.format || "Event")+'</h2>'+
        (state.standings.length ? standingsGrid(state.standings,state.schedule,false) : '<p>No scores have been recorded for this event.</p>')+'</section>', "event-dashboard");
    }
    function refreshTournament() {
      const plan = state.tournamentPlan || state.event?.tournamentPlan;
      if (!plan?.divisions?.length || (!state.schedule.length && state.scheduleDraft?.libraryFormat!=="knockout")) return false;
      for (const m of state.schedule) {
        if (m.phase || !m.divisionId) continue;
        const division = state.divisions?.find(d => d.id === m.divisionId);
        if (!division?.teamNames?.includes(m.left) || !division.teamNames.includes(m.right)) continue;
        m.phase = "PRELIM";
        m.leftTeamId = m.leftEntryId || m.divisionId + "-team-" + (division.teamNames.indexOf(m.left)+1);
        m.rightTeamId = m.rightEntryId || m.divisionId + "-team-" + (division.teamNames.indexOf(m.right)+1);
      }
      if (state.scheduleDraft?.libraryFormat!=="knockout"&&!state.schedule.some(m => m.phase === "PRELIM")) return false;
      const draft = state.scheduleDraft || {};
      const published = draft.published || (state.session?.active && !paidLeagueDraw());
      if (published) draft.published = true;
      const view = window.PbnTournamentPlanner.resolveTournament({
        event: state.event, tournamentPlan: plan, fields: state.fields,
        schedule: state.schedule, scheduleDraft: {...draft, published:true},
        controller: {...state.controller, completedMatches:completedMatches(state.controller)}
      }, state.activeEventId, new Map());
      state.schedule = view.schedule;
      state.standings = view.standings;
      return true;
    }
    function divisionName(id) {
      return escapeHtml((state.tournamentPlan || state.event?.tournamentPlan)?.divisions.find(d => d.divisionId === id)?.name || id);
    }
    function renderStandings() {
      if (!refreshTournament()) return renderBasicStandings();
      const sections = state.standings.map(group => {
        const prelims = state.schedule.filter(m=>m.divisionId===group.divisionId && m.phase==="PRELIM");
        return '<section class="fm-division"><h2>'+divisionName(group.divisionId)+'</h2>'+standingsGrid(group.teams,prelims,true)+'</section>';
      }).join('');
      page(topbar("Scores & Standings") +
        (!playerController && window.PbnResultCards ? '<button class="primary wide" data-action="result-cards">Share results</button>' : '') + '<p class="form-note">Preliminary seeds use wins, points scored, fewest points conceded, then longest active game time.</p>' +
        sections + '<button class="primary wide" data-route="playoffs">Playoffs</button>', "event-dashboard");
    }
    function renderPlayoffs() {
      const planned = refreshTournament();
      const complete = completedMatches(state.controller);
      const divisions = planned ? state.standings : [];
      const panels = divisions.map(group => {
        const matches = state.schedule.filter(m => m.divisionId === group.divisionId);
        const bracket = matches.filter(m => m.phase === "PLAYOFF");
        const remaining = matches.filter(m => m.phase === "PRELIM" && !complete[m.id]).length;
        const winner = bracket.at(-1)?.winnerTeamId;
        let body = '<section class="card"><h2>' + divisionName(group.divisionId) + '</h2>';
        const config=state.scheduleDraft?.playoffRules?.[group.divisionId];
        if(config?.count===0)return body+'<p>No playoffs for this division.</p></section>';
        if(!bracket.length&&config&&!remaining)return body+'<p>Waiting for the other divisions to finish prelims.</p></section>';
        if (!bracket.length) return body + '<p>' + remaining + ' preliminary matches remaining before seeding.</p></section>';
        if (winner) body += '<p class="status good">Champion · ' + escapeHtml(group.teams.find(t => t.teamId === winner)?.name || winner) + '</p>';
        let round = 0;
        for (const m of bracket) {
          if (round !== m.round || m.roundLabel==='Final') {
            round = m.round;
            const distance = bracket.at(-1).round - round;
            body += '<h3>' + (m.roundLabel?escapeHtml(m.roundLabel):distance === 0 ? 'Final' : distance === 1 ? 'Semifinals' : 'Round ' + round) + '</h3>';
          }
          const result = complete[m.id];
          const bye = m.status === 'BYE';
          const label = bye ? (m.left || m.right || 'TBD') + ' · Bye' : (m.left || 'TBD') + ' vs ' + (m.right || 'TBD');
          const details = bye ? 'Advances automatically' : [m.date,m.time,m.field,m.mixedDeck?'Deck '+m.deck:''].filter(Boolean).join(' · ');
          const score = result ? (result.leftEntryId && result.leftEntryId === m.rightEntryId ? result.rightScore + '–' + result.leftScore : result.leftScore + '–' + result.rightScore) : '';
          const status = result ? score + (m.winnerTeamId ? ' · ' + (m.winnerTeamId === m.leftEntryId ? m.left : m.right) + ' won' : ' · Winner needed') : bye ? '' : m.status;
          body += '<div class="list-row"><div><strong>' + escapeHtml(label) + '</strong><small>' + escapeHtml(details) + '</small><small>' + escapeHtml(status) + '</small></div></div>';
        }
        return body + '</section>';
      }).join('');
      const next = nextScheduledMatch();
      const action = state.controller.phase === 'MATCH_COMPLETE' ? 'next-match' : 'run-event';
      page(topbar('Playoffs') + (panels || '<section class="card">Set up tournament preliminaries to generate a bracket.</section>') +
        (next?.phase === 'PLAYOFF' ? '<button class="primary wide" data-action="' + action + '">Open Match Controller</button>' : '') +
        '<button class="secondary wide" data-route="standings">Scores & standings</button>', 'event-dashboard');
    }
    function renderTeams() {
      const tournament = state.event.eventType !== "Paintball scrimmage" && !state.event.coinChallenge && !eventSettingsLocked(state.event);
      page(`${topbar("Teams")}<div class="list">${state.teams.map((team, index) => `<div class="list-row"><strong>${index + 1}</strong><div><strong>${escapeHtml(team)}</strong></div></div>`).join("")}</div>${tournament ? '<button class="primary wide" data-action="edit-tournament-draw">EDIT TEAMS & MATCH DRAW</button>' : '<p class="form-note">Teams and rules are agreed in GameTime.</p>'}`, "event-dashboard");
    }
    function tournamentDrawLocked() {
      return state.session?.active || Object.keys(completedMatches(state.controller)).length || eventSettingsLocked(state.event) || state.event.coinChallenge || state.event.eventType === "Paintball scrimmage";
    }
    function showTournamentDraw() {
      if (tournamentDrawLocked()) return toast("The draw is locked after play starts. Agreed scrimmage and challenge rules are managed in GameTime.");
      const divisions = state.divisions.length ? state.divisions : [{ id: "open", name: "Open", teamNames: state.teams }];
      modalBody.innerHTML = `<h2>Teams & match draw</h2><p>Build each division from its registered teams. Saving schedules every configured division together, with field capacity and rest protection.</p>${selectField("drawDivision", "Division", divisions.map((d) => [d.id, d.name]), divisions[0].id)}<div class="field"><label for="drawTeams">One team per line</label><textarea id="drawTeams" rows="8" maxlength="5184" required>${escapeHtml((divisions[0].teamNames || state.teams).join("\n"))}</textarea></div>${selectField("drawFormat", "Draw", [["ROUND_ROBIN", "Round robin"], ["OPENING_ROUND", "Opening bracket pairs \u2014 list in match order"]], state.event.draw || "ROUND_ROBIN")}${state.event.source === "PBN" ? '<button type="button" class="secondary wide" data-action="load-registered-teams">LOAD REGISTERED TEAMS FROM GAMETIME</button>' : ""}<p id="drawStatus" role="status"></p><button class="primary wide" type="button" data-action="save-tournament-draw">BUILD MATCH DRAW</button>`;
      modalBody.dataset.drawEvent = state.activeEventId;
      modalBody.dataset.drawDivision = divisions[0].id;
      modalBody.dataset.divisionDrafts = "{}";
      modal.querySelector(".close").formNoValidate = true;
      modal.showModal();
    }
    async function loadRegisteredTeams() {
      const id = state.activeEventId, generation = accountGeneration;
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to load entries.");
        const entries = await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(id) + "/registrations", {}, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id || !modal.open || modalBody.dataset.drawEvent !== id || !$("#drawTeams")) return;
        const registered = entries.entries.filter((entry) => entry.kind === "TEAM" && (!entry.divisionId || entry.divisionId === modalBody.dataset.drawDivision));
        const names = registered.map((entry) => entry.name);
        modalBody.dataset.registeredEntries = JSON.stringify(registered);
        if (!names.length) throw Error("No teams have registered yet. You can still paste your existing team list.");
        $("#drawTeams").value = names.join("\n");
        $("#drawStatus").textContent = new Set(names.map((name) => name.toLowerCase())).size !== names.length ? "Some teams share a name. Distinguish them in this list before building." : `${names.length} registered teams loaded. Review them, then build the match draw.`;
      } catch (error) {
        if (generation === accountGeneration && state.activeEventId === id && $("#drawStatus")) $("#drawStatus").textContent = error.message;
      }
    }
    function saveTournamentDraw() {
      if(state.scheduleDraft.mixed||state.scheduleDraft.gameDay)return toast("Keep the saved draw or create a new tournament from Events.");
      if (tournamentDrawLocked() || modalBody.dataset.drawEvent !== state.activeEventId) return toast("This match draw is no longer editable.");
      const teams = $("#drawTeams").value.split(/\r?\n/).map((team) => team.trim()).filter(Boolean), draw = $("#drawFormat").value, d = state.scheduleDraft;
      try {
        const selected = modalBody.dataset.drawDivision;
        const divisions = state.divisions.length ? state.divisions : [{ id: selected, name: "Open", teamNames: state.teams }];
        const updated = divisions.map((division, i) => ({ ...division, ...division.id === selected && modalBody.dataset.registeredEntries ? { registeredEntries: JSON.parse(modalBody.dataset.registeredEntries) } : {}, teamNames: division.id === selected ? teams : division.teamNames || (i === 0 ? state.teams : []) }));
        const pairs = updated.flatMap((division) => division.teamNames.length ? tournamentPairings(division.teamNames, state.activeEventId + "-" + division.id, draw).map((pair) => ({ ...pair, eventId: state.activeEventId, divisionId: division.id, leftEntryId: division.registeredEntries?.find((e) => e.name === pair.left)?.id ?? null, rightEntryId: division.registeredEntries?.find((e) => e.name === pair.right)?.id ?? null })) : []);
        const schedule = scheduleTournament({ pairs, fields: state.fields, startDate: state.event.startDate, days: d.days || 1, start: d.start || state.event.startTime, slotMinutes: d.matchMinutes || 20, restSlots: d.restSlots ?? 1, breakAt: String(d.breaks || "").match(/ at (\d{2}:\d{2})$/)?.[1] || "", breakMinutes: d.breakMinutes || 30 });
        state.teams = [...new Set(updated.flatMap((d2) => d2.teamNames))];
        state.schedule = schedule;
        state.event.draw = draw;
        state.controller = emptyControllerForEvent(state.activeEventId);
        state.standings = [];
        state.divisions = updated.map((division) => ({ ...division, teams: division.teamNames.length }));
        d.generated = true;
        d.published = false;
        d.version = (d.version || 1) + 1;
        logAction("TOURNAMENT_DRAW_UPDATED", { teams: teams.length, matches: schedule.length });
        modal.close();
        route("master-schedule");
      } catch (error) {
        $("#drawStatus").textContent = error.message;
      }
    }
    function renderDivisions() {
      page(`${topbar("Divisions")}<div class="list">${state.divisions.map((division) => `<div class="list-row"><div><strong>${escapeHtml(division.name)}</strong><small>${escapeHtml(division.teams)} teams - ${escapeHtml(division.format)}</small></div></div>`).join("")}</div>`, "event-dashboard");
    }
    function renderFields() {
      page(`${topbar("Fields & Pits")}<div class="list">${state.fields.map((field) => `<div class="list-row"><div><strong>${escapeHtml(field.name)}</strong><small>${escapeHtml(field.pitLeft)} - ${escapeHtml(field.pitRight)}</small></div></div>`).join("")}</div>`, "event-dashboard");
    }
    function renderStaff() {
      const shared = state.event?.source === "PBN";
      page(topbar("Event staff") + (shared ? organizerStaffView({ view: staffManagement, fields: venueDirectory, error: staffManagementError, busy: staffManagementBusy }) : `<section class="card"><h2>Bring your crew</h2><p>Save this event to GameTime to share its code, open field check-in and reward your staff.</p>${state.authMode === "member" ? '<button class="primary wide" data-action="publish-event">SAVE EVENT TO GAMETIME</button>' : "<p>Sign in with your PBN account to connect an event.</p>"}</section>`), "event-dashboard");
    }
    function renderActivity() {
      const log = getEventLog();
      page(`${topbar("Activity Log")}<section class="card"><span class="eyebrow">APPEND-ONLY LOCAL AUDIT</span><div class="list">${log.length ? log.slice().reverse().map((a) => `<div class="list-row"><div><strong>${a.type.replaceAll("_", " ")}</strong><small>${new Date(a.at).toLocaleString()}</small></div><span class="status">${a.syncStatus}</span></div>`).join("") : `<div class="empty">Actions will appear here immediately, even offline.</div>`}</div></section>`, "event-dashboard");
    }
    function listingItem(id) {
      if (state.authMode !== "member") return null;
      return (state.remoteSetups || []).find((item) => item.id === id && item.canManageListing) || null;
    }
    function showListingAction(id, action) {
      const item = listingItem(id);
      if (!item || listingMutation || publishingListing) return;
      if (action !== "DELETE") return void changeListingVisibility(id, action, item.visibility);
      modalBody.innerHTML = `<section class="listing-confirmation"><h2>Delete ${escapeHtml(item.name)}?</h2><p>This removes the listing from public events, the map, and your active dashboard.</p><p>Registrations, payments, and scores are kept. You can restore it from Deleted listings.</p><div class="button-row"><button class="secondary" value="cancel">KEEP LISTING</button><button class="danger" type="button" data-action="confirm-listing-action" data-event-id="${escapeHtml(id)}" data-listing-action="DELETE" data-expected-visibility="${escapeHtml(item.visibility)}">CONFIRM DELETE LISTING</button></div></section>`;
      modal.showModal();
    }
    async function changeListingVisibility(id, action, expectedVisibility) {
      if (listingMutation || publishingListing || !listingItem(id) || !["UNLIST", "DELETE", "RESTORE", "RELIST"].includes(action)) return;
      const generation = accountGeneration;
      const mutation = { id, action };
      listingMutation = mutation;
      if (modal.open) modalBody.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
      });
      render();
      try {
        const session = await readSecureSession();
        if (generation !== accountGeneration || !hasMemberSession(session)) return;
        if (action === "DELETE" && id === state.activeEventId) {
          if (state.controller?.activeAnchor) throw Error("Stop the match clock before deleting this listing.");
          await flushControllerSync();
          if (state.sync.pending || state.sync.inFlight || state.sync.conflict || syncBusy) throw Error("Save the current match to GameTime before deleting this listing. Check the connection and retry.");
        }
        if (generation !== accountGeneration) return;
        await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/listing", {
          method: "POST",
          body: JSON.stringify({ action, expectedVisibility, ...action === "DELETE" ? { confirmed: true } : {} })
        }, session.token);
        if (generation !== accountGeneration) return;
        const visibility = action === "DELETE" ? "DELETED" : action === "RELIST" ? "PUBLIC" : "UNLISTED";
        state.remoteSetups = (state.remoteSetups || []).map((item) => item.id === id ? { ...item, visibility, canControl: visibility !== "DELETED" && item.canControl } : item);
        state.remoteEvents = (state.remoteEvents || []).filter((item) => item.id !== id || visibility !== "DELETED").map((item) => item.id === id ? { ...item, visibility, publishedToGameTime: visibility === "PUBLIC" } : item);
        const workspace = state.eventWorkspaces?.[id];
        if (workspace?.event) Object.assign(workspace.event, { visibility, publishedToGameTime: visibility === "PUBLIC" });
        if (state.activeEventId === id) {
          Object.assign(state.event, { visibility, publishedToGameTime: visibility === "PUBLIC" });
          if (visibility === "DELETED") {
            stopFrame();
            stopControllerAudio();
            clearTimeout(syncTimer);
            state.session.active = false;
            state.controller.activeAnchor = null;
            state.route = "command-home";
          }
        }
        if (modal.open) modal.close();
        save();
        await refreshRemoteEvents();
        if (generation !== accountGeneration) return;
        toast(action === "DELETE" ? "Listing moved to Deleted listings." : action === "RESTORE" ? "Restored as unlisted. Publish it when you\u2019re ready." : action === "UNLIST" ? "Event hidden from public events and the map." : "Listing published.");
      } catch (error) {
        if (generation === accountGeneration) {
          if (modal.open) modal.close();
          await refreshRemoteEvents();
          if (generation === accountGeneration) toast(error.message || "Could not update the listing. Retry when connected.");
        }
      } finally {
        if (listingMutation === mutation) listingMutation = null;
        if (generation === accountGeneration) render();
      }
    }
    function renderPublishing() {
      const tournament = state.event.eventType === "Paintball tournament";
      const details = state.event.publication || {};
      if (!state.event.registrationProfile) {
        const profile = defaultRegistrationProfile(state.event.startDate);
        if (state.divisions[0]) {
          profile.divisions[0].id = state.divisions[0].id;
          profile.divisions[0].name = state.divisions[0].name;
        }
        state.event.registrationProfile = profile;
      }
      page(`${topbar("Publish to GameTime")}<section class="card"><h2>${escapeHtml(state.event.name)}</h2><p>${state.event.publishedToGameTime ? "Published in GameTime. Players and teams can register on the event page." : "Publishing opens registration and adds this event to PBN Events and its venue on the map. You can publish before teams or a schedule are ready."}</p>
      ${!state.event.fieldId ? '<p class="form-note">Choose a registered venue in Event Settings to appear on the map.</p><button class="secondary wide" data-route="event-settings">CHOOSE VENUE</button>' : ""}
      ${state.authMode !== "member" ? '<p class="form-note">Sign in with your PBN account to publish and upload layouts. Your private draft stays saved on this device.</p><button class="primary wide" data-route="settings">ACCOUNT SETTINGS</button>' : ""}
      ${tournament ? `<form id="publicationForm">${registrationFields("publicationRegistration", state.event.registrationProfile || defaultRegistrationProfile(state.event.startDate), organizerManager.context())}<button type="button" class="secondary wide" data-action="add-registration-division">ADD DIVISION</button><div class="field"><label for="eventWebsite">Event website (optional)</label><input id="eventWebsite" type="url" maxlength="2000" placeholder="https://" value="${escapeHtml(details.websiteUrl || "")}"></div><div class="field" data-event-payment${state.event.registrationProfile.competitionType === "RANKED" ? "" : " hidden"}><label for="eventPaypal">PayPal payment link (optional)</label><input id="eventPaypal" type="url" maxlength="2000" placeholder="https://paypal.me/\u2026" value="${escapeHtml(details.paypalUrl || "")}"></div><p class="muted">Registration is saved in GameTime. Payments open your PayPal link; payment confirmation is handled by the organizer.</p></form>
      <div class="field" data-event-brand${state.event.registrationProfile.organizerType !== "PERSONAL" ? "" : " hidden"}><label for="eventLeagueLogo">Organizer logo (PNG, JPEG or WebP)</label><input id="eventLeagueLogo" type="file" accept="image/jpeg,image/png,image/webp"></div>${state.event.registrationProfile?.leagueLogoUrl ? `<img src="${escapeHtml(state.event.registrationProfile.leagueLogoUrl)}" alt="League logo" style="max-width:140px;max-height:90px;object-fit:contain">` : ""}<h3>Field layouts</h3><p class="muted">Upload up to eight images. Players can open each layout from the GameTime event page.</p>${(details.layouts || []).map((layout) => `<div class="list-row"><span>${escapeHtml(layout.name)}</span><button type="button" class="secondary" data-action="remove-event-layout" data-layout="${escapeHtml(layout.id)}"${publishingListing ? " disabled" : ""}>Remove</button></div>`).join("")}
      <div class="field"><label for="eventLayouts">Add layout images</label><input id="eventLayouts" type="file" accept="image/jpeg,image/png,image/webp" multiple${publishingListing ? " disabled" : ""}></div>
      ${state.authMode === "member" ? `<button type="button" class="secondary wide" data-action="save-event-details"${publishingListing ? " disabled" : ""}>${publishingListing ? "SAVING\u2026" : "SAVE DETAILS & UPLOAD LAYOUTS"}</button><p class="muted">Saving uploads connects a private shared draft. Use Publish when it is ready for players.</p><button class="primary wide" data-action="publish-public-event"${publishingListing ? " disabled" : ""}>${publishingListing ? "SAVING\u2026" : state.event.publishedToGameTime ? "UPDATE PUBLIC LISTING" : "PUBLISH TO GAMETIME"}</button>` : ""}` : ""}
      ${state.event.publishedToGameTime ? `<a class="companion-return" href="https://www.pbnetwork.tv/game-time/app/events/community/${encodeURIComponent(state.activeEventId)}">OPEN EVENT IN GAMETIME</a>` : ""}
      ${eventListingControls(listingItem(state.activeEventId), Boolean(listingMutation))}${state.event.source === "PBN" ? `${eventCodeControl()}<button class="secondary wide" data-route="staff">EVENT STAFF</button>` : ""}</section>`, "event-dashboard");
    }
    async function layoutImage(file, logo = false) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12e6) throw Error("Choose a JPEG, PNG or WebP under 12 MB.");
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (image.naturalWidth * image.naturalHeight > 24e6) throw Error("Choose a layout image under 24 megapixels.");
        const scale = Math.min(1, (logo ? 640 : 1600) / image.naturalWidth, (logo ? 640 : 1600) / image.naturalHeight), canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!logo) {
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL(logo ? "image/png" : "image/jpeg", 0.78);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    async function savePublication(publish = false, removeLayoutId) {
      if (publishingListing || state.authMode !== "member") return;
      const form = $("#publicationForm");
      if (!form?.reportValidity()) return;
      if (publish && !state.event.fieldId) return toast("Choose a registered venue in Event Settings before publishing.");
      const input2 = { websiteUrl: $("#eventWebsite").value.trim(), paypalUrl: state.event.registrationProfile?.competitionType === "RANKED" ? $("#eventPaypal").value.trim() : "", ...removeLayoutId ? { removeLayoutId } : {} };
      const registrationProfile = readRegistrationFields("publicationRegistration", state.event.registrationProfile || {}, organizerManager.context());
      const logo = registrationProfile.organizerType !== "PERSONAL" ? $("#eventLeagueLogo")?.files?.[0] : null;
      const files = Array.from($("#eventLayouts")?.files || []);
      state.event.registrationProfile = registrationProfile;
      save();
      if (files.length + (state.event.publication?.layouts?.length || 0) > 8) return toast("An event can have up to eight layout images.");
      const generation = accountGeneration, originalId = state.activeEventId;
      publishingListing = true;
      try {
        const logoImage = logo ? await layoutImage(logo, true) : null;
        const images = [];
        for (const file of files) images.push({ name: file.name.slice(0, 120), image: await layoutImage(file) });
        if (generation !== accountGeneration || state.activeEventId !== originalId) return;
        const id = state.event.source === "PBN" ? originalId : await publishCurrentEvent();
        if (!id || generation !== accountGeneration || state.activeEventId !== id) return;
        const session = await readSecureSession();
        if (!hasMemberSession(session) || generation !== accountGeneration) return;
        const profile = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/registration-setup", { method: "POST", body: JSON.stringify({ ...registrationProfile, revision: state.event.registrationProfile?.revision ?? 0 }) }, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        state.event.registrationProfile = profile;
        state.divisions = profile.divisions.map((d) => ({ ...state.divisions.find((old) => old.id === d.id), ...d, teams: state.divisions.find((old) => old.id === d.id)?.teams || 0 }));
        if (logoImage) state.event.registrationProfile = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/league-logo", { method: "POST", body: JSON.stringify({ image: logoImage }) }, session.token);
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        let details = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/details", { method: "POST", body: JSON.stringify(input2) }, session.token);
        for (const image of images) {
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          details = await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/layouts", { method: "POST", body: JSON.stringify(image) }, session.token);
        }
        if (generation !== accountGeneration || state.activeEventId !== id) return;
        state.event.publication = { websiteUrl: details.websiteUrl, paypalUrl: details.paypalUrl, layouts: details.layouts.map(({ id: id2, name }) => ({ id: id2, name })) };
        save();
        if (publish) {
          await flushControllerSync();
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          if (state.sync.pending || state.sync.error || state.sync.conflict) throw Error("Save the latest event settings to GameTime before publishing. Check the connection and retry.");
          await authRequest("/api/game-time/player/events/" + encodeURIComponent(id) + "/publish", { method: "POST", body: "{}" }, session.token);
          if (generation !== accountGeneration || state.activeEventId !== id) return;
          state.event.publishedToGameTime = true;
          logAction("EVENT_PUBLISHED_TO_GAMETIME");
        }
        toast(publish ? "Published. Players can find and register for this event in GameTime." : "Event details and layouts saved.");
      } catch (error) {
        if (generation === accountGeneration) toast(error.message || "Could not save. Your private event is still saved.");
      } finally {
        if (generation === accountGeneration) {
          publishingListing = false;
          save();
          render();
        }
      }
    }
    function venueSettings() {
      const manager = fieldManager.snapshot();
      const owned = manager.hub?.owned || [];
      const field = owned.find((item) => item.id === manager.selected);
      if (!field) return "";
      const switcher = owned.length > 1 ? '<div class="button-row">' + owned.map((item) => '<button type="button" class="secondary" data-fm-action="select" data-field-id="' + htmlText(item.id) + '" aria-pressed="' + (item.id === field.id) + '">' + htmlText(item.name) + "</button>").join("") + "</div>" : "";
      return '<section class="card"><p class="fm-kicker">Venue profile</p><h2>' + htmlText(field.name) + "</h2>" + switcher + '<button type="button" class="secondary wide" data-action="venue-guide">Edit venue details</button><div data-venue-brand-settings="' + htmlText(field.id) + '"></div>' + fieldManager.postManagementView() + '<details><summary>Venue tools</summary><button type="button" class="secondary wide" data-action="venue-tour-start">Dashboard tour</button><button type="button" class="secondary wide" data-action="venue-claim-another">Manage another field</button></details></section>';
    }
    function renderSettings() {
      if (playerController) return page(topbar("Controller settings", "match-control") + '<section class="card"><h2>Audio</h2>' + focusButton() + '<button type="button" class="secondary wide" data-action="test-announcements">Test announcements</button>' + audioAlertMarkup() + selectField("countdownCue", "Countdown sound", [["field-reference-beep", "Field controller reference"], ["scoreboard-beep", "Electronic scoreboard"], ["referee-timer-beep", "Referee timer"], ["tournament-beep", "Tournament start system"]], state.audio?.countdownCue) + "</section>", "settings");
      page(`${topbar("Settings", "command-home")}<button class="secondary" data-route="account-activity">All activity</button>${venueSettings()}<section class="card"><span class="eyebrow">LEARN FIELD MANAGER</span><h2>Help & walkthroughs</h2><p>Optional setup guides for players, venue owners and league owners. Try the ready-to-play test scrimmage to learn Match Control.</p><button type="button" class="primary wide" data-learning-action="hub">OPEN WALKTHROUGHS</button><button type="button" class="secondary wide" data-learning-action="training">TRY TEST SCRIMMAGE</button></section><section class="card"><span class="eyebrow">ACCOUNT</span><h2>${escapeHtml(state.authMode === "member" ? state.member?.screenName || state.member?.email || "PBN Member" : "Offline practice")}</h2><p class="muted">${escapeHtml(state.member?.email || "Practice clock and scores stay on this device.")}</p>${state.authMode === "member" ? '<div class="button-row"><button class="secondary" data-action="sign-out">SIGN OUT</button><button class="danger" data-action="delete-account">DELETE ACCOUNT</button></div>' : ""}</section><section class="card"><span class="eyebrow">AUDIO</span>${focusButton()}${!playerController && state.authMode === "member" ? '<button type="button" class="secondary" data-route="field-playlists">Field playlists</button>' : ""}<button type="button" class="secondary wide" data-action="test-announcements">TEST ANNOUNCEMENTS</button>${audioAlertMarkup()}<p class="muted">Base, Point Approved, Point Reversed, No Points, Game Started, Game Stopped and Towel with beeper.</p>${selectField("countdownCue", "Countdown sound", [["field-reference-beep", "Field controller reference"], ["scoreboard-beep", "Sharp electronic scoreboard"], ["referee-timer-beep", "Clean referee timer"], ["tournament-beep", "Loud tournament start system"]], state.audio?.countdownCue)}</section><section class="card"><h2>GameTime connection</h2><p>Your PBN account connects automatically. Shared event scores are kept on this device until GameTime confirms each save.</p><button class="primary wide" data-action="retry-sync">CHECK CONNECTION</button><button class="secondary wide" data-action="export-log">EXPORT EVENT LOG</button></section>`, "settings");
    }
    function startFrame() {
      stopFrame();
      const tick = () => {
        updateClocks();
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    function stopFrame() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
    }
    function isPrivatePractice(){
      return !playerController && state.event?.source==="PBN" && state.event.visibility==="PRIVATE" &&
        !state.event.privateShowcase && state.event.registrationProfile?.competitionType==="PRACTICE";
    }
    let watchingReset=false;
    async function followPracticeReset(){
      if(watchingReset||document.hidden||!isPrivatePractice()||!state.authenticated||syncBusy)return;
      const id=state.activeEventId,gen=accountGeneration;
      if(!id || !["live-controller","event-dashboard","standings","playoffs","master-schedule"].includes(state.route))return;
      watchingReset=true;
      try{
        const session=await readSecureSession();
        if(!hasMemberSession(session))return;
        const delta=await authRequest("/api/game-time/player/controller/"+encodeURIComponent(id)+"?practiceWatch=1",{method:"GET"},session.token);
        if(!delta?.epoch||id!==state.activeEventId||gen!==accountGeneration||state.sync.practiceEpoch===delta.epoch||syncBusy)return;
        if(!await restoreControllerWorkspace(id,true)||id!==state.activeEventId||gen!==accountGeneration||syncBusy)return;
        const w=state.eventWorkspaces[id];
        if(!w?.practiceEpoch||w.practiceEpoch===state.sync.practiceEpoch)return;
        stopFrame();stopControllerAudio();
        if(modal.open)modal.close();
        pointSelection=null;conflictPreview=null;
        for(const k of ["schedule","standings","session","scheduleDraft","sync"])state[k]=clone(w[k]);
        state.controller=normalizeControllerState(clone(w.controller));
        save();render();toast("Practice updated by the owner. Clocks stopped.");
      }catch{/* Keep polling after a temporary loss of signal. */}
      finally{watchingReset=false}
    }
    setInterval(followPracticeReset,3500);
    document.addEventListener('visibilitychange',followPracticeReset);
    function startAnchor(kind, ms, startedAt = Date.now()) {
      controllerAudio.cancelCountdown();
      state.controller.activeAnchor = { kind, startedAt, startingMs: ms };
      save();
    }
    function anchoredRemaining(anchor) {
      return Math.max(0, anchor.startingMs - Math.max(0, Date.now() - anchor.startedAt));
    }
    let lastMusicTick = 0, lastTimeoutClock;
  function updateClocks() {
    const anchor = state.controller?.activeAnchor;
    const breakLeft = anchor?.kind === "break" ? anchoredRemaining(anchor) : Infinity;
    if (Date.now() - lastMusicTick >= (breakLeft <= 15000 && breakLeft > 10000 ? 50 : 200)
        || (breakLeft <= 10000 && state.controller.breakMs > 10000)) {
      lastMusicTick = Date.now(); syncBreakMusic();
    }
    if (breakLeft > 12000 || state.controller.phase !== "BREAK_RUNNING") controllerAudio.cancelCountdown();
      if (state.event?.privateShowcase && state.event?.showcaseMode === "GAMETIME") return;
      const c = state.controller;
      if (!c.activeAnchor) return;
      const remaining = anchoredRemaining(c.activeAnchor);
      if (c.activeAnchor.kind === "break") {
        const priorBreak = c.breakMs;
        c.breakMs = remaining;
        const el = $("#breakClock");
        if (el) {
          const value = formatMs(remaining);
          if (el.textContent !== value) el.textContent = value;
          el.classList.toggle("warning", isFinalBreakCountdown(remaining));
        }
        if (remaining < 10000 && (priorBreak >= 10000 || el !== lastTimeoutClock)) {
          document.querySelectorAll('[data-action="team-timeout"]:not(:disabled)').forEach(button => { button.disabled = true; });
          lastTimeoutClock = el;
        }
        announceCountdown(remaining);
        if (remaining <= 0) {
          c.breakMs = 0;
          c.phase = "POINT_LIVE";
          if(isPrivatePractice()){
            c.practiceStart=clone({activeMatch:{...c.activeMatch,gameMs:c.gameMs},inactiveMatch:c.inactiveMatch||null,timeoutsUsed:c.timeoutsUsed||{},breakDefaultMs:c.breakDefaultMs});
          }
          // Keep the original deadline even when a render or a save delays this frame.
          const boundary = c.activeAnchor.startedAt + c.activeAnchor.startingMs;
          startAnchor("game", c.gameMs, boundary);
          c.gameMs = c.activeMatch.gameMs = anchoredRemaining(c.activeAnchor);
          const startedAt = c.activeAnchor.startedAt;
          const matchId = c.activeMatch.id;
          if (c.lastAnnouncement !== 0 && c.gameMs > 0 && Date.now() - boundary < 1500) {
            c.lastAnnouncement = 0;
            playCue("game-start-horn", synthHorn, () => {
              if (state.controller.phase === "POINT_LIVE" && state.controller.activeMatch.id === matchId && state.controller.activeAnchor?.startedAt === startedAt) speak("Game started");
            });
          }
          logAction("GAME_CLOCK_AUTO_STARTED", { gameMs: c.gameMs });
          renderController();
        }
      } else if (c.activeAnchor.kind === "game") {
        c.gameMs = remaining;
        c.activeMatch.gameMs = remaining;
        const el = $("#gameClock");
        if (el && (state.event?.matchTerms?.mode !== "RACE_TO" || c.regulationClock)) { const value = formatMs(remaining); if (el.textContent !== value) el.textContent = value; }
        if (remaining <= 0 && state.event?.matchTerms?.mode !== "RACE_TO") {
          stopControllerAudio();
          snapshotController();
          const next = beginPointDraft(c, 0, { id: crypto.randomUUID(), at: now() });
          next.undoStack = c.undoStack;
          next.breakMs = next.nextBreakMs ?? next.breakDefaultMs;
          state.controller = next;
          logAction("GAME_CLOCK_EXPIRED", { matchId: next.activeMatch.id, awaitingDecision: true });
          speak("Game stopped");
          renderController();
        }
      }
      // The running anchor is persisted on start and every clock edit.
      // Avoid serializing the full tournament during the fade and countdown.
      if (c.activeAnchor?.kind === "break" && c.breakMs <= 15000) return;
      if (Date.now() - lastClockPersist >= 1e3) {
        lastClockPersist = Date.now();
        save();
      }
    }
    function announceCountdown(ms) {
      const scheduled = ms <= 12000 && controllerAudio.scheduleCountdown(ms,
        state.audio?.countdownCue || "field-reference-beep",state.controller.lastAnnouncement);
      const seconds = Math.ceil(ms / 1e3);
      if ([30, 20, 10].includes(seconds) && state.controller.lastAnnouncement !== seconds) {
        state.controller.lastAnnouncement = seconds;
        speak(`${seconds} seconds`, { interrupt: false });
        return;
      }
      if (seconds > 0 && seconds <= 9 && state.controller.lastAnnouncement !== seconds) {
        state.controller.lastAnnouncement = seconds;
        if (!scheduled) playCountdownCue();
      }
    }
    function playCountdownCue() {
      playCue(state.audio?.countdownCue || "field-reference-beep", () => tone(1450, 0.16));
    }
    function unlockCueAudio() {
      return controllerAudio.prepare(state.audio?.countdownCue || "field-reference-beep");
    }
    function stopControllerAudio() {
      cueSequence += 1;
      clearTimeout(cueCompletionTimer);
      cueCompletionTimer = null;
      void controllerAudio.stop();
    }
    function playCue(name, fallback, onFinished) {
      const sequence = ++cueSequence;
      clearTimeout(cueCompletionTimer);
      cueCompletionTimer = null;
      const finish = () => {
        if (sequence === cueSequence) onFinished?.();
      };
      void controllerAudio.playCue(name).then(finish, (error) => {
        if (sequence !== cueSequence || isAudioCancellation(error)) return;
        fallback?.();
        if (onFinished) cueCompletionTimer = setTimeout(finish, 2050);
      });
    }
    function ensureAudio() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!audioContext) {
          // Field audio must use the media output even when the iPhone ringer is muted.
          if (!window.Capacitor?.isNativePlatform?.() && navigator.audioSession?.type === "auto") {
            try { navigator.audioSession.type = "playback"; } catch {}
          }
          audioContext = new Ctx();
        }
        if (["suspended", "interrupted"].includes(audioContext.state)) void audioContext.resume().catch(() => {});
        return audioContext;
      } catch {
        return null;
      }
    }
    function tone(frequency, seconds) {
      try {
        const ctx = ensureAudio();
        if (!ctx) return;
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        if (!venuePreferences().announcement) return;
      oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.72 * venuePreferences().announcement;
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start();
        gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + seconds);
        oscillator.stop(ctx.currentTime + seconds);
      } catch {
      }
    }
    function synthHorn() {
      try {
        const ctx = ensureAudio();
        if (!ctx) return;
        const gain = ctx.createGain();
        if (!venuePreferences().announcement) return;
      gain.gain.value = 0.68 * venuePreferences().announcement;
        gain.connect(ctx.destination);
        [260, 330].forEach((frequency) => {
          const oscillator = ctx.createOscillator();
          oscillator.type = "sawtooth";
          oscillator.frequency.value = frequency;
          oscillator.connect(gain);
          oscillator.start();
          oscillator.stop(ctx.currentTime + 2);
        });
        gain.gain.setValueAtTime(0.68 * venuePreferences().announcement, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(1e-3, ctx.currentTime + 2);
      } catch {
      }
    }
    function speak(text, options3) {
      breakMusic.during(controllerAudio.say(text, { ...options3, beeps: ["base", "game stopped", "point approved", "towel", "team timeout"].includes(String(text).trim().toLowerCase()) ? 3 : 0 }));
    }
    function testAnnouncements() {
      stopControllerAudio();
      void unlockCueAudio();
      ["Base", "Point approved", "Point reversed", "No points", "Game started", "Game stopped", "Towel", "Team timeout"].forEach((text, index) => speak(text, { interrupt: index === 0 }));
    }
    function snapshotController() {
      const { undoStack, ...current } = state.controller;
      const snapshot = clone(current);
      if (snapshot.activeAnchor) {
        const remaining = anchoredRemaining(snapshot.activeAnchor);
        if (snapshot.activeAnchor.kind === "break") snapshot.breakMs = remaining;
        else {
          snapshot.gameMs = remaining;
          if (snapshot.activeMatch) snapshot.activeMatch.gameMs = remaining;
        }
        snapshot.activeAnchor = { kind: snapshot.activeAnchor.kind, startedAt: Date.now(), startingMs: remaining };
      }
      state.controller.undoStack = [...undoStack, snapshot].slice(-20);
    }
    function pauseClock() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (!["BREAK_RUNNING", "POINT_LIVE", "BREAK_PAUSED", "GAME_PAUSED"].includes(c.phase)) return;
      stopControllerAudio();
      snapshotController();
      if (c.phase === "BREAK_RUNNING") {
        c.breakMs = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.breakMs;
        c.phase = "BREAK_PAUSED";
        c.activeAnchor = null;
      } else if (c.phase === "POINT_LIVE") {
        c.gameMs = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs;
        c.activeMatch.gameMs = c.gameMs;
        c.phase = "GAME_PAUSED";
        c.activeAnchor = null;
      } else if (c.phase === "BREAK_PAUSED") {
        c.phase = "BREAK_RUNNING";
        startAnchor("break", c.breakMs);
      } else {
        c.phase = "POINT_LIVE";
        startAnchor("game", c.gameMs);
      }
      const paused = c.phase.endsWith("PAUSED");
      logAction(paused ? "CLOCK_PAUSED" : "CLOCK_RESUMED", { phase: c.phase });
      if (paused) speak("Game stopped");
      else if (c.phase === "POINT_LIVE") speak("Game started");
      renderController();
    }
    function applyCaptainTimeout(teamId2, request = null) {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (request && (request.matchId !== c.activeMatch?.id || request.pointKey !== fieldPointKey(c))) return;
      try {
        const remaining = c.activeAnchor?.kind === "break" ? anchoredRemaining(c.activeAnchor) : c.breakMs;
        const next = captainTimeout(c, c.matchTerms || state.event.matchTerms, teamId2, remaining, { id: request?.id ?? crypto.randomUUID(), at: now(), timeoutAt: request?.timeoutAt, source: request ? "PHONE" : "OPERATOR" });
        stopControllerAudio();
        snapshotController();
        next.undoStack = c.undoStack;
        state.controller = next;
        logAction("TEAM_TIMEOUT", next.lastTeamTimeout);
        speak("Team timeout");
        if (modal.open && !request) modal.close();
        renderController();
        if (request) void flushControllerSync();
      } catch (error) {
        toast(error.message);
      }
    }
    function manualTowel(side, request = null) {
      if (controllerEditingLocked()) return;
      const c = state.controller, m = c.activeMatch;
      const teamId2 = request?.teamId ?? (side === "left" ? m?.leftPhysicalTeamId : side === "right" ? m?.rightPhysicalTeamId : null);
      if (request && (request.matchId !== m?.id || request.pointKey !== fieldPointKey(c))) return;
      try {
        const next = towelPoint(c, teamId2, c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs, { id: request?.id ?? crypto.randomUUID(), at: now(), source: request ? "PHONE" : "OPERATOR", awardPoint: true });
        stopControllerAudio();
        snapshotController();
        next.undoStack = c.undoStack;
        state.controller = next;
        logAction("TOWEL", { ...next.lastTowel, gameMs: next.gameMs });
        if (next.phase === "POINT_CONFIRMED") {
          logAction("POINT_APPROVED", next.pointConfirmation);
          finalizePointDecision(false);
        }
        speak("Towel");
        renderController();
        if (request) void flushControllerSync();
      } catch (error) {
        toast(error.message);
      }
    }
    async function fieldRequest(body, method = "POST") {
      const eventId = state.activeEventId, generation = accountGeneration;
      const session = await readSecureSession();
      if (!hasMemberSession(session) || state.event?.source !== "PBN") throw Error("Save this event to GameTime and sign in before connecting field devices.");
      const result = await authRequest("/api/game-time/player/controller/" + encodeURIComponent(eventId) + "/connections", { method, ...body ? { body: JSON.stringify(body) } : {} }, session.token);
      if (eventId !== state.activeEventId || generation !== accountGeneration) throw Error("The active event changed.");
      return result;
    }
    let fieldRegisteredEntries = [];
    async function assignCaptainEntries() {
      const match = state.controller.activeMatch, row = state.schedule.find((r) => r.id === match?.id);
      if (!row) return toast("Save a scheduled match before assigning captains.");
      const left = $("#captainLeftEntry")?.value, right = $("#captainRightEntry")?.value;
      if (!left || !right || left === right) return toast("Choose two different registered teams.");
      if (![left, right].every((id) => fieldRegisteredEntries.some((e) => e.id === id && String(e.divisionId || "") === String(row.divisionId || "")))) return toast("Choose entries from this match\u2019s division.");
      row.leftEntryId = left;
      row.rightEntryId = right;
      match.leftEntryId = left;
      match.rightEntryId = right;
      logAction("CAPTAIN_ENTRIES_ASSIGNED", { matchId: match.id, leftEntryId: left, rightEntryId: right });
      const panel = $("#fieldConnectionStatus");
      await flushControllerSync();
      if (panel?.isConnected && modal.open) renderFieldConnections();
      if (state.sync.pending || state.sync.error || state.sync.conflict) return toast("Assignments are not synced yet. Reconnect and save before using captain controls.");
      toast("GameTime team assignments saved.");
    }
    function fieldConnectionMarkup() {
      const match = state.controller.activeMatch;
      const shared = state.event?.source === "PBN";
      const assignment = match && shared ? "<section><h3>GameTime captain access</h3><p>Captains use their event dashboard in GameTime. Select the registered entry for each team in this match. Only current team Coaches can send towel and timeout requests.</p>" + selectField("captainLeftEntry", match.leftTeam, [["", "Choose registered team"], ...fieldRegisteredEntries.map((e) => [e.id, e.name + " \xB7 " + e.id.slice(-6)])], match.leftEntryId || "") + selectField("captainRightEntry", match.rightTeam, [["", "Choose registered team"], ...fieldRegisteredEntries.map((e) => [e.id, e.name + " \xB7 " + e.id.slice(-6)])], match.rightEntryId || "") + '<button class="secondary wide" type="button" data-action="assign-captain-entries">SAVE TEAM ASSIGNMENTS</button></section>' : "";
      const legacy = fieldLinks.filter((link) => link.role === "TOWEL" && !link.revoked && link.expiresAt > Date.now()).map((link) => '<section class="field-link-row"><strong>Captain control link</strong><button type="button" class="danger" data-action="revoke-field-link" data-link-id="' + escapeHtml(link.id) + '">Revoke</button></section>').join("");
      return staffSwitch() + (staffOnly() ? "<p>Staff only on this controller. Pit displays stay connected.</p>" : assignment || "<h2>GameTime captain access</h2><p>Select a scheduled match to assign captains.</p>") + legacy + '<p id="fieldConnectionStatus" role="status"></p>';
    }
    function renderFieldConnections() {
      modalBody.innerHTML = fieldConnectionMarkup();
      modal.showModal();
    }
    async function showFieldConnections() {
      fieldLinks = [];
      fieldRegisteredEntries = [];
      renderFieldConnections();
      if (state.event?.source !== "PBN") return;
      const eventId = state.activeEventId, generation = accountGeneration, panel = $("#fieldConnectionStatus");
      try {
        const result = await fieldRequest(null, "GET");
        if (!modal.open || !panel?.isConnected) return;
        fieldLinks = result.links;
        const session = await readSecureSession();
        const registrations = await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(eventId) + "/registrations", {}, session.token).catch(() => ({ entries: [] }));
        if (state.activeEventId !== eventId || generation !== accountGeneration || !modal.open || !panel.isConnected) return;
        fieldRegisteredEntries = registrations.entries.filter((e) => e.kind === "TEAM" && e.teamId);
        state.connection.fieldDevices ||= {};
        state.connection.fieldDevices[eventId] = true;
        save();
        if (modal.open && $("#fieldConnectionStatus") && state.activeEventId === eventId) {
          renderFieldConnections();
          const status = $("#fieldConnectionStatus");
          if (status) status.textContent = "";
        }
      } catch (error) {
        if (panel?.isConnected) panel.textContent = error.message;
      }
    }
    function showPitMonitor() {
      const eventId = state.activeEventId;
      const shared = state.event?.source === "PBN";
      const url = new URL("/game-time/pit-monitor", authApiOrigin());
      url.searchParams.set("event", eventId);
      modalBody.innerHTML = "<h2>TV pit monitor</h2><p>Every TV follows the active set on this field, including deck changes and the next match.</p>" + (shared ? "<p>On PBN TV, sign in with your operator account and select <strong>" + escapeHtml(state.event.name) + '</strong> from your events.</p><section class="roku-connect"><h3>Connect Roku</h3><p>On PBN TV, choose \u201CPair a field display with a code.\u201D</p><label for="rokuCode">Six-digit TV code</label><input id="rokuCode" type="text" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="000000"><button type="button" class="primary wide" data-action="connect-roku">Connect Roku</button><p id="rokuStatus" role="status"></p></section><a class="primary wide pit-monitor-link" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(url.href) + '">Open pit monitor</a>' + (state.event.privateShowcase ? "" : '<details class="pit-monitor-options"><summary>TV browser link</summary><p>Use one read-only link on any TV browser for up to 12 hours.</p><div id="pitBrowserLinks"><button type="button" class="secondary" data-action="load-tv-links">Manage TV link</button></div></details>') : '<p>Save this event to GameTime to make the live scoreboard available on a TV.</p><button type="button" class="primary wide" data-action="publish-event">Save event to GameTime</button>');
      modal.showModal();
    }
    async function connectRoku(button) {
      const input2 = $("#rokuCode"), status = $("#rokuStatus");
      if (!input2 || !status || button.disabled) return;
      const code = input2.value.trim();
      if (!/^[0-9]{6}$/.test(code)) {
        status.textContent = "Enter the six-digit code shown on the Roku.";
        input2.focus();
        return;
      }
      const eventId = state.activeEventId, generation = accountGeneration;
      button.disabled = true;
      status.textContent = "Connecting\u2026";
      try {
        const session = await readSecureSession();
        if (!button.isConnected || !modal.open || generation !== accountGeneration || eventId !== state.activeEventId) return;
        if (!hasMemberSession(session)) throw Error("Sign in with the event operator account.");
        await authRequest("/api/game-time/operator-monitor?event=" + encodeURIComponent(eventId), { method: "POST", body: JSON.stringify({ action: "PAIR_ROKU", code }) }, session.token);
        status.textContent = "Press OK on the Roku to confirm this event.";
        input2.value = "";
      } catch (error) {
        status.textContent = error.message;
      } finally {
        button.disabled = false;
      }
    }
    modalBody.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target.id === "rokuCode") {
        event.preventDefault();
        modalBody.querySelector('[data-action="connect-roku"]')?.click();
      }
    });
    let tvLinkBusy = false;
    function pitLinkList(links) {
      const active = links.filter((link) => link.role === "PIT" && !link.revoked && link.expiresAt > Date.now());
      const current = active.find((link) => fieldLinkUrls.has(link.id));
      const row = (link) => '<button type="button" class="secondary" data-action="revoke-field-link" data-link-id="' + escapeHtml(link.id) + '">Close link expiring ' + escapeHtml(new Date(link.expiresAt).toLocaleTimeString()) + "</button>";
      return (current ? '<div class="button-row"><a class="primary pit-monitor-link" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(fieldLinkUrls.get(current.id)) + '">Open TV link</a><button type="button" class="secondary" data-action="copy-field-link" data-link-id="' + escapeHtml(current.id) + '">Copy TV link</button></div><input readonly aria-label="TV browser link" value="' + escapeHtml(fieldLinkUrls.get(current.id)) + '">' : '<button type="button" class="secondary" data-action="create-field-link">Create TV link</button>') + active.map(row).join("");
    }
    async function manageTvLinks(create = false) {
      const panel = $("#pitBrowserLinks");
      if (!panel || tvLinkBusy || state.event?.privateShowcase) return;
      const eventId = state.activeEventId, generation = accountGeneration;
      tvLinkBusy = true;
      panel.textContent = create ? "Creating TV link\u2026" : "Loading TV links\u2026";
      try {
        if (create) {
          await flushControllerSync();
          if (eventId !== state.activeEventId || generation !== accountGeneration || !panel.isConnected) return;
          if (state.sync.pending || state.sync.inFlight || state.sync.error || state.sync.conflict) throw Error("Sync the match before creating a TV link.");
          const result = await fieldRequest({ action: "CREATE", role: "PIT" });
          const url = new URL("/game-time-controller/pit-monitor.html", authApiOrigin());
          url.hash = new URLSearchParams({ event: eventId, key: result.token }).toString();
          fieldLinkUrls.set(result.link.id, url.href);
          fieldLinks = [result.link, ...fieldLinks];
        } else {
          const result = await fieldRequest(null, "GET");
          fieldLinks = result.links;
        }
        panel.innerHTML = pitLinkList(fieldLinks);
      } catch (error) {
        panel.innerHTML = '<p role="status">' + escapeHtml(error.message) + '</p><button type="button" class="secondary" data-action="load-tv-links">Retry</button>';
      } finally {
        tvLinkBusy = false;
      }
    }
    async function revokeFieldLink(linkId) {
      const panel = $("#pitBrowserLinks"), captain = $("#fieldConnectionStatus");
      try {
        await fieldRequest({ action: "REVOKE", linkId });
        fieldLinks = fieldLinks.filter((l) => l.id !== linkId);
        fieldLinkUrls.delete(linkId);
        if (panel?.isConnected) panel.innerHTML = pitLinkList(fieldLinks);
        else if (captain?.isConnected) renderFieldConnections();
        toast("Link closed.");
      } catch (error) {
        toast(error.message);
      }
    }
    async function copyFieldLink(linkId) {
      const url = fieldLinkUrls.get(linkId);
      if (!url) return;
      try {
        await navigator.clipboard.writeText(url);
        toast("TV link copied.");
      } catch {
        toast("Select and copy the TV link shown here.");
      }
    }
    async function pollFieldConnections() {
      if (playerController || fieldPollBusy || document.hidden || state.route !== "live-controller" || !state.authenticated || state.event?.source !== "PBN" || controllerEditingLocked()) return;
      if (syncBusy || state.sync.pending || state.sync.inFlight || state.sync.error) {
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = "Waiting for match sync. Phone towel controls are unavailable.";
        return;
      }
      fieldPollBusy = true;
      const eventId = state.activeEventId, pointKey = fieldPointKey(state.controller), generation = accountGeneration;
      try {
        const result = await fieldRequest({ action: "POLL", staffOnly: staffOnly(), instantTowel: !staffOnly(), deviceId: fieldOperatorDevice, pointKey, phase: state.controller.phase, matchId: state.controller.activeMatch?.id });
        if (eventId !== state.activeEventId || pointKey !== fieldPointKey(state.controller) || generation !== accountGeneration || document.hidden || state.route !== "live-controller" || controllerEditingLocked()) return;
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = "Field devices connected. Keep Match Control open.";
        if (!staffOnly() && result.requests?.length) {
          const command = result.requests[0];
          if (command.control === "TIMEOUT") applyCaptainTimeout(command.teamId, command);
          else manualTowel(null, command);
        }
      } catch (error) {
        if ($("#fieldConnectionStatus")) $("#fieldConnectionStatus").textContent = error.message;
      } finally {
        fieldPollBusy = false;
      }
    }
    function base() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (!["POINT_LIVE", "GAME_PAUSED"].includes(c.phase)) return;
      pointSelection = null;
      stopControllerAudio();
      const remaining = c.activeAnchor ? anchoredRemaining(c.activeAnchor) : c.gameMs;
      const next = beginPointDraft(c, remaining, { id: crypto.randomUUID(), at: now() });
      next.breakMs = next.nextBreakMs ?? next.breakDefaultMs;
      snapshotController();
      next.undoStack = c.undoStack;
      state.controller = next;
      logAction("BASE", { pointId: next.pointDraft.id, matchId: next.activeMatch.id, gameMs: remaining });
      speak("Base");
      renderController();
    }
    function selectPointTeam(side) {
      const c = state.controller;
      if (controllerEditingLocked() || c.phase !== "POINT_STOPPED_WAITING_DECISION" || !["left", "right"].includes(side) || !c.pointDraft?.id) return;
      pointSelection = { id: c.pointDraft.id, side };
      renderController();
    }
    function choosePointType(kind) {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (c.phase !== "POINT_STOPPED_WAITING_DECISION") return;
      if (kind !== "none" && (!pointSelection || pointSelection.id !== c.pointDraft?.id)) return toast("Choose the team receiving the point.");
      if (currentDeckStyle() === "split" && !c.inactiveMatch) return toast("No second match is assigned to this event.");
      try {
        const result = resolveSelectedPoint(c, kind, pointSelection?.side, { at: now() });
        stopControllerAudio();
        snapshotController();
        result.controller.undoStack = c.undoStack;
        state.controller = result.controller;
        pointSelection = null;
        logAction(result.decision.kind === "approve" ? "POINT_APPROVED" : result.decision.kind === "reverse" ? "POINT_REVERSED" : "NO_POINT", result.decision);
        finalizePointDecision(false);
        ensureAudio();
        void unlockCueAudio();
        speak(result.voice);
        renderController();
      } catch (error) {
        toast(error.message);
      }
    }
    function adjustScore(side, delta) {
      if (controllerEditingLocked() || !["left", "right"].includes(side)) return;
      const c = state.controller;
      const match = c.activeMatch;
      if (!match) return;
      const teamId2 = side === "left" ? match.leftPhysicalTeamId : match.rightPhysicalTeamId;
      if (c.phase === "POINT_STOPPED_WAITING_DECISION") {
        try {
          const next = adjustPointScore(c, side, delta);
          if (previewPointScore(next, side) === previewPointScore(c, side)) return;
          snapshotController();
          next.undoStack = c.undoStack;
          state.controller = next;
          logAction("POINT_SCORE_ADJUSTED", { pointId: next.pointDraft.id, teamId: teamId2, side, delta });
        } catch (error) {
          return toast(error.message);
        }
      } else {
        if (!["READY", "BREAK_PAUSED", "GAME_PAUSED", "MATCH_COMPLETE"].includes(c.phase)) return;
        const key = teamId2 === match.leftTeamId ? "leftScore" : "rightScore";
        const value = Math.max(0, Math.min(1e3, match[key] + delta));
        if (value === match[key]) return;
        snapshotController();
        match[key] = value;
        if (mercyRuleReached(match, state.event)) {
          match.gameMs = c.gameMs;
          match.complete = true;
          match.finishReason = "MERCY_RULE";
          c.activeAnchor = null;
          c.completedMatches = completedMatches(c);
          if (!refreshTournament()) state.standings = eventStandings(state.teams, c);
          if (currentDeckStyle() === "split" && c.inactiveMatch && !c.inactiveMatch.complete) {
            [c.activeMatch, c.inactiveMatch] = [c.inactiveMatch, match];
            c.gameMs = c.activeMatch.gameMs;
            c.breakMs = c.nextBreakMs ?? c.breakDefaultMs;
            delete c.nextBreakMs;
            c.phase = "BREAK_RUNNING";
            c.lastAnnouncement = null;
            startAnchor("break", c.breakMs);
          } else c.phase = "MATCH_COMPLETE";
          logAction("MATCH_COMPLETED", { matchId: match.id, finishReason: "MERCY_RULE" });
        } else if (match.finishReason === "MERCY_RULE") {
          delete match.finishReason;
          match.complete = false;
          match.complete = controllerMatchComplete(match);
          if (!match.complete) {
            c.phase = "GAME_PAUSED";
            c.activeAnchor = null;
            delete c.completedMatches?.[match.id];
          }
          c.completedMatches = completedMatches(c);
          if (!refreshTournament()) state.standings = eventStandings(state.teams, c);
        }
        logAction("MANUAL_SCORE_CORRECTION", { matchId: match.id, teamId: teamId2, side, delta });
      }
      renderController();
    }
    function startBreak() {
      if (controllerEditingLocked()) return;
      const c = state.controller;
      if (c.phase === "POINT_STOPPED_WAITING_DECISION") {
        if (currentDeckStyle() === "split" && !c.inactiveMatch) return toast("No second match is assigned to this event.");
        try {
          const result = commitPointDraft(c, { at: now() });
          stopControllerAudio();
          snapshotController();
          result.controller.undoStack = c.undoStack;
          state.controller = result.controller;
          logAction(result.decision.kind === "approve" ? "POINT_APPROVED" : result.decision.kind === "reverse" ? "POINT_REVERSED" : "NO_POINT", result.decision);
          finalizePointDecision(false);
          ensureAudio();
          void unlockCueAudio();
          speak(result.voice);
          renderController();
        } catch (error) {
          toast(error.message);
        }
        return;
      }
      if (c.phase !== "READY") return;
      stopControllerAudio();
      snapshotController();
      const ms = c.breakMs ?? c.breakDefaultMs;
      c.breakMs = ms;
      c.phase = "BREAK_RUNNING";
      c.lastAnnouncement = null;
      startAnchor("break", ms);
      logAction("BREAK_STARTED", { ms });
      ensureAudio();
      void unlockCueAudio();
      if (c.phase === "BREAK_RUNNING" && [30,20,10].includes(Math.ceil(ms/1000))) announceCountdown(ms);
      else speak(spokenDuration(ms));
      renderController();
    }
    function controllerMatchComplete(match) {
      if (mercyRuleReached(match, state.event)) {
        match.finishReason = "MERCY_RULE";
        return true;
      }
      if (match.finishReason === "MERCY_RULE") {
        delete match.finishReason;
        match.complete = false;
      }
      if (match.complete) return true;
      const terms = state.controller?.matchTerms || state.event?.matchTerms;
      if (terms?.mode === "RACE_TO") {
        return Math.max(match.leftScore, match.rightScore) >= terms.raceTo && match.leftScore !== match.rightScore;
      }
      return match.gameMs <= 0 || raceToComplete(match, state.session.format, state.session.pointLimit, "single");
    }
    function finalizePointDecision(shouldRender = true) {
      const c = state.controller;
      if (c.phase !== "POINT_CONFIRMED") return;
      const confirmation = c.pointConfirmation;
      if (confirmation?.matchId && confirmation.matchId !== c.activeMatch.id) {
        c.phase = "GAME_PAUSED";
        c.activeAnchor = null;
        c.pointDraftError = "This saved result belongs to another match. Use Undo to recover it.";
        save();
        if (shouldRender) renderController();
        return;
      }
      // Match Control uses the house rotation only.
      const pointAwarded = confirmation?.kind === "approve" || confirmation?.kind === "reverse";
      c.activeMatch.gameMs = c.gameMs;
      if (pointAwarded) {
        [c.activeMatch.leftPhysicalTeamId, c.activeMatch.rightPhysicalTeamId] = [c.activeMatch.rightPhysicalTeamId, c.activeMatch.leftPhysicalTeamId];
        [c.activeMatch.leftPhysicalTeam, c.activeMatch.rightPhysicalTeam] = [c.activeMatch.rightPhysicalTeam, c.activeMatch.leftPhysicalTeam];
      }
      c.activeMatch.complete = controllerMatchComplete(c.activeMatch);
      if (c.activeMatch.finishReason === "MERCY_RULE") logAction("MERCY_RULE_FINISH", { matchId: c.activeMatch.id, leftScore: c.activeMatch.leftScore, rightScore: c.activeMatch.rightScore });
      c.completedMatches = completedMatches(c);
      if (!refreshTournament()) state.standings = eventStandings(state.teams, c);
      c.pointConfirmation = null;
      c.pointDraft = null;
      c.pendingBaseSide = null;
      c.sideSwapFading = false;
      const shouldRotate = currentDeckStyle() === "split" && c.inactiveMatch && !c.inactiveMatch.complete;
      if (shouldRotate) {
        [c.activeMatch, c.inactiveMatch] = [c.inactiveMatch, c.activeMatch];
        c.gameMs = c.activeMatch.gameMs;
      }
      if (c.activeMatch.complete) {
        c.phase = "MATCH_COMPLETE";
        c.activeAnchor = null;
        if(state.scheduleDraft?.mixed||state.scheduleDraft?.gameDay){
          const row=state.schedule.find(m=>m.id===c.activeMatch.id);
          const tz=state.event.registrationProfile?.timeZone;
          try{
            const parts=new Intl.DateTimeFormat("en-CA",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).formatToParts(new Date());
            const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
            if(row?.date===v.year+"-"+v.month+"-"+v.day)window.PbnMixed.project(state.schedule,state.scheduleDraft.mixed||{start:state.scheduleDraft.start,slot:state.scheduleDraft.matchMinutes,breaks:state.scheduleDraft.libraryBreaks},row,60*Number(v.hour)+Number(v.minute)+Math.ceil((state.event.matchTerms?.betweenMatchesSeconds||0)/60));
          }catch{ /* An invalid venue zone must never interrupt scoring. */ }
        }
        logAction("MATCH_COMPLETED", { matchId: c.activeMatch.id });
      } else {
        c.breakMs = c.nextBreakMs ?? c.breakDefaultMs;
        delete c.nextBreakMs;
        c.phase = "BREAK_RUNNING";
        const seconds = Math.ceil(c.breakMs / 1e3);
        c.lastAnnouncement = [30, 20].includes(seconds) ? seconds : null;
        startAnchor("break", c.breakMs);
        if (shouldRotate) logAction("ACTIVE_INACTIVE_SWAPPED", { activeMatchId: c.activeMatch.id });
        logAction("BREAK_STARTED", { ms: c.breakMs, pointId: confirmation?.pointId });
      }
      save();
      if (shouldRender) renderController();
    }
    function undo() {
      if (controllerEditingLocked()) return;
      const undoStack = state.controller.undoStack;
      const snapshot = undoStack.pop();
      if (!snapshot) return toast("Nothing to undo.");
      if (snapshot.pointHistory?.length !== state.controller.pointHistory?.length) breakMusic.undo();
      state.controller = normalizeControllerState({ ...clone(snapshot), undoStack });
      if (!refreshTournament()) state.standings = eventStandings(state.teams, state.controller);
      const c = state.controller;
      if (c.activeAnchor) {
        const ms = c.activeAnchor.kind === "break" ? c.breakMs : c.gameMs;
        c.activeAnchor = { kind: c.activeAnchor.kind, startedAt: Date.now(), startingMs: ms };
      }
      stopControllerAudio();
      logAction("UNDO");
      renderController();
    }
    function gameClockEditable(c) {
      return Boolean(c?.activeMatch && !c.activeMatch.complete && !c.activeAnchor &&
        (c.phase === "GAME_PAUSED" || c.phase === "BREAK_PAUSED") &&
        ((c.matchTerms || state.event?.matchTerms)?.mode !== "RACE_TO" || c.regulationClock) &&
        !c.pointDraftError && !controllerEditingLocked());
    }
    function showGameClockPicker() {
      const current = state.controller;
      if (!gameClockEditable(current) || modal.open) return;
      const eventId = state.activeEventId, matchId = current.activeMatch.id;
      const previousMs = current.gameMs, phase = current.phase;
      const [minutes, seconds] = formatMs(previousMs).split(":");
      modalBody.innerHTML = `<h2>Set game time</h2>
        <p>Only the active game changes. The clock stays paused.</p>
        <div id="gameTimeFields" style="display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:10px">
          <label class="field" style="min-width:0;margin:0">Minutes<input id="gameMinutes" inputmode="numeric" enterkeyhint="next" autocomplete="off" style="width:100%;font-size:28px;text-align:center" value="${minutes}"></label>
          <span aria-hidden="true" style="font-size:28px;padding-bottom:10px">:</span>
          <label class="field" style="min-width:0;margin:0">Seconds<input id="gameSeconds" inputmode="numeric" enterkeyhint="done" autocomplete="off" style="width:100%;font-size:28px;text-align:center" value="${seconds}"></label>
        </div>
        <p role="alert" id="gameTimeError" style="color:#ffbaa9"></p>
        <button type="button" class="primary" id="saveGameTime" style="width:100%">Set game time</button>`;
      const min = $("#gameMinutes"), sec = $("#gameSeconds"), error = $("#gameTimeError");
      function applyTime() {
        const c = state.controller;
        if (!modal.open || !min.isConnected) return;
        if (!gameClockEditable(c) || state.activeEventId !== eventId || c.activeMatch.id !== matchId ||
            c.phase !== phase || c.gameMs !== previousMs) {
          modal.close();
          return toast("The match changed. Check the clock before editing again.");
        }
        if (!/^\d{1,3}$/.test(min.value) || !/^[0-5]?\d$/.test(sec.value)) {
          error.textContent = "Enter whole minutes and seconds from 0 to 59.";
          return;
        }
        const ms = (Number(min.value) * 60 + Number(sec.value)) * 1000;
        if (ms > 43200000) {
          error.textContent = "Game time cannot exceed 720 minutes.";
          return;
        }
        modal.close();
        if (ms === previousMs) return;
        snapshotController();
        c.gameMs = ms;
        c.activeMatch.gameMs = ms;
        logAction("GAME_CLOCK_ADJUSTED", {matchId, previousMs, ms, phase});
        renderController();
      }
      $("#saveGameTime").onclick = applyTime;
      $("#gameTimeFields").onkeydown = event => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        if (event.target === min) sec.focus();
        else applyTime();
      };
      min.onfocus = () => min.select();
      sec.onfocus = () => sec.select();
      modal.showModal();
      min.focus();
    }
    function showClockPicker() {
      clockPickerMode = "jump";
      renderClockPicker();
      modal.showModal();
    }
    function renderClockPicker() {
      const options3 = [];
      for (let s2 = 5; s2 <= 60; s2 += 5) options3.push(s2);
      for (let s2 = 90; s2 <= 300; s2 += 30) options3.push(s2);
      for (let s2 = 360; s2 <= 1500; s2 += 60) options3.push(s2);
      modalBody.innerHTML = `<h2>${clockPickerMode === "default" ? "Set New Default" : "Set Clock To"}</h2><button type="button" class="clock-default ${clockPickerMode === "default" ? "active" : ""}" data-action="set-default-mode">SET NEW DEFAULT (${formatMs(state.controller.breakDefaultMs)})</button><div class="clock-options">${options3.map((s2) => `<button type="button" data-clock-seconds="${s2}">${formatMs(s2 * 1e3)}</button>`).join("")}</div>`;
    }
    function setBreakClock(ms) {
      const c = state.controller;
      if (controllerEditingLocked() || !Number.isFinite(ms) || ms < 5e3 || ms > 15e5) return;
      if (clockPickerMode === "default" && state.event?.matchTerms) return toast("The default break is fixed by the Coaches' agreement.");
      snapshotController();
      const wasRunning = c.phase === "BREAK_RUNNING";
      const wasPaused = c.phase === "BREAK_PAUSED";
      c.breakMs = ms;
      c.lastAnnouncement = null;
      if (clockPickerMode === "default") c.breakDefaultMs = ms;
      if (wasRunning) {
        c.phase = "BREAK_RUNNING";
        startAnchor("break", ms);
      } else if (wasPaused) {
        c.phase = "BREAK_PAUSED";
        c.activeAnchor = null;
      } else if (["POINT_LIVE", "GAME_PAUSED", "POINT_STOPPED_WAITING_DECISION"].includes(c.phase)) c.nextBreakMs = ms;
      logAction(clockPickerMode === "default" ? "BREAK_DEFAULT_CHANGED" : "BREAK_CLOCK_JUMPED", { ms, running: wasRunning, paused: wasPaused });
      ensureAudio();
      if (c.phase === "BREAK_RUNNING" && [30,20,10].includes(Math.ceil(ms/1000))) announceCountdown(ms);
      else speak(spokenDuration(ms));
      modal.close();
      renderController();
    }
    function showConnection() {
      const mode = state.connection.baseUrl ? "custom" : "default";
      modalBody.innerHTML = `<h2>Connect PBN Backend</h2><div class="field-grid">
    ${selectField("connectionMode", "Backend", [["default", "PBNetwork.tv"], ["custom", "Custom server\u2026"]], mode)}
    <div class="field"><label for="connectionUrl">Backend base URL</label><input id="connectionUrl" type="url" placeholder="https://api.example.com" value="${escapeHtml(state.connection.baseUrl)}" required aria-describedby="connectionHint"><p id="connectionHint" class="form-note muted">Store the public base URL here. Configure <strong>PBN_BACKEND_ACCESS_TOKEN</strong> in the engine after import.</p></div>
  </div><button class="primary wide form-save" type="button" data-action="save-connection">SAVE CONNECTION</button>`;
      updateConnectionMode(mode);
      modal.showModal();
    }
    function updateConnectionMode(mode) {
      const url = $("#connectionUrl");
      url.disabled = mode !== "custom";
      url.closest(".field").hidden = url.disabled;
    }
    function saveConnection() {
      const url = $("#connectionUrl");
      if (!url.reportValidity()) return;
      const value = url.disabled ? "" : url.value.trim();
      state.connection.baseUrl = value;
      state.connection.configured = Boolean(value);
      venueDirectoryRequest = null;
      save();
      modal.close();
      toast(value ? "Custom connection saved." : "Default PBN connection saved.");
      render();
    }
    function showScrimmageSetup(practiceOnly = false) {
      modalBody.dataset.practiceOnly = String(practiceOnly);
      modalBody.innerHTML = `<h2>${practiceOnly ? "Practice clock" : "Start a Scrimmage"}</h2><p class="muted">${practiceOnly ? "Run a practice on this device. Create a GameTime scrimmage request from the home screen to arrange play with another PBN team." : "Choose your teams and format. Select a GameTime field to share this scrimmage with your crew."}</p><div class="field"><label for="scrimmageVenue">Venue</label><select id="scrimmageVenue"><option value="">Practice on this device</option></select></div><div class="field-grid"><div class="field"><label>Deck style</label><select id="scrimmageDeck"><option value="single">Single Deck (2 teams)</option><option value="split">Split Deck (4 teams)</option></select></div><div class="field"><label>Scoring format</label><select id="scrimmageFormat"><option value="race-to">Race-to</option><option value="uncapped">Uncapped points</option></select></div><div class="field"><label>Point limit</label><select id="scrimmagePointLimit">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${n === 3 ? "selected" : ""}>${n} points</option>`).join("")}</select></div>${practiceOnly ? '<div class="field"><label for="scrimmageMercyRuleLead">Mercy rule \u2014 point lead (optional)</label><input id="scrimmageMercyRuleLead" type="number" min="1" max="1000" step="1" placeholder="No mercy rule"><small>Leave blank to disable.</small></div>' : ""}<div class="field"><label>Left team</label><input id="scrimmageLeft" value="TEAM 1" maxlength="24"></div><div class="field"><label>Right team</label><input id="scrimmageRight" value="TEAM 2" maxlength="24"></div><div id="splitDeckTeams" class="field-grid hidden"><div class="field"><label>Second match \u2014 left team</label><input id="scrimmageNextLeft" value="TEAM 3" maxlength="24"></div><div class="field"><label>Second match \u2014 right team</label><input id="scrimmageNextRight" value="TEAM 4" maxlength="24"></div></div></div><button class="primary wide" style="margin-top:16px" type="button" data-action="start-scrimmage">OPEN CONTROLLER</button>`;
      modal.showModal();
      refreshScrimmageVenues();
      void loadVenueDirectory();
    }
    function localDateValue() {
      const today = /* @__PURE__ */ new Date();
      return [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
    }
    function parkActiveWorkspace() {
      if (coinConfirming) {
        toast("Wait for the current result to finish saving, then try again.");
        return false;
      }
      stopFrame();
      stopControllerAudio();
      const controller = state.controller;
      const anchor = controller?.activeAnchor;
      if (anchor) {
        const remaining = anchoredRemaining(anchor);
        if (anchor.kind === "break") {
          controller.breakMs = remaining;
          controller.phase = "BREAK_PAUSED";
        } else {
          controller.gameMs = remaining;
          if (controller.activeMatch) controller.activeMatch.gameMs = remaining;
          controller.phase = "GAME_PAUSED";
        }
        controller.activeAnchor = null;
      }
      save();
      return true;
    }
    function resumeSavedSession(eventId) {
      const stored = state.eventWorkspaces?.[eventId];
      if (!stored?.event || stored.event.id !== eventId) return toast("That saved session could not be found on this device.");
      if (stored.event.source === "PBN") {
        const shared = (state.remoteEvents || []).find((event) => event.id === eventId);
        if (!shared) return toast("Reopen this shared event from My PBN events when it is available.");
        return void activateRemoteEvent(shared);
      }
      if (state.activeEventId === eventId) return route(state.session?.active ? "live-controller" : "event-dashboard");
      const workspace = clone(stored);
      if (!parkActiveWorkspace()) return;
      state.activeEventId = eventId;
      state.event = workspace.event;
      if (workspace.league) state.league = workspace.league;
      for (const key of ["divisions", "teams", "fields", "staff", "schedule", "standings"]) state[key] = clone(workspace[key] || []);
      state.controller = normalizeControllerState(workspace.controller || emptyControllerForEvent(eventId));
      state.sync = { ...clone(defaultState.sync), ...workspace.sync };
      if (state.controller.activeAnchor) {
        const anchor = state.controller.activeAnchor;
        const remaining = anchoredRemaining(anchor);
        if (anchor.kind === "break") state.controller.breakMs = remaining;
        else {
          state.controller.gameMs = remaining;
          if (state.controller.activeMatch) state.controller.activeMatch.gameMs = remaining;
        }
        state.controller.phase = anchor.kind === "break" ? "BREAK_PAUSED" : "GAME_PAUSED";
        state.controller.activeAnchor = null;
      }
      state.tournamentPlan = clone(workspace.tournamentPlan || state.event?.tournamentPlan || null);
      state.scheduleDraft = clone(workspace.scheduleDraft || { ...defaultState.scheduleDraft, eventId, fields: state.fields.length, generated: false, published: false });
      state.session = clone(workspace.session || { ...defaultState.session, eventId, label: state.event.name });
      coinConfirming = false;
      logAction("SAVED_SESSION_OPENED", { eventId });
      route(state.session.active && state.controller.activeMatch ? "live-controller" : "event-dashboard");
    }
    function gameDayLaunch(){
      return playerController?"":'<section class="fm-panel" style="margin:12px 0"><button class="primary wide" type="button" data-action="game-day">Run a tournament</button><p class="muted">Today or a future date · Enter teams or paste existing matchups</p><button type="button" class="secondary wide" data-action="schedule-library">Bracket &amp; Schedule Builder</button></section>';
    }
    function gameDayTools(){
      if(!state.scheduleDraft?.gameDay||playerController)return "";
      const local=state.event.source==="local", ready=state.schedule.some(m=>m.left&&m.right);
      const sync=local&&state.event.registrationProfile?.organizerId;
      const status=local?(sync?"Saved on this device. Save privately for Roku and access from other devices.":"Local only. Roku requires a league or verified venue."):"Private tournament · Select the event on your pit monitors.";
      return '<section class="fm-panel"><p>'+status+'</p><div class="button-row">'+
        (sync&&ready?'<button type="button" class="primary" data-action="publish-event" '+(publishingEvent?'disabled':'')+'>Save privately for Roku</button>':'')+
        (ready?'<button type="button" class="secondary" data-action="run-event">Open Match Control</button>':'')+'</div></section>';
    }
    function openScheduleLibrary(){
      if(playerController||state.authMode!=="member")return;
      operatorShell?.close();
      const generation=accountGeneration,owner=state.ownerUserId;
      const alive=()=>generation===accountGeneration&&owner===state.ownerUserId&&state.authMode==="member";
      window.PbnLibrary.show({alive,events:(state.remoteEvents||[]).filter(e=>e.id&&e.name),assign:openGameDay,
        request:async(path,options)=>{
          const session=await readSecureSession();
          if(!alive()||!hasMemberSession(session)||session.user.id!==owner)throw Error("Sign in again to open your schedules.");
          return authRequest("/api/game-time/player/"+path,options,session.token);
        }});
    }
    function openGameDay(template=null){
      if(playerController||state.authMode!=="member")return;
      operatorShell?.close();
      if(state.session?.active&&state.controller?.activeAnchor)return toast("Pause the running clock before switching tournaments.");
      const owner=state.ownerUserId,generation=accountGeneration;
      const hosts=homeScopes();
      const nowDate=new Date();
      const time=String(nowDate.getHours()).padStart(2,"0")+":"+String(nowDate.getMinutes()).padStart(2,"0");
      window.PbnGameDay.show({hosts,template,library:()=>openScheduleLibrary(),today:localDateValue(),time,
        manage:()=>route("event-library"),
        create:(input,data)=>{
          if(owner!==state.ownerUserId||generation!==accountGeneration||state.controller?.activeAnchor)throw Error("Reopen tournament setup before switching events.");
          const {date,name,venue,start,org,race,slot,minutes,pause}=input;
          const id="local-event-"+crypto.randomUUID(),field={id:id+"-field-1",name:"Field 1",pitLeft:"Pit 1",pitRight:"Pit 2"};
          const format=race?"Race-to":"Uncapped",pointLimit=race||null;
          const deckStyle=input.mode==="teams"||data.sets.some(row=>row.length===2)?"split":"single";
          const profile={...defaultRegistrationProfile(date),competitionType:input.ranking,timeZone:input.zone,
            divisions:data.divisions.map(d=>({...newRegistrationDivision(d.name,date),format:"Xball",capacity:d.names.length}))};
          if(org)Object.assign(profile,{organizerId:org.id,organizerName:org.name,organizerType:org.type,leagueName:org.name,leagueId:org.type==="LEAGUE"?org.id:""});
          const divisions=data.divisions.map((d,i)=>({id:profile.divisions[i].id,name:d.name,teams:d.names.length,teamNames:d.names,format:"Xball",fieldNames:[field.name]}));
          const teams=divisions.flatMap(d=>d.teamNames);
          const plan=input.mode==="teams"||data.qualifiers||data.knockout?window.PbnTournamentPlanner.defaults(profile,date,date,[field.name]):null;
          if(plan)plan.divisions.forEach((d,i)=>Object.assign(d,{manualTeams:divisions[i].teamNames.slice(),qualifiers:data.playoffRules?.[i]?.count??Math.min(4,divisions[i].teams),
            ...(template?{matchesPerTeam:data.config.format==="round"?Math.min(20,divisions[i].teams-1):data.config.games,matchesPerDay:data.config.format==="round"?Math.min(20,divisions[i].teams-1):data.config.games}:{})}));
          const schedule=data.sets.flatMap((set,i)=>set.map((m,j)=>{
            const d=divisions.find(v=>v.name===m.division);
            const team=n=>d.id+"-team-"+(d.teamNames.indexOf(n)+1);
            const group=n=>{
              const def=data.divisions[divisions.indexOf(d)];
              let pos=d.teamNames.indexOf(n);
              if(def.sizes)return 1+def.sizes.findIndex(size=>(pos-=size)<0);
              return def.cut&&pos>=def.cut?2:1;
            };
            return {id:id+"-set-"+(i+1)+"-"+j,eventId:id,divisionId:d.id,divisionName:d.name,left:m.left,right:m.right,
              ...(template?{phase:"PRELIM",round:i+1,bracketId:d.id+"-prelim-"+(group(m.left)===group(m.right)?group(m.left):"cross"),
                leftEntryId:team(m.left),leftTeamId:team(m.left),rightEntryId:team(m.right),rightTeamId:team(m.right)}:{}),
              time:window.PbnMixed.clock(input,i),date,field:field.name,fieldId:field.id,status:i?"Scheduled":"On deck",prelimBlock:i+1,deck:"AB"[j],mixedDeck:true};
          }));
          const event={id,source:"local",controllerProduct:"FIELD_MANAGER",eventType:"Paintball tournament",name,venue,visibility:"PRIVATE",status:"Draft",
            startDate:date,endDate:date,startTime:start,format,pointLimit,deckStyle,registrationProfile:profile,tournamentPlan:plan,
            fieldId:org?.type==="FIELD"&&org.name===venue?org.id:null,
            matchTerms:{mode:"TIMED",matchMinutes:minutes,breakSeconds:pause,betweenMatchesSeconds:120,timeoutSeconds:60,timeoutsPerTeam:1,mercyRuleLead:null}};
          event.date=remoteEventDateLabel(event);
          if(!parkActiveWorkspace())return false;
          Object.assign(state,{event,activeEventId:id,session:{active:false,eventId:id,label:name,type:"event",format,pointLimit,deckStyle},
            sync:clone(defaultState.sync),controller:emptyControllerForEvent(id),tournamentPlan:plan,
            scheduleDraft:{...clone(defaultState.scheduleDraft),eventId:id,gameDay:input.mode,...(template?{libraryFormat:template.format,playoffRules:Object.fromEntries(divisions.map((d,i)=>[d.id,data.playoffRules[i]])),libraryBreaks:data.breaks,bracketSizes:data.divisions.map(d=>d.cut),groupSizes:data.divisions.map(d=>d.sizes||[])}:{}),version:1,generated:!!schedule.length,published:false,step:1,fields:1,days:1,start,matchMinutes:slot,breaks:""},
            league:{id:org?.id||id+"-local",name:org?.name||"Local tournament",season:date.slice(0,4)},teams,divisions,fields:[field],staff:[],standings:[],schedule});
          state.connection.staffEvents||={};
          state.connection.staffEvents[id]=true;
          if(data.knockout){refreshTournament();state.scheduleDraft.generated=true}
          state.scheduleDraft.staffOnly=true;
          logAction("LOCAL_EVENT_CREATED",{eventId:id,teams:teams.length,matches:schedule.length,deckStyle});
          route("event-dashboard");
          if(plan&&!template)openMixedDeck();
        }});
    }
    function showNewEventSetup(preset = {}) {
      const organizers = organizerManager.context();
      if (!playerController && !preset.organizerId) {
        const league = organizers.leagues[0], field = organizers.fields[0];
        if (!league && !field) return toast("Set up your league or verify your venue to use Event Control.");
        preset = { ...preset, organizerType: league ? "LEAGUE" : "FIELD", organizerId: (league || field).id, competitionType: "RANKED" };
      }
      if (playerController) preset = { organizerType: "PERSONAL", competitionType: "PRACTICE", eventScope: "ONE_OFF" };
      const date = localDateValue();
      newEventRegistrationDraft = { ...defaultRegistrationProfile(date), ...preset };
      newEventTournamentPlanDraft = window.PbnTournamentPlanner.defaults(newEventRegistrationDraft, date, date, ["Field 1"]);
      modalBody.innerHTML = `<h2>Start New Event</h2><p class="muted">Build your tournament privately. Add your existing teams, choose the rules and playing fields, then publish to GameTime only when you are ready.</p>
  ${state.session?.active ? `<p class="muted">Creating this event pauses and saves your current session so you can return to it.</p>` : ""}
  <div class="field-grid">
    <div class="field"><label for="newEventName">Event name</label><input id="newEventName" maxlength="100" required placeholder="Practice day or tournament name"></div>
    <div class="field"><label for="eventStartDate">Date</label><input id="eventStartDate" type="date" value="${date}" required></div>
    <div class="field"><label for="eventEndDate">Last event day</label><input id="eventEndDate" type="date" value="${date}" required></div>
    <div class="field"><label for="newEventStartTime">First match</label><input id="newEventStartTime" type="time" value="09:00" required></div>
    <div class="field" hidden><label for="venueRegion">Venue region</label><select id="venueRegion"><option value="">All regions</option></select></div>
    <div class="field"><label for="eventVenue">Venue</label><select id="eventVenue" required>${optionMarkup(venueOptions("", ""), "")}</select></div>
    <div class="field" hidden><label for="customVenue">Venue name</label><input id="customVenue" maxlength="160" disabled></div>
    ${selectField("eventFormat", "Scoring preset", SCORING_PRESETS, "Race-to")}
    ${selectField("eventPointLimit", "Race-to points", numberOptions(1, 7, (n) => `${n} ${n === 1 ? "point" : "points"}`), 3)}
    ${selectField("newEventDeck", "Deck style", [["single", "Single deck"], ["split", "Split deck"], ...playerController?[]:[["mixed","Mixed division split deck"]]], "single")}
    ${registrationFields("newEventRegistration", newEventRegistrationDraft, organizerManager.context())}
    <button type="button" class="secondary setup-full" data-action="add-registration-division">ADD DIVISION</button>
    ${window.PbnTournamentPlanner.render(newEventRegistrationDraft, newEventTournamentPlanDraft, date, date, 1)}
    ${tournamentTimingFields("newEvent")}<p class="muted setup-full">Add teams to their division or leave entries blank to collect registrations first. For mixed split deck, enter two divisions in bracket seed order. Set the guarantee and review crossovers on the next screen.</p>
  </div><div class="button-row"><button class="secondary" value="cancel" formnovalidate>CANCEL</button><button class="primary" type="button" data-action="create-local-event">CREATE EVENT</button></div>`;
      modal.querySelector(".close").formNoValidate = true;
      modal.showModal();
      refreshVenueOptions();
      updateEventPointLimit("Race-to");
      loadVenueDirectory();
    }
    function createLocalEvent() {
      if (!modal.querySelector("form").reportValidity()) return;
      const name = $("#newEventName").value.trim();
      const date = $("#eventStartDate").value;
      const endDate = $("#eventEndDate").value || date;
      const startTime = $("#newEventStartTime").value;
      const venue = $("#eventVenue").value === OTHER_VENUE ? $("#customVenue").value.trim() : $("#eventVenue").value;
      const format2 = $("#eventFormat").value;
      const pointLimit = format2 === "Race-to" ? Number($("#eventPointLimit").value) : null;
      const mixed=$("#newEventDeck").value==="mixed";
      const deckStyle = mixed?"split":$("#newEventDeck").value;
      const registrationProfile = readRegistrationFields("newEventRegistration", newEventRegistrationDraft || {}, organizerManager.context());
      if (Date.parse(endDate + "T00:00:00Z") < Date.parse(date + "T00:00:00Z") || Date.parse(endDate + "T00:00:00Z") - Date.parse(date + "T00:00:00Z") > 30 * 86400000) return toast("Choose an event range of up to 31 days.");
      let tournamentPlan;
      try {
        tournamentPlan = window.PbnTournamentPlanner.read(modalBody, registrationProfile, date, endDate);
      } catch (error) {
        return toast(error.message);
      }
      const teams = tournamentPlan.divisions.flatMap(division => division.manualTeams);
      const eventId = "local-event-" + crypto.randomUUID();
      const fields = tournamentPlan.fields.map((fieldName, index) => ({ id: eventId + "-field-" + (index + 1), name: fieldName, pitLeft: "Pit 1", pitRight: "Pit 2" }));
      let matchTerms;
      try {
        matchTerms = readTournamentTiming("newEvent");
      } catch (error) {
        return toast(error.message);
      }
      const slotMinutes = Math.ceil(matchTerms.matchMinutes + matchTerms.betweenMatchesSeconds / 60);
      let schedule;
      try {
        if(mixed&&(fields.length!==1||tournamentPlan.divisions.length!==2||tournamentPlan.divisions.some(d=>d.manualTeams.length<2)))return toast("Mixed split deck needs one field and two divisions with teams entered.");
        schedule = mixed?[]:window.PbnTournamentPlanner.schedule(tournamentPlan, eventId, startTime, slotMinutes, fields);
      } catch (error) {
        return toast(error.message);
      }
      if (deckStyle === "split" && teams.length && teams.length < 4) return toast("Split deck needs at least four teams.");
      if (!name || !venue || !registrationProfile.divisions.length || registrationProfile.divisions.some(d => !d.name.trim())) return toast("Enter an event name, venue and division.");
      if (!parkActiveWorkspace()) return;
      state.activeEventId = eventId;
      state.event = { id: eventId, source: "local", eventType: "Paintball tournament", visibility: "PRIVATE", registrationProfile, tournamentPlan, matchTerms, name, startDate: date, endDate, startTime, date: remoteEventDateLabel({ startDate: date, endDate, startTime }), venue, format: format2, pointLimit, deckStyle, status: "Draft" };
      state.sync = clone(defaultState.sync);
      state.event.fieldId = venueDirectory.find((field) => field.name === venue)?.id || null;
      state.league = { id: eventId + "-league", name: "GameTime event", season: date.slice(0, 4) };
      state.tournamentPlan = tournamentPlan;
      state.divisions = tournamentPlan.divisions.map(division => ({
        id: division.divisionId, name: division.name, teams: division.manualTeams.length, teamNames: division.manualTeams.slice(), format: registrationProfile.divisions.find(d => d.id === division.divisionId)?.format || format2,
        bracketCount: division.manualTeams.length ? Math.max(1, Math.floor(division.manualTeams.length / (division.matchesPerTeam + 1))) : 0,
        preliminaryMatchesPerTeam: division.matchesPerTeam, preliminaryMatchesPerDay: division.matchesPerDay, playoffQualifiers: division.qualifiers,
        fieldNames: division.fieldNames, prelimStartDate: division.prelimStartDate, prelimEndDate: division.prelimEndDate, playoffDate: division.playoffDate
      }));
      state.teams = teams;
      state.fields = fields;
      state.staff = [];
      state.standings = [];
      state.schedule = schedule;
      state.controller = emptyControllerForEvent(eventId);
      state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId, step: 1, days: Math.max(1, Math.ceil((Date.parse(endDate + "T00:00:00Z") - Date.parse(date + "T00:00:00Z")) / 86400000) + 1), fields: fields.length, start: startTime, matchMinutes: slotMinutes, breaks: "", generated: schedule.length > 0, published: false, version: 1 };
      state.session = { active: false, type: "event", eventId, label: name, format: format2, pointLimit, deckStyle };
      logAction("LOCAL_EVENT_CREATED", { eventId, deckStyle, teams: teams.length, matches: state.schedule.length, divisions: state.divisions.length });
      modal.close();
      route("event-dashboard");
      if(mixed)openMixedDeck();
    }
    function teamId(prefix) {
      return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
    function scrimmageMatch(id, left, right, eventId = state.activeEventId || state.event?.id || null) {
      const scheduled = state.schedule.find((row) => row.id === id);
      const leftTeamId = teamId(`${id}-left`);
      const rightTeamId = teamId(`${id}-right`);
      return { id, eventId, leftEntryId: scheduled?.leftEntryId ?? null, rightEntryId: scheduled?.rightEntryId ?? null, leftTeamId, rightTeamId, leftTeam: left, rightTeam: right, leftScore: 0, rightScore: 0, leftPhysicalTeamId: leftTeamId, rightPhysicalTeamId: rightTeamId, leftPhysicalTeam: left, rightPhysicalTeam: right, gameMs: 6e5 };
    }
    function startScrimmage() {
      const venue = venueDirectory.find((field) => field.id === $("#scrimmageVenue")?.value);
      const left = $("#scrimmageLeft").value.trim() || "TEAM 1";
      const right = $("#scrimmageRight").value.trim() || "TEAM 2";
      const format2 = $("#scrimmageFormat").value;
      const pointLimit = Number($("#scrimmagePointLimit").value);
      let practiceMercy;
      try {
        practiceMercy = parseMercyRuleLead($("#scrimmageMercyRuleLead")?.value ?? "");
      } catch (error) {
        return toast(error.message);
      }
      const deckStyle = $("#scrimmageDeck").value;
      const c = clone(defaultState.controller);
      const localEventId = `local-scrimmage-${crypto.randomUUID()}`;
      if (!parkActiveWorkspace()) return;
      state.activeEventId = localEventId;
      const date = localDateValue();
      state.event = { id: localEventId, source: "local", eventType: "Paintball scrimmage", name: `${left} vs ${right}`, date, startDate: date, endDate: date, venue: "Local practice", format: format2, pointLimit: format2 === "race-to" ? pointLimit : "", status: "Local", mercyRuleLead: practiceMercy };
      state.sync = clone(defaultState.sync);
      if (venue) {
        state.event.venue = venue.name;
        state.event.fieldId = venue.id;
      }
      state.event.deckStyle = deckStyle;
      const clock = /* @__PURE__ */ new Date();
      state.event.startTime = `${String(clock.getHours()).padStart(2, "0")}:${String(clock.getMinutes()).padStart(2, "0")}`;
      c.eventId = localEventId;
      c.activeMatch = scrimmageMatch(`scrimmage-${Date.now()}`, left, right, localEventId);
      if (deckStyle === "split") {
        const nextLeft = $("#scrimmageNextLeft").value.trim() || "TEAM 3";
        const nextRight = $("#scrimmageNextRight").value.trim() || "TEAM 4";
        c.inactiveMatch = scrimmageMatch(`scrimmage-next-${Date.now()}`, nextLeft, nextRight, localEventId);
      } else c.inactiveMatch = null;
      state.controller = normalizeControllerState(c);
      state.league = { id: `${localEventId}-league`, name: "Local practice", season: date.slice(0, 4) };
      state.divisions = [];
      state.teams = [c.activeMatch.leftTeam, c.activeMatch.rightTeam, ...c.inactiveMatch ? [c.inactiveMatch.leftTeam, c.inactiveMatch.rightTeam] : []];
      state.fields = [{ id: `${localEventId}-field-1`, name: "Practice field", pitLeft: "Pit 1", pitRight: "Pit 2" }];
      state.staff = [];
      state.schedule = [c.activeMatch, c.inactiveMatch].filter(Boolean).map((match, index) => ({ id: match.id, eventId: localEventId, left: match.leftTeam, right: match.rightTeam, field: "Practice field", time: state.event.startTime, status: index ? "Scheduled" : "On deck" }));
      state.standings = [];
      state.scheduleDraft = { ...clone(defaultState.scheduleDraft), eventId: localEventId, days: 1, fields: 1, generated: false, published: false };
      state.session = { active: true, type: "scrimmage", eventId: localEventId, label: `${left} vs ${right}`, format: format2, pointLimit, deckStyle };
      logAction("SCRIMMAGE_STARTED", { left, right, format: format2, pointLimit, deckStyle });
      modal.close();
      route("live-controller");
      if (venue && state.authMode === "member" && modalBody.dataset.practiceOnly !== "true") void publishCurrentEvent();
    }
    function paidLeagueDraw() {
      const p=state.event?.registrationProfile;
      return !playerController && state.event?.source==='PBN' && !state.event.privateShowcase &&
        p?.competitionType==='RANKED' && p.divisions?.some(d=>[d.earlyPriceCents,d.regularPriceCents,d.latePriceCents].some(n=>n>0));
    }
    function reviewRegisteredDraw() {
      const ev=state.event;
      if(!window.openTournamentPaymentReview)return toast('Open Manage registrations to review entry payments.');
      window.openTournamentPaymentReview(ev,null,(path,body)=>requestFieldData(path,{method:'POST',body:JSON.stringify(body)}),async()=>{
        if(state.activeEventId!==ev.id)return;
        await activateRemoteEvent(state.remoteEvents.find(e=>e.id===ev.id)||ev,{openControl:false});
      });
    }
    function runEvent() {
      if(paidLeagueDraw() && !state.session?.active && !state.scheduleDraft?.published)return reviewRegisteredDraw();
      if (!controllerMatchesProduct(state.event)) return toast("Open this event in its controller workspace.");
      const eventId = state.activeEventId || state.event?.id;
      if (!eventId || eventId !== state.event?.id) return toast("This event could not be identified. Reopen it from My PBN events.");
      if (!state.schedule.length) return toast("Add teams and build a schedule before running this event.");
      const configuredDeck = state.event.matchTerms?.deckStyle || state.event.deckStyle;
      if (!state.session?.active || state.session?.type !== "event" || state.session?.eventId !== eventId || !state.controller?.activeMatch) {
        const c = clone(defaultState.controller);
        const active = nextScheduledMatch();
        if (!active) return route("playoffs");
        c.completedMatches = completedMatches(state.controller);
        const inactive = state.schedule.find((match) => playableRow(match) && window.PbnBlocks.partner(active,match) && match.id !== active.id && !completedMatches(state.controller)[match.id]);
        if (active.eventId && active.eventId !== eventId) return toast("That match belongs to a different event.");
        c.eventId = eventId;
        c.activeMatch = scrimmageMatch(active.id, active.left, active.right, eventId);
        c.inactiveMatch = controllerDeckStyle(configuredDeck, Boolean(inactive)) === "split" ? scrimmageMatch(inactive.id, inactive.left, inactive.right, eventId) : null;
        state.controller = applyMatchTerms(c, state.event.matchTerms);
      }
      const deckStyle = controllerDeckStyle(configuredDeck, Boolean(state.controller.inactiveMatch));
      if (deckStyle === "single") state.controller.inactiveMatch = null;
      state.session = { active: true, type: "event", eventId, label: state.event.name, format: state.event.format, pointLimit: state.event.pointLimit || null, deckStyle };
      refreshTournament();
      logAction("EVENT_CONTROL_OPENED", { eventId });
      route("live-controller");
    }
    function nextScheduledMatch() {
      refreshTournament();
      return nextEventMatch(state.schedule, state.controller);
    }
    async function openNextMatch() {
      if (state.controller.phase !== "MATCH_COMPLETE" || state.event.coinChallenge) return;
      if (state.event.source === "PBN") {
        await flushControllerSync();
        if (state.sync.pending || state.sync.error || state.sync.conflict) return toast("Save the final score to GameTime before opening the next match.");
      }
      const active = nextScheduledMatch();
      if (!active) return route("playoffs");
      const completed = completedMatches(state.controller), c = emptyControllerForEvent(state.activeEventId);
      c.completedMatches = completed;
      c.activeMatch = scrimmageMatch(active.id, active.left, active.right, state.activeEventId);
      const inactive = state.schedule.find((match) => playableRow(match) && window.PbnBlocks.partner(active,match) && match.id !== active.id && !completed[match.id]);
      c.inactiveMatch = controllerDeckStyle(state.event.matchTerms?.deckStyle || state.event.deckStyle, Boolean(inactive)) === "split" && inactive ? scrimmageMatch(inactive.id, inactive.left, inactive.right, state.activeEventId) : null;
      state.controller = applyMatchTerms(c, state.event.matchTerms);
      if (state.event.matchTerms?.betweenMatchesSeconds != null) state.controller.breakMs = state.event.matchTerms.betweenMatchesSeconds * 1e3;
      const playoff=state.scheduleDraft?.playoffRules?.[active.divisionId];
      if(playoff?.rest&&active.phase==="PLAYOFF"){
        const earlier=state.schedule.slice(0,state.schedule.indexOf(active)).filter(row=>row.phase==="PLAYOFF"&&row.status!=="BYE");
        const previous=earlier.filter(row=>!playoff.deck||row.divisionId===active.divisionId).at(-1);
        if(previous?.divisionId===active.divisionId?previous.round!==active.round:state.scheduleDraft.libraryFormat!=="knockout")
          state.controller.breakMs=Math.max(state.controller.breakMs||0,playoff.rest*60000);
      }
      state.session.active = true;
      state.session.deckStyle = c.inactiveMatch ? "split" : "single";
      logAction("NEXT_MATCH_OPENED", { matchId: active.id });
      route("live-controller");
    }
    async function publishTournamentListing() {
      return savePublication(true);
    }
    async function publishCurrentEvent() {
      if (publishingEvent || state.authMode !== "member" || state.event?.source === "PBN") return;
      if(state.scheduleDraft?.gameDay&&!state.event.registrationProfile?.organizerId)return toast("Local only. Choose a venue or league when setting up a connected tournament.");
      const localId = state.activeEventId, generation = accountGeneration;
      if (!localId || !state.schedule.length && state.event.eventType !== "Paintball tournament") return toast("Add the opening teams and schedule before saving the event.");
      captureActiveEventWorkspace();
      state.pendingCreations ||= {};
      if (!state.pendingCreations[localId]) {
        const snapshot = clone(state.eventWorkspaces[localId]);
        if(snapshot.scheduleDraft?.mixed||snapshot.scheduleDraft?.libraryFormat)snapshot.schedule=snapshot.schedule.filter(m=>m.phase!=="PLAYOFF"||m.left&&m.right);
        delete snapshot.sync;
        delete snapshot.recovery;
        const event = state.event, format2 = scoringPreset(event.format);
        state.pendingCreations[localId] = { requestId: crypto.randomUUID(), event: { registrationProfile: event.registrationProfile, matchTerms: event.matchTerms, name: event.name, venue: event.venue, fieldId: event.fieldId || void 0, startDate: event.startDate, endDate: event.endDate || event.startDate, startTime: event.startTime || "09:00", eventType: event.eventType === "Paintball scrimmage" ? "Paintball scrimmage" : "Paintball tournament", format: /uncapped/i.test(format2) ? "Uncapped" : format2, pointLimit: event.pointLimit || 3, deckStyle: (state.scheduleDraft.mixed || state.scheduleDraft.gameDay&&event.deckStyle==="split" || currentDeckStyle() === "split") ? "SPLIT" : "SINGLE", visibility: "PRIVATE" }, snapshot };
      }
      const payload = state.pendingCreations[localId];
      publishingEvent = true;
      save();
      if (!modal.open) render();
      try {
        const session = await readSecureSession();
        if (!hasMemberSession(session)) throw Error("Sign in to save this event.");
        const created = payload.createdId ? { id: payload.createdId } : await authRequest("/api/game-time/player/controller-events", { method: "POST", body: JSON.stringify({ requestId: payload.requestId, event: payload.event, snapshot: payload.snapshot }) }, session.token);
        if (generation !== accountGeneration) return;
        payload.createdId = created.id;
        delete payload.error;
        save();
        await loadRemoteEvents(session.token);
        if (generation !== accountGeneration) return;
        if (state.activeEventId !== localId) {
          save();
          toast("Event saved to GameTime. Open it from My PBN events.");
          return;
        }
        const event = state.remoteEvents.find((event2) => event2.id === created.id);
        if (!event) throw Error("Event saved. Retry to load it from GameTime.");
        await activateRemoteEvent(event, { openControl: false });
        if (state.activeEventId !== created.id) throw Error("Event saved. Retry to load its shared score.");
        const local2 = state.eventWorkspaces[localId];
        const remap = (value) => Array.isArray(value) ? value.map(remap) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === "eventId" ? created.id : remap(item)])) : value;
        if (local2) {
          for (const key of ["controller", "session", "schedule", "scheduleDraft", "teams", "fields", "divisions", "standings", "tournamentPlan"]) if (local2[key] !== void 0) state[key] = remap(clone(local2[key]));
          state.controller = normalizeControllerState(state.controller);
          if ((state.sync.revision || 0) > 1) {
            state.sync.conflict = true;
            state.sync.error = "Another Controller already updated this new event. Review both copies to continue.";
          }
        }
        delete state.pendingCreations[localId];
        delete state.eventWorkspaces[localId];
        logAction("CREATED_EVENT_CONNECTED", { eventId: created.id });
        route(state.session.active && state.controller.activeMatch ? "live-controller" : "event-dashboard");
        toast("Event saved to GameTime. Your event code is ready.");
        return created.id;
      } catch (error) {
        if (generation === accountGeneration) {
          if (error.status === 400 && !payload.createdId) delete state.pendingCreations[localId];
          else if (state.pendingCreations[localId]) state.pendingCreations[localId].error = error.message;
          save();
          toast(error.message || "Event kept on this device. Retry saving to GameTime.");
        }
      } finally {
        if (generation === accountGeneration) {
          publishingEvent = false;
          if (!modal.open) render();
        }
      }
    }
    function exportLog() {
      const blob = new Blob([JSON.stringify({ exportedAt: now(), eventId: state.activeEventId || state.event?.id, event: state.event, actions: getEventLog() }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pbn-event-action-log.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Local action log exported.");
    }
    async function submitAuthentication(form) {
      if (authBusy) return;
      authBusy = true;
      renderLogin();
      const isSignUp = form.id === "signUpForm";
      const body = {
        email: form.querySelector("#authEmail")?.value.trim(),
        password: form.querySelector("#authPassword")?.value
      };
      if (isSignUp) Object.assign(body, {
        firstName: form.querySelector("#authFirstName")?.value.trim(),
        lastName: form.querySelector("#authLastName")?.value.trim(),
        confirmPassword: form.querySelector("#authConfirmPassword")?.value,
        agreeToTerms: Boolean(form.querySelector("#authTerms")?.checked)
      });
      try {
        const session = await authRequest(`/api/mobile-auth/${isSignUp ? "sign-up" : "sign-in"}`, { method: "POST", body: JSON.stringify(body) });
        await acceptAuthSession(session);
        toast(isSignUp ? "PBN account created." : "Signed in securely.");
      } catch (error) {
        authBusy = false;
        renderLogin();
        const errorElement = $("#authError");
        if (errorElement) errorElement.textContent = error.message || "Unable to sign in right now.";
      }
      authBusy = false;
    }
    async function signOut(force = false) {
      controllerTraining.stop();
      learning.reset();
      ndaApproved = false;
      if (!parkActiveWorkspace() && !force) return;
      save();
      accountGeneration += 1;
      operatorPage = "";
      homeCalendar = null;
      fieldLinkUrls.clear();
      fieldManager.reset();
      organizerManager.reset();
      permanentDelete.reset();
      newEventRegistrationDraft = null;
      managerLeagueFilter = "";
      managerMatchFilter = "all";
      staffAuthReady = false;
      publishingEvent = false;
      publishingListing = false;
      listingMutation = null;
      openingEventId = null;
      staffLookup += 1;
      clearTimeout(syncTimer);
      remoteRevisions.clear();
      coinConfirmations.clear();
      coinSyncedScores.clear();
      const session = await readSecureSession();
      sessionStorage.setItem("pbn-controller-signed-out", "1");
      await clearSecureSession();
      state = clone(defaultState);
      state.activeEventId = null;
      state.eventWorkspaces = {};
      state.route = "login";
      staffPreview = null;
      staffManagement = null;
      staffMineView = null;
      staffRoleRequest = null;
      staffBusy = false;
      staffManagementBusy = false;
      if (modal.open) modal.close();
      render();
      try {
        if (session?.token) await authRequest("/api/mobile-auth/sign-out", { method: "POST" }, session.token);
      } catch {
      }
    }
    function confirmAccountDeletion() {
      modalBody.innerHTML = `<h2>Delete PBN account?</h2><p class="muted">Your account will be disabled immediately and scheduled for permanent deletion. This signs you out everywhere.</p><div class="button-row"><button class="secondary" value="cancel">CANCEL</button><button class="danger" type="button" data-action="confirm-delete-account">DELETE ACCOUNT</button></div>`;
      modal.showModal();
    }
    async function deleteAccount() {
      const session = await readSecureSession();
      if (!session?.token) return signOut();
      try {
        await authRequest("/api/mobile-auth/delete-account", { method: "DELETE" }, session.token);
        modal.close();
        await signOut();
        toast("Account scheduled for deletion.");
      } catch (error) {
        toast(error.message || "Account deletion failed.");
      }
    }
    function emptyControllerForEvent(eventId) {
      const controller = clone(defaultState.controller);
      controller.eventId = eventId;
      controller.activeMatch = null;
      controller.inactiveMatch = null;
      controller.phase = "READY";
      controller.activeAnchor = null;
      controller.pendingBaseSide = null;
      controller.pointHistory = [];
      controller.undoStack = [];
      return controller;
    }
    async function activateRemoteEvent(selected, { openControl = playerController, leagueTask = "", hostAgreement = selected.hostAgreement } = {}) {
      if (!controllerMatchesProduct(selected)) return toast(playerController ? "Open this organizer event in PBN Field Manager." : "Open this match in the Game Time Match Controller.");
      if (coinConfirming) return toast("Wait for the current result to finish saving, then try again.");
      const previousEventId = state.activeEventId;
      save();
      if (!await restoreControllerWorkspace(selected.id)) return;
      if (state.activeEventId !== previousEventId || modal.open) return;
      const eventId = selected.id;
      const stored = state.eventWorkspaces?.[eventId];
      if (eventId !== state.activeEventId && !parkActiveWorkspace()) return;
      const eventRecord = {
        ...stored?.event || {},
        tournamentPlan: stored?.tournamentPlan || stored?.event?.tournamentPlan || null,
        id: eventId,
        source: "PBN",
        eventCode: selected.canViewEventCode === true ? selected.eventCode : void 0,
        canViewEventCode: selected.canViewEventCode === true,
        name: String(selected.name).replace(/[<>"`]/g, ""),
        date: remoteEventDateLabel(selected),
        ...eventDates(selected),
        venue: String(selected.venue).replace(/[<>"`]/g, ""),
        format: selected.format || selected.eventType,
        eventType: selected.eventType,
        staffOperator: selected.staffOperator === true,
        fieldId: selected.fieldId || stored?.event?.fieldId || null,
        pointLimit: selected.pointLimit || "",
        matchTerms: selected.matchTerms || stored?.event?.matchTerms || null,
        publishedToGameTime: selected.publishedToGameTime === true,
        registrationProfile: selected.registrationProfile || stored?.event?.registrationProfile || null,
        publication: selected.publication || stored?.event?.publication || {},
        agreementRevision: selected.agreementRevision || null,
        coinChallenge: selected.coinChallenge === true,
        coinResult: stored?.event?.coinResult || selected.coinResult || null,
        deckStyle: selected.deckStyle || "",
        visibility: selected.visibility,
        status: selected.status === "DRAFT" ? "Draft" : selected.status
      };
      const settings = eventRecord.controllerSettings;
      if (eventSettingsLocked(eventRecord)) {
        delete eventRecord.controllerSettings;
      } else if (settings) {
        const { name, startDate, endDate, startTime, venue, format: format2, pointLimit, matchTerms } = settings;
        Object.assign(eventRecord, { name, startDate, endDate, startTime, venue, format: format2, pointLimit, ...matchTerms ? { matchTerms } : {}, date: remoteEventDateLabel(settings) });
      }
      if (hostAgreement) {
        const dates = {name:hostAgreement.title, venue:hostAgreement.fieldName, fieldId:hostAgreement.fieldId, startDate:hostAgreement.date, endDate:hostAgreement.endDate || hostAgreement.date, startTime:hostAgreement.start || selected.startTime};
        Object.assign(eventRecord, dates, {date:remoteEventDateLabel(dates),hostAgreementId:hostAgreement.id,hostArea:hostAgreement.area});
        if (eventRecord.controllerSettings) Object.assign(eventRecord.controllerSettings, dates);
      }
      const scheduleSource = stored?.schedule || (Array.isArray(selected.schedule) ? selected.schedule : []);
      const schedule = scheduleSource.map((match) => ({ ...match, left: String(match.left).replace(/[<>"`]/g, ""), right: String(match.right).replace(/[<>"`]/g, ""), eventId }));
      state.activeEventId = eventId;
      coinConfirming = false;
      state.event = eventRecord;
      state.tournamentPlan = eventRecord.tournamentPlan || null;
      staffManagement = null;
      staffManagementError = "";
      state.sync = { ...clone(defaultState.sync), ...stored?.sync, revision: remoteRevisions.get(eventId) ?? 0 };
      if (stored?.league) state.league = clone(stored.league);
      state.divisions = clone(stored?.divisions || (Array.isArray(selected.divisions) ? selected.divisions : []));
      state.teams = clone(stored?.teams || (Array.isArray(selected.teams) ? selected.teams : []));
      state.fields = clone(stored?.fields || (Array.isArray(selected.fields) ? selected.fields : []));
      state.staff = clone(stored?.staff || (Array.isArray(selected.staff) ? selected.staff : []));
      state.schedule = clone(schedule);
      state.standings = clone(stored?.standings || (Array.isArray(selected.standings) ? selected.standings : []));
      state.controller = normalizeControllerState(clone(stored?.controller?.eventId === eventId ? stored.controller : emptyControllerForEvent(eventId)));
      state.scheduleDraft = clone(stored?.scheduleDraft || { ...defaultState.scheduleDraft, eventId, days: selected.endDate && selected.endDate !== selected.startDate ? 2 : 1, fields: 0, generated: false, published: false });
      const session = stored?.session?.eventId === eventId ? stored.session : { active: false, type: null, eventId, deckStyle: eventRecord.deckStyle || null };
      if(state.scheduleDraft.mixed){
        const config=state.scheduleDraft.mixed;
        Object.assign(eventRecord,{format:config.race?"Race-to":"Uncapped",pointLimit:config.race||null,deckStyle:"split",startTime:config.start});
        eventRecord.date=remoteEventDateLabel(eventRecord);
        state.event.matchTerms={...state.event.matchTerms,mode:"TIMED",matchMinutes:config.minutes,breakSeconds:config.pause};
      }
      state.session = { ...session, label: eventRecord.name, format: eventRecord.format, pointLimit: eventRecord.pointLimit || null };
      save();
      if (leagueTask === "schedule" && !state.sync.conflict) route("schedule-builder");
    else if (leagueTask === "setup" && !state.sync.conflict) {
        const next = !state.fields.length ? "fields" : !state.teams.length ? "teams" : !state.schedule.length ? "schedule-builder" : "publishing";
        route(next);
      } else if (leagueTask === "scores") route("standings");
      else if (openControl && !state.sync.conflict && state.schedule.length) runEvent();
      else route("event-dashboard");
    }
    document.addEventListener("click", (event) => {
      if (event.target.closest(".pbn-nda")) return;
      if (state.authenticated && !ndaApproved) return;
      if (learning.handleClick(event)) return;
      const button = event.target.closest("button");
      if (!button || button.disabled) return;
      if (button.dataset.route === "field-hub" && guideNode?.guideStatus().complete) fullVenue = true;
      if (button.dataset.route === "event-library" && state.route === "field-hub" && fullVenue && guideNode?.guideStatus().complete) {
        const status = guideNode.guideStatus();
        if (!status.hasLeague) return openVenueStep("league");
      }
      if (button.dataset.route === 'field-bookings') {
      if (button.closest('.op-tabs')) {
        bookingScope = {all:true};
        bookingsOwner = '';
        return route('field-bookings');
      }
      const league = button.dataset.bookingLeague;
      if (button.dataset.homeId && !homeScopes().some(s=>s.type===button.dataset.homeType && s.id===button.dataset.homeId)) return renderWorkspaceHome();
      bookingScope = button.dataset.homeId ? {strict:true,type:button.dataset.homeType,id:button.dataset.homeId,day:button.dataset.bookingDay,agreement:button.dataset.bookingAgreement,newRequest:button.dataset.bookingRequest==='1'} : league ? {type:'LEAGUE',id:league,draft:button.dataset.bookingDraft || '',agreement:button.dataset.bookingAgreement || ''} : ['field-hub','event-library'].includes(state.route) ? {type:state.route==='field-hub'?'FIELD':'LEAGUE',id:state.route==='field-hub'?fieldManager.snapshot().selected:''} : null;
    }
    if (button.dataset.route) return route(button.dataset.route);
      if (button.dataset.clockSeconds) {
        setBreakClock(Number(button.dataset.clockSeconds) * 1e3);
        return;
      }
      if (button.dataset.playerPath) {
        navigateToGameTime(button.dataset.playerPath);
        return;
      }
      const action = button.dataset.action;
      if(action==="result-cards"&&!playerController) {
        const id=state.activeEventId, generation=accountGeneration;
        return window.PbnResultCards.open(state,completedMatches(state.controller),modal,modalBody,toast,async()=>{
          const profile=state.event.registrationProfile;
          const local=organizerManager.context().leagues?.find(l=>l.id===profile?.leagueId)?.logoUrl;
          if(local || state.event.source!=="PBN")return local;
          const session=await readSecureSession();
          if(!hasMemberSession(session) || generation!==accountGeneration || state.activeEventId!==id)return;
          const info=await authRequest("/api/game-time/player/community-events/"+encodeURIComponent(id),{},session.token);
          if(generation===accountGeneration && state.activeEventId===id)return info.profile?.leagueLogoUrl || info.organizerLogo;
        },Capacitor.getPlatform()==="ios" ? png=>PBNControllerAudio.shareResult({png}) : null);
      }
      if(action==="schedule-library")return openScheduleLibrary();
      if(action==="game-day")return openGameDay();
      if(action==="mixed-deck")return openMixedDeck();
      if(action==="prelim-blocks"&&!playerController)return openPrelimBlocks();
      if(action==="staff-mode"&&!playerController&&state.activeEventId){
        state.connection.staffEvents ||= {};
        state.connection.staffEvents[state.activeEventId]=!staffOnly();
        if(state.scheduleDraft?.gameDay||state.scheduleDraft?.mixed){
          state.scheduleDraft.staffOnly=state.connection.staffEvents[state.activeEventId];
          if(state.scheduleDraft.mixed)state.scheduleDraft.mixed.staff=state.scheduleDraft.staffOnly;
          logAction("PHONE_CONTROLS_CHANGED");
        }
        save();
        if(modal.open)renderFieldConnections();else renderScheduleBuilder();
        void pollFieldConnections();
        return;
      }
    if(action==='retry-home-calendar'){homeCalendar=null;return renderWorkspaceHome();}
    if(action==='retry-home-scopes')return Promise.allSettled([fieldManager.load(true),organizerManager.load(true)]);
      if (action === "match-focus-setup") return showMatchFocusSetup();
      if (action === "create-match-focus" || action === "run-match-focus") return openMatchFocusShortcut(action === "create-match-focus");
      if (action === "venue-guide") {
        if (state.route === "settings") route("field-hub");
        return openVenueStep("profile");
      }
      if (action === "venue-claim-another") {
        fieldManager.snapshot().mode = "claim";
        route("field-hub");
        fullVenue = true;
        renderFieldHub();
        return;
      }
      if (action === "venue-events") return route("all-events");
      if (action === "schedule-field-event" && operatorShell && state.authMode === 'member') return operatorShell.eventPicker();
      if (action === "schedule-field-event") {
        if (fieldManager.snapshot().selected) return beginVenueEvent();
        const manager = fieldManager.snapshot(), field = manager.hub?.owned.find((f2) => f2.id === manager.selected);
        const leagueId = guideNode?.guideStatus().leagueId;
        return showNewEventSetup(leagueId ? { organizerType: "LEAGUE", organizerId: leagueId } : field ? { organizerType: "FIELD", organizerId: field.id } : {});
      }
      if (action === "venue-league") return guideNode?.guideStatus().hasLeague ? route("event-library") : openVenueStep("league");
      if (action === "venue-tour-start") {
        if (state.route !== "field-hub") route("field-hub");
        fullVenue = true;
        tourStep = 0;
        renderFieldHub();
        return;
      }
      if (action === "venue-tour-next" && tourStep < 2) {
        tourStep++;
        renderFieldHub();
        return;
      }
      if (action === "venue-tour-finish" || action === "venue-tour-next") {
        button.disabled = true;
        const current = guideNode;
        void current.finishTour().then(() => {
          if (current === guideNode) {
            tourStep = -1;
            if (state.route === "field-hub") renderFieldHub();
          }
        }).catch((error) => {
          button.disabled = false;
          toast(error.message);
        });
        return;
      }
      if (action === "select-start-role") {
        fullVenue = false;
        const destinations2 = { field: "field-hub", league: "event-library", player: "match-control", overview: "command-home" };
        const selection = button.dataset.startRole;
        if (!Object.prototype.hasOwnProperty.call(destinations2, selection)) return;
      if (selection === 'field' && fieldManager.snapshot().hub?.owned.length) {
        const venue = fieldManager.snapshot().selected;
        try { localStorage.setItem(homePreference(), 'FIELD:' + venue); } catch {}
        destinations2.field = 'command-home';
      }
      if (selection === 'league' && organizerManager.context().leagues.length) {
        const leagues = organizerManager.context().leagues;
        try {
          const previous = localStorage.getItem(homePreference());
          if (!leagues.some(item => 'LEAGUE:' + item.id === previous))
            localStorage.setItem(homePreference(), 'LEAGUE:' + leagues[0].id);
        } catch {}
        destinations2.league = 'command-home';
      }
      state.startRole = selection;
        save();
        let preferred='';
        if (selection==='league'||selection==='field') try { preferred=localStorage.getItem(homePreference())||''; } catch {}
        route(destinations2[selection],preferred);
        return;
      } else if (action === "filter-manager-league") {
        managerLeagueFilter = button.dataset.league || "";
        renderCommandHome();
        return;
      } else if (action === "filter-manager-matches") {
        managerMatchFilter = ["all", "tournament", "scrimmage", "challenge"].includes(button.dataset.kind) ? button.dataset.kind : "all";
        renderMatchControl();
        return;
      } else if (action === "demo-login") {
        if (!ndaApproved) {
          toast("Sign in and complete the NDA to use Controller.");
          return;
        }
        state.authenticated = true;
        state.authMode = "demo";
        logAction("OFFLINE_DEMO_STARTED");
        route("command-home");
      } else if (action === "toggle-auth") {
        authView = authView === "sign-in" ? "sign-up" : "sign-in";
        renderLogin();
      } else if (action === "open-remote-event") {
        const selected = (state.remoteEvents || []).find((item) => item.id === button.dataset.eventId);
        if (!selected) return toast("That PBN event is no longer available.");
        const leagueTask = button.dataset.leagueTask || "";
        void activateRemoteEvent(selected, { openControl: (playerController && !leagueTask) || leagueTask==="control", leagueTask });
      } else if (action === "desk-calendar-date" || action === "desk-calendar-today" || action === "desk-calendar-shift") {
        if (action === "desk-calendar-today") deskCalendar.selectedDate = calendarToday();
        else if (action === "desk-calendar-date" && calendarDate(button.dataset.date)) deskCalendar.selectedDate = button.dataset.date;
        else if (action === "desk-calendar-shift" && [-5, 5].includes(Number(button.dataset.days))) deskCalendar.selectedDate = deskCalendar.mode === "list" ? shiftCalendarMonth(deskCalendar.selectedDate, Math.sign(Number(button.dataset.days))) : shiftCalendarDay(deskCalendar.selectedDate, Number(button.dataset.days));
        renderCommandHome();
        const focus = action === "desk-calendar-today" ? '[data-action="desk-calendar-today"]' : action === "desk-calendar-shift" ? `[data-action="desk-calendar-shift"][data-days="${Number(button.dataset.days)}"]` : `[data-action="desk-calendar-date"][data-date="${deskCalendar.selectedDate}"]`;
        app.querySelector(focus)?.focus({ preventScroll: true });
      } else if (action === "desk-calendar-mode") {
        deskCalendar.mode = button.dataset.mode === "list" ? "list" : "calendar";
        renderCommandHome();
        app.querySelector(`[data-action="desk-calendar-mode"][data-mode="${deskCalendar.mode}"]`)?.focus({ preventScroll: true });
      } else if (action === "filter-desk-events") {
        deskFilter = ["all", "published", "drafts"].includes(button.dataset.filter) ? button.dataset.filter : "all";
        renderCommandHome();
        app.querySelector(`.desk-filters [data-filter="${deskFilter}"]`)?.focus({ preventScroll: true });
      } else if (action === "refresh-events") void refreshRemoteEvents();
      else if (action === "manage-listing") showListingAction(button.dataset.eventId, button.dataset.listingAction);
      else if (action === "confirm-listing-action") void changeListingVisibility(button.dataset.eventId, button.dataset.listingAction, button.dataset.expectedVisibility);
      else if (action === "publish-event") void publishCurrentEvent();
      else if (action === "publish-public-event") void publishTournamentListing();
      else if (action === "edit-tournament-draw") showTournamentDraw();
      else if (action === "showcase-controller") void (async () => {
        try {
          await flushControllerSync();
          const session = await readSecureSession();
          await authRequest("/api/game-time/player/community-events/" + encodeURIComponent(state.activeEventId) + "/showcase", { method: "POST", body: JSON.stringify({ action: "MODE", mode: "CONTROLLER" }) }, session.token);
          await restoreControllerWorkspace(state.activeEventId, true);
          const stored = state.eventWorkspaces[state.activeEventId];
          state.controller = clone(stored.controller);
          state.event = { ...state.event, ...stored.event, showcaseMode: "CONTROLLER" };
          state.sync = clone(stored.sync);
          renderController();
          toast("Teams simulated. You operate the controller.");
        } catch (error) {
          toast(error.message);
        }
      })();
      else if (action === "assign-captain-entries") void assignCaptainEntries();
      else if (action === "load-registered-teams") void loadRegisteredTeams();
      else if (action === "save-tournament-draw") saveTournamentDraw();
      else if (action === "retry-sync") void retryControllerSync();
      else if (action === "review-sync") void reviewSyncConflict();
      else if (action === "use-server-score") resolveSyncConflict(false);
      else if (action === "use-local-score") resolveSyncConflict(true);
      else if (action === "refresh-staff") void loadStaffManagement(staffManagement?.selectedDay);
      else if (action === "claim-staff-role") void claimStaffRole(button.dataset.roleId);
      else if (action === "leave-staff-role") void leaveStaffRole(button.dataset.shiftId);
      else if (action === "open-staff-controller") {
        if (modal.open) modal.close();
        void openStaffController();
      } else if (action === "resume-staff-role") {
        if (staffMineView?.active) void lookupStaffEvent(staffMineView.active.code, staffMineView.active.day);
      } else if (action === "finish-staff-day") showFinishStaffDay();
      else if (action === "confirm-finish-staff") void finishStaffDay();
      else if (action === "next-match") openNextMatch();
      else if (action === "copy-event-code") void copyEventCode();
      else if (action === "share-staff-invite") void shareStaffInvite();
      else if (action === "send-staff-invite") void sendStaffInvite();
      else if (action === "copy-staff-day") void copyStaffDayLink();
      else if (action === "sign-out") signOut();
      else if (action === "delete-account") confirmAccountDeletion();
      else if (action === "confirm-delete-account") deleteAccount();
      else if (action === "open-scrimmage") window.open(authApiOrigin() + "/game-time/app/scrimmages", "_blank");
      else if (action === "open-practice") showScrimmageSetup(true);
      else if (action === "open-challenge") window.open(authApiOrigin() + "/game-time/app/challenges", "_blank");
      else if (action === "start-scrimmage") startScrimmage();
      else if (action === "open-new-event") showNewEventSetup();
      else if (action === "create-local-event") createLocalEvent();
      else if (action === "resume-saved-session") resumeSavedSession(button.dataset.eventId);
      else if (action === "run-event") runEvent();
      else if (action === "connection") showConnection();
      else if (action === "save-connection") saveConnection();
      else if (action === "test-announcements") testAnnouncements();
      else if (action === "schedule-back") {
        saveScheduleStep(button.form);
        state.scheduleDraft.step = Math.max(1, state.scheduleDraft.step - 1);
        save();
        renderScheduleBuilder();
      } else if (action === "publish-schedule") {
        if(paidLeagueDraw())return reviewRegisteredDraw();
        state.scheduleDraft.published = true;
        state.event.status = "Published";
        logAction("SCHEDULE_PUBLISHED", { version: state.scheduleDraft.version });
        renderMasterSchedule();
      } else if (action === "start-break") startBreak();
      else if (action === "team-timeout") {
        const match = state.controller.activeMatch;
        applyCaptainTimeout(button.dataset.side === "left" ? match?.leftTeamId : match?.rightTeamId);
      } else if (action === "pause") pauseClock();
      else if (action === "base") base();
      else if (action === "manual-towel") {
        const match = state.controller.activeMatch;
        if (match) manualTowel(startingEnd(match, button.dataset.side));
      } else if (action === "field-connections" && !playerController) showPitMonitor();
      else if (action === "connect-roku" && !playerController) void connectRoku(button);
      else if (action === "captain-access" && !playerController) void showFieldConnections();
      else if (action === "load-tv-links" && !playerController) void manageTvLinks();
      else if (action === "create-field-link" && !playerController) void manageTvLinks(true);
      else if (action === "revoke-field-link") void revokeFieldLink(button.dataset.linkId);
      else if (action === "copy-field-link") void copyFieldLink(button.dataset.linkId);
      else if (action === "select-point-team") selectPointTeam(button.dataset.side);
      else if (action === "point-type") choosePointType(button.dataset.kind);
      else if (action === "team-timeouts") showControllerTools();
      else if (action === "add-registration-division" || action === "remove-registration-division") {
        if (modalBody.querySelector('[data-registration-prefix="newEventRegistration"]')) {
          const profile = readRegistrationFields("newEventRegistration", newEventRegistrationDraft || {}, organizerManager.context());
          const startDate = $("#eventStartDate")?.value || localDateValue(), endDate = $("#eventEndDate")?.value || startDate;
          newEventTournamentPlanDraft = window.PbnTournamentPlanner.capture(modalBody, profile, startDate, endDate);
          if (action === "add-registration-division") {
            if (profile.divisions.length >= 16) return toast("An event can have up to 16 divisions.");
            profile.divisions.push(newRegistrationDivision("Division " + (profile.divisions.length + 1), startDate));
          } else if (profile.divisions.length > 1) profile.divisions = profile.divisions.filter((d) => d.id !== button.dataset.division);
          newEventRegistrationDraft = profile;
          const section = modalBody.querySelector('[data-registration-prefix="newEventRegistration"]');
          if (section) section.outerHTML = registrationFields("newEventRegistration", profile, organizerManager.context());
          const planner = modalBody.querySelector('[data-tournament-plan]');
          if (planner) planner.outerHTML = window.PbnTournamentPlanner.render(profile, newEventTournamentPlanDraft, startDate, endDate, newEventTournamentPlanDraft.fields.length);
        } else {
          const profile = readRegistrationFields("publicationRegistration", state.event.registrationProfile || {}, organizerManager.context());
          if (action === "add-registration-division") {
            if (profile.divisions.length >= 16) return toast("An event can have up to 16 divisions.");
            profile.divisions.push(newRegistrationDivision("Division " + (profile.divisions.length + 1), state.event.startDate));
          } else profile.divisions = profile.divisions.filter((d) => d.id !== button.dataset.division);
          state.event.registrationProfile = profile;
          save();
          renderPublishing();
        }
      } else if (action === "save-event-details") void savePublication();
      else if (action === "remove-event-layout") void savePublication(false, button.dataset.layout);
      else if (action === "event-tools") showControllerTools();
      else if (action === "confirm-coin-result") {
        const id = state.activeEventId;
        if (!state.event?.coinChallenge || state.event.coinResult || coinConfirming || state.controller.phase !== "MATCH_COMPLETE") return;
        if (!remoteRevisions.has(id)) return toast("Reconnect and reopen the challenge to confirm its score.");
        coinConfirming = true;
        coinConfirmations.set(id, true);
        renderController();
        queueControllerSync();
      } else if (action === "undo" && !state.event?.coinResult && !coinConfirming) undo();
      else if (action === "set-game-time") showGameClockPicker();
      else if (action === "set-break" && !state.event?.coinResult && !coinConfirming && !(state.event?.coinChallenge && state.controller.phase === "MATCH_COMPLETE")) showClockPicker();
      else if (action === "set-default-mode") {
        clockPickerMode = "default";
        renderClockPicker();
      } else if (action === "score-plus" || action === "score-minus") {
        const match = state.controller.activeMatch;
        if (match) adjustScore(startingEnd(match, button.dataset.side), action === "score-plus" ? 1 : -1);
      } else if (action === "export-log") exportLog();
      else if (action === "reset-all") {
        const auth = { authenticated: state.authenticated, authMode: state.authMode, member: state.member, operator: state.operator, route: state.authenticated ? "command-home" : "login" };
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(EVENT_LOG_KEY);
        state = { ...clone(defaultState), ...auth };
        save();
        render();
      } else if (action === "finalize-playoffs") toast("Qualifying is still active. Projection was not finalized.");
      else if (action === "team-detail") toast("Roster details belong to the future player app.");
    });
    document.addEventListener("change", (event) => {
      const registration = event.target.closest("[data-registration-prefix]");
      if (registration && ["organizerKey", "competitionType", "eventScope"].includes(event.target.dataset.registration) && registration.dataset.registrationPrefix !== "officialRegistration") {
        const prefix = registration.dataset.registrationPrefix, previous = prefix === "newEventRegistration" ? newEventRegistrationDraft : state.event.registrationProfile;
        const next = readRegistrationFields(prefix, previous || {}, organizerManager.context());
        if (event.target.dataset.registration === "organizerKey") {
          next.eventScope = "ONE_OFF";
          next.seriesId = null;
          next.seriesName = "";
          next.seasonId = null;
          next.seasonName = "";
        }
        if (prefix === "newEventRegistration") newEventRegistrationDraft = next;
        else {
          state.event.registrationProfile = next;
          save();
        }
        registration.outerHTML = registrationFields(prefix, next, organizerManager.context());
        if (prefix === "publicationRegistration") {
          const payment = app.querySelector("[data-event-payment]");
          if (payment) payment.hidden = next.competitionType !== "RANKED";
          const brand = app.querySelector("[data-event-brand]");
          if (brand) brand.hidden = next.organizerType === "PERSONAL";
        }
        return;
      }
      if (event.target.matches("[data-desk-month]")) {
        if (!state.authenticated || !ndaApproved) return;
        const date = calendarMonthDate(event.target.value, Number(deskCalendar.selectedDate?.slice(8) || 1));
        if (date) deskCalendar.selectedDate = date;
        renderCommandHome();
        app.querySelector("[data-desk-month]")?.focus({ preventScroll: true });
        return;
      }
      if (event.target.id === "drawDivision") {
        modalBody.dataset.drawDivision = event.target.value;
        delete modalBody.dataset.registeredEntries;
        const division = state.divisions.find((d) => d.id === event.target.value);
        $("#drawTeams").value = (division?.teamNames || []).join("\n");
        $("#drawStatus").textContent = "";
      }
      if (event.target.id === "eventStartDate" && $("#eventEndDate")) $("#eventEndDate").min = event.target.value;
      if (event.target.id === "venueRegion") refreshVenueOptions(true);
      if (event.target.id === "eventVenue") updateCustomVenue(event.target);
      if (event.target.id === "eventFormat") updateEventPointLimit(event.target.value);
      if (event.target.id === "draftBreaks") updateScheduleBreakTime(event.target.value);
      if (event.target.id === "connectionMode") updateConnectionMode(event.target.value);
      if (event.target.id === "staffDay") void lookupStaffEvent(staffCode, event.target.value || null);
      if (event.target.id === "staffManageDay") void loadStaffManagement(event.target.value);
      if (event.target.id === "scrimmageDeck") $("#splitDeckTeams")?.classList.toggle("hidden", event.target.value !== "split");
      if (event.target.id === "newEventDeck") {
        const split = ["split","mixed"].includes(event.target.value);
        if(event.target.value==="mixed"){
          const plan=modalBody.querySelector("[data-tournament-plan]");
          if(plan)plan.open=true;
        }
        $("#newEventSplitTeams")?.classList.toggle("hidden", !split);
        for (const id of ["#newEventNextLeft", "#newEventNextRight"]) if ($(id)) $(id).disabled = !split;
      }
      if (event.target.id === "scrimmageFormat") $("#scrimmagePointLimit")?.closest(".field")?.classList.toggle("hidden", event.target.value === "uncapped");
      if (event.target.id === "countdownCue") {
        state.audio = { ...state.audio || {}, countdownCue: event.target.value };
        save();
        playCountdownCue();
      }
    });
    document.addEventListener("submit", (event) => {
      if (event.target.id === "eventSettingsForm") {
        event.preventDefault();
        saveEventSettings(event.target);
        return;
      }
      if (event.target.id === "scheduleBuilderForm") {
        event.preventDefault();
        advanceScheduleBuilder(event.target);
        return;
      }
      if (event.target.id === "staffConfigureForm") {
        event.preventDefault();
        void configureStaff(event.target);
        return;
      }
      if (event.target.id === "staffJoinForm") {
        event.preventDefault();
        void lookupStaffEvent(event.target.querySelector("#staffCode").value);
        return;
      }
      if (event.target.id !== "signInForm" && event.target.id !== "signUpForm") return;
      event.preventDefault();
      submitAuthentication(event.target);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) suspendFieldAudio();
      else {
        if (state.authenticated) {
          void ensureControllerNda().then((ok) => {
            if (ok) {
              staffAuthReady = true;
              render();
              restoreFieldAudio();
              void refreshRemoteEvents();
            }
          });
          return;
        }
        void refreshRemoteEvents();
        if (!playerController) void loadStaffMine();
        queueControllerSync();
        if (state.route === "staff") void loadStaffManagement(staffManagement?.selectedDay);
        if (state.route === "join-staff" && staffPreview && !staffBusy) void lookupStaffEvent(staffCode, staffDay);
      }
    });
    setInterval(() => {
      if (state.route === "join-staff" && staffPreview?.own?.current && staffPreview.startedAt !== null && !staffPreview.endedAt) {
        const timer = document.querySelector("[data-staff-elapsed]");
        if (timer) timer.textContent = workTime(staffPreview.own.workedMs + Math.max(0, Date.now() - (staffPreview.receivedAt || Date.now())));
      }
    }, 1e3);
    window.addEventListener("online", () => {
      void refreshRemoteEvents();
      queueControllerSync();
    });
    setInterval(() => {
      void pollFieldConnections();
    }, 700);
    setInterval(() => {
      if (document.hidden || modal.open) return;
      if (state.route === "join-staff" && staffPreview?.own?.current && !staffBusy) void lookupStaffEvent(staffCode, staffDay, true);
      if (state.route === "staff" && staffManagement?.configured && !staffManagementBusy && !$("#staffConfigureForm")?.matches(":focus-within")) void loadStaffManagement(staffManagement.selectedDay);
    }, 15e3);
    state.activity = getLog().slice(-30).reverse();
    if (state.controller.activeAnchor) {
      const remaining = anchoredRemaining(state.controller.activeAnchor);
      if (state.controller.activeAnchor.kind === "break") state.controller.breakMs = remaining;
      else state.controller.gameMs = remaining;
    }
    controllerLoading();
    if (window.Capacitor?.isNativePlatform()) {
      void App.addListener("appUrlOpen", (event) => openStaffInvite(event.url)).catch(() => {
      });
      launchLinkReady = App.getLaunchUrl().then((event) => {
        if (event?.url) openStaffInvite(event.url);
      }).catch(() => {
      });
    } else if (isHostedController()) openStaffInvite(window.location.href);
    restoreAuthSession();
  })();
