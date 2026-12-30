import { useEffect } from 'react';
import { pointerUnlockRecently } from './game/player/ThirdPersonCamera';
import { platform } from './platform';
import { resumeAudio, setAudioMuted as setBusMuted } from './systems/audio';
import { musicMood, musicPlayer } from './systems/music';
import { useGame, type GameStore } from './store/gameStore';
import { GameView } from './ui/GameView';
import { MainMenu } from './ui/MainMenu';
import { OverlayRouter } from './ui/OverlayRouter';
import { Toasts } from './ui/Toasts';

function isGameplayActive(state: GameStore): boolean {
  return (
    state.screen === 'game' &&
    state.overlay === null &&
    state.cutscene === null &&
    !state.adBusy &&
    document.visibilityState === 'visible'
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' ||
    element.isContentEditable
  );
}

export default function App() {
  const screen = useGame((state) => state.screen);
  const overlay = useGame((state) => state.overlay);
  const cutsceneActive = useGame((state) => state.cutscene !== null);
  const cycleTime = useGame((state) => state.cycleTime);
  const musicVolume = useGame((state) => state.settings.musicVolume);
  const audioMuted = useGame((state) => state.audioMuted);
  const adBusy = useGame((state) => state.adBusy);

  const mood = musicMood(screen, cycleTime);
  const ducked = overlay !== null;
  const muted = audioMuted || adBusy;

  useEffect(() => {
    musicPlayer.setMood(mood);
    musicPlayer.setVolume(musicVolume);
    musicPlayer.setDucked(ducked);
  }, [mood, musicVolume, ducked]);

  useEffect(() => {
    setBusMuted(muted);
  }, [muted]);

  useEffect(() => {
    let cancelled = false;
    let audioStarted = false;
    let gameplayActive = false;

    const syncGameplay = () => {
      if (cancelled) return;
      const active = isGameplayActive(useGame.getState());
      if (active === gameplayActive) return;
      gameplayActive = active;
      if (active) platform.gameplayStart();
      else platform.gameplayStop();
    };

    const startAudio = () => {
      if (audioStarted) return;
      audioStarted = true;
      resumeAudio();
      musicPlayer.start();
      document.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('keydown', startAudio);
    };
    document.addEventListener('pointerdown', startAudio);
    window.addEventListener('keydown', startAudio);
    if (import.meta.env.DEV && typeof window !== 'undefined') {
      (window as unknown as { __VALLEY_MUSIC__?: unknown }).__VALLEY_MUSIC__ =
        musicPlayer;
    }

    const saveIfNeeded = () => {
      const state = useGame.getState();
      if (state.screen === 'game') void state.saveNow();
    };
    const onVisibility = () => {
      const state = useGame.getState();
      if (document.visibilityState === 'hidden') {
        saveIfNeeded();
        state.setAudioMuted(true);
        if (gameplayActive) {
          gameplayActive = false;
          platform.gameplayStop();
        }
      } else {
        state.setAudioMuted(false);
        syncGameplay();
      }
    };
    window.addEventListener('beforeunload', saveIfNeeded);
    document.addEventListener('visibilitychange', onVisibility);

    const offPause = platform.onPause(() => {
      const state = useGame.getState();
      state.setAudioMuted(true);
      if (
        state.screen === 'game' &&
        state.overlay === null &&
        state.cutscene === null
      ) {
        state.togglePause();
      }
    });
    const offResume = platform.onResume(() => {
      if (document.visibilityState !== 'hidden') {
        useGame.getState().setAudioMuted(false);
      }
    });
    const unsubscribe = useGame.subscribe(() => {
      syncGameplay();
    });
    const unsubscribeSpeech = useGame.subscribe((next) => {
      if (next.ambientSpeech && (next.screen !== 'game' || next.overlay !== null)) {
        next.dismissAmbientSpeech();
      }
    });

    void (async () => {
      await platform.init();
      await useGame.getState().refreshSaveInfo();
      if (cancelled) return;
      platform.ready();
      syncGameplay();
    })();

    return () => {
      cancelled = true;
      document.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('keydown', startAudio);
      window.removeEventListener('beforeunload', saveIfNeeded);
      document.removeEventListener('visibilitychange', onVisibility);
      offPause();
      offResume();
      unsubscribe();
      unsubscribeSpeech();
      if (gameplayActive) {
        gameplayActive = false;
        platform.gameplayStop();
      }
    };
  }, []);

  useEffect(() => {
    if (screen !== 'game' || overlay !== null || cutsceneActive) return;
    const timer = window.setTimeout(() => {
      document.dispatchEvent(new CustomEvent('valley:request-lock'));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [screen, overlay, cutsceneActive]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      const state = useGame.getState();

      if (state.cutscene) {
        if (
          event.code === 'Escape' ||
          event.code === 'Space' ||
          event.code === 'Enter'
        ) {
          event.preventDefault();
          state.finishCutscene();
        }
        return;
      }

      if (event.code === 'Escape') {
        if (state.screen === 'death') return;
        if (state.overlay === 'summary' || state.overlay === 'finale') return;
        if (state.screen === 'game' && state.overlay === null && state.ambientSpeech) {
          event.preventDefault();
          state.dismissAmbientSpeech();
          return;
        }
        if (state.overlay) {
          event.preventDefault();
          state.closeOverlay();
          return;
        }
        if (state.screen === 'game') {
          if (document.pointerLockElement) {
            event.preventDefault();
            document.dispatchEvent(new CustomEvent('valley:release-lock'));
            return;
          }
          if (pointerUnlockRecently()) return;
          event.preventDefault();
          state.togglePause();
        }
        return;
      }

      if (state.screen !== 'game') return;

      if (event.code === 'Tab') {
        event.preventDefault();
        if (state.overlay === 'map') state.closeOverlay();
        else if (state.overlay === null) state.openOverlay('map');
        return;
      }

      if (state.overlay === 'dialogue') {
        if (
          event.code === 'KeyE' ||
          event.code === 'Space' ||
          event.code === 'Enter'
        ) {
          event.preventDefault();
          state.advanceDialogue();
          return;
        }
        if (/^Digit[1-9]$/.test(event.code)) {
          const index = Number(event.code.slice(-1)) - 1;
          const choice = state.dialogue?.choices?.[index];
          if (choice && !choice.disabled) {
            event.preventDefault();
            state.chooseDialogue(choice.id);
          }
          return;
        }
      }

      if (state.overlay !== null) return;

      switch (event.code) {
        case 'KeyE':
          event.preventDefault();
          state.interact();
          break;
        case 'KeyJ':
          event.preventDefault();
          state.openOverlay('journal');
          break;
        case 'KeyL':
          event.preventDefault();
          state.openOverlay('leaders');
          break;
        case 'KeyB': {
          event.preventDefault();
          if (state.nearby?.kind === 'plot' && state.nearby.plotId) {
            const plot = state.plots[state.nearby.plotId];
            if (plot?.ownerId === state.player.id) {
              state.inspectPlot(state.nearby.plotId);
            } else {
              state.notify('Стройка доступна только на своём участке.', 'bad');
            }
          } else {
            state.notify('Подойдите к своему участку.', 'info');
          }
          break;
        }
        case 'Space':
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className={`app-shell app-shell--${screen}`}>
      {screen === 'menu' ? <MainMenu /> : <GameView />}
      <OverlayRouter />
      <Toasts />
    </div>
  );
}
