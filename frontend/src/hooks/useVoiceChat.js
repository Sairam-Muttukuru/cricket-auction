import { useCallback, useEffect, useRef, useState } from 'react';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

const SPEAK_ON_THRESHOLD = 0.045;
const SPEAK_OFF_THRESHOLD = 0.025;
const HOLD_SPEAKING_MS = 380;

/**
 * Reliable P2P WebRTC Voice Chat hook with Google Meet–style real-time speaking detection.
 * - Free public STUN servers (₹0 server cost)
 * - Per-peer ICE candidate buffering (fixes mobile/NAT silent failures)
 * - Deterministic offerer + polite-peer glare rollback
 * - Grace-period auto-recovery for transient disconnects
 * - Live Web Audio AnalyserNode speaking detection + audio levels for both local & remote peers
 * - Autoplay block detection with one-tap unlock
 */
export function useVoiceChat({ selfId, sendWs }) {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [error, setError] = useState('');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [speakingIds, setSpeakingIds] = useState(() => new Set());
  const [audioLevels, setAudioLevels] = useState({});
  const [peerStates, setPeerStates] = useState({});

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // peerId -> RTCPeerConnection
  const audioElsRef = useRef(new Map()); // peerId -> HTMLAudioElement
  const pendingIceRef = useRef(new Map()); // peerId -> RTCIceCandidateInit[]
  const disconnectTimersRef = useRef(new Map()); // peerId -> timeoutId
  const analysersRef = useRef(new Map()); // id -> { source, analyser, data }
  const speakingHoldRef = useRef(new Map()); // id -> lastAboveMs
  const audioCtxRef = useRef(null);

  const joinedRef = useRef(false);
  const mutedRef = useRef(false);
  const deafenedRef = useRef(false);
  const selfIdRef = useRef(selfId);

  useEffect(() => {
    joinedRef.current = joined;
  }, [joined]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    deafenedRef.current = deafened;
    for (const audio of audioElsRef.current.values()) {
      audio.muted = deafened;
    }
  }, [deafened]);

  useEffect(() => {
    selfIdRef.current = selfId;
  }, [selfId]);

  const ensureAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const detachAnalyser = useCallback((id) => {
    const entry = analysersRef.current.get(id);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {
        // ignore
      }
      analysersRef.current.delete(id);
    }
    speakingHoldRef.current.delete(id);
  }, []);

  const attachAnalyser = useCallback(
    (id, stream) => {
      if (!id || !stream || stream.getAudioTracks().length === 0) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      detachAnalyser(id);
      try {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.55;
        source.connect(analyser);
        analysersRef.current.set(id, {
          source,
          analyser,
          data: new Uint8Array(analyser.frequencyBinCount),
        });
      } catch {
        // ignore analyser errors on restricted devices
      }
    },
    [detachAnalyser, ensureAudioContext]
  );

  const setPeerState = useCallback((peerId, nextState) => {
    setPeerStates((prev) => {
      if (!nextState) {
        if (!(peerId in prev)) return prev;
        const copy = { ...prev };
        delete copy[peerId];
        return copy;
      }
      if (prev[peerId] === nextState) return prev;
      return { ...prev, [peerId]: nextState };
    });
  }, []);

  const cleanupPeer = useCallback(
    (peerId) => {
      const t = disconnectTimersRef.current.get(peerId);
      if (t) {
        clearTimeout(t);
        disconnectTimersRef.current.delete(peerId);
      }
      pendingIceRef.current.delete(peerId);
      detachAnalyser(peerId);

      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        try {
          pc.close();
        } catch {
          // ignore
        }
        peersRef.current.delete(peerId);
      }
      const audio = audioElsRef.current.get(peerId);
      if (audio) {
        audio.srcObject = null;
        audio.remove();
        audioElsRef.current.delete(peerId);
      }
      setPeerState(peerId, null);
    },
    [detachAnalyser, setPeerState]
  );

  const flushPendingIce = useCallback(async (peerId, pc) => {
    const queue = pendingIceRef.current.get(peerId);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(peerId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const leaveVoice = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (selfIdRef.current) {
      detachAnalyser(selfIdRef.current);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setJoined(false);
    setMuted(false);
    setDeafened(false);
    setAutoplayBlocked(false);
    setSpeakingIds(new Set());
    setAudioLevels({});
    setPeerStates({});
    sendWs({ type: 'voice:leave' });
  }, [cleanupPeer, detachAnalyser, sendWs]);

  const createPeerConnection = useCallback(
    (remoteId, { recreate = false } = {}) => {
      const existing = peersRef.current.get(remoteId);
      if (existing) {
        const dead = ['closed', 'failed'].includes(existing.connectionState);
        if (!recreate && !dead) return existing;
        cleanupPeer(remoteId);
      }

      const pc = new RTCPeerConnection(ICE_CONFIG);
      peersRef.current.set(remoteId, pc);
      setPeerState(remoteId, 'connecting');

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'rtc:ice',
            targetId: remoteId,
            payload: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams?.[0] || new MediaStream([event.track]);
        let audio = audioElsRef.current.get(remoteId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.playsInline = true;
          audio.setAttribute('data-voice-peer', remoteId);
          document.body.appendChild(audio);
          audioElsRef.current.set(remoteId, audio);
        }
        audio.muted = deafenedRef.current;
        audio.srcObject = stream;
        audio.play().catch(() => {
          setAutoplayBlocked(true);
        });
        attachAnalyser(remoteId, stream);
      };

      const handleState = () => {
        const cs = pc.connectionState || pc.iceConnectionState;
        if (cs === 'connected' || cs === 'completed') {
          const t = disconnectTimersRef.current.get(remoteId);
          if (t) {
            clearTimeout(t);
            disconnectTimersRef.current.delete(remoteId);
          }
          setPeerState(remoteId, 'connected');
        } else if (cs === 'disconnected') {
          setPeerState(remoteId, 'reconnecting');
          if (!disconnectTimersRef.current.has(remoteId)) {
            const timer = setTimeout(() => {
              disconnectTimersRef.current.delete(remoteId);
              if (peersRef.current.get(remoteId) === pc && pc.connectionState === 'disconnected') {
                setPeerState(remoteId, 'failed');
              }
            }, 3500);
            disconnectTimersRef.current.set(remoteId, timer);
          }
        } else if (cs === 'failed') {
          setPeerState(remoteId, 'failed');
        } else if (cs === 'closed') {
          cleanupPeer(remoteId);
        }
      };

      pc.onconnectionstatechange = handleState;
      pc.oniceconnectionstatechange = handleState;

      return pc;
    },
    [attachAnalyser, cleanupPeer, sendWs, setPeerState]
  );

  const sendOfferTo = useCallback(
    async (remoteId, { recreate = false } = {}) => {
      if (!joinedRef.current || !remoteId || remoteId === selfIdRef.current) return;
      const pc = createPeerConnection(remoteId, { recreate });
      try {
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'rtc:offer',
          targetId: remoteId,
          payload: pc.localDescription,
        });
      } catch {
        setPeerState(remoteId, 'failed');
      }
    },
    [createPeerConnection, sendWs, setPeerState]
  );

  const joinVoice = useCallback(async () => {
    setError('');
    setAutoplayBlocked(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone is not supported in this browser. Open via HTTPS.');
      return;
    }
    try {
      ensureAudioContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setJoined(true);
      setMuted(false);
      setDeafened(false);
      if (selfIdRef.current) {
        attachAnalyser(selfIdRef.current, stream);
      }
      sendWs({ type: 'voice:join', muted: false });
    } catch {
      setError('Microphone permission denied. Allow mic access in browser settings to join voice chat.');
    }
  }, [attachAnalyser, ensureAudioContext, sendWs]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !mutedRef.current;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (nextMuted && selfIdRef.current) {
      speakingHoldRef.current.delete(selfIdRef.current);
      setSpeakingIds((prev) => {
        if (!prev.has(selfIdRef.current)) return prev;
        const copy = new Set(prev);
        copy.delete(selfIdRef.current);
        return copy;
      });
    }
    sendWs({ type: 'voice:mute', muted: nextMuted });
  }, [sendWs]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => !prev);
  }, []);

  const unlockAudio = useCallback(() => {
    ensureAudioContext();
    let stillBlocked = false;
    for (const audio of audioElsRef.current.values()) {
      audio.muted = deafenedRef.current;
      audio.play().catch(() => {
        stillBlocked = true;
      });
    }
    setAutoplayBlocked(stillBlocked);
  }, [ensureAudioContext]);

  const reconnectPeer = useCallback(
    (peerId) => {
      if (!joinedRef.current || !peerId) return;
      sendOfferTo(peerId, { recreate: true });
    },
    [sendOfferTo]
  );

  // Live Google Meet–style speaking detector loop (~90ms)
  useEffect(() => {
    if (!joined) return;
    const interval = setInterval(() => {
      const ctx = audioCtxRef.current;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = Date.now();
      const nextSpeaking = new Set();
      const nextLevels = {};
      let changed = false;

      for (const [id, entry] of analysersRef.current.entries()) {
        if (id === selfIdRef.current && mutedRef.current) {
          nextLevels[id] = 0;
          continue;
        }
        entry.analyser.getByteTimeDomainData(entry.data);
        let sumSq = 0;
        for (let i = 0; i < entry.data.length; i++) {
          const v = (entry.data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / entry.data.length);
        const norm = Math.min(1, rms * 4.2);
        nextLevels[id] = norm;

        const lastHold = speakingHoldRef.current.get(id) || 0;
        const threshold = lastHold && now - lastHold < HOLD_SPEAKING_MS
          ? SPEAK_OFF_THRESHOLD
          : SPEAK_ON_THRESHOLD;

        if (rms >= threshold) {
          speakingHoldRef.current.set(id, now);
          nextSpeaking.add(id);
        } else if (lastHold && now - lastHold < HOLD_SPEAKING_MS) {
          nextSpeaking.add(id);
        }
      }

      setAudioLevels((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(nextLevels);
        if (prevKeys.length !== nextKeys.length) return nextLevels;
        for (const k of nextKeys) {
          if (Math.abs((prev[k] || 0) - nextLevels[k]) > 0.08) return nextLevels;
        }
        return prev;
      });

      setSpeakingIds((prev) => {
        if (prev.size !== nextSpeaking.size) {
          changed = true;
        } else {
          for (const id of nextSpeaking) {
            if (!prev.has(id)) {
              changed = true;
              break;
            }
          }
        }
        return changed ? nextSpeaking : prev;
      });
    }, 90);

    return () => clearInterval(interval);
  }, [joined]);

  // Handle incoming WebSocket signaling events
  const handleSignal = useCallback(
    async (msg) => {
      if (msg.type === 'voice:peers') {
        if (!joinedRef.current) return;
        const peers = msg.voicePeers || [];

        // Clean up any peer who left
        if (msg.leftId) {
          cleanupPeer(msg.leftId);
          return;
        }

        // Remove stale peer connections that are no longer in voicePeers
        const activeIds = new Set(peers.map((p) => p.id));
        for (const existingId of Array.from(peersRef.current.keys())) {
          if (!activeIds.has(existingId)) {
            cleanupPeer(existingId);
          }
        }

        // Deterministic offerer: ONLY existing peers send offer to the newly joined peer!
        if (msg.joinedId && msg.joinedId !== selfIdRef.current) {
          await sendOfferTo(msg.joinedId, { recreate: true });
        }
        return;
      }

      if (!joinedRef.current) return;

      if (msg.type === 'rtc:offer' && msg.fromId && msg.payload) {
        const pc = createPeerConnection(msg.fromId);
        const polite = selfIdRef.current > msg.fromId;
        try {
          const offerCollision = pc.signalingState !== 'stable';
          if (offerCollision) {
            if (!polite) return; // impolite peer ignores colliding offer
            await Promise.all([
              pc.setLocalDescription({ type: 'rollback' }),
              pc.setRemoteDescription(new RTCSessionDescription(msg.payload)),
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
          }
          await flushPendingIce(msg.fromId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({
            type: 'rtc:answer',
            targetId: msg.fromId,
            payload: pc.localDescription,
          });
        } catch {
          setPeerState(msg.fromId, 'failed');
        }
      } else if (msg.type === 'rtc:answer' && msg.fromId && msg.payload) {
        const pc = peersRef.current.get(msg.fromId);
        if (pc) {
          try {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
              await flushPendingIce(msg.fromId, pc);
            }
          } catch {
            // ignore stale answer
          }
        }
      } else if (msg.type === 'rtc:ice' && msg.fromId && msg.payload) {
        const pc = peersRef.current.get(msg.fromId);
        if (!pc || !pc.remoteDescription || !pc.remoteDescription.type) {
          const list = pendingIceRef.current.get(msg.fromId) || [];
          list.push(msg.payload);
          if (list.length > 40) list.shift();
          pendingIceRef.current.set(msg.fromId, list);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
        } catch {
          // ignore stale candidate
        }
      }
    },
    [cleanupPeer, createPeerConnection, flushPendingIce, sendOfferTo, sendWs, setPeerState]
  );

  // Clean up mic, analysers, AudioContext & peers on unmount
  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        cleanupPeer(peerId);
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [cleanupPeer]);

  return {
    joined,
    muted,
    deafened,
    error,
    autoplayBlocked,
    speakingIds,
    audioLevels,
    peerStates,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    unlockAudio,
    reconnectPeer,
    handleSignal,
  };
}
