import { useCallback, useEffect, useRef, useState } from 'react';

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/**
 * Lightweight P2P WebRTC Voice Chat hook using the existing room WebSocket for signaling.
 * Zero extra server cost (₹0) — uses public Google STUN servers.
 */
export function useVoiceChat({ selfId, sendWs }) {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState('');
  const [speakingIds, setSpeakingIds] = useState(() => new Set());

  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // peerId -> RTCPeerConnection
  const audioElsRef = useRef(new Map()); // peerId -> HTMLAudioElement
  const joinedRef = useRef(false);

  useEffect(() => {
    joinedRef.current = joined;
  }, [joined]);

  const cleanupPeer = useCallback((peerId) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.close();
      peersRef.current.delete(peerId);
    }
    const audio = audioElsRef.current.get(peerId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      audioElsRef.current.delete(peerId);
    }
  }, []);

  const leaveVoice = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setJoined(false);
    setMuted(false);
    setSpeakingIds(new Set());
    sendWs({ type: 'voice:leave' });
  }, [cleanupPeer, sendWs]);

  const createPeerConnection = useCallback(
    (remoteId) => {
      if (peersRef.current.has(remoteId)) {
        return peersRef.current.get(remoteId);
      }

      const pc = new RTCPeerConnection(ICE_CONFIG);
      peersRef.current.set(remoteId, pc);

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
            payload: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        let audio = audioElsRef.current.get(remoteId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.playsInline = true;
          document.body.appendChild(audio);
          audioElsRef.current.set(remoteId, audio);
        }
        audio.srcObject = stream;
        audio.play().catch(() => {});
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
          cleanupPeer(remoteId);
        }
      };

      return pc;
    },
    [cleanupPeer, sendWs]
  );

  const joinVoice = useCallback(async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone is not supported in this browser.');
      return;
    }
    try {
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
      sendWs({ type: 'voice:join', muted: false });
    } catch {
      setError('Microphone permission denied. Allow mic access to join voice chat.');
    }
  }, [sendWs]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !muted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMuted(nextMuted);
    sendWs({ type: 'voice:mute', muted: nextMuted });
  }, [muted, sendWs]);

  // Handle incoming WebSocket signaling events
  const handleSignal = useCallback(
    async (msg) => {
      if (msg.type === 'voice:peers') {
        if (!joinedRef.current) return;
        const peers = msg.voicePeers || [];

        // Initiate offer when a new peer joins (deterministic initiator avoids glare)
        if (msg.joinedId && msg.joinedId !== selfId) {
          const pc = createPeerConnection(msg.joinedId);
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWs({ type: 'rtc:offer', targetId: msg.joinedId, payload: offer });
          } catch {
            // ignore offer failure
          }
        } else if (msg.leftId) {
          cleanupPeer(msg.leftId);
        } else if (peers.length > 0) {
          // Ensure we connect to any existing voice peers when we first join
          for (const p of peers) {
            if (p.id !== selfId && !peersRef.current.has(p.id) && selfId < p.id) {
              const pc = createPeerConnection(p.id);
              try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                sendWs({ type: 'rtc:offer', targetId: p.id, payload: offer });
              } catch {
                // ignore
              }
            }
          }
        }
        return;
      }

      if (!joinedRef.current) return;

      if (msg.type === 'rtc:offer' && msg.fromId) {
        const pc = createPeerConnection(msg.fromId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({ type: 'rtc:answer', targetId: msg.fromId, payload: answer });
        } catch {
          // ignore
        }
      } else if (msg.type === 'rtc:answer' && msg.fromId) {
        const pc = peersRef.current.get(msg.fromId);
        if (pc) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
          } catch {
            // ignore
          }
        }
      } else if (msg.type === 'rtc:ice' && msg.fromId && msg.payload) {
        const pc = peersRef.current.get(msg.fromId);
        if (pc) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
          } catch {
            // ignore
          }
        }
      }
    },
    [selfId, createPeerConnection, cleanupPeer, sendWs]
  );

  // Clean up mic & peers on unmount
  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        cleanupPeer(peerId);
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cleanupPeer]);

  return {
    joined,
    muted,
    error,
    speakingIds,
    joinVoice,
    leaveVoice,
    toggleMute,
    handleSignal,
  };
}
